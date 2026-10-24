const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = ['startGoogleSignIn', 'clearGoogleSignInSession', 'logoutPatient', 'finishPatientSignIn',
  'activatePatientSession', 'submitPatientPin', 'completePatientPin', 'setGooglePickerSuppressed',
  'openPatientHomeAfterUnlock', 'openScreen'];
const functions = new Map();
function visit(node) {
  if (ts.isFunctionDeclaration(node) && names.includes(node.name?.text)) {
    functions.set(node.name.text, node.getText(ast));
  }
  ts.forEachChild(node, visit);
}
visit(ast);
for (const name of names) assert.ok(functions.has(name), `${name} must exist in App.tsx`);
const compiled = ts.transpileModule(`${[...functions.values()].join('\n')}\n({${names.join(',')}})`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

function runtime(options = {}) {
  const events = [];
  const state = { error: '', session: null, loading: false, googleAuthLoading: false, googlePickerOpen: false };
  const storage = new Map();
  const mock = { cachedAccount: 'previous-account', choices: ['patient-a', 'patient-b'], ...options };
  const googleModule = {
    GoogleSignin: {
      configure: () => events.push('configure'),
      hasPlayServices: async () => true,
      signOut: async () => {
        events.push('google-sign-out');
        if (mock.signOutError) throw mock.signOutError;
        mock.cachedAccount = null;
      },
      signIn: async () => {
        events.push('google-sign-in');
        if (mock.signInError) throw mock.signInError;
        if (mock.cancelled) return { type: 'cancelled' };
        if (!mock.cachedAccount) {
          events.push('choose-account');
          mock.cachedAccount = mock.choices.shift();
        }
        return { type: 'success', data: { idToken: mock.cachedAccount } };
      },
      getTokens: async () => ({ idToken: mock.cachedAccount }),
    },
    isErrorWithCode: error => Boolean(error?.code),
    statusCodes: { SIGN_IN_CANCELLED: 'cancelled', PLAY_SERVICES_NOT_AVAILABLE: 'no-play-services' },
  };
  const context = {
    recordPatientSignOut: async () => {},
    Error,
    PatientAuthenticatorRequired: class PatientAuthenticatorRequired extends Error {},
    setPendingAuthenticator(value) { state.authenticator = value; },
    Platform: { OS: 'android' },
    screen: 'dashboard',
    loading: false,
    googleAuthLoading: false,
    googleSignInPendingRef: { current: false },
    googlePickerOpenRef: { current: false },
    appStateRef: { current: 'active' },
    logoutPendingRef: { current: false },
    sessionRef: { current: null },
    authGenerationRef: { current: 0 },
    restoredPatientUidRef: { current: null }, recordsStepRef: { current: 0 }, bookingStepRef: { current: 0 },
    pinRecoveryUidRef: { current: null },
    pinCreatedSessionRef: { current: null },
    pinResetTokenRef: { current: '' },
    pinSubmissionRef: { current: false },
    pinUnlockAttemptRef: { current: 0 },
    pinGateRef: { current: null },
    lastPatientActivityRef: { current: 0 },
    lastPatientActivityPersistedRef: { current: 0 },
    PRIVATE_LAST_ACTIVE_KEY: 'last-active',
    privateStoreOptions: {},
    SecureStore: { setItemAsync: async (key, value) => { storage.set(key, value); } },
    patientPin: { has: async () => true, verify: async () => {} },
    patientDrafts: { clearAccount: async () => {} },
    accountPinAccess: { unlock: async () => {} },
    showPinGate: value => { context.pinGateRef.current = value; state.pinGate = value; },
    setPinSuccess() {}, setLoginForm() {},
    googleSignInConfig: { webClientId: 'web-client-id' },
    googleSignInBuildRequiredMessage: 'Native Google sign-in is unavailable',
    getNativeGoogleSignIn: () => {
      if (mock.nativeError) throw mock.nativeError;
      return mock.missingNative ? null : googleModule;
    },
    signInPatientWithGoogleCredential: async token => {
      events.push(`backend:${token}`);
      return { session: { uid: token, email: `${token}@example.test` } };
    },
    saveAuthSession: async session => storage.set('session', session),
    enqueueAuthStorage: task => task(),
    clearAuthSession: async () => {
      events.push('clear-session'); storage.delete('session'); storage.delete('last-active');
    },
    loadCachedPatientData: async () => null,
    patientDataCacheKey: uid => `patient:${uid}`,
    removeCache: async key => { events.push(`clear-cache:${key}`); storage.delete(key); },
    setAuthError: value => { state.error = value; },
    setSession: value => { state.session = value; },
    setLoading: value => { state.loading = value; },
    setGoogleAuthLoading: value => { state.googleAuthLoading = value; },
    setGooglePickerOpen: value => { state.googlePickerOpen = value; },
    setPrivacyCovered: value => { state.privacyCovered = value; },
    friendlyErrorMessage: error => error.message,
    refreshCoordinator: { invalidate: () => events.push('invalidate-refresh') },
    Keyboard: { dismiss() {} },
    tawkBubbleProgress: { stopAnimation() {}, setValue() {} },
    clinicDate: () => '2026-10-02',
    switchAuthMode() {},
  };
  for (const name of [
    'setData', 'setScreen', 'setRefreshing', 'setShowIntro', 'setTawkBubbleOpen',
    'setHumanSupportBubbleOpen', 'setHumanSupportSummary', 'setCancelTarget',
    'setRescheduleTarget', 'setAppointmentForm', 'setProfileForm', 'setSignupSuccessMessage',
    'setResetSuccessMessage', 'setOtpSentMessage', 'setOpenLatestRecordForEdit',
    'setScheduleHistoryOpen', 'setLastSyncedAt', 'setSyncMessage', 'setSyncStatus',
    'setPendingGoogleSession', 'setGoogleProfileForm', 'setGoogleProfileErrors', 'setAuthMode',
    'setProfileDetailsOpen', 'setRecordsFormOpen', 'setRecordsSavedFormOpen',
    'setRecordsResumeStep', 'setBookingResumeStep',
    'setAppointmentSuccessVisible', 'setLogoutConfirmVisible', 'setTawkPromptVisible',
  ]) context[name] = () => {};
  for (const name of [
    'previousScreenRef', 'medicalHistoryReturnRef', 'medicalHistoryNotificationsReturnRef',
    'medicalHistoryRecordIdRef', 'assistantMedicalRecordReturnRef', 'assistantConversationResumeRef',
    'assistantPrivacyReturnRef', 'scheduleNotificationReturnRef',
  ]) context[name] = { current: null };
  const actions = vm.runInNewContext(compiled, context, { filename: 'App.auth.test.js' });
  return { ...actions, context, state, events, storage, mock, googleModule };
}

test('logout and the next Google button press let the patient select a different account', async () => {
  const r = runtime();
  await r.startGoogleSignIn();
  assert.equal(r.state.session, null);
  assert.equal(r.state.pinGate.session.uid, 'patient-a');
  await r.submitPatientPin('123456');
  assert.equal(r.state.session.uid, 'patient-a');
  r.storage.set('patient:patient-a', { privateRecord: true });

  await r.logoutPatient();
  assert.equal(r.state.session, null);
  assert.equal(r.mock.cachedAccount, null);
  assert.equal(r.storage.has('session'), false);
  assert.equal(r.storage.has('patient:patient-a'), false);

  await r.startGoogleSignIn();
  assert.equal(r.state.session, null);
  assert.equal(r.state.pinGate.session.uid, 'patient-b');
  await r.submitPatientPin('123456');
  assert.equal(r.state.session.uid, 'patient-b');
  assert.deepEqual(r.events.filter(event => event.startsWith('backend:')), ['backend:patient-a', 'backend:patient-b']);
  assert.equal(r.events.filter(event => event === 'choose-account').length, 2);
});

test('both native cancellation formats leave the patient logged out and allow another attempt', async () => {
  for (const options of [{ cancelled: true }, { signInError: Object.assign(new Error('Cancelled'), { code: 'cancelled' }) }]) {
    const r = runtime(options);
    await r.startGoogleSignIn();
    assert.equal(r.state.session, null);
    assert.equal(r.storage.has('session'), false);
    assert.equal(r.events.some(event => event.startsWith('backend:')), false);
    assert.equal(r.state.error, '');
    assert.equal(r.state.loading, false);
    assert.equal(r.state.googleAuthLoading, false);
    assert.equal(r.state.googlePickerOpen, false);
    assert.equal(r.context.googleSignInPendingRef.current, false);
    r.mock.cancelled = false;
    r.mock.signInError = null;
    await r.startGoogleSignIn();
    assert.equal(r.state.pinGate.session.uid, 'patient-a');
    assert.equal(r.state.session, null);
  }
});

test('Google chooser suppresses the logo privacy cover only during the public login flow', async () => {
  const r = runtime();
  await r.startGoogleSignIn();
  assert.equal(r.state.googlePickerOpen, false);
  assert.match(source, /privacyCovered\s*&&\s*Platform\.OS\s*!==\s*"web"\s*&&\s*\(session\s*\|\|\s*pinGate\s*\|\|\s*pinRecoveryOpen\)/);
  assert.equal(r.context.googlePickerOpenRef.current, false);
  assert.equal(r.state.privacyCovered, false);
  assert.match(functions.get('startGoogleSignIn'), /setGooglePickerSuppressed\(true\)[\s\S]*GoogleSignin\.signIn\(\)[\s\S]*setGooglePickerSuppressed\(false\)/);
});

test('returning Google patients with cleared device storage must unlock or recover, not create a PIN', async () => {
  const r = runtime();
  r.context.patientPin.has = async () => false;
  await r.startGoogleSignIn();
  assert.equal(r.state.pinGate.kind, 'unlock');
  assert.equal(r.state.pinGate.session.uid, 'patient-a');
  assert.equal(r.state.session, null);
  assert.equal(r.storage.get('session').uid, 'patient-a');
  assert.equal(r.storage.get('last-active'), '0');
});

test('a failed Google session reset does not silently sign in the previous account', async () => {
  const r = runtime({ signOutError: new Error('Could not clear Google session') });
  await r.startGoogleSignIn();
  assert.equal(r.events.includes('google-sign-in'), false);
  assert.equal(r.state.session, null);
  assert.equal(r.storage.has('session'), false);
  assert.equal(r.state.error, 'Could not clear Google session');
  assert.equal(r.context.googleSignInPendingRef.current, false);
  r.mock.signOutError = null;
  await r.startGoogleSignIn();
  assert.equal(r.state.pinGate.session.uid, 'patient-a');
  assert.equal(r.state.session, null);
});

test('rapid taps before React updates its loading state open only one account picker', async () => {
  const r = runtime();
  const first = r.startGoogleSignIn();
  const second = r.startGoogleSignIn();
  await Promise.all([first, second]);
  assert.equal(r.events.filter(event => event === 'google-sign-in').length, 1);
  assert.equal(r.events.filter(event => event === 'choose-account').length, 1);
  assert.equal(r.events.filter(event => event.startsWith('backend:')).length, 1);
});

test('Google login waits for logout cleanup to finish before allowing a new attempt', async () => {
  const r = runtime();
  await r.startGoogleSignIn();
  const signOut = r.googleModule.GoogleSignin.signOut;
  let release;
  r.googleModule.GoogleSignin.signOut = async () => {
    await new Promise(resolve => { release = resolve; });
    return signOut();
  };
  const logout = r.logoutPatient();
  await new Promise(setImmediate);
  await r.startGoogleSignIn();
  assert.equal(r.events.filter(event => event === 'google-sign-in').length, 1);
  assert.equal(r.state.session, null);
  release();
  await logout;
  r.googleModule.GoogleSignin.signOut = signOut;
  await r.startGoogleSignIn();
  assert.equal(r.state.pinGate.session.uid, 'patient-b');
  assert.equal(r.state.session, null);
});

test('missing native support or a Google cleanup error still clears the local patient session and records', async () => {
  for (const options of [
    { missingNative: true },
    { nativeError: new Error('Native module unavailable') },
    { signOutError: new Error('Google service unavailable') },
  ]) {
    const r = runtime(options);
    const session = { uid: 'patient-a' };
    r.context.sessionRef.current = session;
    r.state.session = session;
    r.storage.set('session', session);
    r.storage.set('patient:patient-a', { privateRecord: true });
    await r.logoutPatient();
    assert.equal(r.state.session, null);
    assert.equal(r.context.sessionRef.current, null);
    assert.equal(r.storage.size, 0);
    assert.equal(r.state.error, '');
    assert.equal(r.context.logoutPendingRef.current, false);
  }
});
