const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { colors, headerDividerShadow } = require('./helpers/theme-layout.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const typographyExports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/theme/typography.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: typographyExports });
const typography = typographyExports.typography;
const passwordRuleExports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/passwordRules.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: passwordRuleExports });
const appSource = fs.readFileSync('src/App.tsx', 'utf8');
const appAst = ts.createSourceFile('App.tsx', appSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function findAppNode(predicate, node = appAst) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => findAppNode(predicate, child));
}
function referenceStyles(names, width = 360) {
  const styles = findAppNode(node => ts.isVariableDeclaration(node) && node.name.getText(appAst) === 'styles');
  const properties = styles.initializer.arguments[0].properties.filter(node => names.includes(node.name?.getText(appAst)));
  return vm.runInNewContext(`({${properties.map(node => node.getText(appAst)).join(',')}})`, {
    typography, headerDividerShadow, SCREEN: { width }, clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
  });
}
const flattenStyle = style => Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style;
const session = { uid: 'patient', email: 'patient@example.test', authProviderId: 'password', idToken: 'token', refreshToken: 'refresh' };
const compiled = ts.transpileModule(fs.readFileSync('src/components/SecuritySettings.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;
async function fixture(overrides = {}) {
  const calls = [], links = [], handlers = new Set(), appHandlers = new Set(), timers = new Set();
  let time = Date.now();
  class Clock extends Date { static now() { return time; } }
  const api = {
    async beginPatientAccountPinChange(_, pin) { calls.push(['check', pin]); return { changeToken: 'grant', expiresAt: Date.now() + 300000 }; },
    async changePatientAccountPin(_, pin, token) { calls.push(['change', pin, token]); },
    async beginPatientPasswordChange(_, current, next, confirm) { calls.push(['send', current, next, confirm]); return { challengeToken: 'challenge', maskedEmail: 'p***@example.test', expiresIn: 300, resendAfterSeconds: 30 }; }, ...overrides.api,
  };
  const local = { async set(uid, pin) { calls.push(['cache', uid, pin]); }, ...overrides.local };
  const mod = { exports: {} };
  vm.runInNewContext(compiled, { module: mod, exports: mod.exports, Error, Date: Clock,
    setInterval(fn) { timers.add(fn); return fn; }, clearInterval(fn) { timers.delete(fn); }, require(name) {
    if (name === 'react' || name.startsWith('react/')) return require(name);
    if (name === 'react-native') return {
      ActivityIndicator: 'Spinner', Image: 'Image', KeyboardAvoidingView: 'KeyboardView', Pressable: 'Button', ScrollView: 'Scroll', Text: 'Text', TextInput: 'Input', View: 'View',
      Platform: { OS: 'android' }, StyleSheet: { create: value => value }, Keyboard: { dismiss() {} },
      Linking: { async openURL(url) { links.push(url); } },
      BackHandler: { addEventListener(_, handler) { handlers.add(handler); return { remove() { handlers.delete(handler); } }; } },
      AppState: { addEventListener(_, handler) { appHandlers.add(handler); return { remove() { appHandlers.delete(handler); } }; } },
      useWindowDimensions: () => overrides.viewport || { width: 360, height: 800 },
    };
    if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeArea', useSafeAreaInsets: () => ({ top: 24, bottom: 16 }) };
    if (name === 'expo-status-bar') return { StatusBar: () => null };
    if (name === './AppIcon') return { __esModule: true, default: 'Icon' };
    if (name === './AuthenticatorSettings') return { __esModule: true, default: 'AuthenticatorSettings' };
    if (name === './PatientPrivacyBoundary') return { PatientModal: ({ visible, children }) => visible ? children : null };
    if (name === '../lib/api') return api;
    if (name === '../lib/patientPin') return { patientPin: local };
    if (name === '../lib/passwordRules') return passwordRuleExports;
    if (name === '../lib/useKeyboardFormScroll') return { useKeyboardFormScroll: () => ({ scrollRef: { current: null }, bottomInset: overrides.keyboardInset || 0 }) };
    if (name === '../theme/layout') return { cardSurface: {}, colors, headerDividerShadow };
    if (name === '../theme/typography') return { typography };
    if (name === '../theme/popup') return require('./helpers/popup-theme.cjs');
    if (name.endsWith('.png')) return 'logo';
    throw new Error(name);
  } });
  let tree;
  await act(() => { tree = create(React.createElement(mod.exports.default, {
    session, onBack() { calls.push(['back']); }, onForgotPin() { calls.push(['forgot']); },
    async onChangePassword(...values) { calls.push(['password', ...values]); }, ...overrides.props,
  }), { createNodeMock: element => overrides.trackFocus && element.type === 'Input'
    ? { focus() { calls.push(['focus', element.props.accessibilityLabel]); } } : null }); });
  const f = { tree, calls, links,
    text: () => JSON.stringify(tree.toJSON()),
    button(label) { return tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === label || node.findAllByType('Text').some(text => text.props.children === label)); },
    async tap(label) { await act(async () => { await this.button(label).props.onPress(); }); },
    async enter(digits) { for (const key of digits) await this.tap(key); },
    async type(label, value) { await act(() => tree.root.findAllByType('Input').find(node => node.props.accessibilityLabel === label).props.onChangeText(value)); },
    async fillPasswords(current = 'OldPassword1!') {
      await this.type('Current password', current);
      await this.type('New password', 'NewPassword1!');
      await this.type('Confirm new password', 'NewPassword1!');
    },
    async back() { await act(() => { assert.equal([...handlers][0](), true); }); },
    async advance(ms) { time += ms; await act(() => { for (const tick of timers) tick(); }); },
    async resume() { await act(() => { for (const handler of appHandlers) handler('active'); }); },
    async close() { await act(() => tree.unmount()); },
  };
  return f;
}

test('Account contains Security Settings; menu has two rows, chevrons and divider', async () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /onOpen\("securitySettings"\).*text="Security Settings"/);
  const f = await fixture();
  assert.match(f.text(), /Security Settings/); assert.match(f.text(), /Change PIN/); assert.match(f.text(), /Change password/);
  assert.doesNotMatch(f.text(), /GlobeOne/);
  assert.equal(f.tree.root.findAllByType('Icon').filter(node => node.props.name === 'chevron-right').length, 2);
  await f.back(); assert.deepEqual(f.calls, [['back']]); await f.close();
});

test('authenticator menu is clean and its notice is acknowledged only when that option opens', async () => {
  let opened = 0;
  const f = await fixture({ props: { authenticatorNoticeUnread: true, onOpenAuthenticator() { opened++; }, async onAuthenticatorChange() {} } });
  assert.doesNotMatch(f.text(), /Recommended/);
  const dot = f.tree.root.findByProps({ testID: 'authenticator-notice-dot' });
  assert.equal(dot.props.style.width, 10); assert.equal(dot.props.style.height, 10);
  assert.equal(dot.props.style.backgroundColor, '#d92d20'); assert.equal(dot.props.pointerEvents, 'none');
  await f.tap('Change PIN'); assert.equal(opened, 0); await f.tap('Back to Security Settings');
  await f.tap('Authenticator app'); assert.equal(opened, 1);
  assert.equal(f.tree.root.findByType('AuthenticatorSettings').props.session.uid, session.uid);
  await f.tap('Back to Security Settings'); assert.equal(opened, 1); await f.close();
});

test('acknowledged authenticator option has no red dot and no recommendation text', async () => {
  const f = await fixture({ props: { authenticatorNoticeUnread: false, async onAuthenticatorChange() {} } });
  assert.equal(f.tree.root.findAllByProps({ testID: 'authenticator-notice-dot' }).length, 0);
  assert.ok(f.button('Authenticator app')); assert.doesNotMatch(f.text(), /Recommended|new option/); await f.close();
});

test('Security Settings uses the other pages left-aligned app heading and back arrow on every security form', async () => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 800 }, { width: 768, height: 1024 }]) {
    const f = await fixture({ viewport });
    const references = referenceStyles(['notificationTitle', 'notificationBackButton', 'notificationBackButtonPressed', 'medicalHistoryHeader', 'medicalHistoryHeaderTitle'], viewport.width);
    function checkHeader(label) {
      const title = f.tree.root.findByProps({ accessibilityRole: 'header', children: 'Security Settings' });
      const header = title.parent;
      const titleStyle = flattenStyle(title.props.style);
      const headerStyle = flattenStyle(header.props.style);
      assert.equal(header.children.length, 2, 'No trailing placeholder pushes the title into the center');
      assert.equal(header.parent.type, 'SafeArea', 'The header stays above the scrolling form');
      assert.equal(titleStyle.fontFamily, references.notificationTitle.fontFamily);
      assert.equal(titleStyle.fontWeight, references.notificationTitle.fontWeight);
      assert.equal(titleStyle.color, references.medicalHistoryHeaderTitle.color);
      assert.equal(titleStyle.textTransform, 'uppercase');
      assert.equal(titleStyle.textAlign, 'left'); assert.equal(titleStyle.flex, 1); assert.equal(titleStyle.minWidth, 0);
      assert.equal(titleStyle.fontSize, references.medicalHistoryHeaderTitle.fontSize);
      assert.equal(titleStyle.lineHeight, references.medicalHistoryHeaderTitle.lineHeight);
      assert.equal(title.props.numberOfLines, 1); assert.equal(title.props.adjustsFontSizeToFit, true);
      assert.equal(title.props.minimumFontScale, 0.85); assert.equal(title.props.allowFontScaling, false);
      for (const key of ['paddingHorizontal', 'paddingTop', 'paddingBottom', 'minHeight', 'borderBottomWidth', 'borderBottomColor', 'flexShrink']) {
        assert.equal(headerStyle[key], references.medicalHistoryHeader[key]);
      }
      const back = f.button(label);
      assert.equal(header.children[0], back); assert.equal(back.props.hitSlop, 8);
      const backStyle = flattenStyle(back.props.style({ pressed: false }));
      for (const [key, value] of Object.entries(references.notificationBackButton)) assert.equal(backStyle[key], value);
      assert.equal(flattenStyle(back.props.style({ pressed: true })).opacity, references.notificationBackButtonPressed.opacity);
      const arrow = back.findByType('Icon');
      assert.equal(arrow.props.name, 'chevron-left'); assert.equal(arrow.props.size, 24); assert.equal(arrow.props.color, '#111827');
      assert.ok(viewport.width - 2 * headerStyle.paddingHorizontal - backStyle.width - backStyle.marginRight >= 238);
    }
    checkHeader('Back to Profile');
    await f.tap('Change PIN'); checkHeader('Back to Security Settings');
    await f.enter('012345'); checkHeader('Back to Security Settings');
    await f.enter('654321'); checkHeader('Back to Security Settings');
    await f.tap('Back to Security Settings'); checkHeader('Back to Profile');
    await f.tap('Change password'); checkHeader('Back to Security Settings');
    await f.tap('Send OTP'); checkHeader('Back to Security Settings');
    await f.close();
  }
});

test('the restyled header arrow returns to the security menu, clears credentials, then goes back to Profile', async () => {
  const f = await fixture();
  await f.tap('Change PIN'); await f.enter('12'); await f.tap('Back to Security Settings');
  await f.tap('Change PIN'); assert.match(f.text(), /0 of 6 PIN digits entered/);
  await f.tap('Back to Security Settings'); await f.tap('Change password');
  await f.type('Current password', 'OldPassword1!'); await f.tap('Back to Security Settings');
  await f.tap('Change password'); assert.ok(f.tree.root.findAllByType('Input').every(input => input.props.value === ''));
  await f.tap('Send OTP'); await f.tap('Back to Security Settings');
  assert.ok(f.button('Change PIN')); assert.ok(f.button('Change password'));
  assert.equal(f.calls.some(call => call[0] === 'back'), false);
  await f.tap('Back to Profile'); assert.equal(f.calls.filter(call => call[0] === 'back').length, 1);
  await f.close();
});

test('Profile details adds the same fixed divider as Security Settings without moving its title or back control', async () => {
  const node = findAppNode(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(appAst) === 'View' && node.openingElement.attributes.getText(appAst).includes('styles.profileDetailsFixedHeader'));
  assert.ok(node, 'The divider belongs to the fixed header, not the scrolling form');
  const f = await fixture();
  const securityHeader = f.tree.root.findByProps({ accessibilityRole: 'header', children: 'Security Settings' }).parent.props.style;
  for (const width of [320, 360, 768]) {
    const calls = [];
    const styles = referenceStyles(['notificationHeader', 'mintSectionHeader', 'profileDetailsFixedHeader', 'notificationBackButton', 'notificationBackButtonPressed', 'notificationTitle', 'profileDetailsFixedTitle'], width);
    const header = vm.runInNewContext(ts.transpileModule(`(${node.getText(appAst)});`, {
      compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
    }).outputText, { React, styles, View: 'View', Pressable: 'Button', Text: 'Text', AppIcon: 'Icon', requestProfileDetailsBack: () => calls.push(false) });
    const style = flattenStyle(header.props.style);
    assert.equal(style.borderBottomWidth, securityHeader.borderBottomWidth);
    assert.equal(style.borderBottomColor, securityHeader.borderBottomColor);
    assert.equal(style.flexShrink, 0); assert.equal(style.minHeight, 54); assert.equal(style.backgroundColor, '#c9f7e9');
    const [back, title] = React.Children.toArray(header.props.children);
    assert.equal(title.props.children, 'Profile details'); assert.equal(flattenStyle(title.props.style).fontSize, 20);
    assert.equal(flattenStyle(title.props.style).lineHeight, 28); assert.equal(title.props.numberOfLines, 1);
    assert.equal(back.props.accessibilityLabel, 'Back from Profile details'); assert.equal(back.props.hitSlop, 8);
    assert.equal(back.props.children.props.size, 24); assert.equal(back.props.children.props.color, '#111827');
    back.props.onPress(); assert.deepEqual(calls, [false], 'Back requests the shared unsaved-changes guard without signing out');
  }
  await f.close();
});

test('current PIN → new PIN → matching confirmation changes account and cache before branded success', async () => {
  const f = await fixture(); await f.tap('Change PIN'); await f.enter('012345');
  assert.match(f.text(), /Enter your new PIN/); assert.deepEqual(f.calls, [['check', '012345']]);
  await f.enter('012345'); assert.match(f.text(), /Choose a different PIN/);
  await f.enter('654321'); assert.match(f.text(), /Confirm your new PIN/);
  await f.enter('654322'); assert.match(f.text(), /PINs do not match/); assert.equal(f.calls.length, 1);
  await f.enter('654321');
  assert.deepEqual(f.calls, [['check', '012345'], ['change', '654321', 'grant'], ['cache', 'patient', '654321']]);
  assert.match(f.text(), /PIN updated/); assert.doesNotMatch(f.text(), /Congratulations|Your PIN was successfully changed/);
  assert.doesNotMatch(f.text(), /012345|654321|grant/);
  await f.tap('Done'); assert.match(f.text(), /Change password/); await f.close();
});

test('wrong current PIN never advances and security PIN has no Forgot PIN link', async () => {
  const f = await fixture({ api: { async beginPatientAccountPinChange() { throw new Error('Incorrect PIN. Please try again.'); } } });
  await f.tap('Change PIN'); await f.enter('012345');
  assert.match(f.text(), /Incorrect PIN/); assert.match(f.text(), /Enter your current PIN/); assert.match(f.text(), /0 of 6/);
  assert.doesNotMatch(f.text(), /Forgot PIN/); assert.equal(f.button('Forgot PIN?'), undefined);
  assert.match(f.text(), /#c2ece3/); await f.back(); assert.match(f.text(), /Change PIN/); await f.close();
});

test('expired or consumed approval clears secrets and restarts at the current PIN', async () => {
  const f = await fixture({ api: { async changePatientAccountPin() { throw Object.assign(new Error('Enter your current PIN again.'), { code: 'PATIENT_PIN_CHANGE_REQUIRED' }); } } });
  await f.tap('Change PIN'); await f.enter('012345'); await f.enter('654321'); await f.enter('654321');
  assert.match(f.text(), /Enter your current PIN/); assert.doesNotMatch(f.text(), /Congratulations/); await f.close();
});

test('failed change retains confirmation for retry but cannot report success or update cache', async () => {
  const f = await fixture({ api: { async changePatientAccountPin() { throw new Error('Network unavailable'); } } });
  await f.tap('Change PIN'); await f.enter('012345'); await f.enter('654321'); await f.enter('654321');
  assert.match(f.text(), /Network unavailable/); assert.match(f.text(), /Confirm your new PIN/);
  assert.deepEqual(f.calls, [['check', '012345']]); assert.doesNotMatch(f.text(), /Congratulations/); await f.close();
});

test('device cache failure does not misreport an already-successful account change', async () => {
  const f = await fixture({ local: { async set() { throw new Error('Keystore unavailable'); } } });
  await f.tap('Change PIN'); await f.enter('012345'); await f.enter('654321'); await f.enter('654321');
  assert.match(f.text(), /PIN updated/); assert.match(f.text(), /Your account PIN is saved/); await f.close();
});

test('rapid taps cannot start duplicate PIN checks and Back is blocked during the pending check', async () => {
  let finish;
  const f = await fixture({ api: { beginPatientAccountPinChange(_, pin) { f.calls.push(['check', pin]); return new Promise(resolve => { finish = resolve; }); } } });
  await f.tap('Change PIN'); await f.enter('01234');
  let pending; await act(() => { pending = f.button('5').props.onPress(); });
  assert.equal(f.button('Back to Security Settings').props.disabled, true);
  await f.tap('5'); await f.back(); await f.tap('Back to Security Settings');
  assert.equal(f.calls.length, 1); assert.match(f.text(), /Enter your current PIN/);
  await act(async () => { finish({ changeToken: 'grant', expiresAt: Date.now() + 300000 }); await pending; });
  assert.match(f.text(), /Enter your new PIN/); await f.close();
});

test('a PIN check completing after leaving the security screen cannot change the PIN or revive its wizard', async () => {
  let finish;
  const f = await fixture({ api: { beginPatientAccountPinChange() { return new Promise(resolve => { finish = resolve; }); } } });
  await f.tap('Change PIN'); await f.enter('01234');
  let pending; await act(() => { pending = f.button('5').props.onPress(); });
  await f.close(); await act(async () => { finish({ changeToken: 'grant', expiresAt: Date.now() + 300000 }); await pending; });
  assert.equal(f.tree.toJSON(), null); assert.equal(f.calls.length, 0);
});

test('compact circular keypad fits, deletes digits and hardware Back clears the wizard', async () => {
  const f = await fixture({ viewport: { width: 320, height: 568 } }); await f.tap('Change PIN');
  const style = f.button('1').props.style({ pressed: false });
  assert.equal(style[1].width, style[1].height); assert.ok(style[1].width >= 48);
  assert.ok(style[1].width * 3 + 36 <= 320 - 44);
  await f.enter('12'); await f.tap('Delete last PIN digit'); assert.match(f.text(), /1 of 6/);
  await f.back(); await f.tap('Change PIN'); assert.match(f.text(), /0 of 6/); await f.close();
});

test('email password fields are masked and success waits for token persistence', async () => {
  let resolve;
  const f = await fixture({ props: { onChangePassword: () => new Promise(done => { resolve = done; }) } });
  await f.tap('Change password');
  const inputs = f.tree.root.findAllByType('Input'); assert.equal(inputs.length, 3);
  for (const input of inputs) { assert.equal(input.props.secureTextEntry, true); assert.equal(input.props.autoComplete, 'off'); }
  await f.type('Current password', 'OldPassword1!'); await f.type('New password', 'NewPassword1!'); await f.type('Confirm new password', 'NewPassword1!');
  await f.tap('Send OTP'); assert.match(f.text(), /Verify Your Email/); assert.match(f.text(), /p\*\*\*@example.test/);
  const otp = f.tree.root.findByType('Input'); assert.equal(otp.props.showSoftInputOnFocus, true); assert.equal(otp.props.autoFocus, true);
  assert.equal(otp.props.style.position, 'absolute');
  await f.type('6-digit password verification code', '123456');
  let pending; await act(() => { pending = f.button('Verify OTP and change password').props.onPress(); });
  assert.doesNotMatch(f.text(), /Congratulations/);
  await act(async () => { resolve(); await pending; });
  assert.match(f.text(), /Password updated/);
  assert.doesNotMatch(f.text(), /OldPassword1!|NewPassword1!/);
  await f.tap('Done'); assert.match(f.text(), /Change password/); assert.equal(f.calls.some(call => call[0] === 'back'), false); await f.close();
});

test('all Change password fields use Login immediate masking; only the matching eye reveals text', async () => {
  const f = await fixture(); await f.tap('Change password');
  const input = label => f.tree.root.findAllByType('Input').find(node => node.props.accessibilityLabel === label);
  const labels = ['Current password', 'New password', 'Confirm new password'];
  for (const label of labels) {
    await f.tap(`Show ${label.toLowerCase()}`);
    assert.equal(input(label).props.secureTextEntry, true, 'An empty field cannot leave the next entry visible');
    await f.type(label, 'Example-password1!');
    const props = input(label).props;
    assert.equal(props.value, 'Example-password1!', 'Mask the display, not the password sent to the server');
    assert.equal(props.secureTextEntry, true);
    assert.equal(props.nativeID, 'alphastar-password');
    assert.equal(props.keyboardType, 'default');
    assert.equal(props.caretHidden, false);
    assert.equal(props.autoCorrect, false); assert.equal(props.spellCheck, false);
    assert.equal(props.showSoftInputOnFocus, true);
    for (const prop of ['cursorColor', 'selectionColor', 'selectionHandleColor']) assert.equal(props[prop], '#0f8f82');
    await f.tap(`Show ${label.toLowerCase()}`);
    assert.equal(input(label).props.secureTextEntry, false);
    assert.equal(input(label).props.nativeID, 'alphastar-password-visible');
    assert.equal(input(label).props.keyboardType, 'visible-password');
    assert.equal(input(label).props.value, 'Example-password1!');
    for (const other of labels.filter(value => value !== label)) assert.equal(input(other).props.secureTextEntry, true);
    await f.tap(`Hide ${label.toLowerCase()}`);
    assert.equal(input(label).props.secureTextEntry, true);
    assert.equal(input(label).props.nativeID, 'alphastar-password');
  }
  await f.close();
});

test('clearing any revealed security password masks the next entry, and returning to the form clears secrets', async () => {
  const f = await fixture(); await f.tap('Change password');
  for (const label of ['Current password', 'New password', 'Confirm new password']) {
    await f.type(label, 'Example-password1!'); await f.tap(`Show ${label.toLowerCase()}`);
    await f.type(label, ''); await f.type(label, 'Another-password1!');
    const input = f.tree.root.findAllByType('Input').find(node => node.props.accessibilityLabel === label);
    assert.equal(input.props.secureTextEntry, true); assert.equal(input.props.nativeID, 'alphastar-password');
  }
  await f.back(); await f.tap('Change password');
  for (const input of f.tree.root.findAllByType('Input')) { assert.equal(input.props.value, ''); assert.equal(input.props.secureTextEntry, true); }
  await f.close();
});

test('Change password matches Login colors, font and rounded fields without a form logo, with room for input on narrow screens', async () => {
  const source = fs.readFileSync('src/App.tsx', 'utf8');
  const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declaration = ast.statements.filter(ts.isVariableStatement).flatMap(node => [...node.declarationList.declarations]).find(node => node.name.getText(ast) === 'styles');
  const appStyle = name => vm.runInNewContext(`(${declaration.initializer.arguments[0].properties.find(node => node.name?.getText(ast) === name).initializer.getText(ast)})`, { sf: v => v, sy: v => v, sx: v => v });
  for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 800 }, { width: 768, height: 1024 }]) {
    const f = await fixture({ viewport }); await f.tap('Change password');
    for (const input of f.tree.root.findAllByType('Input')) {
      assert.equal(input.parent.props.style.backgroundColor, appStyle('loginInputShell').backgroundColor);
      assert.equal(input.parent.props.style.borderWidth, 0); assert.ok(input.parent.props.style.borderRadius >= 14);
      assert.equal(input.props.style.fontFamily, appStyle('loginInput').fontFamily);
      assert.equal(input.props.style.color, appStyle('loginInput').color);
      assert.equal(input.props.placeholderTextColor, '#78928d');
      assert.equal(input.props.style.flex, 1); assert.equal(input.props.style.minWidth, 0);
      assert.equal(input.props.style.includeFontPadding, false); assert.equal(input.props.style.textAlignVertical, 'center');
      const row = input.parent.props.style;
      assert.ok(viewport.width - 36 - row.paddingLeft - row.paddingRight - 26 - 44 >= 160);
    }
    assert.equal(f.tree.root.findAllByType('Icon').filter(node => node.props.name === 'lock').length, 3);
    assert.equal(f.tree.root.findAllByType('Image').length, 0);
    assert.equal(f.button('Send OTP').props.style[1].backgroundColor, appStyle('loginButton').backgroundColor);
    const scroll = f.tree.root.findByType('Scroll'); assert.equal(scroll.props.keyboardShouldPersistTaps, 'handled');
    const passwordForm = f.tree.root.findByProps({ accessibilityRole: 'header', children: 'Change password' }).parent.props.style;
    assert.equal(passwordForm.width, '100%'); assert.equal(passwordForm.backgroundColor, undefined);
    await f.close();
  }
});

test('the logo-free password form starts with its heading, uses compact spacing and keeps keyboard-aware scrolling', async () => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 800 }, { width: 768, height: 1024 }]) {
    const f = await fixture({ viewport, keyboardInset: 220 }); await f.tap('Change password');
    const heading = f.tree.root.findByProps({ accessibilityRole: 'header', children: 'Change password' });
    const form = heading.parent;
    assert.equal(form.children[0], heading, 'The removed logo leaves no blank image or spacer above the heading');
    assert.equal(form.props.style.paddingTop, 8); assert.equal(form.props.style.minWidth, 0);
    assert.equal(form.props.style.width, '100%'); assert.equal(form.props.style.maxWidth, 440);
    assert.equal(heading.props.style.textAlign, 'center'); assert.equal(heading.props.numberOfLines, 1);
    assert.equal(heading.props.adjustsFontSizeToFit, true); assert.equal(heading.props.maxFontSizeMultiplier, 1.3);
    const scroll = f.tree.root.findByType('Scroll');
    assert.equal(scroll.props.contentContainerStyle[1].paddingBottom, 244, 'The send button remains scrollable above the keyboard');
    assert.equal(scroll.props.keyboardShouldPersistTaps, 'handled');
    assert.equal(f.tree.root.findAllByType('Input').length, 3); assert.ok(f.button('Send OTP'));
    assert.equal(f.tree.root.findAllByType('Image').length, 0);
    await f.close();
  }
  const source = fs.readFileSync('src/components/SecuritySettings.tsx', 'utf8');
  assert.doesNotMatch(source, /passwordLogo|Alphastar Laboratory|assets\/Logo\.png/);
});

test('Change password omits the instruction and brings the three labeled fields directly below its heading', async () => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 800 }, { width: 768, height: 1024 }]) {
    const f = await fixture({ viewport, keyboardInset: 220 }); await f.tap('Change password');
    assert.doesNotMatch(f.text(), /Enter your current password|choose a new one|email a code to confirm the change/i);
    const heading = f.tree.root.findByProps({ accessibilityRole: 'header', children: 'Change password' });
    const form = heading.parent;
    assert.equal(form.children[0], heading);
    assert.equal(heading.props.style.marginBottom, 4);
    const labels = ['Current password', 'New password', 'Confirm new password'];
    labels.forEach((label, index) => {
      const field = form.children[index + 1];
      assert.equal(field.type, 'View', 'No instruction or blank spacer remains between the heading and fields');
      assert.equal(field.children[0].props.children, label);
      assert.equal(field.props.style.marginTop, 16);
      assert.equal(field.findByType('Input').props.accessibilityLabel, label);
      assert.equal(field.findByType('Input').props.secureTextEntry, true);
    });
    assert.match(f.text(), /8 characters minimum/);
    assert.match(f.text(), /Passwords match, not met/);
    assert.equal(f.button('Send OTP').props.disabled, true);
    assert.equal(f.tree.root.findByType('Scroll').props.contentContainerStyle[1].paddingBottom, 244);
    await f.close();
  }
});

test('password success uses a title-only shared popup and Done returns to the security menu', async () => {
  const f = await fixture(); await f.tap('Change password');
  await f.type('Current password', 'OldPassword1!'); await f.type('New password', 'NewPassword1!');
  await f.type('Confirm new password', 'NewPassword1!'); await f.tap('Send OTP');
  await f.type('6-digit password verification code', '123456'); await f.tap('Verify OTP and change password');
  assert.match(f.text(), /Password updated/); assert.doesNotMatch(f.text(), /Your password was successfully changed/);
  assert.equal(f.tree.root.findAllByType('Image').length, 0);
  await f.tap('Done'); assert.ok(f.button('Change PIN')); assert.ok(f.button('Change password'));
  assert.equal(f.tree.root.findAllByType('Image').length, 0); assert.equal(f.calls.some(call => call[0] === 'back'), false);
  await f.close();
});

test('security password keyboard Next advances fields and Done keeps the existing email OTP verification flow', async () => {
  const f = await fixture({ trackFocus: true }); await f.tap('Change password');
  await f.type('Current password', 'OldPassword1!'); await f.type('New password', 'NewPassword1!'); await f.type('Confirm new password', 'NewPassword1!');
  let inputs = f.tree.root.findAllByType('Input');
  await act(() => inputs[0].props.onSubmitEditing()); await act(() => inputs[1].props.onSubmitEditing());
  assert.deepEqual(f.calls, [['focus', 'New password'], ['focus', 'Confirm new password']]);
  assert.equal(inputs[0].props.submitBehavior, 'submit'); assert.equal(inputs[1].props.submitBehavior, 'submit');
  assert.equal(inputs[2].props.submitBehavior, 'blurAndSubmit');
  await act(async () => inputs[2].props.onSubmitEditing());
  assert.match(f.text(), /Verify Your Email/);
  assert.deepEqual(f.calls[2], ['send', 'OldPassword1!', 'NewPassword1!', 'NewPassword1!']);
  await f.close();
});

test('wrong current password cannot send a code or show success', async () => {
  const f = await fixture({ api: { async beginPatientPasswordChange() { throw new Error('Current password is incorrect.'); } } });
  await f.tap('Change password'); await f.fillPasswords('IncorrectCurrent1!'); await f.tap('Send OTP');
  assert.match(f.text(), /Current password is incorrect/); assert.doesNotMatch(f.text(), /Congratulations/); await f.close();
});

test('Google accounts show only Change PIN and cannot open password mutation', async () => {
  const f = await fixture({ props: { session: { ...session, authProviderId: 'google.com' } } });
  assert.equal(f.button('Change password'), undefined); assert.doesNotMatch(f.text(), /Change password/);
  assert.equal(f.tree.root.findAllByType('Icon').filter(node => node.props.name === 'chevron-right').length, 1);
  await f.tap('Change PIN'); assert.match(f.text(), /Enter your current PIN/);
  assert.deepEqual(f.calls, []); assert.deepEqual(f.links, []); await f.close();
});

test('security credentials are memory-only, privacy-covered, and refresh cannot race replacement tokens', () => {
  const source = fs.readFileSync('src/components/SecuritySettings.tsx', 'utf8');
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  assert.doesNotMatch(source, /AsyncStorage|usePatientDraft|writeCache|SecureStore/);
  assert.match(source, /<PatientModal/);
  assert.match(app, /<PatientPrivacyBoundary covered=\{patientCovered\}[\s\S]*?screen === "securitySettings" && <View[\s\S]*?<SecuritySettings/);
  assert.match(app, /requestIsCurrent\(\) && !passwordChangePendingRef\.current/);
  assert.match(app, /await saveAuthSession\(nextSession\)/);
});

test('wrong OTP never shows success, clears the entered code and retains resend/back controls', async () => {
  const f = await fixture({ props: { async onChangePassword(...args) { f.calls.push(['password', ...args]); throw new Error('Incorrect verification code.'); } } });
  await f.tap('Change password'); await f.type('Current password', 'OldPassword1!');
  await f.type('New password', 'NewPassword1!'); await f.type('Confirm new password', 'NewPassword1!'); await f.tap('Send OTP');
  await f.type('6-digit password verification code', '1a234567');
  await f.tap('Verify OTP and change password');
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[1])), ['password', 'OldPassword1!', 'NewPassword1!', 'NewPassword1!', { challengeToken: 'challenge', code: '123456' }]);
  assert.match(f.text(), /Incorrect verification code/); assert.doesNotMatch(f.text(), /Congratulations/);
  assert.equal(f.tree.root.findByType('Input').props.value, '');
  await f.back(); await f.tap('Change password'); assert.equal(f.tree.root.findAllByType('Input').every(node => node.props.value === ''), true); await f.close();
});

test('minimizing retains the OTP form, while wall-clock expiry and resend limits keep working on resume', async () => {
  const f = await fixture(); await f.tap('Change password'); await f.fillPasswords(); await f.tap('Send OTP');
  await f.type('6-digit password verification code', '123456');
  await f.tap('Resend password verification code'); assert.equal(f.calls.length, 1);
  await f.advance(31000); await f.resume(); assert.equal(f.tree.root.findByType('Input').props.value, '123456');
  await f.tap('Resend password verification code'); assert.equal(f.calls.length, 2); assert.equal(f.tree.root.findByType('Input').props.value, '');
  await f.type('6-digit password verification code', '123456'); await f.advance(301000); await f.resume();
  assert.match(f.text(), /Code expired/); assert.equal(f.button('Verify OTP and change password').props.disabled, true);
  await f.tap('Verify OTP and change password'); assert.equal(f.calls.some(call => call[0] === 'password'), false); await f.close();
});

test('repeated send/verify taps cannot start parallel security operations', async () => {
  let finishSend, finishChange;
  const f = await fixture({ api: { beginPatientPasswordChange() { f.calls.push(['send']); return new Promise(resolve => { finishSend = resolve; }); } },
    props: { onChangePassword() { f.calls.push(['password']); return new Promise(resolve => { finishChange = resolve; }); } } });
  await f.tap('Change password'); await f.fillPasswords(); const send = f.button('Send OTP').props.onPress;
  await act(async () => { send(); send(); }); await f.back(); assert.deepEqual(f.calls, [['send']]);
  await act(async () => finishSend({ challengeToken: 'challenge', maskedEmail: 'p***@example.test', expiresIn: 300, resendAfterSeconds: 30 }));
  await f.type('6-digit password verification code', '123456'); await f.tap('Verify OTP and change password'); await f.tap('Verify OTP and change password'); await f.back();
  assert.deepEqual(f.calls, [['send'], ['password']]); await act(async () => finishChange()); assert.match(f.text(), /Password updated/); await f.close();
});

test('leaving while email is sending cannot revive an unmounted security screen', async () => {
  let finish;
  const f = await fixture({ api: { beginPatientPasswordChange() { return new Promise(resolve => { finish = resolve; }); } } });
  await f.tap('Change password'); await f.fillPasswords(); await f.tap('Send OTP'); await f.close();
  await act(async () => finish({ challengeToken: 'challenge', maskedEmail: 'p***@example.test', expiresIn: 300, resendAfterSeconds: 30 }));
  assert.equal(f.tree.toJSON(), null); assert.equal(f.calls.length, 0);
});

test('security overlay retains Profile underneath instead of remounting it on Back', () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /const mainScreen = screen === "securitySettings" \? "profile" : screen/);
  assert.match(app, /profileScreen && \([\s\S]*?<Profile/);
  assert.match(app, /pointerEvents=\{screen === "securitySettings" \? "none" : "auto"\}/);
  assert.match(app, /importantForAccessibility=\{screen === "securitySettings" \? "no-hide-descendants" : "auto"\}/);
  assert.doesNotMatch(app, /if \(screen === "securitySettings"\) \{\s*return/);
});
