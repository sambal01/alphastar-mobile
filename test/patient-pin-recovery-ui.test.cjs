const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const code = ts.transpileModule(fs.readFileSync('src/components/PatientPinRecoveryScreen.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
const calls = [];
const appStateListeners = new Set();
let clock = Date.now();
let pendingSend;
class ClockDate extends Date { static now() { return clock; } }
vm.runInNewContext(code, { module: mod, exports: mod.exports, Date: ClockDate, Math, Error, setTimeout, clearTimeout,
  setInterval, clearInterval, require(name) {
    if (name.startsWith('react/') || name === 'react') return require(name);
    if (name === 'react-native') return {
      ActivityIndicator: 'Spinner', Image: 'Image', Keyboard: { dismiss() {} }, Pressable: 'Button', ScrollView: 'Scroll',
      AppState: { addEventListener(event, callback) { assert.equal(event, 'change'); appStateListeners.add(callback); return { remove() { appStateListeners.delete(callback); } }; } },
      StyleSheet: { create: styles => styles }, Text: 'Text', TextInput: 'Input', View: 'View',
      useWindowDimensions: () => ({ width: 360, height: 800 }),
    };
    if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeArea' };
    if (name === 'expo-status-bar') return { StatusBar: () => null };
    if (name.endsWith('.png')) return { uri: 'alphastarlogo.png' };
    if (name === './AppIcon') return { __esModule: true, default: props => React.createElement('Icon', props) };
    if (name === './PinRecoveryProgress') return { __esModule: true, default: ({ activeStep }) => React.createElement('Progress', { activeStep }) };
    if (name === '../lib/api') return {
      requestPatientPinRecoveryCode: async (email, provider, uid) => { calls.push(['send', email, provider, uid]); if (pendingSend) await pendingSend; return {
        challengeToken: 'challenge-1', maskedEmail: 'p***@example.test', expiresAt: new Date(clock + 300000).toISOString(), resendAfterSeconds: 60,
      }; },
      verifyPatientPinRecoveryCode: async input => { calls.push(['verify', input]); return {
        email: input.email, idToken: 'id-token', refreshToken: 'refresh-token', uid: 'patient-id',
      }; },
    };
    throw new Error(name);
  },
});
const Screen = mod.exports.default;

// Execute the real App.tsx recovery return branch, not a mock privacy wrapper.
const appSource = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', appSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let recoveryBranch;
let privacyBranch;
function visit(node) {
  if (ts.isIfStatement(node) && node.expression.getText(ast) === 'pinRecoveryOpen') recoveryBranch = node;
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'patientCovered') privacyBranch = node;
  ts.forEachChild(node, visit);
}
visit(ast);
assert.ok(recoveryBranch && privacyBranch);
assert.ok(recoveryBranch.pos < privacyBranch.pos, 'Recovery keeps its own mounted privacy cover');
assert.doesNotMatch(appSource, /if\s*\(privacyCovered[^\n]*\)\s*\{\s*return/, 'No screen-replacing privacy guard');
const renderRecovery = vm.runInNewContext(ts.transpileModule(`
  (function(privacyCovered, pinRecoveryEmail, pinGate, pinRecoveryProvider, completePatientPinRecoveryVerification, setPinRecoveryOpen) {
    const session = null;
    ${recoveryBranch.thenStatement.getText(ast)}
  })`, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText,
  { React, View: 'View', StyleSheet: { absoluteFill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } },
    Platform: { OS: 'android' }, PatientPinRecoveryScreen: Screen });

async function fixture(props = {}) {
  calls.length = 0;
  clock = Date.now();
  const verified = [];
  let tree;
  let setCovered;
  function RecoveryView() {
    const [covered, updateCover] = React.useState(false);
    setCovered = updateCover;
    return renderRecovery(covered, props.initialEmail || 'Patient@Example.test',
      { session: { uid: props.patientUid } }, props.authProviderId || 'password',
      session => verified.push(session), () => {});
  }
  await act(() => { tree = create(React.createElement(RecoveryView)); });
  const text = () => JSON.stringify(tree.toJSON());
  const button = label => tree.root.findAllByType('Button').find(node =>
    node.findAllByType('Text').some(child => child.props.children === label));
  return { tree, verified, text,
    async press(label) { await act(async () => { await button(label).props.onPress(); }); },
    async typeCode(value) { await act(() => tree.root.findByType('Input').props.onChangeText(value)); },
    async appState(state) { await act(() => {
      setCovered(state !== 'active');
      for (const listener of appStateListeners) listener(state);
    }); },
    async close() { await act(() => tree.unmount()); },
  };
}

test('forgot PIN starts with an editable patient email and omits the old login-help link', async () => {
  const f = await fixture();
  assert.match(f.text(), /Forgot PIN/);
  assert.match(f.text(), /Patient account email/);
  assert.match(f.text(), /patient@example.test/);
  assert.doesNotMatch(f.text(), /I Need Help Logging In/);
  await f.press('Proceed');
  assert.deepEqual(calls[0], ['send', 'patient@example.test', 'password', undefined]);
  assert.match(f.text(), /Verify Your Email/);
  assert.match(f.text(), /p\*\*\*@example.test/);
  assert.equal(f.tree.root.findByType('Progress').props.activeStep, 1);
  const flatten = value => Object.assign({}, ...[value].flat(Infinity).filter(Boolean));
  const body = f.tree.root.findAllByType('View').map(node => flatten(node.props.style))
    .find(style => style.width === '100%' && style.maxWidth === 420);
  assert.equal(body.justifyContent, 'flex-start', 'OTP progress stays anchored instead of centering a changing content stack');
  const content = flatten(f.tree.root.findByType('Scroll').props.contentContainerStyle);
  const back = f.tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === 'Back').props.style;
  assert.equal(content.paddingTop + back.height + back.marginBottom, 68, 'OTP and recovery PIN stages share their top position');
  await f.close();
});

test('verified email OTP advances to new PIN setup with one-use session', async () => {
  const f = await fixture();
  await f.press('Proceed');
  await f.typeCode('123456');
  await f.press('Verify OTP');
  assert.equal(calls[1][0], 'verify');
  assert.equal(calls[1][1].code, '123456');
  assert.equal(f.verified.length, 1);
  assert.equal(f.verified[0].uid, 'patient-id');
  await f.close();
});

test('Google recovery visibly identifies its profile and sends its provider and UID', async () => {
  const f = await fixture({ authProviderId: 'google.com', patientUid: 'google-patient' });
  assert.match(f.text(), /Google/);
  await f.press('Proceed');
  assert.deepEqual(calls[0], ['send', 'patient@example.test', 'google.com', 'google-patient']);
  await f.typeCode('123456');
  await f.press('Verify OTP');
  assert.equal(calls[1][1].authProviderId, 'google.com');
  assert.equal(calls[1][1].patientUid, 'google-patient');
  await f.close();
});

test('Gmail round trips keep the OTP screen, typed digits and original challenge while covered', async () => {
  const f = await fixture({ authProviderId: 'google.com', patientUid: 'google-patient' });
  try {
    await f.press('Proceed');
    await f.typeCode('12');
    const input = f.tree.root.findByType('Input');
    for (const state of ['inactive', 'background', 'active', 'background', 'active']) {
      await f.appState(state);
      assert.match(f.text(), /Verify Your Email/);
      assert.equal(f.tree.root.findByType('Input'), input);
      assert.equal(input.props.value, '12');
      const covers = f.tree.root.findAll(node => node.type === 'View' && node.props.accessibilityLabel === 'Patient privacy cover');
      assert.equal(covers.length, state === 'active' ? 0 : 1);
      if (covers.length) {
        assert.equal(covers[0].findAllByType('Image').length, 0);
        const hidden = f.tree.root.findAll(node => node.type === 'View' && node.props.importantForAccessibility === 'no-hide-descendants');
        assert.equal(hidden.length, 1);
        assert.equal(hidden[0].props.pointerEvents, 'none');
        assert.equal(hidden[0].props.accessibilityElementsHidden, true);
      }
    }
    assert.equal(calls.filter(call => call[0] === 'send').length, 1);
    await f.typeCode('123456');
    await f.press('Verify OTP');
    assert.equal(calls[1][1].challengeToken, 'challenge-1');
    assert.equal(calls[1][1].patientUid, 'google-patient');
    assert.equal(f.verified.length, 1);
  } finally { await f.close(); }
  assert.equal(appStateListeners.size, 0);
});

test('return from Gmail recalculates remaining lifetime and refuses an expired OTP without sending verification', async () => {
  const f = await fixture();
  try {
    await f.press('Proceed');
    await f.appState('background');
    clock += 45000;
    await f.appState('active');
    assert.match(f.text(), /Code expires in 04:15/);
    assert.match(f.text(), /Resend code in 00:15/);
    await f.appState('background');
    clock += 300000;
    await f.appState('active');
    assert.match(f.text(), /Code expired/);
    await f.typeCode('123456');
    await f.press('Verify OTP');
    assert.match(f.text(), /This code has expired/);
    assert.equal(calls.filter(call => call[0] === 'verify').length, 0);
  } finally { await f.close(); }
});

test('a send finishing while Gmail is open advances the same mounted recovery screen', async () => {
  let release;
  pendingSend = new Promise(resolve => { release = resolve; });
  const f = await fixture();
  try {
    await f.press('Proceed');
    await f.appState('background');
    await act(async () => { release(); });
    await f.appState('active');
    assert.match(f.text(), /Verify Your Email/);
    assert.equal(calls.filter(call => call[0] === 'send').length, 1);
  } finally { pendingSend = null; await f.close(); }
});

test('OTP boxes are directly tappable through a full-size native numeric input', async () => {
  const f = await fixture();
  try {
    await f.press('Proceed');
    const input = f.tree.root.findByType('Input');
    assert.equal(input.props.keyboardType, 'number-pad');
    assert.equal(input.props.showSoftInputOnFocus, true);
    assert.equal(input.props.editable, true);
    const style = input.props.style;
    assert.equal(style.position, 'absolute');
    for (const edge of ['top', 'bottom', 'left', 'right']) assert.equal(style[edge], 0);
    assert.equal(style.width, undefined);
    assert.equal(style.height, undefined);
    assert.equal(style.opacity, undefined);
    assert.equal(style.color, 'transparent');
    assert.equal(input.parent.props.style.width, '100%');
    assert.equal(input.parent.findAllByType('View').filter(node => node.props.pointerEvents === 'none').length, 6);
    await f.typeCode('a012345z');
    assert.equal(f.tree.root.findByType('Input').props.value, '012345');
  } finally { await f.close(); }
});
