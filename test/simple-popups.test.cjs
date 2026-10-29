const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { popup } = require('./helpers/popup-theme.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function all(node, predicate, result = []) {
  if (predicate(node)) result.push(node);
  ts.forEachChild(node, child => { all(child, predicate, result); });
  return result;
}
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
test('success popups retain their actions but omit repeated paragraphs and decorative success text', () => {
  const modals = all(ast, node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Modal');
  for (const state of ['resetSuccessMessage', 'signupSuccessMessage', 'googleProfileCompletedSession', 'appointmentSuccessVisible', 'medicalRecordSuccessVisible', 'savedMessage']) {
    const modal = modals.find(node => node.openingElement.attributes.getText(ast).includes(state));
    assert.ok(modal, state);
    assert.doesNotMatch(modal.getText(ast), /styles\.resetSuccessText|Congrats|successfully|sent for staff review/);
    assert.match(modal.getText(ast), /onPress=/, 'The success action must remain explicit');
  }
  assert.match(source, /Save draft before leaving\?/);
  assert.doesNotMatch(source, /Please fill in this field\.|Complete the requirements below|Are you sure you want to log out/);
});

function loadCancel() {
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/components/CancelAppointmentDialog.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mocks = {
    react: React,
    'react-native': { View: 'View', Text: 'Text', Pressable: 'Button', ScrollView: 'Scroll', TextInput: 'Input', KeyboardAvoidingView: 'KeyboardView', Platform: { OS: 'android' }, StyleSheet: { create: value => value } },
    './PatientPrivacyBoundary': { PatientModal: 'Modal' },
    '../theme/popup': { popup }, '../theme/layout': { colors: { text: '#123', muted: '#678', danger: '#b00' } },
    '../theme/typography': { typography: {} },
    '../lib/useKeyboardFormScroll': { useKeyboardFormScroll: () => ({ scrollRef: { current: null } }) },
  };
  vm.runInNewContext(code, { module: mod, exports: mod.exports, Error, require: name => mocks[name] });
  return mod.exports.default;
}
async function cancellation(onConfirm) {
  let closed = 0, tree;
  await act(() => { tree = create(React.createElement(loadCancel(), { onClose: () => closed++, onConfirm })); });
  return {
    tree, get closed() { return closed; },
    action: () => tree.root.findByProps({ accessibilityLabel: 'Cancel appointment' }),
    async choose(text) { await act(() => tree.root.findAllByType('Button').find(node => node.findAllByType('Text').some(child => child.props.children === text)).props.onPress()); },
    async close() { await act(() => tree.unmount()); },
  };
}
test('simple cancellation keeps required reasons and prevents duplicate sends or dismissal while saving', async () => {
  const requests = []; let finish;
  const f = await cancellation(reason => { requests.push(reason); return new Promise(resolve => { finish = resolve; }); });
  assert.equal(f.action().props.disabled, true);
  await f.choose('Other'); assert.equal(f.action().props.disabled, true);
  await act(() => f.tree.root.findByType('Input').props.onChangeText('Synthetic reason'));
  assert.equal(f.action().props.disabled, false);
  let request;
  await act(() => { const send = f.action().props.onPress; request = send(); void send(); });
  assert.deepEqual(requests, ['Other: Synthetic reason']); assert.equal(f.action().props.disabled, true);
  await act(() => f.tree.root.findByType('Modal').props.onRequestClose()); assert.equal(f.closed, 0);
  await act(async () => { finish(); await request; }); assert.equal(f.closed, 1);
  await f.close();
});
test('simplifying cancellation never hides a failed save or cancels on Back', async () => {
  const f = await cancellation(async () => { throw Error('Synthetic connection error'); });
  await f.choose('Schedule conflict'); await act(async () => { await f.action().props.onPress(); });
  const error = f.tree.root.findByProps({ accessibilityRole: 'alert' });
  assert.equal(error.props.children, 'Synthetic connection error'); assert.equal(f.closed, 0);
  assert.equal(f.action().props.disabled, false);
  await act(() => f.tree.root.findByType('Modal').props.onRequestClose()); assert.equal(f.closed, 1);
  await f.close();
});
