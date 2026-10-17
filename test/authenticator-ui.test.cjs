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
  let time = 1000000, counter = 0;
  class Clock extends Date { static now() { return time; } }
  const api = {
    async loadPatientAuthenticatorStatus() { return { available: true, enabled: false, recoveryCodesRemaining: 0 }; },
    async startPatientAuthenticatorSetup(owner, credential) { calls.push(['setup', owner, credential]); return setup; },
    async enablePatientAuthenticator(owner, token, code) { calls.push(['enable', owner, token, code]); return { enabled: true, recoveryCodes, session: { ...session, idToken: 'approved' } }; },
    async disablePatientAuthenticator(owner, credential, token, code) { calls.push(['disable', owner, credential, token, code]); return { enabled: false, session: { ...session, idToken: 'fresh' } }; },
    async verifyPatientAuthenticatorLogin(challenge, code) { calls.push(['verify-login', challenge, code]); return { ...session, idToken: 'approved' }; }, ...options.api,
  };
  const mod = { exports: {} };
  const component = options.login ? 'AuthenticatorLoginScreen' : 'AuthenticatorSettings';
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(`src/components/${component}.tsx`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, {
    module: mod, exports: mod.exports, Date: Clock, Error,
    setInterval(fn) { timers.add(fn); return fn; }, clearInterval(fn) { timers.delete(fn); },
    require(name) {
      if (name === 'react' || name.startsWith('react/')) return require(name);
      if (name === 'react-native') return { ActivityIndicator: 'Spinner', KeyboardAvoidingView: 'Keyboard', Pressable: 'Button', ScrollView: 'Scroll', Switch: 'Switch', Text: 'Text', TextInput: 'Input', View: 'View', Platform: { OS: 'android' },
        StyleSheet: { create: value => value }, useWindowDimensions: () => ({ width: options.width || 320, height: 568 }),
        AppState: { addEventListener(_, fn) { listeners.add(fn); return { remove() { listeners.delete(fn); } }; } },
        BackHandler: { addEventListener(_, fn) { backs.add(fn); return { remove() { backs.delete(fn); } }; } },
      };
      if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeArea' };
      if (name === 'expo-clipboard') return { async setStringAsync(value) { calls.push(['copy', value]); } };
      if (name === 'expo-crypto') return { randomUUID: () => (++counter).toString(16).padStart(32, '0') };
      if (name === 'react-native-qrcode-svg') return { __esModule: true, default: 'QR' };
      if (name === './AppIcon') return { __esModule: true, default: 'Icon' };
      if (name === './PatientPrivacyBoundary') return { PatientModal: ({ visible, children }) => visible ? children : null };
      if (name === '../lib/api') return api;
      if (name === '../lib/nativeGoogleSignIn') return { async confirmGooglePatientCredential() { calls.push(['google-confirm']); if (options.googleError) throw new Error(options.googleError); return 'fresh-google'; } };
      throw new Error(name);
    },
  });
  let tree;
  const challenge = { challengeToken: 'opaque', expiresIn: 300, email: session.email, authProviderId: 'password' };
  await act(async () => { tree = create(React.createElement(mod.exports.default, {
    session: { ...session, ...options.session }, async onChange(work) { calls.push(['session-change']); return work(session); },
    challenge, async onVerified(value) { calls.push(['verified', value]); }, onCancel() { calls.push(['cancel']); }, ...options.props,
  })); });
  return { tree, calls, api, text: () => JSON.stringify(tree.toJSON()),
    button(label) { return tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === label || node.findAllByType('Text').some(text => text.props.children === label)); },
    async tap(label) { await act(async () => { await this.button(label).props.onPress(); }); },
    async toggle() { await act(() => tree.root.findByType('Switch').props.onValueChange()); },
    async type(label, value) { await act(() => tree.root.findByProps({ accessibilityLabel: label }).props.onChangeText(value)); },
    async advance(ms) { time += ms; await act(() => { for (const listener of listeners) listener('active'); for (const tick of timers) tick(); }); },
    async close() { await act(() => tree.unmount()); assert.equal(timers.size, 0); assert.equal(listeners.size, 0); },
  };
}
test('authenticator is optional and unavailable backend cannot falsely enable the switch', async () => {
  const f = await fixture({ api: { async loadPatientAuthenticatorStatus() { return { available: false, enabled: false, recoveryCodesRemaining: 0 }; } } });
  assert.equal(f.tree.root.findByType('Switch').props.value, false); assert.equal(f.tree.root.findByType('Switch').props.disabled, true);
  await f.toggle(); assert.equal(f.tree.root.findAllByType('Input').length, 0); await f.close();
});
test('cancel clears the password and never enables authenticator; setup supports local QR, manual key and explicit copy on narrow screens', async () => {
  const f = await fixture(); await f.toggle(); await f.type('Current password for authenticator', 'synthetic-password'); await f.tap('Cancel');
  assert.equal(f.calls.length, 0); await f.toggle(); assert.equal(f.tree.root.findByType('Input').props.value, '');
  assert.match(f.text(), /Step 1 of 2/); assert.match(f.text(), /personal setup QR code will appear next/);
  await f.type('Current password for authenticator', 'synthetic-password'); await f.tap('Continue to QR code');
  assert.equal(f.calls[0][0], 'setup'); const qr = f.tree.root.findByType('QR'); assert.equal(qr.props.value, setup.uri); assert.ok(qr.props.size + 48 <= 244);
  assert.match(f.text(), /Step 2 of 2/); assert.match(f.text(), /Connect your authenticator app/);
  await f.tap("Can't scan? Enter the setup key manually"); assert.equal(f.tree.root.findByProps({ accessibilityLabel: 'Authenticator setup key' }).props.children.replace(/ /g, ''), secret); await f.tap('Copy setup key');
  assert.equal(f.calls.at(-1)[1], secret); await f.tap('Show QR code'); assert.equal(f.tree.root.findAllByType('QR').length, 1);
  assert.equal(f.tree.root.findAllByProps({ accessibilityLabel: 'Authenticator setup key' }).length, 0);
  await f.tap('Cancel'); assert.doesNotMatch(f.text(), new RegExp(secret)); assert.equal(f.tree.root.findByType('Switch').props.value, false); await f.close();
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
  assert.equal(f.tree.root.findByType('QR').props.value, setup.uri); assert.match(f.text(), /Step 2 of 2/);
  assert.equal(f.tree.root.findAllByProps({ accessibilityLabel: 'Current password for authenticator' }).length, 0);
  assert.equal(f.tree.root.findByType('Switch').props.value, false);
  await f.type('Authenticator verification code', '012345'); await f.tap('Verify');
  assert.equal(f.calls.find(call => call[0] === 'enable')[3], '012345');
  assert.equal(f.tree.root.findByType('Switch').props.value, true); await f.close();
});

test('stale Google login shows the server requirement without opening Google or inventing a QR', async () => {
  const f = await fixture({ session: { authProviderId: 'google.com' }, api: { async startPatientAuthenticatorSetup() { throw new Error('Sign in to Alphastar again, then open setup within 5 minutes.'); } } });
  await f.toggle();
  assert.match(f.text(), /Sign in to Alphastar again/); assert.equal(f.calls.length, 0);
  assert.equal(f.tree.root.findAllByType('QR').length, 0); assert.equal(f.tree.root.findByType('Switch').props.value, false);
  assert.ok(f.button('Try again')); await f.tap('Cancel'); assert.equal(f.calls.length, 0); await f.close();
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

test('turning Google-account protection OFF still requires explicit current-account confirmation and a second factor', async () => {
  const f = await fixture({ session: { authProviderId: 'google.com' }, api: { async loadPatientAuthenticatorStatus() { return { available: true, enabled: true, recoveryCodesRemaining: 8 }; } } });
  await f.toggle(); assert.equal(f.calls.length, 0); assert.match(f.text(), /Turn off authenticator/);
  await f.type('Authenticator verification code', '012345'); await f.tap('Turn off');
  assert.equal(f.calls[0][0], 'google-confirm'); assert.equal(f.calls.find(call => call[0] === 'disable')[2].googleIdToken, 'fresh-google'); await f.close();
});

test('failed account confirmation cannot expose a setup key or pretend the QR step succeeded', async () => {
  const f = await fixture({ api: { async startPatientAuthenticatorSetup() { throw new Error('Confirm your original patient account.'); } } });
  await f.toggle(); await f.type('Current password for authenticator', 'synthetic'); await f.tap('Continue to QR code');
  assert.match(f.text(), /Confirm your original patient account/); assert.match(f.text(), /Step 1 of 2/);
  assert.equal(f.tree.root.findAllByType('QR').length, 0); assert.doesNotMatch(f.text(), /Step 2 of 2/); await f.close();
});

test('QR and manual-key layouts fit a narrow phone without changing the setup or treating an app PIN as a code', async () => {
  const f = await fixture({ width: 280 }); await f.toggle(); await f.type('Current password for authenticator', 'synthetic'); await f.tap('Continue to QR code');
  const qr = f.tree.root.findByType('QR'); assert.ok(qr.props.size + 48 <= 280 - 76);
  assert.equal(qr.props.quietZone, 12); assert.match(f.text(), /not your app PIN or an email code/);
  assert.equal(f.button('Verify').props.disabled, true);
  await f.type('Authenticator verification code', '01a2345x'); assert.equal(f.tree.root.findByType('Input').props.value, '012345');
  assert.equal(f.button('Verify').props.disabled, false);
  await f.tap("Can't scan? Enter the setup key manually");
  assert.equal(f.tree.root.findAllByType('QR').length, 0); assert.match(f.text(), /Time based/);
  await f.tap('Copy setup key'); assert.equal(f.calls.at(-1)[1], secret, 'The copied key has no display-only spaces');
  await f.tap('Show QR code'); assert.equal(f.tree.root.findByType('QR').props.value, setup.uri);
  assert.equal(f.tree.root.findByType('Input').props.value, '012345'); assert.equal(f.calls.filter(call => call[0] === 'setup').length, 1);
  assert.equal(f.tree.root.findByType('Switch').props.value, false); await f.close();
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
