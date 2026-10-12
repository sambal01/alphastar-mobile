const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}

function declaration(name) {
  const node = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === name);
  assert.ok(node, `Missing declaration: ${name}`);
  return node;
}

function evaluate(code, context) {
  const compiled = ts.transpileModule(code, {
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return vm.runInNewContext(compiled, context);
}

function authScroll(authMode, height = 800, bottomInset = 0) {
  const styleObject = declaration('styles').initializer.arguments[0];
  const styleNames = new Set(['authContent', 'authContentLogin', 'authContentOtp']);
  const styleProperties = styleObject.properties.filter(node => styleNames.has(node.name?.getText(ast)));
  const opening = find(node => ts.isJsxOpeningElement(node) && node.tagName.getText(ast) === 'ScrollView' &&
    find(child => ts.isPropertyAccessExpression(child) && child.getText(ast) === 'styles.authContent', node));
  assert.ok(opening, 'Missing authentication ScrollView');
  const scaleDeclarations = ['REFERENCE_WIDTH', 'REFERENCE_HEIGHT', 'SCREEN', 'scaleX', 'scaleY', 'sx', 'sy']
    .map(name => `const ${declaration(name).getText(ast)};`).join('\n');
  const element = evaluate(`${scaleDeclarations}\nconst styles = {${styleProperties.map(node => node.getText(ast)).join(',')}};
    (${opening.getText(ast).slice(0, -1)}/>);`, {
    React, ScrollView: 'ScrollView', authMode, resetStep: 'email',
    Dimensions: { get: () => ({ width: 360, height }) },
    authKeyboard: {
      bottomInset,
      scrollRef: { current: null },
      onFocus() {}, onBlur() {}, keepFocusedVisible() {}, onScroll() {},
    },
  });
  return { props: element.props, style: Object.assign({}, ...element.props.contentContainerStyle.filter(Boolean)) };
}

test('login keeps its original top offset across phone sizes without moving other auth forms', () => {
  for (const height of [640, 800, 960]) {
    assert.equal(authScroll('login', height).style.paddingTop, Math.round(423 * height / 2048));
    for (const mode of ['signup', 'reset', 'googleProfile']) {
      assert.equal(authScroll(mode, height).style.paddingTop, Math.round(152 * height / 2048));
    }
    assert.equal(authScroll('otp', height).style.paddingTop, Math.round(340 * height / 2048));
  }
});

test('create account keeps its layout and adds enough padding for a keyboard overlay', () => {
  const normal = authScroll('signup').style;
  const covered = authScroll('signup', 800, 320).style;
  assert.equal(covered.paddingBottom, normal.paddingBottom + 320);
  assert.equal(covered.paddingTop, normal.paddingTop);
  assert.equal(authScroll('signup', 800, 0).style.paddingBottom, normal.paddingBottom);
});

test('Google patient-details cancellation matches the create-account footer and returns to login', () => {
  const cancelButton = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Pressable' &&
    node.openingElement.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(ast) === 'onPress' &&
      prop.initializer?.expression?.getText(ast) === 'cancelGoogleProfileCompletion'));
  const signupButton = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Pressable' &&
    node.getText(ast).includes('Already have an account?'));
  assert.ok(cancelButton, 'Missing Google patient-details cancellation link');
  assert.ok(signupButton, 'Missing create-account footer');
  const styles = new Proxy({}, { get: (_, name) => name });
  const signup = evaluate(`(${signupButton.getText(ast)});`, { React, Pressable: 'Pressable', Text: 'Text', styles });
  function textContent(node) {
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(textContent).join('');
    return node ? textContent(node.props.children) : '';
  }
  let cancelled = 0;
  const cancelGoogleProfileCompletion = () => { cancelled += 1; };
  for (const loading of [false, true]) {
    const button = evaluate(`(${cancelButton.getText(ast)});`, {
      React, Pressable: 'Pressable', Text: 'Text', styles, loading, cancelGoogleProfileCompletion,
    });
    assert.equal(textContent(button), 'Do you want to cancel? Go back to login');
    assert.equal(button.props.accessibilityRole, 'button');
    assert.equal(button.props.disabled, loading);
    assert.equal(button.props.onPress, cancelGoogleProfileCompletion);
    assert.deepEqual(Array.from(button.props.children.props.style), Array.from(signup.props.children.props.style));
    assert.equal(button.props.children.props.children[2].props.style, 'authSwitchStrong');
    if (!loading) button.props.onPress();
  }
  assert.equal(cancelled, 1);
  const handler = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'cancelGoogleProfileCompletion');
  const state = {};
  const cancel = evaluate(`${handler.getText(ast)}; cancelGoogleProfileCompletion;`, {
    setPendingGoogleSession: value => { state.pendingSession = value; },
    setGoogleProfileForm: value => { state.form = value; },
    setGoogleProfileErrors: value => { state.errors = value; },
    setAuthError: value => { state.error = value; },
    setAuthMode: value => { state.mode = value; },
  });
  cancel();
  assert.equal(state.mode, 'login');
  assert.equal(state.pendingSession, null);
  assert.equal(state.error, '');
  assert.deepEqual(Object.keys(state.errors), []);
  assert.deepEqual(Object.values(state.form), ['', '', '']);
});

test('auth fills its safe-area viewport and permits keyboard overflow without edge bounce', () => {
  for (const mode of ['login', 'signup', 'reset', 'googleProfile', 'otp']) {
    const { props, style } = authScroll(mode);
    assert.equal(style.flexGrow, 1);
    assert.equal(style.minHeight, undefined, 'A full-window minimum creates overflow inside the safe area');
    assert.ok(!style.justifyContent || style.justifyContent === 'flex-start', 'Keep the form anchored when the keyboard resizes the viewport');
    assert.equal(props.bounces, false);
    assert.equal(props.overScrollMode, 'never');
    assert.notEqual(props.scrollEnabled, false, 'Small screens and the keyboard must still allow scrolling');
    assert.equal(props.keyboardShouldPersistTaps, 'handled');
  }
});

test('root supplies native safe-area metrics on its first render', () => {
  const initialWindowMetrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, right: 0, bottom: 24, left: 0 } };
  const SafeAreaProvider = () => null;
  let Root;
  evaluate(fs.readFileSync(path.join(__dirname, '../index.ts'), 'utf8'), {
    exports: {},
    require(name) {
      if (name === 'expo') return { registerRootComponent: component => { Root = component; } };
      if (name === 'react') return React;
      if (name === 'react-native-safe-area-context') return { SafeAreaProvider, initialWindowMetrics };
      if (name === './src/App') return { default: () => null };
      throw new Error(`Unexpected root dependency: ${name}`);
    },
  });
  const root = Root();
  assert.equal(root.type, SafeAreaProvider);
  assert.equal(root.props.initialMetrics, initialWindowMetrics);
});

test('patient-facing email and account errors never ask patients to edit server secrets', () => {
  const node = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'friendlyErrorMessage');
  const friendlyErrorMessage = evaluate(`${node.getText(ast)}; friendlyErrorMessage;`, { __DEV__: false });
  for (const message of ['Gmail SMTP is not configured', 'Unable to send email from Gmail',
    'EMAIL_DELIVERY_UNAVAILABLE', 'Email verification is temporarily unavailable', 'Firebase Admin credentials']) {
    const displayed = friendlyErrorMessage(message);
    assert.doesNotMatch(displayed, /backend\/\.env|SMTP|API key|Admin credentials/i);
    assert.match(displayed, /contact the clinic/);
  }
  const denied = friendlyErrorMessage('This Google account is registered for clinic staff, not a patient account.');
  assert.match(denied, /use a patient account/i);
  assert.match(denied, /correct its account role/);
});
