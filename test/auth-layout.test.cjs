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

test('signup requires legal agreement before sending an OTP', async () => {
  const handler = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'openSignupOtp');
  const errors = [];
  let requests = 0;
  const context = {
    authNoticesAccepted: false,
    signupForm: { email: 'patient@example.test', fullName: 'Test Patient', phone: '09123456789' },
    setAuthError: error => errors.push(error),
    setSignupFullNameTouched() {}, setSignupEmailTouched() {}, setSignupPhoneTouched() {},
    signupFullNameError() {}, signupEmailError() {}, registrationPhoneError() {},
    setLoading() {},
    requestPatientSignupCode() { requests += 1; throw new Error('Test stops at OTP request'); },
    patientSignupLoginMessage: () => '', friendlyErrorMessage: error => error.message,
  };
  const openSignupOtp = evaluate(`${handler.getText(ast)}; openSignupOtp;`, context);
  await openSignupOtp();
  assert.equal(requests, 0);
  assert.match(errors.at(-1), /Terms and Conditions.*Privacy Policy/);

  context.authNoticesAccepted = true;
  await openSignupOtp();
  assert.equal(requests, 1);
});

test('the agreement has one sentence with inline links independent of the checkbox', () => {
  const agreement = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'AuthNoticeAgreement');
  const privacyPolicyNotice = { title: 'Privacy Policy' };
  const termsAndConditionsNotice = { title: 'Terms and Conditions' };
  const changes = [];
  let notice = null;
  const render = evaluate(`${agreement.getText(ast)}; AuthNoticeAgreement;`, {
    React, View: 'View', Text: 'Text', Pressable: 'Pressable', Modal: 'Modal',
    SafeAreaView: 'SafeAreaView', ScrollView: 'ScrollView', AppIcon: 'AppIcon',
    PatientLegalNoticeContent: 'PatientLegalNoticeContent',
    styles: new Proxy({}, { get: (_, name) => name }),
    Keyboard: { dismiss() {} }, privacyPolicyNotice, termsAndConditionsNotice,
    useState: () => [notice, value => { notice = value; }],
  });
  const props = { accepted: false, disabled: false, onChange: value => changes.push(value) };
  const [row] = render(props).props.children;
  const [checkbox, sentence] = row.props.children;
  const words = sentence.props.children;
  const links = words.filter(React.isValidElement);
  assert.equal(words.map(word => React.isValidElement(word) ? word.props.children : word).join(''),
    'I agree to the Terms and Conditions and acknowledge the Privacy Policy.');
  assert.equal(sentence.type, 'Text');
  assert.equal(checkbox.props.accessibilityRole, 'checkbox');
  assert.equal(checkbox.props.accessibilityState.checked, false);
  assert.equal(links.length, 2);
  for (const [index, link] of links.entries()) {
    assert.equal(link.type, 'Text');
    assert.equal(link.props.accessibilityRole, 'link');
    assert.equal(link.props.style, 'authNoticeLinkText');
    link.props.onPress();
    assert.equal(notice, [termsAndConditionsNotice, privacyPolicyNotice][index]);
    assert.deepEqual(changes, []);
    render(props).props.children[1].props.onRequestClose();
    assert.equal(notice, null);
  }
  checkbox.props.onPress();
  assert.deepEqual(changes, [true]);
  assert.equal(render({ ...props, accepted: true }).props.children[0].props.children[0].props.accessibilityState.checked, true);
  const [disabledCheckbox, disabledSentence] = render({ ...props, disabled: true }).props.children[0].props.children;
  assert.equal(disabledCheckbox.props.disabled, true);
  assert.ok(disabledSentence.props.children.filter(React.isValidElement).every(link => link.props.onPress === undefined));
});

test('create-account and reset-password checklists update the match row as either password changes', () => {
  const exports = {};
  evaluate(fs.readFileSync(path.join(__dirname, '../src/lib/passwordRules.ts'), 'utf8'), { exports });
  const styles = new Proxy({}, { get: (_, name) => name });

  for (const [checksName, formName] of [['signupPasswordChecks', 'signupForm'], ['resetPasswordChecks', 'resetForm']]) {
    const signup = formName === 'signupForm';
    const list = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'View' &&
      (signup ? node.openingElement.getText(ast).includes('styles.signupPasswordRuleList') :
        node.children.some(child => ts.isJsxExpression(child) && child.expression?.getText(ast).startsWith(checksName + '.map('))));
    assert.ok(list, checksName);
    for (const [password, confirmPassword, met] of [
      ['', '', false],
      ['Example1!', '', false],
      ['Example1!', 'example1!', false],
      ['Example1! ', 'Example1!', false],
      ['Example1!', 'Example1!', true],
      ['Changed1!', 'Example1!', false],
    ]) {
      const rows = evaluate(`const ${declaration(checksName).getText(ast)}; (${list.getText(ast)}).props.children;`, {
        React, View: 'View', Text: 'Text', AppIcon: 'AppIcon', styles, sf: value => value,
        passwordChecks: exports.passwordChecks,
        [formName]: { password, confirmPassword },
        useMemo(makeChecks, deps) {
          assert.deepEqual(Array.from(deps), [password, confirmPassword]);
          return makeChecks();
        },
      });
      const columns = signup ? Array.from(rows, column => column.props.children) : [rows];
      if (signup) {
        assert.deepEqual(columns.map(column => Array.from(column, row => row.props.children[1].props.children)), [
          ['8 characters minimum', 'At least one number', 'Upper & lowercase letters'],
          ['At least one special character', 'Passwords match'],
        ]);
      }
      const checkRow = columns.at(-1).at(-1);
      assert.equal(checkRow.props.accessibilityLabel, met ? 'Passwords match, met' : 'Passwords match, not met');
      assert.equal(checkRow.props.children[0].props.children?.props?.name === 'check', met);
      assert.equal(checkRow.props.children[1].props.children, 'Passwords match');
    }
  }
});

function authScroll(authMode, height = 800, bottomInset = 0, keyboardVisible = false) {
  const styleObject = declaration('styles').initializer.arguments[0];
  const styleNames = new Set(['authContent', 'authContentLogin', 'authContentSignup', 'authContentOtp']);
  const styleProperties = styleObject.properties.filter(node => styleNames.has(node.name?.getText(ast)));
  const opening = find(node => ts.isJsxOpeningElement(node) && node.tagName.getText(ast) === 'ScrollView' &&
    find(child => ts.isPropertyAccessExpression(child) && child.getText(ast) === 'styles.authContent', node));
  assert.ok(opening, 'Missing authentication ScrollView');
  const scaleDeclarations = ['REFERENCE_WIDTH', 'REFERENCE_HEIGHT', 'SCREEN', 'scaleX', 'scaleY', 'sx', 'sy']
    .map(name => `const ${declaration(name).getText(ast)};`).join('\n');
  const element = evaluate(`${scaleDeclarations}\nconst styles = {${styleProperties.map(node => node.getText(ast)).join(',')}};
    (${opening.getText(ast).slice(0, -1)}/>);`, {
    React, ScrollView: 'ScrollView', authMode, keyboardVisible, resetStep: 'email',
    Dimensions: { get: () => ({ width: 360, height }) },
    authKeyboard: {
      bottomInset,
      scrollRef: { current: null },
      onFocus() {}, onBlur() {}, keepFocusedVisible() {}, onScroll() {},
    },
  });
  return { props: element.props, style: Object.assign({}, ...element.props.contentContainerStyle.filter(Boolean)) };
}

test('login centers its controls with bottom space while other auth forms keep their layout', () => {
  for (const height of [640, 800, 960]) {
    const login = authScroll('login', height).style;
    assert.equal(login.justifyContent, 'center');
    assert.equal(login.paddingTop, 24);
    assert.ok(login.paddingBottom >= 24);
    for (const mode of ['reset', 'googleProfile']) {
      assert.equal(authScroll(mode, height).style.paddingTop, Math.round(152 * height / 2048));
    }
    assert.equal(authScroll('signup', height).style.paddingTop, 12);
    assert.equal(authScroll('otp', height).style.paddingTop, Math.round(340 * height / 2048));
  }
});

test('login aligns to the top while the keyboard is visible and keeps the extra inset', () => {
  const visible = authScroll('login', 800, 320, true).style;
  assert.equal(visible.justifyContent, 'flex-start');
  assert.equal(visible.paddingBottom, authScroll('login').style.paddingBottom + 320);
});

test('the login Google button opens account selection without an agreement checkbox', () => {
  const button = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Pressable' &&
    node.openingElement.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(ast) === 'onPress' &&
      prop.initializer?.expression?.getText(ast) === 'startGoogleSignIn'));
  const googleIconImage = {};
  for (const busy of [false, true]) {
    const rendered = evaluate(`(${button.getText(ast)});`, {
      React, Pressable: 'Pressable', Image: 'Image', Text: 'Text',
      styles: new Proxy({}, { get: (_, name) => name }),
      authAction: null, googleIconImage,
      loading: busy, googleAuthLoading: busy, startGoogleSignIn() {},
    });
    assert.equal(rendered.props.accessibilityState.busy, busy);
    assert.equal(rendered.props.disabled, busy);
    assert.equal(rendered.props.children[0].type, 'Image');
    assert.equal(rendered.props.children[0].props.source, googleIconImage);
    assert.equal(rendered.props.children[1].props.children, busy ? 'Connecting to Google...' : 'Continue with Google');
  }
  const loginStart = source.indexOf('{authMode === "login" && (');
  const profileStart = source.indexOf('{authMode === "googleProfile" && (', loginStart);
  const signupStart = source.indexOf('{authMode === "signup" && (', profileStart);
  assert.ok(loginStart >= 0 && profileStart > loginStart && signupStart > profileStart);
  assert.doesNotMatch(source.slice(loginStart, profileStart), /<AuthNoticeAgreement|Confirm your Google account/);
  assert.match(source.slice(profileStart, signupStart), /placeholder="Phone Number"[\s\S]*<AuthNoticeAgreement[\s\S]*disabled=\{!authNoticesAccepted[\s\S]*submitGoogleProfileCompletion/);
});

test('Create Account leaves a small gap between its agreement and Send OTP', () => {
  const start = source.indexOf('{authMode === "signup" && (');
  const end = source.indexOf('{authMode === "reset" && (', start);
  assert.ok(start >= 0 && end > start);
  assert.match(source.slice(start, end), /<AuthNoticeAgreement[\s\S]*<PrimaryButton[\s\S]*"Send OTP"/);
  const styles = declaration('styles').initializer.arguments[0];
  const agreement = styles.properties.find(node => node.name?.getText(ast) === 'authNoticeAgreement');
  const { marginBottom } = evaluate(`(${agreement.initializer.getText(ast)});`, { sx: value => value });
  assert.ok(marginBottom > 0 && marginBottom <= 12);
});

test('create account keeps its layout and adds enough padding for a keyboard overlay', () => {
  const normal = authScroll('signup').style;
  const covered = authScroll('signup', 800, 320).style;
  assert.equal(covered.paddingBottom, normal.paddingBottom + 320);
  assert.equal(covered.paddingTop, normal.paddingTop);
  assert.equal(authScroll('signup', 800, 0).style.paddingBottom, normal.paddingBottom);
});

test('Google patient-details cancellation uses the auth footer and returns to login', () => {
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
    assert.ok(Array.from(signup.props.children.props.style).includes('signupFooterText'));
    assert.ok(Array.from(button.props.children.props.style).includes('authSwitchLine'));
    assert.equal(button.props.children.props.children[2].props.style, 'authSwitchStrong');
    if (!loading) button.props.onPress();
  }
  assert.equal(cancelled, 1);
  const handler = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'cancelGoogleProfileCompletion');
  const state = {};
  const cancel = evaluate(`${handler.getText(ast)}; cancelGoogleProfileCompletion;`, {
    loading: false, authActionRef: { current: false },
    setPendingGoogleSession: value => { state.pendingSession = value; },
    setGoogleProfileForm: value => { state.form = value; },
    setGoogleProfileErrors: value => { state.errors = value; },
    setAuthNoticesAccepted: value => { state.accepted = value; },
    setAuthError: value => { state.error = value; },
    setAuthMode: value => { state.mode = value; },
  });
  cancel();
  assert.equal(state.mode, 'login');
  assert.equal(state.pendingSession, null);
  assert.equal(state.accepted, false);
  assert.equal(state.error, '');
  assert.deepEqual(Object.keys(state.errors), []);
  assert.deepEqual(Object.values(state.form), ['', '', '']);
});

test('auth fills its safe-area viewport and permits keyboard overflow without edge bounce', () => {
  for (const mode of ['login', 'signup', 'reset', 'googleProfile', 'otp']) {
    const { props, style } = authScroll(mode, 800, 0, true);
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
