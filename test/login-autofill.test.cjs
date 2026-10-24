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
const guards = [];
const fields = [];
let authField;
let appStateEffect;
let appStateHandler;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'patientCovered') guards.push(node);
  if (ts.isFunctionDeclaration(node) && node.name?.text === 'AuthField') authField = node;
  if (ts.isFunctionDeclaration(node) && node.name?.text === 'handlePatientAppStateChange') appStateHandler = node;
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'AuthField' &&
      node.attributes.properties.some(prop => prop.name?.text === 'autoComplete')) fields.push(node);
  if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect' &&
      node.arguments[0]?.getText(ast).includes('AppState.addEventListener("change"') &&
      node.arguments[0]?.getText(ast).includes('handlePatientAppStateChange')) appStateEffect = node.arguments[0];
  ts.forEachChild(node, visit);
}
visit(ast);
assert.equal(guards.length, 1);
assert.ok(appStateEffect);
assert.ok(appStateHandler);
const compile = code => ts.transpileModule(code, {
  compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const coverGuard = guards[0];
const shouldCover = input => vm.runInNewContext(coverGuard.initializer.getText(ast), {
  privacyCovered: true, Platform: { OS: 'android' }, session: null, pinGate: null,
  pinRecoveryOpen: false, googlePickerOpen: false, googleAuthLoading: false, ...input,
});

test('public login remains mounted during saved-password picker background and inactive transitions', async () => {
  let handler;
  let removed = false;
  const appStateRef = { current: 'active' };
  let cover = false;
  let remoteActivityAttempts = 0;
  const effect = vm.runInNewContext(compile(`${appStateHandler.getText(ast)}; (${appStateEffect.getText(ast)})`), {
    AppState: { addEventListener: (event, callback) => { assert.equal(event, 'change'); handler = callback; return { remove: () => { removed = true; } }; } },
    appStateRef, Platform: { OS: 'android' }, googlePickerOpenRef: { current: false },
    lastPatientActivityRef: { current: 0 }, persistPatientActivity: () => {},
    persistPatientNavigation: () => {},
    recordRemotePatientActivity: () => { remoteActivityAttempts++; },
    lockPatientIfIdle: () => {}, setGooglePickerSuppressed: () => {},
    patientDrafts: { flush: async () => {} },
    setPrivacyCovered: value => { cover = value; }, setResumeVersion: () => {},
  });
  const cleanup = effect();
  for (const state of ['background', 'inactive', 'active', 'background', 'active']) {
    handler(state);
    assert.equal(shouldCover({ privacyCovered: cover }), false);
    assert.equal(appStateRef.current, state);
  }
  cleanup(); assert.equal(removed, true);
  assert.equal(remoteActivityAttempts, 2, 'Foreground activity checks do not remount the public login');
});

test('signed-in patient, PIN and recovery screens retain background privacy even during a picker', () => {
  for (const privateState of [{ session: { uid: 'patient' } }, { pinGate: { kind: 'unlock' } }, { pinRecoveryOpen: true }]) {
    assert.ok(shouldCover(privateState));
    assert.ok(shouldCover({ ...privateState, googlePickerOpen: true, googleAuthLoading: true }));
    assert.equal(shouldCover({ ...privateState, privacyCovered: false }), false);
    assert.equal(shouldCover({ ...privateState, Platform: { OS: 'web' } }), false);
  }
  const boundary = fs.readFileSync('src/components/PatientPrivacyBoundary.tsx', 'utf8');
  assert.doesNotMatch(boundary, /<Image|profileLogoImage|introLogo/);
  assert.match(boundary, /Patient privacy cover/);
  assert.match(source, /<PatientPrivacyBoundary covered=\{patientCovered\}>/);
});

test('real login fields retain autofill hints, native views, and both filled values across background/resume', async () => {
  const loginFields = fields.filter(node => node.attributes.properties.some(prop => prop.name?.text === 'variant' && prop.initializer?.text === 'login'));
  assert.equal(loginFields.length, 2);
  let mounts = 0;
  let unmounts = 0;
  function Input(props) {
    React.useEffect(() => { mounts++; return () => { unmounts++; }; }, []);
    return React.createElement('NativeInput', props);
  }
  const context = {
    React, Fragment: React.Fragment, View: 'View', TextInput: Input, Text: 'Text',
    Pressable: 'Button', AppIcon: 'Icon', useState: React.useState, useEffect: React.useEffect,
    useRef: React.useRef, Platform: { OS: 'android' }, sf: value => value,
    colors: {}, styles: new Proxy({}, { get: () => ({}) }),
  };
  const Field = vm.runInNewContext(compile(`${authField.getText(ast)}; AuthField;`), context);
  const renderFields = vm.runInNewContext(compile(`(function renderFields(loginForm, setLoginForm) {
    return <>${loginFields.map(node => node.getText(ast)).join('\n')}</>;
  })`), { React, AuthField: Field });
  let updateCover;
  function Harness() {
    const [covered, setCovered] = React.useState(false);
    const [loginForm, setLoginForm] = React.useState({ email: '', password: '' });
    updateCover = setCovered;
    if (shouldCover({ privacyCovered: covered })) return React.createElement('PrivacyCover');
    return renderFields(loginForm, setLoginForm);
  }
  let tree;
  try {
    await act(() => { tree = create(React.createElement(Harness)); });
    const [email, password] = tree.root.findAllByType('NativeInput');
    assert.equal(email.props.autoComplete, 'username');
    assert.equal(password.props.autoComplete, 'current-password');
    assert.equal(email.props.importantForAutofill, 'yes');
    assert.equal(password.props.importantForAutofill, 'yes');
    assert.equal(password.props.nativeID, 'alphastar-password');
    assert.equal(password.props.secureTextEntry, true);
    await act(() => updateCover(true));
    assert.equal(tree.root.findAllByType('NativeInput')[0], email);
    assert.equal(tree.root.findAllByType('NativeInput')[1], password);
    await act(() => {
      email.props.onChangeText('saved@example.test');
      password.props.onChangeText('Test-only-saved-password');
    });
    await act(() => updateCover(false));
    assert.equal(email.props.value, 'saved@example.test');
    assert.equal(password.props.value, 'Test-only-saved-password');
    assert.equal(mounts, 2); assert.equal(unmounts, 0);
    assert.equal(tree.root.findAllByType('PrivacyCover').length, 0);
  } finally { if (tree) await act(() => tree.unmount()); }
});
