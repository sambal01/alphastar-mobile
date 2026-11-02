const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript'), React = require('react');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, imports = {}, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText, { module, exports: module.exports, ...globals, require: name => {
    if (name === 'react') return React;
    if (!(name in imports)) throw Error('Unexpected dependency: ' + name);
    return imports[name];
  } }); return module.exports;
}
const assistant = load('src/lib/clinicAssistant.ts');
const { normalizeChatConversation } = load('src/lib/chatConversation.ts', { './clinicAssistant': assistant });
const factory = load('src/lib/patientChatHistoryStore.ts');
const storeFor = disk => factory.createPatientChatHistoryStore(disk, normalizeChatConversation);
const plain = value => JSON.parse(JSON.stringify(value));
const state = (label = 'Patient question', count = 2) => ({ assistantLanguage: 'tagalog', languagePinned: true,
  bookingDraft: { contactNumber: '', email: '', fullName: '', preferredDate: '', serviceName: '', timeSlot: '' },
  bookingStep: 'idle', composerText: 'Unfinished question', latestAppointment: '', lastQueueSummary: null,
  lastStatusTopic: 'appointment', messages: Array.from({ length: count }, (_, i) => ({ id: 'message-' + i,
    role: i % 2 ? 'assistant' : 'patient', text: label + ' ' + i, createdAt: i + 1 })),
  pendingHandoffSummary: '', welcomeTopicsReady: true,
  supportDraft: { topic: 'app', comments: 'The app does not open.', reviewed: true }, supportFormOpen: true,
});
const storage = () => { const data = new Map(); return { data, read: async key => data.get(key) ?? null,
  write: async (key, value) => { data.set(key, value); }, remove: async key => { data.delete(key); } }; };

test('chat keeps every message across cold starts, with language, drafts and no automatic expiry', async () => {
  const disk = storage(), first = storeFor(disk), original = state('Saved conversation', 550);
  await first.save('patient.one', original);
  const saved = await storeFor(disk).read('patient.one');
  assert.equal(saved.messages.length, 550); assert.equal(saved.messages.at(-1).text, 'Saved conversation 549');
  assert.equal(saved.assistantLanguage, 'tagalog'); assert.equal(saved.composerText, 'Unfinished question');
  assert.equal(saved.supportFormOpen, true); assert.equal(saved.supportDraft.topic, 'app');
  assert.equal(saved.supportDraft.reviewed, false, 'The privacy checkbox must be rechecked after restore');
  assert.equal((await storeFor(disk).read('patient.one')).messages.length, 550);
  assert.equal(await storeFor(disk).read('other'), undefined);
});

test('clear affects only the exact patient and blocks stale saves and pending reads', async () => {
  const disk = storage(), store = storeFor(disk);
  await store.save('patient', state('one')); await store.save('patient.one', state('two'));
  const oldEpoch = store.epoch('patient');
  const saving = store.save('patient', state('old queued save'), oldEpoch), clearing = store.clear('patient');
  await Promise.all([saving, clearing]); await store.save('patient', state('late callback'), oldEpoch);
  assert.equal(await storeFor(disk).read('patient'), undefined);
  assert.equal((await storeFor(disk).read('patient.one')).messages[0].text, 'two 0');
  let resolve; const reader = storeFor({ ...disk, read: () => new Promise(done => { resolve = done; }) });
  const reading = reader.read('patient.one'); await new Promise(done => setImmediate(done));
  const removal = reader.clear('patient.one'); resolve(JSON.stringify({ version: 1, uid: 'patient.one', value: state() }));
  assert.equal(await reading, undefined); await removal;
});

test('failed storage remains a failed save and retries retain the entire conversation', async () => {
  const disk = storage(); let fail = true;
  const store = storeFor({ ...disk, write: async (...args) => { if (fail) throw Error('disk full'); await disk.write(...args); } });
  const original = state('Unsaved question'); await assert.rejects(store.save('one', original), /disk full/);
  assert.equal(store.failed('one'), true); assert.equal(disk.data.size, 0);
  assert.equal((await store.read('one')).messages[0].text, 'Unsaved question 0');
  fail = false; await store.save('one', original); assert.equal(store.failed('one'), false);
  assert.equal((await storeFor(disk).read('one')).messages[0].text, 'Unsaved question 0');
});

test('damaged or wrong-owner storage cannot silently start a fresh chat or overwrite the saved data', async () => {
  for (const raw of ['bad JSON', JSON.stringify({ version: 1, uid: 'another', value: state() }), JSON.stringify({ version: 1, uid: 'one', value: {} }),
    JSON.stringify({ version: 1, uid: 'one', value: { ...state(), messages: [] } }),
    JSON.stringify({ version: 1, uid: 'one', value: { ...state(), messages: [{ invalid: true }] } })]) {
    const disk = storage(); let writes = 0;
    const store = storeFor({ ...disk, read: async () => raw, write: async () => { writes++; } });
    await assert.rejects(store.read('one')); assert.equal(writes, 0);
  }
});

test('saved history strips security values and legacy handoff transcripts without truncating normal comments', () => {
  const original = state(); original.messages[0].text = 'my PIN is 123456'; original.composerText = 'password: SyntheticSecret';
  original.messages[1].localizedCopy = { english: 'otp: 456789', tagalog: 'Normal na gabay.' };
  original.messages.push({ ...original.messages[0] }); original.pendingHandoffSummary = 'Never share this transcript.';
  original.feedback = { 'message-1': 'helpful', missing: 'unhelpful' };
  const saved = normalizeChatConversation(original);
  assert.equal(saved.messages.length, 2); assert.equal(saved.messages[0].text, '[Security value removed]');
  assert.equal(saved.composerText, '[Security value removed]'); assert.equal(saved.messages[1].localizedCopy.english, '[Security value removed]');
  assert.equal(saved.pendingHandoffSummary, ''); assert.deepEqual(plain(saved.feedback), { 'message-1': 'helpful' });
});

test('old saved menus no longer expose Clear Chat and no visible chat control can erase history', () => {
  const original = state();
  original.messages[1].actions = [{ id: 'clear-chat-history', kind: 'quick', label: 'Clear Chat' }, { id: 'about', kind: 'quick', label: 'About Alphastar' }];
  const saved = normalizeChatConversation(original);
  assert.equal(saved.messages.length, original.messages.length);
  assert.deepEqual(plain(saved.messages[1].actions), [{ id: 'about', kind: 'quick', label: 'About Alphastar' }]);
  const source = fs.readFileSync('src/App.tsx', 'utf8');
  assert.doesNotMatch(source, /Clear Chat|Clear this chat\?|onClearHistory|history\.clear\(/);
  assert.match(source, /onPress=\{history\.retry\}/);
});

async function hookFixture({ disk = storage(), initial, deferred = false } = {}) {
  const timers = new Map(), listeners = new Set(); let serial = 0, result, tree;
  const module = load('src/lib/usePatientChatHistory.ts', {
    './patientDrafts': { encryptedPatientStorage: disk }, './chatConversation': { normalizeChatConversation },
    './patientChatHistoryStore': factory, 'react-native': { Platform: { OS: 'android' }, AppState: {
      addEventListener(_, fn) { listeners.add(fn); return { remove() { listeners.delete(fn); } }; },
    } },
  }, { setTimeout(fn) { const id = ++serial; timers.set(id, fn); return id; }, clearTimeout(id) { timers.delete(id); } });
  function Client({ uid = 'one', initial: seed }) { result = module.usePatientChatHistory(uid, seed); return React.createElement('View', { ready: result.ready }); }
  await act(async () => { tree = create(React.createElement(Client, { initial })); if (!deferred) await Promise.resolve(); });
  return { disk, timers, listeners, store: module.patientChatHistory, current: () => result,
    async update(uid, seed) { await act(async () => { tree.update(React.createElement(Client, { uid, initial: seed })); }); },
    async settle() { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); },
    async save(value) { await act(() => result.save(value)); },
    async background() { await act(async () => { listeners.forEach(fn => fn('background')); await module.patientChatHistory.flush('one'); }); },
    async close() { await act(async () => { tree.unmount(); await module.patientChatHistory.flush('one'); }); },
  };
}

test('closing or backgrounding before debounce saves the latest conversation and clears timers/listeners', async () => {
  for (const background of [false, true]) {
    const original = state('Saved conversation'), f = await hookFixture({ initial: original }); assert.equal(f.current().ready, true);
    await f.save({ ...original, composerText: 'Last typed comment' }); assert.equal(f.disk.data.size, 0);
    if (background) await f.background(); else await f.close();
    assert.equal((await storeFor(f.disk).read('one')).composerText, 'Last typed comment');
    if (background) await f.close(); assert.equal(f.timers.size, 0); assert.equal(f.listeners.size, 0);
  }
});

test('new patient messages and pending bot replies persist without waiting for a debounce or close', async () => {
  const f = await hookFixture();
  await f.save(state('New conversation')); await f.settle();
  assert.equal(f.timers.size, 0);
  assert.equal((await storeFor(f.disk).read('one')).messages.length, 2);
  const next = state('New conversation', 4);
  await f.save(next); await f.settle();
  const restored = await storeFor(f.disk).read('one');
  assert.equal(restored.messages.length, 4);
  assert.equal(restored.messages.at(-1).text, 'New conversation 3');
  await f.close();
});

test('retry restores a temporarily locked saved chat without removing or replacing its record', async () => {
  const disk = storage(); await storeFor(disk).save('one', state('Retained conversation', 550));
  const before = [...disk.data]; let locked = true;
  const f = await hookFixture({ disk: { ...disk, read: async key => { if (locked) throw Error('Storage locked'); return disk.read(key); } } });
  assert.equal(f.current().ready, false); assert.deepEqual([...disk.data], before);
  locked = false;
  await act(() => f.current().retry()); await f.settle();
  assert.equal(f.current().ready, true); assert.equal(f.current().error, '');
  assert.equal(f.current().value.messages.length, 550);
  await f.close();
});

test('hook restores only the signed-in patient, and old callbacks cannot save or clear another session', async () => {
  const disk = storage(); await storeFor(disk).save('two', state('Patient two'));
  const f = await hookFixture({ disk, initial: state('Patient one') });
  const oldSave = f.current().save, oldClear = f.current().clear;
  await f.update('two'); assert.equal(f.current().value.messages[0].text, 'Patient two 0');
  await act(async () => { oldSave(state('Stale patient one')); await oldClear(); });
  assert.equal(f.current().value.messages[0].text, 'Patient two 0');
  assert.equal((await storeFor(disk).read('two')).messages[0].text, 'Patient two 0'); await f.close();
});

test('chat cannot overwrite history before hydration; a failed load offers retry instead of an empty transcript', async () => {
  let release; const disk = storage(), saved = JSON.stringify({ version: 1, uid: 'one', value: state('Cold start') });
  const f = await hookFixture({ deferred: true, disk: { ...disk, read: () => new Promise(done => { release = done; }) } });
  assert.equal(f.current().ready, false); assert.equal(disk.data.size, 0);
  await act(async () => { release(saved); }); assert.equal(f.current().value.messages[0].text, 'Cold start 0'); await f.close();
  const broken = await hookFixture({ disk: { ...storage(), read: async () => { throw Error('locked storage'); } } });
  assert.equal(broken.current().ready, false); assert.match(broken.current().error, /could not be opened/); await broken.close();
});

test('clearing saved chat invalidates old callbacks and allows a fresh welcome to persist', async () => {
  const f = await hookFixture({ initial: state('Old conversation') }), oldSave = f.current().save;
  await f.save(state('Old pending conversation'));
  await act(async () => { await f.current().clear(); });
  assert.equal(f.current().revision, 1); assert.equal(f.current().value, undefined);
  await act(() => oldSave(state('Old unmounted conversation')));
  await f.save(state('New chat')); await f.close();
  assert.equal((await storeFor(f.disk).read('one')).messages[0].text, 'New chat 0');
});
