const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}
function fn(name) {
  const node = find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node, `Missing ${name}`); return node.getText(ast);
}
function evaluate(code, context) {
  return vm.runInNewContext(ts.transpileModule(code, {
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, context);
}
function load(file, imports = {}) {
  const exports = {};
  evaluate(fs.readFileSync(file, 'utf8'), { exports, AbortController, setTimeout, clearTimeout,
    require(name) { if (name === 'react') return React; assert.ok(name in imports, `Unexpected ${name}`); return imports[name]; },
  });
  return exports;
}
const { createPatientDraftStore } = load('src/lib/patientDraftStore.ts');
const address = load('src/lib/philippineAddress.ts', { './phlpostPostalCodes': load('src/lib/phlpostPostalCodes.ts') });
const province = { code: '0405800000', name: 'Rizal' };
const city = { code: '0405808000', name: 'Rodriguez', provinceCode: province.code };
const barangay = { code: '0405808010', name: 'San Jose', cityCode: city.code };
const original = {
  userId: 'patient-one', fullName: 'Sample Patient', email: 'patient@example.test', contactNumber: '09123456789',
  houseNumber: '15', street: 'Mabini Street', village: 'Kasiglahan Village', landmark: 'Original landmark',
  province: province.name, provinceCode: province.code, city: city.name, cityCode: city.code,
  barangay: barangay.name, barangayCode: barangay.code, zipCode: '1860',
};
function diskStorage() {
  const disk = new Map();
  return { disk, read: async key => disk.get(key) || null, write: async (key, value) => { disk.set(key, value); },
    remove: async key => { disk.delete(key); }, keys: async () => [...disk.keys()] };
}
function popupStyles(width = 360, height = 800) {
  const declaration = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
  const properties = declaration.initializer.arguments[0].properties.filter(node => /^(resetSuccess|logoutConfirm|profileDraftConfirm)/.test(node.name?.getText(ast)));
  return evaluate(`({${properties.map(node => node.getText(ast)).join(',')}})`, {
    popup: require('./helpers/popup-theme.cjs').popup,
    sx: value => Math.round(value * width / 908), sy: value => Math.round(value * height / 2048),
    sf: value => Math.round(value * Math.min(width / 908, height / 2048)),
  });
}
const tick = () => new Promise(resolve => setImmediate(resolve));
const flatten = value => Array.isArray(value) ? Object.assign({}, ...value.filter(Boolean)) : value;

async function fixture({ store, disk = diskStorage(), savedProfile = original, inline = false, width = 360, height = 800, cities } = {}) {
  store ||= createPatientDraftStore(disk);
  const { usePatientDraft } = load('src/lib/usePatientDraft.ts', { './patientDrafts': { patientDrafts: store } });
  const subscriptions = [], saves = [], backs = [], keyboard = [];
  const backRequestRef = { current: null };
  const styles = popupStyles(width, height);
  const context = { React, ...address, useState: React.useState, useRef: React.useRef, useEffect: React.useEffect,
    usePatientDraft, patientDrafts: store, styles, setTimeout: () => 0, clearTimeout() {},
    friendlyErrorMessage: error => error.message,
    Keyboard: { dismiss: () => keyboard.push('dismiss') },
    BackHandler: { addEventListener(name, callback) {
      assert.equal(name, 'hardwareBackPress'); const entry = { callback, live: true }; subscriptions.push(entry);
      return { remove: () => { entry.live = false; } };
    } },
    getPhilippineProvinces: async () => [province], getCitiesAndMunicipalities: cities || (async () => [city]),
    getBarangays: async () => [barangay],
    Modal: ({ visible, children, ...props }) => visible ? React.createElement('Popup', props, children) : null,
  };
  for (const name of ['View', 'Text', 'Pressable', 'Field', 'ProfileLocationField', 'PrimaryButton', 'AppIcon', 'ActivityIndicator']) context[name] = name;
  const requirements = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'homeAddressRequirements');
  const Form = evaluate(`const ${requirements.getText(ast)}; ${fn('profileDetailsSnapshot')}; ${fn('ProfileDetailsForm')}; ProfileDetailsForm;`, context);
  let tree, showForm, saveHandler;
  const f = { store, disk, styles, saves, backs, keyboard, backRequestRef,
    get tree() { return tree; }, get savedProfile() { return savedProfile; },
    set saveHandler(callback) { saveHandler = callback; },
    field: label => tree.root.findAllByType('Field').find(node => node.props.label === label),
    popup: () => tree.root.findAllByType('Popup').find(node => node.findAllByType('Text').some(text => text.props.children === 'Save draft before leaving?')),
    button: label => tree.root.findByProps({ accessibilityLabel: label }),
    async edit(label, value) { await act(async () => { f.field(label).props.onChangeText(value); await tick(); }); },
    async back() { await act(() => inline ? f.button('Back from Profile details').props.onPress() : backRequestRef.current()); },
    async androidBack() { await act(() => {
      if (f.popup()) f.popup().props.onRequestClose();
      else subscriptions.filter(entry => entry.live).at(-1).callback();
    }); },
    async choose(label) { await act(async () => { f.button(label).props.onPress(); await tick(); }); },
    async save() { await act(async () => { tree.root.findByType('PrimaryButton').props.onPress(); await tick(); }); },
    async reopen() { await act(async () => { showForm(true); await tick(); }); },
    async close() { await act(() => tree.unmount()); },
  };
  function Parent() {
    const [open, setOpen] = React.useState(true); const [, redraw] = React.useState(0); showForm = setOpen;
    return open ? React.createElement(Form, { email: savedProfile.email, profile: savedProfile, hideInlineHeader: !inline,
      backRequestRef, onBack: () => { backs.push('back'); setOpen(false); },
      async onSave(value) { saves.push(value); if (saveHandler) await saveHandler(value); savedProfile = { ...savedProfile, ...value }; redraw(value => value + 1); },
    }) : React.createElement('ProfileMenu');
  }
  await act(async () => { tree = create(React.createElement(Parent)); await tick(); });
  return f;
}

test('unchanged, whitespace-only and reverted edits go Back directly without a draft popup', async () => {
  for (const inline of [false, true]) {
    const f = await fixture({ inline }); await f.edit('Full name', `  ${original.fullName}  `);
    await f.edit('Landmark (optional)', 'Changed'); await f.edit('Landmark (optional)', original.landmark);
    await f.back(); assert.equal(f.popup(), undefined); assert.deepEqual(f.backs, ['back']); assert.equal(f.saves.length, 0);
    assert.equal(f.backRequestRef.current, null, 'Unmount cleans the fixed-header guard');
    await f.close();
  }
});

test('changed details show the logout-style popup; Android Back keeps editing without losing text', async () => {
  for (const inline of [false, true]) {
    const f = await fixture({ inline }); await f.edit('Full name', 'Draft Patient'); await f.back();
    assert.ok(f.popup()); assert.equal(f.popup().props.animationType, 'fade'); assert.equal(f.popup().props.transparent, true);
    assert.deepEqual(f.backs, []); assert.equal(f.saves.length, 0); assert.equal(f.keyboard.at(-1), 'dismiss');
    assert.match(JSON.stringify(f.popup().toJSON?.() || f.tree.toJSON()), /Save draft before leaving\?/);
    await f.androidBack(); assert.equal(f.popup(), undefined); assert.equal(f.field('Full name').props.value, 'Draft Patient');
    await f.androidBack(); assert.ok(f.popup(), 'Hardware Back also guards unsaved edits');
    await f.close();
  }
});

test('Save draft leaves without submitting incomplete details and restores them after a cold start', async () => {
  const disk = diskStorage(); const f = await fixture({ disk });
  await f.edit('Full name', 'Unfinished Patient'); await f.edit('House no. / floor / unit', '');
  await f.back(); await f.choose('Save profile draft');
  assert.deepEqual(f.backs, ['back']); assert.equal(f.saves.length, 0); assert.equal(f.savedProfile.fullName, original.fullName);
  await f.close();
  const restored = await fixture({ disk, store: createPatientDraftStore(disk) });
  assert.equal(restored.field('Full name').props.value, 'Unfinished Patient'); assert.equal(restored.field('House no. / floor / unit').props.value, '');
  await restored.back(); assert.ok(restored.popup(), 'Restored drafts are still unsaved profile changes'); await restored.close();
  const another = await fixture({ disk, savedProfile: { ...original, userId: 'patient-two' } });
  assert.equal(another.field('Full name').props.value, original.fullName); await another.close();
});

test('Discard changes removes only the profile draft, preserves saved data and unrelated drafts, and does not reappear', async () => {
  const f = await fixture();
  f.store.save(original.userId, 'booking', { notes: 'Keep booking' }); f.store.save(original.userId, 'smpe', { firstName: 'Keep SMPE' });
  f.store.save('patient-two', 'profile', { fullName: 'Other patient draft' });
  await f.edit('Landmark (optional)', 'Discard this'); await f.edit('ZIP code', '1999'); await f.back();
  await f.choose('Discard profile changes'); assert.deepEqual(f.backs, ['back']); assert.equal(f.saves.length, 0);
  assert.equal(f.savedProfile.landmark, original.landmark); assert.equal(f.savedProfile.zipCode, original.zipCode);
  const restarted = createPatientDraftStore(f.disk);
  assert.equal(await restarted.read(original.userId, 'profile'), undefined);
  assert.equal((await restarted.read(original.userId, 'booking')).notes, 'Keep booking');
  assert.equal((await restarted.read(original.userId, 'smpe')).firstName, 'Keep SMPE');
  assert.equal((await restarted.read('patient-two', 'profile')).fullName, 'Other patient draft');
  await f.reopen(); assert.equal(f.field('Landmark (optional)').props.value, original.landmark);
  assert.equal(f.field('ZIP code').props.value, original.zipCode); await f.back(); assert.equal(f.popup(), undefined); await f.close();
});

test('a successful cloud save establishes the discard baseline; failed saves remain unsaved', async () => {
  const f = await fixture(); await f.edit('Landmark (optional)', 'Saved new landmark'); await f.save();
  const savedPopup = f.tree.root.findByType('Popup'); await act(() => savedPopup.props.onRequestClose());
  await f.back(); assert.equal(f.popup(), undefined); await f.reopen();
  await f.edit('Landmark (optional)', 'Unsaved later edit'); await f.back(); await f.choose('Discard profile changes');
  await f.reopen(); assert.equal(f.field('Landmark (optional)').props.value, 'Saved new landmark');
  f.saveHandler = async () => { throw Error('Offline'); }; await f.edit('Landmark (optional)', 'Retry later'); await f.save();
  await f.back(); assert.ok(f.popup()); await f.androidBack(); assert.equal(f.field('Landmark (optional)').props.value, 'Retry later'); await f.close();
});

test('profile details save sends editable data without replacing newer account metadata', async () => {
  const f = await fixture({ savedProfile: {
    ...original, authenticatorNoticeSeen: false, avatarUrl: 'https://example.invalid/older-avatar', patientNumber: 'TEST-ID',
  } });
  await f.edit('Landmark (optional)', 'New landmark');
  await f.save();
  assert.equal(f.saves[0].landmark, 'New landmark');
  for (const key of ['authenticatorNoticeSeen', 'avatarUrl', 'patientNumber']) assert.equal(Object.hasOwn(f.saves[0], key), false);
  await f.close();
});

test('Back cannot interrupt an in-flight profile save; newer edits after it are still guarded', async () => {
  const f = await fixture(); let completeSave;
  f.saveHandler = () => new Promise(resolve => { completeSave = resolve; });
  await f.edit('Landmark (optional)', 'Saving snapshot'); await f.save(); await f.back();
  assert.equal(f.popup(), undefined); assert.deepEqual(f.backs, []);
  await f.edit('Landmark (optional)', 'Newer edit'); await act(async () => { completeSave(); await tick(); });
  await act(() => f.tree.root.findByType('Popup').props.onRequestClose());
  await f.back(); assert.ok(f.popup()); await f.choose('Discard profile changes'); await f.reopen();
  assert.equal(f.field('Landmark (optional)').props.value, 'Saving snapshot'); await f.close();
});

test('draft exit waits for queued storage and rapid opposite button taps cannot reverse the chosen action', async () => {
  const f = await fixture(); await f.edit('Full name', 'Keep draft'); await f.back();
  const discard = f.button('Discard profile changes').props.onPress;
  let finish; const actualFlush = f.store.flush;
  f.store.flush = async () => { await actualFlush(); await new Promise(resolve => { finish = resolve; }); };
  await f.choose('Save profile draft'); assert.deepEqual(f.backs, []); assert.ok(f.popup());
  assert.equal(f.button('Save profile draft').props.disabled, true); assert.equal(f.button('Discard profile changes').props.disabled, true);
  assert.equal(f.button('Save profile draft').props.accessibilityState.busy, true);
  assert.equal(f.button('Discard profile changes').props.accessibilityState.busy, false);
  assert.equal(f.popup().findAllByType('ActivityIndicator').length, 1);
  await act(() => discard()); assert.equal(f.store.peek(original.userId, 'profile').fullName, 'Keep draft');
  await act(async () => { finish(); await tick(); }); assert.deepEqual(f.backs, ['back']);
  await f.close();
});

test('unmount or account invalidation during draft exit cannot navigate a later patient screen', async () => {
  for (const invalidate of [false, true]) {
    const f = await fixture(); await f.edit('Full name', 'Private draft'); await f.back();
    let finish; const actualFlush = f.store.flush;
    f.store.flush = async () => { await actualFlush(); await new Promise(resolve => { finish = resolve; }); };
    await f.choose('Save profile draft');
    if (invalidate) await act(async () => { await f.store.clearAccount(original.userId); }); else await f.close();
    await act(async () => { finish(); await tick(); }); assert.deepEqual(f.backs, []);
    if (invalidate) await f.close();
  }
});

test('late location results cannot re-create a discarded profile draft', async () => {
  let finishCities; const f = await fixture({ cities: () => new Promise(resolve => { finishCities = resolve; }) });
  await f.edit('Full name', 'Discard while loading'); await f.back(); await f.choose('Discard profile changes');
  await act(async () => { finishCities([city]); await tick(); }); await f.store.flush();
  assert.equal(await createPatientDraftStore(f.disk).read(original.userId, 'profile'), undefined); assert.equal(f.saves.length, 0); await f.close();
});

test('draft confirmation uses logout colors/card and fitting clickable buttons at phone and tablet sizes', async () => {
  for (const [width, height] of [[316, 568], [360, 800], [768, 1024]]) {
    const f = await fixture({ width, height }); await f.edit('Full name', 'Edited'); await f.back();
    const popup = f.popup(); const title = popup.findByProps({ children: 'Save draft before leaving?' });
    assert.deepEqual(title.parent.props.style, f.styles.resetSuccessCard);
    assert.deepEqual(title.parent.parent.props.style, f.styles.resetSuccessBackdrop);
    const discard = f.button('Discard profile changes'), save = f.button('Save profile draft');
    assert.equal(discard.props.disabled, false); assert.equal(save.props.disabled, false);
    assert.equal(flatten(discard.props.style({ pressed: false })).backgroundColor, '#ffffff');
    assert.equal(flatten(save.props.style({ pressed: false })).backgroundColor, '#18b6a8');
    for (const button of [discard, save]) {
      const style = flatten(button.props.style({ pressed: false })); assert.equal(style.minHeight, 52); assert.equal(style.height, 'auto');
      assert.equal(flatten(button.props.style({ pressed: true })).opacity, 0.78);
      const text = button.findByType('Text'); assert.equal(text.props.numberOfLines, 2); assert.equal(text.props.adjustsFontSizeToFit, true);
      assert.equal(flatten(text.props.style).fontSize, 14); assert.equal(flatten(text.props.style).lineHeight, 20);
      const space = (width - 2 * f.styles.resetSuccessBackdrop.paddingHorizontal - 2 * f.styles.resetSuccessCard.paddingHorizontal - f.styles.logoutConfirmActions.gap) / 2 - 2 * style.paddingHorizontal;
      assert.ok(space >= 85, 'Labels have room to fit without clipping');
    }
    await f.close();
  }
});

test('main Profile fixed-header Back delegates to the form guard, while its completion closes only details', () => {
  const ref = { current: () => calls.push('guard') }, calls = [];
  const request = evaluate(`${fn('requestProfileDetailsBack')}; requestProfileDetailsBack;`, {
    profileDetailsBackRequestRef: ref, handleProfileDetailsVisibleChange: value => calls.push(value),
  });
  request(); assert.deepEqual(calls, ['guard']); ref.current = null; request(); assert.deepEqual(calls, ['guard', false]);
  const profile = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Profile');
  const form = find(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'ProfileDetailsForm', profile);
  assert.match(form.attributes.getText(ast), /backRequestRef=\{backRequestRef\}/);
  assert.match(form.attributes.getText(ast), /onBack=\{\(\) => onDetailsVisibleChange\(false\)\}/);
  assert.match(source, /import PatientPrivacyBoundary, \{ PatientModal as Modal \}/, 'Draft popups keep patient privacy covering');
});
