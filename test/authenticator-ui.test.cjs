const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const session = { uid: 'patient', email: 'patient@example.test', authProviderId: 'password', idToken: 'old', refreshToken: 'old-refresh' };
const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const setup = { secret, setupToken: 'a'.repeat(64), uri: `otpauth://totp/Alphastar:patient?secret=${secret}`, expiresIn: 300 };
const recoveryCodes = Array.from({ length: 8 }, (_, index) => `${index}2345678-12345678-12345678-12345678`);
async function fixture(options = {}) {
  const calls = [], timers = new Set(), listeners = new Set(), backs = new Set();
  const owner = { ...session, ...options.session };
  const keyboardEvents = [];
  const keyboard = { scrollRef: { current: null }, bottomInset: options.keyboardInset || 0,
    onFocus() { keyboardEvents.push('focus'); }, onBlur() { keyboardEvents.push('blur'); },
    keepFocusedVisible() { keyboardEvents.push('layout'); }, onScroll() { keyboardEvents.push('scroll'); } };
  let time = 1000000, counter = 0;
  class Clock extends Date { static now() { return time; } }
  const api = {
    async loadPatientAuthenticatorStatus() { return { available: true, enabled: false, recoveryCodesRemaining: 0 }; },
    async startPatientAuthenticatorSetup(owner, credential) { calls.push(['setup', owner, credential]); return setup; },
    async enablePatientAuthenticator(owner, token, code) { calls.push(['enable', owner, token, code]); return { enabled: true, recoveryCodes, session: { ...owner, idToken: 'approved' } }; },
    async disablePatientAuthenticator(owner, credential, token, code) { calls.push(['disable', owner, credential, token, code]); return { enabled: false, session: { ...owner, idToken: 'fresh' } }; },
    async verifyPatientAuthenticatorLogin(challenge, code) { calls.push(['verify-login', challenge, code]); return { ...session, idToken: 'approved' }; }, ...options.api,
  };
  const mod = { exports: {} };
  const component = options.login ? 'AuthenticatorLoginScreen' : 'AuthenticatorSettings';
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(`src/components/${component}.tsx`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, {
    module: mod, exports: mod.exports, Date: Clock, Error,
    setInterval(fn) { timers.add(fn); return fn; }, clearInterval(fn) { timers.delete(fn); },
    require(name) {
      if (name === 'react' || name.startsWith('react/')) return require(name);
      if (name === 'react-native') return { ActivityIndicator: 'Spinner', Image: 'Image', KeyboardAvoidingView: 'Keyboard', Pressable: 'Button', ScrollView: 'Scroll', Switch: 'Switch', Text: 'Text', TextInput: 'Input', View: 'View', Platform: { OS: options.platform || 'android' },
        StyleSheet: { create: value => value }, useWindowDimensions: () => ({ width: options.width || 320, height: options.height || 568, fontScale: options.fontScale || 1 }),
        AppState: { addEventListener(_, fn) { listeners.add(fn); return { remove() { listeners.delete(fn); } }; } },
        BackHandler: { addEventListener(_, fn) { backs.add(fn); return { remove() { backs.delete(fn); } }; } },
      };
      if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeArea', useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0, ...options.insets }) };
      if (name === 'expo-clipboard') return { async setStringAsync(value) { calls.push(['copy', value]); } };
      if (name === 'expo-crypto') return { randomUUID: () => (++counter).toString(16).padStart(32, '0') };
      if (name === 'react-native-qrcode-svg') return { __esModule: true, default: 'QR' };
      if (name === './AppIcon') return { __esModule: true, default: 'Icon' };
      if (name === '../../assets/alphastarlogo.png') return 'alphastar-transparent-logo';
      if (name === './PatientPrivacyBoundary') return { PatientModal: ({ visible, children }) => visible ? children : null };
      if (name === '../lib/api') return api;
      if (name === '../lib/useKeyboardFormScroll') return { useKeyboardFormScroll(key) { keyboard.key = key; return keyboard; } };
      if (name === '../lib/nativeGoogleSignIn') return { async confirmGooglePatientCredential() { calls.push(['google-confirm']); if (options.googleError) throw new Error(options.googleError); return 'fresh-google'; } };
      throw new Error(name);
    },
  });
  let tree;
  const challenge = { challengeToken: 'opaque', expiresIn: 300, email: session.email, authProviderId: 'password' };
  await act(async () => { tree = create(React.createElement(mod.exports.default, {
    session: owner, async onChange(work) { calls.push(['session-change']); return work(owner); }, onSignInAgain() { calls.push(['sign-in-again']); },
    challenge, async onVerified(value) { calls.push(['verified', value]); }, onCancel() { calls.push(['cancel']); }, ...options.props,
  })); });
  return { tree, calls, api, keyboard, keyboardEvents, text: () => JSON.stringify(tree.toJSON()),
    button(label) { return tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === label || node.findAllByType('Text').some(text => text.props.children === label)); },
    async tap(label) { await act(async () => { await this.button(label).props.onPress(); }); },
    async toggle() { await act(() => tree.root.findByProps({ accessibilityRole: 'switch' }).props.onPress()); },
    async type(label, value) { await act(async () => tree.root.findByProps({ accessibilityLabel: label }).props.onChangeText(value)); },
    async appState(value) { await act(() => { for (const listener of listeners) listener(value); }); },
    async advance(ms) { time += ms; await act(() => { for (const listener of listeners) listener('active'); for (const tick of timers) tick(); }); },
    async close() { await act(() => tree.unmount()); assert.equal(timers.size, 0); assert.equal(listeners.size, 0); },
  };
}
test('authenticator is optional and unavailable backend cannot falsely enable the switch', async () => {
  const f = await fixture({ api: { async loadPatientAuthenticatorStatus() { return { available: false, enabled: false, recoveryCodesRemaining: 0 }; } } });
  assert.equal(f.tree.root.findByType('Switch').props.value, false); assert.equal(f.tree.root.findByType('Switch').props.disabled, true);
  await f.toggle(); assert.equal(f.tree.root.findAllByType('Input').length, 0); await f.close();
});
test('compact authenticator card has one On/Off switch without recommendation, refresh or recovery-count labels', async () => {
  for (const enabled of [false, true]) {
    const f = await fixture({ api: { async loadPatientAuthenticatorStatus() { return { available: true, enabled, recoveryCodesRemaining: enabled ? 8 : 0 }; } } });
    assert.doesNotMatch(f.text(), /Recommended|Refresh status|recovery codes remaining|Your current sign-in is unchanged/);
    const toggle = f.tree.root.findByType('Switch');
    assert.equal(toggle.props.value, enabled); assert.equal(toggle.props.disabled, false);
    assert.equal(toggle.props.accessible, false);
    assert.equal(f.tree.root.findAllByProps({ accessibilityRole: 'switch' }).length, 1);
    assert.ok(f.tree.root.findAllByType('Text').some(node => node.props.children === (enabled ? 'On' : 'Off')));
    await f.toggle();
    assert.match(f.text(), enabled ? /Turn off authenticator/ : /Confirm your account/);
    assert.equal(toggle.props.value, enabled, 'Tapping starts verification, not an unverified security change');
    assert.equal(toggle.props.disabled, true, 'Only one settings operation is open at a time');
    await f.close();
  }
});
test('status refreshes automatically on resume, but never interrupts an open setup or recovery dialog', async () => {
  let checks = 0;
  const f = await fixture({ api: { async loadPatientAuthenticatorStatus() { checks++; return { available: true, enabled: false, recoveryCodesRemaining: 0 }; } } });
  assert.equal(checks, 1); await f.advance(1000); assert.equal(checks, 2);
  await f.toggle(); await f.advance(1000); assert.equal(checks, 2);
  await f.type('Current password for authenticator', 'synthetic'); await f.tap('Continue to QR code');
  await f.advance(1000); assert.equal(checks, 2);
  await f.type('Authenticator verification code', '012345'); await f.tap('Verify');
  await f.advance(1000); assert.equal(checks, 2); assert.equal(f.tree.root.findByType('Switch').props.value, true);
  await f.tap("I've saved my codes"); await f.advance(1000); assert.equal(checks, 3); await f.close();
});
test('an unavailable status can be retried without bringing back a permanent refresh button', async () => {
  let checks = 0;
  const f = await fixture({ api: { async loadPatientAuthenticatorStatus() { if (++checks === 1) throw new Error('Security connection unavailable'); return { available: true, enabled: false, recoveryCodesRemaining: 0 }; } } });
  assert.match(f.text(), /Security connection unavailable/); assert.equal(f.tree.root.findByType('Switch').props.disabled, true);
  assert.equal(f.button('Refresh status'), undefined); await f.tap('Try again');
  assert.equal(checks, 2); assert.doesNotMatch(f.text(), /Security connection unavailable/);
  assert.equal(f.tree.root.findByType('Switch').props.disabled, false); await f.close();
});
test('slow status responses cannot overwrite a newer status, including after a verified enable', async () => {
  let checks = 0, finishOld, finishNew;
  const f = await fixture({ api: { loadPatientAuthenticatorStatus() {
    checks++;
    if (checks === 1) return Promise.resolve({ available: true, enabled: false, recoveryCodesRemaining: 0 });
    return new Promise(resolve => { if (checks === 2) finishOld = resolve; else finishNew = resolve; });
  } } });
  await f.advance(1); await f.advance(1);
  await act(() => finishNew({ available: true, enabled: false, recoveryCodesRemaining: 0 }));
  await f.toggle(); await f.type('Current password for authenticator', 'synthetic'); await f.tap('Continue to QR code');
  await f.type('Authenticator verification code', '012345'); await f.tap('Verify');
  await act(() => finishOld({ available: true, enabled: false, recoveryCodesRemaining: 0 }));
  assert.equal(f.tree.root.findByType('Switch').props.value, true); assert.match(f.text(), /Save your recovery codes/); await f.close();
});
test('authenticator modal stays within safe-area padding and scrolls rather than clipping on small screens', async () => {
  const flatten = value => Array.isArray(value) ? Object.assign({}, ...value.filter(Boolean)) : value;
  for (const width of [280, 320, 768]) {
    const f = await fixture({ width, insets: { top: 36, bottom: 24 } });
    await f.toggle(); await f.type('Current password for authenticator', 'synthetic'); await f.tap('Continue to QR code');
    const backdrop = flatten(f.tree.root.findByType('Keyboard').props.style);
    assert.equal(backdrop.paddingTop, 48); assert.equal(backdrop.paddingBottom, 36);
    const scroll = f.tree.root.findAllByType('Scroll').find(node => flatten(node.props.style)?.maxHeight === '100%');
    assert.ok(scroll); assert.equal(flatten(scroll.props.style).flexShrink, 1);
    const qr = f.tree.root.findByType('QR');
    assert.ok(qr.props.size + 48 + 40 + 2 * backdrop.paddingHorizontal <= width);
    await f.close();
  }
});
test('connect layout uses a centered two-line heading, compact spacing and a viewport-sized QR without clipping larger text', async () => {
  const flatten = value => Array.isArray(value) ? Object.assign({}, ...value.filter(Boolean)) : value;
  for (const [width, height, fontScale] of [[280, 568, 1], [393, 852, 1], [844, 390, 1], [360, 800, 1.6]]) {
    const f = await fixture({ width, height, fontScale, session: { authProviderId: 'google.com' } });
    await f.toggle();
    const title = f.tree.root.findByProps({ accessibilityLabel: 'Connect your authenticator app' });
    assert.equal(title.props.children, 'Connect your authenticator\napp');
    const titleStyle = flatten(title.props.style);
    assert.equal(titleStyle.textAlign, 'center'); assert.equal(titleStyle.fontSize, 18); assert.equal(titleStyle.lineHeight, 24);
    assert.notEqual(title.props.allowFontScaling, false); assert.equal(title.props.numberOfLines, undefined);
    const closeStyle = flatten(f.button('Close authenticator setup').props.style);
    assert.equal(closeStyle.position, 'absolute'); assert.ok(closeStyle.top + closeStyle.height <= flatten(title.parent.props.style).paddingTop);
    const modal = f.tree.root.findByProps({ accessibilityViewIsModal: true });
    assert.equal(flatten(modal.props.style).padding, 16); assert.equal(flatten(modal.props.style).height, undefined);
    assert.equal(modal.children[0], title.parent);
    const instructions = modal.children[1];
    assert.equal(instructions.type, 'Text'); assert.match(instructions.props.children, /^Scan this QR code/);
    assert.equal(flatten(instructions.props.style).marginTop, 12); assert.equal(flatten(instructions.props.style).textAlign, 'center');
    assert.doesNotMatch(f.text(), /Step 2 of 2|Scan and verify/);
    const qr = f.tree.root.findByType('QR');
    assert.ok(qr.props.size <= 164); assert.ok(qr.props.size + 48 + 40 + 36 <= width);
    assert.ok(qr.props.size <= Math.max(112, Math.floor((height - 40) * 0.22)));
    assert.doesNotMatch(f.text(), /Use the rotating code|Protection stays OFF until you verify/);
    await f.tap("Can't scan? Use setup key");
    assert.match(f.text(), /Add this setup key/); assert.match(f.text(), /Time based/);
    assert.doesNotMatch(f.text(), /Step 2 of 2|Scan and verify/);
    assert.equal(flatten(modal.children[1].props.style).marginTop, 12);
    assert.equal(f.tree.root.findByType('Switch').props.value, false);
    await f.close();
  }
});
test('setup code stays readable and uses Create Account keyboard visibility handling on Android and iOS', async () => {
  const flatten = value => Array.isArray(value) ? Object.assign({}, ...value.filter(Boolean)) : value;
  for (const platform of ['android', 'ios']) {
    const f = await fixture({ platform, keyboardInset: 220, session: { authProviderId: 'google.com' } });
    await f.toggle();
    const scroll = f.tree.root.findAllByType('Scroll').find(node => flatten(node.props.style)?.maxHeight === '100%');
    assert.equal(scroll.props.onFocus, f.keyboard.onFocus); assert.equal(scroll.props.onBlur, f.keyboard.onBlur);
    assert.equal(scroll.props.onLayout, f.keyboard.keepFocusedVisible); assert.equal(scroll.props.onContentSizeChange, f.keyboard.keepFocusedVisible);
    assert.equal(scroll.props.onScroll, f.keyboard.onScroll); assert.equal(scroll.props.scrollEventThrottle, 16);
    assert.equal(flatten(scroll.props.contentContainerStyle).paddingBottom, 232);
    assert.equal(scroll.props.showsVerticalScrollIndicator, false); assert.equal(scroll.props.bounces, false);
    assert.equal(scroll.props.overScrollMode, 'never'); assert.notEqual(scroll.props.scrollEnabled, false, 'Overflow must remain reachable with large text, errors or the keyboard');
    assert.equal(f.tree.root.findByType('Keyboard').props.behavior, platform === 'ios' ? 'padding' : undefined);
    assert.equal(f.keyboard.key, 'authenticator:patient:connect');
    const input = f.tree.root.findByProps({ accessibilityLabel: 'Authenticator verification code' });
    await act(() => { input.props.onFocus(); scroll.props.onFocus(); scroll.props.onLayout(); });
    assert.equal(input.props.secureTextEntry, false); assert.equal(input.props.caretHidden, false);
    assert.equal(input.props.keyboardType, 'number-pad'); assert.equal(input.props.maxLength, 6);
    assert.equal(flatten(input.props.style).borderColor, '#087f73');
    await f.type('Authenticator verification code', '01a2345x');
    assert.equal(input.props.value, '012345'); assert.equal(f.button('Verify').props.disabled, false);
    assert.equal(f.calls.some(call => call[0] === 'enable'), false, 'Typing setup digits does not enable protection before Verify');
    assert.deepEqual(f.keyboardEvents, ['focus', 'layout']);
    await f.close();
  }
});
test('cancel clears the password and never enables authenticator; setup supports local QR, manual key and explicit copy on narrow screens', async () => {
  const f = await fixture(); await f.toggle(); await f.type('Current password for authenticator', 'synthetic-password'); await f.tap('Cancel');
  assert.equal(f.calls.length, 0); await f.toggle(); assert.equal(f.tree.root.findByType('Input').props.value, '');
  assert.match(f.text(), /Step 1 of 2/); assert.match(f.text(), /personal setup QR code will appear next/);
  await f.type('Current password for authenticator', 'synthetic-password'); await f.tap('Continue to QR code');
  assert.equal(f.calls[0][0], 'setup'); const qr = f.tree.root.findByType('QR'); assert.equal(qr.props.value, setup.uri); assert.ok(qr.props.size + 48 <= 244);
  assert.doesNotMatch(f.text(), /Step 2 of 2|Scan and verify/); assert.match(f.text(), /Connect your authenticator app/);
  await f.tap("Can't scan? Use setup key"); assert.equal(f.tree.root.findByProps({ accessibilityLabel: 'Authenticator setup key' }).props.children.replace(/ /g, ''), secret); await f.tap('Copy setup key');
  assert.equal(f.calls.at(-1)[1], secret); await f.tap('Show QR code'); assert.equal(f.tree.root.findAllByType('QR').length, 1);
  assert.equal(f.tree.root.findAllByProps({ accessibilityLabel: 'Authenticator setup key' }).length, 0);
  await f.tap('Cancel'); assert.doesNotMatch(f.text(), new RegExp(secret)); assert.equal(f.tree.root.findByType('Switch').props.value, false); await f.close();
});

test('password setup and turn-off show the password first and mask it again when leaving', async () => {
  for (const enabled of [false, true]) {
    const f = await fixture({ api: { async loadPatientAuthenticatorStatus() { return { available: true, enabled, recoveryCodesRemaining: 0 }; } } });
    await f.toggle();
    const input = () => f.tree.root.findByProps({ accessibilityLabel: 'Current password for authenticator' });
    assert.match(f.text(), enabled ? /Enter your Alphastar password first/ : /Enter your Alphastar password below\./);
    assert.doesNotMatch(f.text(), /not your 6-digit app PIN/);
    assert.equal(f.tree.root.findAllByType('Input')[0], input());
    assert.equal(input().props.secureTextEntry, true);
    await f.type('Current password for authenticator', 'synthetic-password');
    await f.tap('Show password');
    assert.equal(input().props.secureTextEntry, false);
    assert.equal(input().props.nativeID, 'alphastar-password-visible');
    assert.equal(input().props.value, 'synthetic-password');
    await f.tap('Hide password');
    assert.equal(input().props.secureTextEntry, true);
    await f.tap('Show password');
    await f.appState('background');
    assert.equal(input().props.secureTextEntry, true);
    await f.tap('Cancel'); await f.toggle();
    assert.equal(input().props.value, '');
    assert.equal(input().props.secureTextEntry, true);
    await f.close();
  }
});
test('only verified server success switches ON and shows one-time recovery codes; closing removes them', async () => {
  const f = await fixture(); await f.toggle(); await f.type('Current password for authenticator', 'synthetic'); await f.tap('Continue to QR code');
  await f.type('Authenticator verification code', '012345'); await f.tap('Verify');
  assert.equal(f.tree.root.findByType('Switch').props.value, true); assert.match(f.text(), /Save your recovery codes/); assert.match(f.text(), new RegExp(recoveryCodes[0]));
  assert.equal(f.button('Close authenticator setup'), undefined, 'Recovery codes require acknowledgement before dismissing');
  await f.tap('Copy recovery codes'); assert.equal(f.calls.at(-1)[1], recoveryCodes.join('\n')); await f.tap("I've saved my codes");
  assert.doesNotMatch(f.text(), new RegExp(recoveryCodes[0])); assert.doesNotMatch(f.text(), new RegExp(secret)); await f.close();
});
test('wrong code keeps OFF and background/resume recalculates real expiry without discarding the setup form', async () => {
  const f = await fixture({ api: { async enablePatientAuthenticator() { throw new Error('Incorrect code'); } } });
  await f.toggle(); await f.type('Current password for authenticator', 'synthetic'); await f.tap('Continue to QR code');
  await f.type('Authenticator verification code', '000000'); await f.tap('Verify'); assert.equal(f.tree.root.findByType('Switch').props.value, false); assert.match(f.text(), /Incorrect code/);
  await f.advance(300001); assert.match(f.text(), /Setup time has ended/); assert.equal(f.tree.root.findAllByType('QR').length, 1); await f.close();
});
test('disable asks for current password and second factor, uses stable idempotency token and switches OFF only on success', async () => {
  const f = await fixture({ api: { async loadPatientAuthenticatorStatus() { return { available: true, enabled: true, recoveryCodesRemaining: 8 }; } } });
  await f.toggle(); assert.match(f.text(), /Turn off authenticator/); await f.type('Current password for authenticator', 'synthetic'); await f.type('Authenticator verification code', '123456'); await f.tap('Turn off');
  const call = f.calls.find(value => value[0] === 'disable'); assert.equal(call[2].currentPassword, 'synthetic'); assert.match(call[3], /^[a-f0-9]{64}$/);
  assert.equal(f.tree.root.findByType('Switch').props.value, false); await f.close();
});
test('Google-linked setup opens the real QR automatically without another Google sign-in', async () => {
  const f = await fixture({ session: { authProviderId: 'google.com' } }); await f.toggle();
  assert.equal(f.calls[0][0], 'setup'); assert.deepEqual(JSON.parse(JSON.stringify(f.calls[0][2])), { useRecentSignIn: true });
  assert.equal(f.calls.some(call => call[0] === 'google-confirm'), false);
  assert.equal(f.button('Continue to QR code'), undefined); assert.equal(f.button('Confirm Google account'), undefined);
  assert.equal(f.tree.root.findByType('QR').props.value, setup.uri); assert.doesNotMatch(f.text(), /Step 2 of 2|Scan and verify/);
  assert.equal(f.tree.root.findAllByProps({ accessibilityLabel: 'Current password for authenticator' }).length, 0);
  assert.equal(f.tree.root.findByType('Switch').props.value, false);
  await f.type('Authenticator verification code', '012345'); await f.tap('Verify');
  assert.equal(f.calls.find(call => call[0] === 'enable')[3], '012345');
  assert.equal(f.tree.root.findByType('Switch').props.value, true); await f.close();
});

test('stale Google login offers a fresh sign-in instead of retrying an expired confirmation', async () => {
  const f = await fixture({ session: { authProviderId: 'google.com' }, api: { async startPatientAuthenticatorSetup() {
    throw Object.assign(new Error('Sign in to Alphastar again, then open setup within 5 minutes.'), { code: 'PATIENT_AUTHENTICATOR_RECENT_LOGIN_REQUIRED' });
  } } });
  await f.toggle();
  assert.match(f.text(), /Sign in again with the same Google account/); assert.equal(f.calls.length, 0);
  assert.equal(f.tree.root.findAllByType('QR').length, 0); assert.equal(f.tree.root.findByType('Switch').props.value, false);
  assert.equal(f.button('Try again'), undefined);
  await f.tap('Sign in again');
  assert.deepEqual(f.calls, [['sign-in-again']]);
  assert.equal(f.tree.root.findAllByType('QR').length, 0);
  await f.close();
});

test('automatic QR loading cannot duplicate requests and a storage failure can be retried without Google', async () => {
  let resolve, reject, attempts = 0;
  const f = await fixture({ session: { authProviderId: 'google.com' }, api: { startPatientAuthenticatorSetup() {
    attempts++; return new Promise((done, failed) => { resolve = done; reject = failed; });
  } } });
  await act(() => { void f.tree.root.findByType('Switch').props.onValueChange(); });
  assert.equal(attempts, 1); assert.match(f.text(), /Preparing your personal QR code/);
  await act(() => { void f.tree.root.findByType('Switch').props.onValueChange(); }); assert.equal(attempts, 1);
  await act(() => reject(new Error('Unable to generate your QR code because security storage is unavailable.')));
  assert.match(f.text(), /security storage is unavailable/); assert.ok(f.button('Try again'));
  await act(() => { void f.button('Try again').props.onPress(); }); assert.equal(attempts, 2);
  await act(() => resolve(setup)); assert.equal(f.tree.root.findByType('QR').props.value, setup.uri);
  assert.equal(f.calls.some(call => call[0] === 'google-confirm'), false); await f.close();
});

test('turn-off code and cursor use centered alignment in both sign-in modes without a focused placeholder or native underline', async () => {
  const flatten = value => Array.isArray(value) ? Object.assign({}, ...value.filter(Boolean)) : value;
  for (const authProviderId of ['google.com', 'password']) {
    for (const platform of ['android', 'ios']) {
      const f = await fixture({ platform, width: 280, session: { authProviderId }, api: {
        async loadPatientAuthenticatorStatus() { return { available: true, enabled: true, recoveryCodesRemaining: 8 }; },
      } });
      await f.toggle();
      const input = f.tree.root.findByProps({ accessibilityLabel: 'Authenticator verification code' });
      const expectCentered = () => {
        const style = flatten(input.props.style);
        assert.equal(style.textAlign, 'center'); assert.equal(style.textAlignVertical, 'center'); assert.equal(style.writingDirection, 'ltr');
        assert.equal(style.padding, 12); assert.equal(style.width, '100%');
        assert.equal(input.props.underlineColorAndroid, 'transparent'); assert.equal(input.props.cursorColor, '#087f73');
        assert.equal(input.props.caretHidden, false); assert.equal(input.props.secureTextEntry, false);
        assert.equal(input.props.selection, undefined, 'Native caret selection must not be forcibly reset while editing');
      };
      expectCentered();
      assert.equal(input.props.placeholder, authProviderId === 'google.com' ? '6-digit code' : undefined);
      await act(() => input.props.onFocus());
      expectCentered(); assert.equal(input.props.placeholder, undefined); assert.equal(input.props.value, '');
      await f.type('Authenticator verification code', '01234'); expectCentered(); assert.equal(input.props.value, '01234');
      await act(() => input.props.onBlur()); expectCentered(); assert.equal(input.props.value, '01234');
      await act(() => input.props.onFocus()); assert.equal(input.props.placeholder, undefined);
      assert.equal(f.calls.length, 0, 'Focus, blur and fewer than six digits cannot turn protection off');
      if (authProviderId === 'google.com') {
        await f.tap('Use a recovery code instead'); expectCentered();
        assert.equal(input.props.value, ''); assert.equal(input.props.keyboardType, 'default');
        await f.type('Authenticator verification code', recoveryCodes[0]); expectCentered();
        assert.equal(f.calls.length, 0, 'Recovery mode retains explicit submission');
      } else {
        const password = f.tree.root.findByProps({ accessibilityLabel: 'Current password for authenticator' });
        assert.equal(password.props.secureTextEntry, true, 'Password privacy must remain unchanged');
      }
      assert.equal(f.tree.root.findByType('Switch').props.value, true);
      await f.close();
    }
  }
});
test('Google turn-off automatically verifies the full authenticator code without a Google popup', async () => {
  const f = await fixture({ session: { authProviderId: 'google.com' }, api: { async loadPatientAuthenticatorStatus() { return { available: true, enabled: true, recoveryCodesRemaining: 8 }; } } });
  await f.toggle(); assert.equal(f.calls.length, 0); assert.match(f.text(), /Turn off authenticator/);
  assert.doesNotMatch(f.text(), /No Google confirmation is needed|Protection stays ON until the code is accepted/);
  assert.match(f.text(), /Verification starts automatically after all 6 digits\./);
  await f.type('Authenticator verification code', '01234'); assert.equal(f.calls.length, 0);
  await f.type('Authenticator verification code', '012345');
  assert.equal(f.calls.some(call => call[0] === 'google-confirm'), false);
  const disable = f.calls.find(call => call[0] === 'disable');
  assert.deepEqual(JSON.parse(JSON.stringify(disable[2])), { useCurrentSession: true }); assert.equal(disable[4], '012345');
  assert.equal(f.tree.root.findByType('Switch').props.value, false); await f.close();
});

test('automatic Google turn-off blocks duplicates and stays ON when the code or server update fails', async () => {
  let rejectDisable;
  const f = await fixture({ session: { authProviderId: 'google.com' }, api: {
    async loadPatientAuthenticatorStatus() { return { available: true, enabled: true, recoveryCodesRemaining: 8 }; },
    disablePatientAuthenticator(owner, credential, token, code) { f.calls.push(['disable', token, code]); return new Promise((_, reject) => { rejectDisable = reject; }); },
  } });
  await f.toggle(); await f.type('Authenticator verification code', '012345');
  assert.equal(f.tree.root.findByType('Switch').props.value, true);
  await f.type('Authenticator verification code', '012345');
  assert.equal(f.calls.filter(call => call[0] === 'disable').length, 1);
  const token = f.calls.find(call => call[0] === 'disable')[1];
  await act(async () => rejectDisable(new Error('Incorrect or already-used code')));
  assert.equal(f.tree.root.findByType('Switch').props.value, true); assert.match(f.text(), /already-used/);
  await f.type('Authenticator verification code', '012345'); assert.equal(f.calls.filter(call => call[0] === 'disable').length, 1);
  await f.tap('Turn off'); assert.equal(f.calls.filter(call => call[0] === 'disable').length, 2);
  assert.equal(f.calls.filter(call => call[0] === 'disable')[1][1], token, 'An interrupted operation retains its idempotency token');
  await act(async () => rejectDisable(new Error('Security storage unavailable')));
  assert.equal(f.tree.root.findByType('Switch').props.value, true);
  assert.equal(f.calls.some(call => call[0] === 'google-confirm'), false); await f.close();
});

test('Google turn-off recovery is explicit and never submits a partial recovery code automatically', async () => {
  const f = await fixture({ session: { authProviderId: 'google.com' }, api: { async loadPatientAuthenticatorStatus() { return { available: true, enabled: true, recoveryCodesRemaining: 8 }; } } });
  await f.toggle(); await f.tap('Use a recovery code instead');
  await f.type('Authenticator verification code', '012345'); assert.equal(f.calls.length, 0);
  assert.equal(f.button('Turn off').props.disabled, true);
  await f.type('Authenticator verification code', recoveryCodes[0]); assert.equal(f.calls.length, 0);
  await f.tap('Turn off');
  assert.equal(f.calls.find(call => call[0] === 'disable')[4], recoveryCodes[0]);
  assert.equal(f.calls.some(call => call[0] === 'google-confirm'), false); await f.close();
});

test('failed account confirmation cannot expose a setup key or pretend the QR step succeeded', async () => {
  const f = await fixture({ api: { async startPatientAuthenticatorSetup() { throw new Error('Confirm your original patient account.'); } } });
  await f.toggle(); await f.type('Current password for authenticator', 'synthetic'); await f.tap('Continue to QR code');
  assert.match(f.text(), /Confirm your original patient account/); assert.match(f.text(), /Step 1 of 2/);
  assert.equal(f.tree.root.findAllByType('QR').length, 0); assert.doesNotMatch(f.text(), /Step 2 of 2/); await f.close();
});

test('QR and manual-key layouts fit a narrow phone without changing setup or restoring the removed helper text', async () => {
  const f = await fixture({ width: 280 }); await f.toggle(); await f.type('Current password for authenticator', 'synthetic'); await f.tap('Continue to QR code');
  const qr = f.tree.root.findByType('QR'); assert.ok(qr.props.size + 48 <= 280 - 76);
  assert.equal(qr.props.quietZone, 12); assert.doesNotMatch(f.text(), /Use the rotating code|not your app PIN or an email code|Protection stays OFF until you verify/);
  assert.equal(f.button('Verify').props.disabled, true);
  await f.type('Authenticator verification code', '01a2345x'); assert.equal(f.tree.root.findByType('Input').props.value, '012345');
  assert.equal(f.button('Verify').props.disabled, false);
  await f.tap("Can't scan? Use setup key");
  assert.equal(f.tree.root.findAllByType('QR').length, 0); assert.match(f.text(), /Time based/);
  await f.tap('Copy setup key'); assert.equal(f.calls.at(-1)[1], secret, 'The copied key has no display-only spaces');
  await f.tap('Show QR code'); assert.equal(f.tree.root.findByType('QR').props.value, setup.uri);
  assert.equal(f.tree.root.findByType('Input').props.value, '012345'); assert.equal(f.calls.filter(call => call[0] === 'setup').length, 1);
  assert.equal(f.tree.root.findByType('Switch').props.value, false); await f.close();
});
test('sign-in verification centers the transparent Alphastar logo without date-and-time troubleshooting text', async () => {
  for (const width of [280, 320, 768]) {
    const f = await fixture({ login: true, width });
    const logo = f.tree.root.findByType('Image');
    assert.equal(logo.props.accessibilityLabel, 'Alphastar Clinic logo');
    assert.equal(logo.props.source, 'alphastar-transparent-logo');
    assert.equal(logo.props.resizeMode, 'contain');
    assert.equal(logo.props.style.backgroundColor, 'transparent');
    assert.equal(logo.props.style.alignSelf, 'center');
    assert.equal(logo.props.style.width, logo.props.style.height);
    assert.ok(logo.props.style.width <= width - 44);
    assert.equal(logo.parent.children[0], logo);
    assert.equal(f.tree.root.findAllByType('Icon').length, 0);
    assert.match(f.text(), /Verify your sign-in|Sign-in request expires in/);
    assert.doesNotMatch(f.text(), /Codes not working|automatic date and time/);
    await f.tap('Use a recovery code instead');
    assert.equal(f.tree.root.findByType('Image').props.source, 'alphastar-transparent-logo');
    assert.match(f.text(), /identity-checked recovery/);
    await f.close();
  }
});
test('recovery option has no underline and stays close to Verify and continue with aligned, accessible links', async () => {
  const flatten = value => Array.isArray(value) ? Object.assign({}, ...value.filter(Boolean)) : value;
  for (const width of [280, 320, 768]) {
    const f = await fixture({ login: true, width });
    const verify = f.button('Verify and continue');
    const recovery = f.button('Use a recovery code instead');
    const back = f.button('Back to sign-in');
    const children = recovery.parent.children;
    assert.equal(children.indexOf(recovery), children.indexOf(verify) + 1);
    assert.equal(children.indexOf(back), children.indexOf(recovery) + 1);
    for (const button of [recovery, back]) {
      const style = flatten(button.props.style);
      assert.equal(style.width, '100%'); assert.equal(style.marginTop, 4);
      assert.equal(style.alignItems, 'center'); assert.ok(style.minHeight >= 44);
      assert.equal(flatten(button.findByType('Text').props.style).textAlign, 'center');
    }
    assert.equal(flatten(recovery.findByType('Text').props.style).textDecorationLine, 'none');
    await f.tap('Use a recovery code instead');
    assert.equal(flatten(f.button('Use authenticator code').findByType('Text').props.style).textDecorationLine, 'none');
    assert.equal(f.calls.length, 0, 'Changing recovery mode does not submit a sign-in');
    await f.tap('Use authenticator code');
    await f.tap('Back to sign-in');
    assert.equal(f.calls.at(-1)[0], 'cancel');
    await f.close();
  }
});
test('login accepts leading-zero authenticator codes or recovery codes and hands only verified session to the PIN flow', async () => {
  const f = await fixture({ login: true }); await f.type('6-digit authenticator sign-in code', '012345'); await f.tap('Verify and continue');
  assert.equal(f.calls[0][2], '012345'); assert.equal(f.calls[1][0], 'verified'); assert.equal(f.calls[1][1].idToken, 'approved');
  await f.tap('Use a recovery code instead'); await f.type('Authenticator recovery code', recoveryCodes[0]); await f.tap('Verify and continue');
  assert.equal(f.calls.at(-2)[2], recoveryCodes[0]); await f.close();
});
test('expired login cannot make verification requests; error never reports success', async () => {
  const f = await fixture({ login: true, api: { async verifyPatientAuthenticatorLogin() { throw new Error('Incorrect code'); } } });
  await f.type('6-digit authenticator sign-in code', '012345'); await f.tap('Verify and continue'); assert.match(f.text(), /Incorrect code/); assert.equal(f.calls.length, 0);
  await f.advance(300001); await f.type('6-digit authenticator sign-in code', '012345'); await f.tap('Verify and continue'); assert.equal(f.calls.length, 0); await f.close();
});
