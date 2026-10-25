const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let viewport = { width: 360, height: 800 };
const code = ts.transpileModule(fs.readFileSync('src/components/PatientPinScreen.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
vm.runInNewContext(code, { module: mod, exports: mod.exports, Error, setTimeout, clearTimeout, require(name) {
  if(name==='../theme/popup')return require('./helpers/popup-theme.cjs');
  if (name.startsWith('react/') || name === 'react') return require(name);
  if (name === 'react-native') return {
    ActivityIndicator: 'Spinner', Image: 'Image', Pressable: 'Button', ScrollView: 'Scroll', Text: 'Text', TextInput: 'Input', View: 'View',
    Keyboard: { dismiss() {} },
    Modal: ({ visible, children }) => visible ? children : null,
    StyleSheet: { create: x => x }, useWindowDimensions: () => viewport,
    BackHandler: { addEventListener: () => ({ remove() {} }) },
  };
  if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeArea' };
  if (name === 'expo-status-bar') return { StatusBar: () => null };
  if (name === './PatientPrivacyBoundary') return { PatientModal: ({ visible, children }) => visible ? children : null };
  if (name === './PinRecoveryProgress') return { __esModule: true, default: ({ activeStep }) => React.createElement('Progress', { activeStep }) };
  if (name.endsWith('.png')) return 'test-logo';
  throw new Error(name);
} });
const Screen = mod.exports.default;
async function fixture(props = {}, dimensions = { width: 360, height: 800 }) {
  viewport = dimensions;
  const calls = [];
  let tree;
  await act(() => { tree = create(React.createElement(Screen, { mode: 'create', email: 'patient@example.test',
    onSubmit: async pin => { calls.push(pin); }, onExit() {}, ...props })); });
  return { tree, calls,
    text: () => JSON.stringify(tree.toJSON()),
    input: () => tree.root.findByType('Input'),
    async tap(key) { await act(async () => { await tree.root.findAllByType('Button').find(n => n.props.accessibilityLabel === key).props.onPress(); }); },
    async enter(digits) { for (const digit of digits) await this.tap(digit); },
    async enterNative(digits) { await act(async () => { this.input().props.onChangeText(digits); }); },
    async close() { await act(() => tree.unmount()); },
  };
}
test('create → confirm rejects mismatch, accepts exactly matching six digits and masks them', async () => {
  const f = await fixture();
  assert.match(f.text(), /Create your PIN/);
  await f.enter('012345');
  assert.match(f.text(), /Confirm your PIN/); assert.equal(f.calls.length, 0);
  await f.enter('012346');
  assert.match(f.text(), /PINs do not match/); assert.equal(f.calls.length, 0);
  await f.enter('012345');
  assert.deepEqual(f.calls, ['012345']);
  assert.ok(!f.text().includes('012345'));
  await f.close();
});
test('delete and choose-a-different-PIN reset the entered value', async () => {
  const f = await fixture();
  await f.enter('12'); await f.tap('Delete last PIN digit'); await f.enter('23456');
  assert.match(f.text(), /Confirm your PIN/);
  await act(() => f.tree.root.findAllByType('Button').find(n => n.findAllByType('Text').some(t => t.props.children === 'Choose a different PIN')).props.onPress());
  assert.match(f.text(), /Create your PIN/);
  await f.enter('999999'); await f.enter('999999');
  assert.deepEqual(f.calls, ['999999']);
  await f.close();
});
test('unlock sends no request before digit six, clears invalid input, and retains recovery actions', async () => {
  let attempts = 0;
  const f = await fixture({ mode: 'unlock', onSubmit: async () => { attempts++; throw new Error('Incorrect PIN. Please try again.'); } });
  assert.match(f.text(), /Login to Alphastar/); assert.match(f.text(), /patient@example.test/);
  assert.match(f.text(), /Forgot PIN/); assert.match(f.text(), /Log out/);
  assert.equal(f.tree.root.findAllByType('Button').filter(n => /^[0-9]$/.test(n.props.accessibilityLabel || '')).length, 0);
  assert.equal(f.input().props.secureTextEntry, true);
  assert.equal(f.input().props.keyboardType, 'number-pad');
  assert.equal(f.input().props.autoComplete, 'off');
  assert.equal(f.input().props.importantForAutofill, 'no');
  assert.equal(f.input().props.textContentType, 'none');
  assert.equal(f.input().props.maxLength, 6);
  await f.enterNative('12345'); assert.equal(attempts, 0);
  await f.enterNative('123456'); assert.equal(attempts, 1);
  assert.match(f.text(), /Incorrect PIN/); assert.match(f.text(), /0 of 6/);
  assert.equal(f.input().props.value, '');
  await f.close();
});
test('success is an explicit OK popup after parent confirms storage', async () => {
  const f = await fixture({ successMessage: 'Your account was created successfully.', onSuccess() {} });
  assert.match(f.text(), /Congratulations/); assert.match(f.text(), /OK/);
  assert.match(f.text(), /AlphaStar logo/); assert.doesNotMatch(f.text(), /✓/);
  await f.enter('123456'); assert.equal(f.calls.length, 0);
  await f.close();
});

test('recovery success uses the branded popup and Continue calls the parent PIN-login action', async () => {
  let continued = 0;
  const f = await fixture({ recoveryFlow: true, successMessage: 'Your PIN was successfully changed.',
    onSuccess() { continued++; } });
  try {
    assert.match(f.text(), /Congratulations/); assert.match(f.text(), /AlphaStar logo/);
    assert.match(f.text(), /Your PIN was successfully changed/);
    const button = f.tree.root.findAllByType('Button').find(n =>
      n.findAllByType('Text').some(t => t.props.children === 'Continue'));
    assert.ok(button);
    await act(() => button.props.onPress());
    assert.equal(continued, 1);
    assert.equal(f.calls.length, 0);
  } finally { await f.close(); }
});

test('email PIN recovery keypad uses the matching create and confirm progress stages', async () => {
  const f = await fixture({ recoveryFlow: true });
  assert.equal(f.tree.root.findByType('Progress').props.activeStep, 2);
  await f.enter('123456');
  assert.equal(f.tree.root.findByType('Progress').props.activeStep, 3);
  assert.match(f.text(), /Confirm your PIN/);
  await f.close();
});

test('recovery create and confirm keep the same top-aligned tracker on short and regular phones', async () => {
  const flatten = value => Object.assign({}, ...[value].flat(Infinity).filter(Boolean));
  for (const dimensions of [{ width: 320, height: 640 }, { width: 390, height: 844 }]) {
    const f = await fixture({ recoveryFlow: true }, dimensions);
    try {
      const assertLayout = activeStep => {
        assert.equal(f.tree.root.findByType('Progress').props.activeStep, activeStep);
        const content = flatten(f.tree.root.findByType('Scroll').props.contentContainerStyle);
        assert.equal(content.justifyContent, 'flex-start');
        assert.equal(content.paddingTop, 68, 'Matches OTP content and Back row');
        assert.equal(content.paddingBottom, 24);
        assert.equal(content.paddingVertical, undefined, 'Explicit edges prevent compact padding from overriding recovery on web');
        const body = f.tree.root.findAllByType('View').map(node => flatten(node.props.style))
          .find(style => style.width === '100%' && style.maxWidth === 420);
        assert.equal(body.justifyContent, 'flex-start');
        assert.equal(body.paddingBottom, 28);
        assert.equal(body.position, undefined, 'Recovery remains scrollable, not fixed');
      };
      assertLayout(2);
      await f.enter('123456');
      assertLayout(3);
    } finally { await f.close(); }
  }
});

test('PIN boxes expose a full-size native input without a keyboard-dismiss touch handler', async () => {
  const f = await fixture({ mode: 'unlock' });
  try {
    const input = f.input();
    const style = input.props.style;
    assert.equal(input.props.showSoftInputOnFocus, true);
    assert.equal(input.props.editable, true);
    assert.equal(style.position, 'absolute');
    for (const edge of ['top', 'bottom', 'left', 'right']) assert.equal(style[edge], 0);
    assert.equal(style.width, undefined);
    assert.equal(style.height, undefined);
    assert.equal(style.opacity, undefined);
    assert.equal(style.color, 'transparent');
    assert.equal(input.parent.props.style[0].minHeight, 48);
    assert.equal(f.tree.root.findByType('Scroll').props.onTouchStart, undefined);
    assert.equal(f.tree.root.findByType('Scroll').props.keyboardShouldPersistTaps, 'handled');
    assert.equal(input.parent.findAllByType('View').filter(node => node.props.pointerEvents === 'none').length, 6);
  } finally { await f.close(); }
});

test('PIN login uses a larger transparent logo and tidy, slightly raised spacing on compact and regular phones', async () => {
  for (const dimensions of [{ width: 320, height: 568 }, { width: 360, height: 800 },
    { width: 390, height: 844 }, { width: 360, height: 500 }]) {
    const email = 'a-long-patient-account-name@example.test';
    const f = await fixture({ mode: 'unlock', email }, dimensions);
    try {
      const flatten = styles => Object.assign({}, ...styles.filter(Boolean));
      const logo = f.tree.root.findByType('Image');
      const logoStyle = flatten(logo.props.style);
      assert.equal(logo.props.resizeMode, 'contain');
      assert.equal(logoStyle.width, dimensions.height < 700 ? 84 : 104);
      assert.equal(logoStyle.height, logoStyle.width);
      assert.ok(logoStyle.width <= dimensions.width - 48);
      assert.equal(logoStyle.backgroundColor, 'transparent');
      assert.ok(logoStyle.marginBottom >= 12);
      const bodyStyle = flatten(logo.parent.props.style);
      assert.equal(bodyStyle.paddingBottom, 16);
      assert.equal(bodyStyle.width, '100%');
      assert.equal(bodyStyle.position, undefined, 'No fixed coordinates that clip under the keyboard');
      const title = f.tree.root.findAllByType('Text').find(node => node.props.accessibilityRole === 'header');
      assert.equal(title.props.children, 'Login to Alphastar');
      assert.equal(title.props.numberOfLines, 1);
      assert.equal(title.props.adjustsFontSizeToFit, true);
      const identity = f.tree.root.findAllByType('Text').find(node => node.props.children === email);
      assert.equal(identity.props.numberOfLines, 1);
      assert.equal(identity.props.ellipsizeMode, 'middle');
      assert.equal(flatten(identity.props.style).marginTop, 8);
      assert.equal(f.tree.root.findByType('Scroll').props.scrollEnabled, undefined);
      assert.equal(f.input().props.editable, true);
      assert.match(f.text(), /Forgot PIN/);
      assert.match(f.text(), /Log out/);
    } finally { await f.close(); }
  }
});

test('PIN screens no longer show provider account labels, while unlock keeps the account email', async () => {
  assert.doesNotMatch(fs.readFileSync('src/App.tsx', 'utf8'), /accountLabel=|Email\/password patient account|Google patient account/);
  assert.doesNotMatch(fs.readFileSync('src/components/PatientPinScreen.tsx', 'utf8'), /accountLabel/);
  const f = await fixture({ mode: 'unlock' });
  try {
    assert.doesNotMatch(f.text(), /Email\/password patient account|Google patient account/);
    assert.match(f.text(), /patient@example.test/);
  } finally { await f.close(); }
});

test('email and Google PIN creation have no return-to-login footer before, during or after saving', async () => {
  for (const busyMessage of ['Creating your account and saving your PIN…', 'Finishing sign-in and saving your PIN…']) {
    let finish;
    const saving = new Promise(resolve => { finish = resolve; });
    const f = await fixture({ busyMessage, onSubmit: () => saving });
    const assertNoFooter = () => assert.doesNotMatch(f.text(), /Taking too long|Cancel and return to login|Back to login|Want to return|Need to change account|Log out/i);
    try {
      assertNoFooter();
      await f.enter('123456');
      assert.match(f.text(), /Confirm your PIN/);
      assertNoFooter();
      await f.enter('123456');
      assertNoFooter();
      assert.ok(f.text().includes(busyMessage));
      assert.equal(f.tree.root.findAllByType('Spinner').length, 1);
      assert.ok(f.tree.root.findAllByType('Button').filter(node => /^[0-9]$/.test(node.props.accessibilityLabel || '')).every(node => node.props.disabled));
      await act(async () => { finish(); await saving; });
      assertNoFooter();
    } finally { finish(); await f.close(); }
  }
});

test('PIN login retains normal Log out even while checking, without the taking-too-long message or cancel-login link', async () => {
  let finish;
  let exits = 0;
  const checking = new Promise(resolve => { finish = resolve; });
  const f = await fixture({ mode: 'unlock', busyMessage: 'Checking your PIN…',
    onSubmit: () => checking, onExit: () => { exits++; } });
  try {
    await f.enterNative('123456');
    assert.match(f.text(), /Checking your PIN/);
    assert.match(f.text(), /Log out/);
    assert.doesNotMatch(f.text(), /Taking too long|Cancel and return to login|Back to login/i);
    const logout = f.tree.root.findAllByType('Button').find(node => node.findAllByType('Text').some(text => text.props.children === 'Log out'));
    assert.ok(logout);
    await act(() => logout.props.onPress());
    assert.equal(exits, 1);
    await act(async () => { finish(); await checking; });
  } finally { finish(); await f.close(); }
});
