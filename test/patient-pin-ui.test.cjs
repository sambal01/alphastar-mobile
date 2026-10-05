const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const code = ts.transpileModule(fs.readFileSync('src/components/PatientPinScreen.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
vm.runInNewContext(code, { module: mod, exports: mod.exports, Error, setTimeout, clearTimeout, require(name) {
  if (name.startsWith('react/') || name === 'react') return require(name);
  if (name === 'react-native') return {
    ActivityIndicator: 'Spinner', Image: 'Image', Pressable: 'Button', ScrollView: 'Scroll', Text: 'Text', TextInput: 'Input', View: 'View',
    Keyboard: { dismiss() {} },
    Modal: ({ visible, children }) => visible ? children : null,
    StyleSheet: { create: x => x }, useWindowDimensions: () => ({ width: 360, height: 800 }),
    BackHandler: { addEventListener: () => ({ remove() {} }) },
  };
  if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeArea' };
  if (name === 'expo-status-bar') return { StatusBar: () => null };
  if (name.endsWith('.png')) return 'test-logo';
  throw new Error(name);
} });
const Screen = mod.exports.default;
async function fixture(props = {}) {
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
