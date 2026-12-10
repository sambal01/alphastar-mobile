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
function all(predicate, node = ast, result = []) {
  if (predicate(node)) result.push(node);
  ts.forEachChild(node, child => { all(predicate, child, result); });
  return result;
}
const compile = code => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
}).outputText;
const dialog = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'PatientLogoutConfirmation');
assert.ok(dialog, 'Profile and PIN must share the actual logout popup');
function styles(width, height) {
  const declaration = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
  const properties = declaration.initializer.arguments[0].properties.filter(node => /^(resetSuccess|logoutConfirm)/.test(node.name?.getText(ast)));
  return vm.runInNewContext(`({${properties.map(node => node.getText(ast)).join(',')}})`, {
    popup: require('./helpers/popup-theme.cjs').popup,
    sx: value => Math.round(value * width / 908), sy: value => Math.round(value * height / 2048),
    sf: value => Math.round(value * Math.min(width / 908, height / 2048)),
  });
}
async function fixture(width = 360, height = 800) {
  const calls = [], s = styles(width, height);
  const Dialog = vm.runInNewContext(compile(`${dialog.getText(ast)}; PatientLogoutConfirmation;`), {
    React, styles: s, View: 'View', Text: 'Text', Pressable: 'Button',
    Modal: ({ visible, children, ...props }) => visible ? React.createElement('Popup', props, children) : null,
  });
  let tree;
  const props = { visible: false, onCancel: () => calls.push('cancel'), onConfirm: () => calls.push('confirm') };
  await act(() => { tree = create(React.createElement(Dialog, props)); });
  return { tree, calls, styles: s,
    async show() { await act(() => tree.update(React.createElement(Dialog, { ...props, visible: true }))); },
    async tap(label) { await act(() => tree.root.findByProps({ accessibilityLabel: label }).props.onPress()); },
    async close() { await act(() => tree.unmount()); },
  };
}

test('PIN login and Profile both mount the same privacy-covered logout confirmation and use the same request action', () => {
  const nodes = all(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'PatientLogoutConfirmation');
  assert.equal(nodes.length, 2);
  for (const node of nodes) {
    assert.match(node.attributes.getText(ast), /visible=\{logoutConfirmVisible\}/);
    assert.match(node.attributes.getText(ast), /onCancel=\{cancelPatientLogout\}/);
    assert.match(node.attributes.getText(ast), /onConfirm=\{confirmPatientLogout\}/);
  }
  const pinBranch = find(node => ts.isIfStatement(node) && node.expression.getText(ast) === 'pinGate');
  assert.ok(pinBranch); assert.match(pinBranch.getText(ast), /<PatientPrivacyBoundary covered=\{patientCovered\}>/);
  assert.match(pinBranch.getText(ast), /<PatientLogoutConfirmation/);
  const pin = find(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'PatientPinScreen', pinBranch);
  const onExit = pin.attributes.properties.find(node => node.name?.getText(ast) === 'onExit').initializer.expression;
  let requested = 0, loggedOut = 0;
  for (const kind of ['unlock', 'emailSignup', 'googleSignup', 'pinRecovery']) {
    const callback = vm.runInNewContext(compile(`(${onExit.getText(ast)});`), {
      pinGate: { kind }, requestPatientLogout: () => requested++, logoutPatient: () => loggedOut++,
    });
    callback();
  }
  assert.equal(requested, 1, 'Only the PIN login logout action requests confirmation');
  assert.equal(loggedOut, 3, 'Creation and recovery cancellation keep their existing behavior');
  const profile = find(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'Profile');
  assert.match(profile.attributes.getText(ast), /onLogout=\{requestPatientLogout\}/);
  assert.match(source, /import PatientPrivacyBoundary, \{ PatientModal as Modal \}/);
  const logout = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'logoutPatient');
  assert.match(logout.getText(ast), /setLogoutConfirmVisible\(false\)/, 'Completed logout cannot leave a popup open for the next account');
});

test('the shared popup shows the requested logout message, clear actions and fitting card at phone and tablet sizes', async () => {
  for (const [width, height] of [[320, 568], [360, 800], [768, 1024]]) {
    const f = await fixture(width, height);
    assert.equal(f.tree.toJSON(), null); assert.deepEqual(f.calls, []);
    await f.show();
    const text = JSON.stringify(f.tree.toJSON());
    assert.match(text, /Log out\?/);
    const message = f.tree.root.findByProps({ children: 'Are you sure you want to log out of your Alphastar account?' });
    assert.equal(message.props.style, f.styles.resetSuccessText);
    assert.equal(message.props.style.textAlign, 'center');
    assert.equal(message.props.style.fontSize, 14);
    const popup = f.tree.root.findByType('Popup');
    assert.equal(popup.props.animationType, 'fade'); assert.equal(popup.props.transparent, true);
    const no = f.tree.root.findByProps({ accessibilityLabel: 'No, stay logged in' });
    const yes = f.tree.root.findByProps({ accessibilityLabel: 'Yes, log out' });
    assert.equal(no.props.accessibilityRole, 'button'); assert.equal(yes.props.accessibilityRole, 'button');
    assert.equal(no.props.style({ pressed: false })[0], f.styles.logoutConfirmNoButton);
    assert.equal(yes.props.style({ pressed: false })[0], f.styles.logoutConfirmYesButton);
    assert.equal(no.props.style({ pressed: false })[0].backgroundColor, '#ffffff');
    assert.equal(yes.props.style({ pressed: false })[0].backgroundColor, '#18b6a8');
    for (const button of [no, yes]) assert.equal(button.props.style({ pressed: true })[1].opacity, 0.78);
    assert.ok(f.styles.resetSuccessCard.width <= width - 2 * f.styles.resetSuccessBackdrop.paddingHorizontal);
    await f.tap('No, stay logged in'); assert.deepEqual(f.calls, ['cancel']);
    await f.tap('Yes, log out'); assert.deepEqual(f.calls, ['cancel', 'confirm']);
    await f.close();
  }
});

test('Android Back closes the logout popup as No, never as Yes', async () => {
  const f = await fixture(); await f.show();
  await act(() => f.tree.root.findByType('Popup').props.onRequestClose());
  assert.deepEqual(f.calls, ['cancel']);
  await f.close();
});
