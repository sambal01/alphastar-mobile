const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { applyPasswordMask } = require('../plugins/with-android-password-mask');

const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const field = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'AuthField');
const compiled = ts.transpileModule(field.getText(ast) + '\nAuthField;', {
  compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
}).outputText;

function runtime(value = '', overrides = {}) {
  let hidden;
  let props = { icon: '', secureTextEntry: true, variant: 'login', value, onChangeText: next => { props.value = next; }, ...overrides };
  const effects = [];
  const focusedRef = { current: false };
  const AuthField = vm.runInNewContext(compiled, {
    React, Fragment: React.Fragment, View: 'View', TextInput: 'TextInput', Text: 'Text', Pressable: 'Pressable', AppIcon: 'AppIcon',
    Platform: { OS: 'android' },
    sf: value => value, colors: {}, styles: new Proxy({}, { get: (_, name) => name }),
    useState: initial => {
      if (hidden === undefined) hidden = initial;
      return [hidden, update => { hidden = typeof update === 'function' ? update(hidden) : update; }];
    },
    useEffect: effect => effects.push(effect),
    useRef: () => focusedRef,
  });
  function find(element, type) {
    if (!element || typeof element !== 'object') return;
    if (element.type === type) return element;
    for (const child of React.Children.toArray(element.props?.children)) {
      const found = find(child, type);
      if (found) return found;
    }
  }
  return {
    render() {
      const tree = AuthField(props);
      while (effects.length) effects.shift()();
      return { input: find(tree, 'TextInput').props, eye: find(tree, 'Pressable')?.props };
    },
  };
}

test('password cursor stays visible and native editing retains the actual typed value', () => {
  const r = runtime();
  let field = r.render();
  assert.equal(field.input.caretHidden, false);
  assert.equal(field.input.nativeID, 'alphastar-password');
  assert.equal(field.input.secureTextEntry, true);
  assert.equal(field.input.autoCorrect, false);
  field.input.onChangeText('Example-secret1!');
  field = r.render();
  assert.equal(field.input.value, 'Example-secret1!');
  assert.equal(field.input.secureTextEntry, true);
  field.eye.onPress();
  field = r.render();
  assert.equal(field.input.secureTextEntry, false);
  assert.equal(field.input.nativeID, 'alphastar-password-visible');
  assert.equal(field.input.keyboardType, 'visible-password');
  assert.equal(field.input.value, 'Example-secret1!');
  field.eye.onPress();
  field = r.render().input;
  assert.equal(field.secureTextEntry, true);
  assert.equal(field.nativeID, 'alphastar-password');
});

test('clearing a revealed password hides the next entry and keeps the cursor', () => {
  const r = runtime('Example-secret1!');
  r.render().eye.onPress();
  let field = r.render();
  assert.equal(field.input.secureTextEntry, false);
  field.input.onChangeText('');
  field = r.render();
  assert.equal(field.input.secureTextEntry, true);
  assert.equal(field.input.value, '');
  assert.equal(field.input.caretHidden, false);
  field.eye.onPress();
  assert.equal(r.render().input.secureTextEntry, true);
});

test('email and password use the same mint cursor, selection, and handles', () => {
  const password = runtime().render().input;
  const email = runtime('', { secureTextEntry: false, keyboardType: 'email-address' }).render().input;
  for (const prop of ['cursorColor', 'selectionColor', 'selectionHandleColor']) {
    assert.equal(email[prop], '#0f8f82');
    assert.equal(email[prop], password[prop]);
  }
  assert.equal(email.secureTextEntry, undefined);
  assert.equal(password.secureTextEntry, true);
});

test('Android password plugin survives regeneration without duplicate install calls or declarations', () => {
  const activity = 'package example\nclass MainActivity {\n override fun onCreate(savedInstanceState: Bundle?) {\n super.onCreate(null)\n }\n}\n';
  const once = applyPasswordMask(activity);
  assert.equal(applyPasswordMask(once), once);
  assert.equal((once.match(/AlphastarPasswordMask\.install\(window\.decorView\)/g) || []).length, 1);
  assert.equal((once.match(/private object AlphastarPasswordMask/g) || []).length, 1);
  assert.throws(() => applyPasswordMask('class Unsupported {}'), /Cannot install/);
});

test('the installed native mask never reveals the last character and is shared by Login and Change password', () => {
  const mask = fs.readFileSync(path.join(__dirname, '../plugins/android/AlphastarPasswordMask.kt'), 'utf8').trim();
  const activity = 'package example\nclass MainActivity {\n override fun onCreate(savedInstanceState: Bundle?) {\n super.onCreate(null)\n }\n}\n';
  assert.ok(applyPasswordMask(activity).includes(mask), 'Prebuild installs the immediate mask from the source plugin');
  // Native outputs are gitignored; also check the real activity when present.
  const nativeActivity = path.join(__dirname, '../android/app/src/main/java/com/alphastar/mobile/MainActivity.kt');
  if (fs.existsSync(nativeActivity)) assert.ok(fs.readFileSync(nativeActivity, 'utf8').includes(mask), 'The APK native mask matches the source plugin');
  assert.match(mask, /override fun onTextChanged\(s: CharSequence, start: Int, before: Int, count: Int\) = Unit/);
  assert.match(mask, /override fun get\(index: Int\): Char[\s\S]*?return '\\u2022'/);
  assert.match(mask, /override fun toString\(\): String = "\\u2022"\.repeat\(length\)/);
  assert.match(mask, /OnPreDrawListener/);
  assert.match(mask, /nativeId == "alphastar-password" &&/);
  assert.match(mask, /nativeId == "alphastar-password-visible"/);
  const security = fs.readFileSync(path.join(__dirname, '../src/components/SecuritySettings.tsx'), 'utf8');
  assert.match(security, /nativeID=\{visiblePasswords\.includes\(field\) \? "alphastar-password-visible" : "alphastar-password"\}/);
  assert.doesNotMatch(security, /lastCharacter|revealWhileFocused|setTimeout/);
});
