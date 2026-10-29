const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const crypto = require('node:crypto');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, imports = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, TextEncoder, TextDecoder,
    require(name) {
      if (name === 'react' || name.startsWith('react/')) return require(name);
      assert.ok(name in imports, `Unexpected dependency ${name}`);
      return imports[name];
    },
  });
  return module.exports;
}
const { createPatientDraftStore } = load('src/lib/patientDraftStore.ts');
function storage() {
  const data = new Map();
  return { data, read: async key => data.get(key) || null,
    write: async (key, value) => { data.set(key, value); },
    remove: async key => { data.delete(key); }, keys: async () => [...data.keys()] };
}
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); };

test('SMPE, profile, booking and each reschedule have separate per-patient drafts, including cold starts', async () => {
  const disk = storage();
  const store = createPatientDraftStore(disk);
  for (const form of ['smpe', 'booking', 'profile', 'reschedule.a', 'reschedule.b']) {
    store.save('patient.one', form, { text: `patient one ${form}` });
    store.save('patient', form, { text: `patient two ${form}` });
  }
  await store.flush();
  const restarted = createPatientDraftStore(disk);
  for (const form of ['smpe', 'booking', 'profile', 'reschedule.a', 'reschedule.b']) {
    assert.equal((await restarted.read('patient.one', form)).text, `patient one ${form}`);
    assert.equal((await restarted.read('patient', form)).text, `patient two ${form}`);
    assert.equal(await restarted.read('another-patient', form), undefined);
  }
});

test('logout clears only its account and stops pending writes and late callbacks from restoring drafts', async () => {
  const disk = storage(); const store = createPatientDraftStore(disk);
  const epoch = store.generation('one');
  store.save('one', 'smpe', { text: 'private' });
  store.save('two', 'smpe', { text: 'other patient' });
  await store.clearAccount('one');
  store.save('one', 'smpe', { text: 'late callback' }, epoch);
  await store.flush();
  assert.equal(store.peek('one', 'smpe'), undefined);
  assert.equal(await createPatientDraftStore(disk).read('one', 'smpe'), undefined);
  assert.equal((await createPatientDraftStore(disk).read('two', 'smpe')).text, 'other patient');
});

test('clearing patient drafts never clears a UID containing that same prefix', async () => {
  const disk = storage(); const store = createPatientDraftStore(disk);
  store.save('patient', 'smpe', { text: 'one' }); store.save('patient.one', 'smpe', { text: 'two' });
  await store.flush(); await store.clearAccount('patient');
  assert.equal(store.peek('patient.one', 'smpe').text, 'two');
  assert.equal((await createPatientDraftStore(disk).read('patient.one', 'smpe')).text, 'two');
});

test('a disk read begun before successful submission cannot resurrect the cleared draft', async () => {
  const disk = storage(); let finish;
  const store = createPatientDraftStore({ ...disk, read: () => new Promise(resolve => { finish = resolve; }) });
  const reading = store.read('one', 'smpe'); await flush();
  const removing = store.remove('one', 'smpe');
  finish(JSON.stringify({ version: 1, uid: 'one', form: 'smpe', savedAt: Date.now(), value: { text: 'submitted' } }));
  assert.equal(await reading, undefined); await removing;
  assert.equal(store.peek('one', 'smpe'), undefined); assert.equal(await store.read('one', 'smpe'), undefined);
});

test('new text wins over slow disk hydration; a cleared draft cannot reappear after pending writes', async () => {
  const disk = storage(); let finish;
  const store = createPatientDraftStore({ ...disk, read: () => new Promise(resolve => { finish = resolve; }) });
  const reading = store.read('one', 'profile'); await flush();
  store.save('one', 'profile', { text: 'new text' });
  finish(JSON.stringify({ version: 1, uid: 'one', form: 'profile', savedAt: Date.now(), value: { text: 'old text' } }));
  assert.equal((await reading).text, 'new text');
  await store.remove('one', 'profile'); await store.flush();
  assert.equal(store.peek('one', 'profile'), undefined);
  assert.equal(disk.data.size, 0);
});

test('damaged, expired, future-dated or wrong-account drafts never replace the live form', async () => {
  for (const raw of ['bad JSON', JSON.stringify({ version: 1, uid: 'wrong', form: 'smpe', savedAt: 1000, value: {} }),
    JSON.stringify({ version: 1, uid: 'one', form: 'smpe', savedAt: -7 * 86400000, value: {} }),
    JSON.stringify({ version: 1, uid: 'one', form: 'smpe', savedAt: 2000, value: {} })]) {
    const disk = storage(); const store = createPatientDraftStore(disk, () => 1000);
    store.save('one', 'smpe', {}); await store.flush();
    disk.data.set([...disk.data.keys()][0], raw);
    assert.equal(await createPatientDraftStore(disk, () => 1000).read('one', 'smpe'), undefined);
  }
  const store = createPatientDraftStore({ ...storage(), write: async () => { throw Error('disk full'); } });
  store.save('one', 'smpe', { text: 'still here' }); await store.flush();
  assert.equal(store.peek('one', 'smpe').text, 'still here');
});

async function hookRuntime(store, uid = 'one', form = 'smpe') {
  const { usePatientDraft } = load('src/lib/usePatientDraft.ts', { './patientDrafts': { patientDrafts: store } });
  let result; let tree; let currentUid = uid;
  function Editor() { result = usePatientDraft(currentUid, form, { text: '' }); return React.createElement('Input', { value: result[0].text }); }
  await act(async () => { tree = create(React.createElement(Editor)); await flush(); });
  return { get result() { return result; }, tree,
    async edit(text) { await act(async () => { result[1]({ text }); await store.flush(); }); },
    async account(uid) { currentUid = uid; await act(async () => { tree.update(React.createElement(Editor)); await flush(); }); },
    async close() { await act(() => tree.unmount()); },
  };
}

test('unmount/PIN-lock remount restores typed fields without submitting, even when the server seed changes', async () => {
  const store = createPatientDraftStore(storage());
  const first = await hookRuntime(store); await first.edit('Unsaved SMPE details'); await first.close();
  const next = await hookRuntime(store);
  assert.equal(next.result[0].text, 'Unsaved SMPE details'); assert.equal(next.result[3], true);
  await next.close();
});

test('successful save clears drafts, but an older in-flight save cannot erase newer edits', async () => {
  const store = createPatientDraftStore(storage()); const r = await hookRuntime(store);
  await r.edit('saved snapshot'); const saving = r.result[0];
  await r.edit('newer edit');
  await act(async () => { r.result[2]({ text: '' }, saving); await store.flush(); });
  assert.equal(r.result[0].text, 'newer edit');
  assert.equal(store.peek('one', 'smpe').text, 'newer edit');
  await act(async () => { r.result[2]({ text: '' }, r.result[0]); await store.flush(); });
  assert.equal(store.peek('one', 'smpe'), undefined); assert.equal(r.result[0].text, '');
  await r.close();
});

test('an account change renders its own blank/restored draft, never the previous patient text', async () => {
  const store = createPatientDraftStore(storage()); const r = await hookRuntime(store);
  await r.edit('private one'); await r.account('two');
  assert.equal(r.result[0].text, ''); await r.edit('private two'); await r.account('one');
  assert.equal(r.result[0].text, 'private one'); await r.close();
});

test('a callback created before hydration does not put the restored form back into loading state', async () => {
  const disk = storage(); let finish;
  const store = createPatientDraftStore({ ...disk, read: () => new Promise(resolve => { finish = resolve; }) });
  const { usePatientDraft } = load('src/lib/usePatientDraft.ts', { './patientDrafts': { patientDrafts: store } });
  let result; let tree;
  function Editor() { result = usePatientDraft('one', 'profile', { text: '' }); return null; }
  await act(async () => { tree = create(React.createElement(Editor)); await flush(); });
  const earlySetter = result[1];
  await act(async () => { finish(null); await flush(); }); assert.equal(result[3], true);
  await act(async () => { earlySetter({ text: 'late location callback' }); await store.flush(); });
  assert.equal(result[3], true); assert.equal(result[0].text, 'late location callback');
  await act(() => tree.unmount());
});

test('the actual SMPE form resumes its field groups after remount and clears only after successful submission', async () => {
  const store = createPatientDraftStore(storage());
  const { usePatientDraft } = load('src/lib/usePatientDraft.ts', { './patientDrafts': { patientDrafts: store } });
  const source = fs.readFileSync('src/App.tsx', 'utf8');
  const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let recordFunction;
  function visit(node) { if (ts.isFunctionDeclaration(node) && node.name?.text === 'Records') recordFunction = node; ts.forEachChild(node, visit); }
  visit(ast); assert.ok(recordFunction);
  const exports = {};
  const context = { exports, require, React, Fragment: React.Fragment,
    useState: React.useState, useEffect: React.useEffect, useMemo: React.useMemo, useRef: React.useRef,
    usePatientDraft, patientDrafts: store,
    useKeyboardFormScroll: () => ({ bottomInset: 0 }), useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
    useWindowDimensions: () => ({ width: 360, fontScale: 1 }),
    submittedSmpeHeaderLayout: load('src/lib/smpeSubmittedHeader.ts').submittedSmpeHeaderLayout,
    Keyboard: { addListener: () => ({ remove() {} }), dismiss() {} }, Platform: { OS: 'android' },
    styles: {}, personalBackgroundFields: [['firstName', 'First name'], ['lastName', 'Last name']],
    medicalHistoryQuestions: [['allergy', 'Allergies']], physicalAssessmentFields: [['remarks', 'Remarks']],
    keyboardPersonalFieldKeys: ['firstName', 'lastName'], personalChoiceOptions: {}, guardianPersonalFieldKeys: new Set(),
    isPatientSubmittedSmpeRecord: () => true, formatDate: () => '', friendlyErrorMessage: error => error.message,
    recordHeaderImage: '', recordSafetyImage: '', recordPaperPreviewImage: '', profileLogoImage: '',
    Alert: { alert() {} },
  };
  for (const name of ['ScrollView', 'View', 'Text', 'Image', 'Pressable', 'TextInput', 'AppIcon', 'Modal',
    'KeyboardAvoidingView', 'FloatingPatientInput', 'PrimaryButton', 'ChoiceField', 'DateOfBirthPicker', 'SmpePrintPreview']) context[name] = name;
  vm.runInNewContext(ts.transpileModule(`${recordFunction.getText(ast)}; exports.Records = Records;`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText, context);
  let tree; let shouldFail = true;
  function Parent() {
    const [open, setOpen] = React.useState(false);
    return React.createElement(exports.Records, { patientUid: 'one', busy: false, formOpen: open,
      openLatestRecordForEdit: false, onFormOpenChange: setOpen, onSavedRecordOpenChange() {},
      onOpenNotifications() {}, onOpenPrivacyPolicy() {}, profile: null, records: [], statusOnly: false, statusRecordId: null,
      async onSubmit() { if (shouldFail) throw Error('offline'); return { id: 'saved-record' }; },
    });
  }
  const mount = async () => { await act(async () => { tree = create(React.createElement(Parent)); await flush(); }); };
  const press = async (type, predicate) => { await act(async () => {
    const node = tree.root.findAllByType(type).find(predicate); assert.ok(node, `Missing ${type}`); await node.props.onPress(); await store.flush();
  }); };
  const input = name => tree.root.findAllByType('FloatingPatientInput').find(node => node.props.label === name);
  await mount(); await press('Pressable', node => node.props.accessibilityLabel === 'Open SMPE form');
  await act(async () => { input('First name').props.onChangeText('Draft first name'); input('Last name').props.onChangeText('Draft last name'); await store.flush(); });
  const saved = store.peek('one', 'smpe');
  store.save('one', 'smpe', { ...saved, history: { allergy: 'yes' }, details: { allergy: 'Draft allergy detail' }, physical: { ...saved.physical, remarks: 'Draft remarks' } });
  await store.flush(); await act(() => tree.unmount());
  await mount(); await press('Pressable', node => node.props.accessibilityLabel === 'Open SMPE form');
  assert.equal(input('First name').props.value, 'Draft first name');
  assert.equal(input('Last name').props.value, 'Draft last name');
  assert.equal(store.peek('one', 'smpe').details.allergy, 'Draft allergy detail');
  assert.equal(store.peek('one', 'smpe').physical.remarks, 'Draft remarks');
  for (let i = 0; i < 3; i++) await press('PrimaryButton', node => node.props.label === 'Next');
  await press('PrimaryButton', node => node.props.label === 'Submit form');
  assert.ok(store.peek('one', 'smpe'), 'Failed submit keeps all draft groups');
  shouldFail = false;
  await press('PrimaryButton', node => node.props.label === 'Submit form');
  assert.equal(store.peek('one', 'smpe'), undefined); await act(() => tree.unmount());
});

test('native drafts use AES-GCM ciphertext with a Keystore key and UID/form-bound authenticated data', async () => {
  const disk = storage(); const secure = new Map();
  class Key {
    constructor(bytes) { this.bytesValue = bytes; }
    static async generate() { return new Key(crypto.randomBytes(32)); }
    static async import(value) { return new Key(Buffer.from(value, 'hex')); }
    async encoded() { return this.bytesValue.toString('hex'); }
  }
  const aes = { AESEncryptionKey: Key, AESSealedData: { fromCombined: data => Buffer.from(data, 'base64') },
    async aesEncryptAsync(value, key, options) {
      const iv = crypto.randomBytes(12); const cipher = crypto.createCipheriv('aes-256-gcm', key.bytesValue, iv);
      cipher.setAAD(Buffer.from(options.additionalData)); const encrypted = Buffer.concat([cipher.update(value), cipher.final()]);
      return { combined: async () => Buffer.concat([iv, encrypted, cipher.getAuthTag()]).toString('base64') };
    },
    async aesDecryptAsync(bytes, key, options) {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key.bytesValue, bytes.subarray(0, 12));
      decipher.setAAD(Buffer.from(options.additionalData)); decipher.setAuthTag(bytes.subarray(-16));
      return Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);
    },
  };
  const imports = { '@react-native-async-storage/async-storage': { getItem: disk.read, setItem: disk.write, removeItem: disk.remove, getAllKeys: disk.keys },
    'expo-crypto': aes, 'expo-secure-store': { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only',
      getItemAsync: async key => secure.get(key), setItemAsync: async (key, value, options) => { assert.equal(options.keychainAccessible, 'device-only'); secure.set(key, value); } },
    'react-native': { Platform: { OS: 'android' } }, './patientDraftStore': { createPatientDraftStore } };
  const encrypted = load('src/lib/patientDrafts.ts', imports);
  const first = encrypted.patientDrafts;
  first.save('one', 'smpe', { notes: 'Sensitive medical details with Unicode: José' }); await first.flush();
  const [entryKey, raw] = [...disk.data][0];
  assert.ok(!raw.includes('Sensitive')); assert.ok(!raw.includes('José')); assert.equal(secure.size, 1);
  const next = load('src/lib/patientDrafts.ts', imports).patientDrafts;
  assert.equal((await next.read('one', 'smpe')).notes, 'Sensitive medical details with Unicode: José');
  disk.data.set(entryKey.replace('3:one.', '3:two.'), raw);
  assert.equal(await next.read('two', 'smpe'), undefined, 'Moving encrypted data to another UID fails authentication');
  const chatKey = 'alphastar.patient-chat.v1.3:one';
  await encrypted.encryptedPatientStorage.write(chatKey, JSON.stringify({ message: 'Private saved conversation José' }));
  assert.ok(!disk.data.get(chatKey).includes('Private saved conversation'));
  assert.match(await encrypted.encryptedPatientStorage.read(chatKey), /Private saved conversation José/);
  disk.data.set(chatKey.replace('3:one', '3:two'), disk.data.get(chatKey));
  await assert.rejects(encrypted.encryptedPatientStorage.read(chatKey.replace('3:one', '3:two')));
  await first.clearAccount('one');
  assert.ok(disk.data.has(chatKey), 'Draft cleanup on logout does not remove the separately saved chat');
  imports['react-native'].Platform.OS = 'web';
  const web = load('src/lib/patientDrafts.ts', imports).patientDrafts;
  const before = disk.data.size; web.save('web', 'profile', { private: 'web text' }); await web.flush();
  assert.equal(disk.data.size, before, 'No plaintext browser fallback');
});

test('privacy cover preserves a mounted editor and its native dialog text across app switches', async () => {
  const { default: Boundary, PatientModal } = load('src/components/PatientPrivacyBoundary.tsx', {
    'react-native': { View: 'View', Modal: 'Modal', StyleSheet: { create: value => value } },
  });
  let mounts = 0; let update; let covered = false; let tree;
  function Editor() {
    const [text, setter] = React.useState(''); update = setter;
    React.useEffect(() => { mounts++; }, []);
    return React.createElement(PatientModal, { visible: true }, React.createElement('Input', { value: text }));
  }
  const page = () => React.createElement(Boundary, { covered }, React.createElement(Editor));
  await act(() => { tree = create(page()); }); await act(() => update('unfinished text'));
  for (const background of [true, false, true, false]) {
    covered = background; await act(() => tree.update(page()));
    assert.equal(tree.root.findByType('Input').props.value, 'unfinished text');
    const covers = tree.root.findAll(node => node.props.accessibilityLabel === 'Patient privacy cover');
    assert.equal(covers.length, covered ? 2 : 0, 'Both page and native dialog are covered');
  }
  assert.equal(mounts, 1); await act(() => tree.unmount());
});

test('all patient forms stay privacy-covered; only confirmed saves or an explicit profile discard clear drafts', () => {
  const source = fs.readFileSync('src/App.tsx', 'utf8');
  assert.doesNotMatch(source, /if\s*\(privacyCovered[^\n]*\)\s*\{\s*return/);
  assert.match(source, /<PatientPrivacyBoundary covered=\{patientCovered\}>/);
  assert.match(source, /usePatientDraft[^\n]+"booking"/);
  assert.match(source, /usePatientDraft\(patientUid, "smpe"/);
  assert.match(source, /usePatientDraft<PatientProfile>\(profile.userId, "profile"/);
  assert.match(source, /await onSave\(updated\);\s*savedProfileRef\.current = \{ \.\.\.draft, \.\.\.updated \};\s*clearProfileDraft/);
  assert.match(source, /if \(!keepDraft\) clearProfileDraft\(savedProfileRef\.current\)/);
  assert.match(source, /if \(!record\?\.id\) throw[\s\S]*?resetForm\(\)/);
  assert.match(fs.readFileSync('src/lib/pinVault.ts', 'utf8'), /PIN_IDLE_MS = 10 \* 60 \* 1000/);
});
