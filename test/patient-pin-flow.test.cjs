const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = ['showPinGate', 'finishPatientSignIn', 'activatePatientSession', 'submitPatientPin',
  'completePatientPin', 'patientSignupLoginMessage', 'finishPinAccountSuccess', 'recoverPatientPin', 'completePatientPinRecoveryVerification',
  'lockPatientIfIdle', 'recordPatientActivity', 'persistPatientActivity', 'clearAuthSession', 'resetPatientWorkspace', 'closeMedicalForm', 'openScreen',
  'requestPatientLogout', 'cancelPatientLogout', 'confirmPatientLogout'];
const functions = new Map();
function visit(node) {
  if (ts.isFunctionDeclaration(node) && names.includes(node.name?.text)) functions.set(node.name.text, node.getText(ast));
  ts.forEachChild(node, visit);
}
visit(ast);
const compiled = ts.transpileModule([...functions.values()].join('\n') + '\n({' + names.join(',') + '})', {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const patient = { uid: 'patient-a', email: 'patient@example.test', idToken: 'test-token', refreshToken: 'test-refresh' };
function fixture() {
  const state = { session: null, gate: null, success: '', error: '', data: null, recoveryOpen: false, recoveryEmail: '' };
  const events = [];
  const c = {
    Error, Date, Platform: { OS: 'android' }, Keyboard: { dismiss() {} }, console: { warn() {} },
    PRIVATE_SESSION_KEY: 'alphastar.auth.session.v1',
    PRIVATE_LAST_ACTIVE_KEY: 'alphastar.auth.last-active.v1',
    SAVED_SESSION_KEY: 'alphastar-mobile:v1:auth-session',
    ACTIVITY_PERSIST_INTERVAL_MS: 30_000,
    privateStoreOptions: {},
    SecureStore: {
      setItemAsync: async (key, value) => { events.push(['secure-set', key, value]); },
      deleteItemAsync: async key => { events.push(['secure-delete', key]); },
      getItemAsync: async () => null,
    },
    refreshCoordinator: { invalidate() {} }, logoutPendingRef: { current: false },
    authGenerationRef: { current: 0 }, pinRecoveryUidRef: { current: null },
    pinCreatedSessionRef: { current: null }, pinSubmissionRef: { current: false }, pinUnlockAttemptRef: { current: 0 },
    pinResetTokenRef: { current: '' },
    pinGateRef: { current: null }, sessionRef: { current: null }, lastPatientActivityRef: { current: 0 },
    lastPatientActivityPersistedRef: { current: 0 },
    restoredPatientUidRef: { current: null }, recordsStepRef: { current: 0 },
    setRecordsResumeStep(value) { state.recordsResumeStep = value; },
    bookingStepRef: { current: 0 }, setBookingResumeStep(value) { state.bookingResumeStep = value; },
    patientPin: {
      has: async () => true,
      set: async (uid, pin) => { events.push(['save-pin', uid, pin]); },
      verify: async (uid, pin) => { events.push(['verify-pin', uid, pin]); },
    },
    setPinGate: value => { if (value === null && state.gate?.kind === 'unlock') state.screenWhenUnlocked = state.screen; state.gate = value; },
    setPinRecoveryOpen: value => { state.recoveryOpen = value; },
    setPinRecoveryEmail: value => { state.recoveryEmail = value; },
    setPinRecoveryProvider: value => { state.recoveryProvider = value; },
    setPinSuccess: value => { state.success = value; },
    setSession: value => { state.session = value; },
    setData: value => { state.data = value; },
    setAuthError: value => { state.error = value; },
    setAuthNoticesAccepted: value => { state.authNoticesAccepted = value; },
    setLoginForm: () => {}, setSignupForm: () => {}, setGoogleProfileForm: () => {},
    setPendingGoogleSession: () => {}, resetOtpState() {},
    setLastSyncedAt() {}, setSyncMessage() {}, setSyncStatus() {}, setScreen(value) { state.screen = value; c.screen = value; },
    screen: 'dashboard', previousScreenRef: { current: 'dashboard' }, scheduleNotificationReturnRef: { current: null },
    medicalHistoryReturnRef: { current: null }, medicalHistoryRecordIdRef: { current: null },
    medicalHistoryNotificationsReturnRef: { current: 'dashboard' }, medicalHistoryDetailBackRef: { current: null },
    recordsLeaveRequestRef: { current: null },
    assistantPrivacyReturnRef: { current: null }, assistantMedicalRecordReturnRef: { current: null }, assistantConversationResumeRef: { current: null },
    tawkBubbleProgress: { stopAnimation() {}, setValue(value) { state.chatAnimation = value; } },
    setProfileDetailsOpen(value) { state.profileDetailsOpen = value; }, setRescheduleTarget(value) { state.rescheduleTarget = value; },
    setRecordsFormOpen(value) { state.recordsFormOpen = value; }, setOpenLatestRecordForEdit(value) { state.openLatestRecordForEdit = value; },
    setRecordsExaminationType(value) { state.recordsExaminationType = value; }, setClinicalRecordDetailUid() {},
    setScheduleHistoryOpen(value) { state.scheduleHistoryOpen = value; }, setRecordsSavedFormOpen(value) { state.recordsSavedFormOpen = value; },
    setAppointmentSuccessVisible(value) { state.appointmentSuccessVisible = value; }, setLogoutConfirmVisible(value) { state.logoutConfirmVisible = value; },
    setCancelTarget(value) { state.cancelTarget = value; }, setTawkBubbleOpen(value) { state.tawkBubbleOpen = value; },
    setHumanSupportBubbleOpen(value) { state.humanSupportBubbleOpen = value; }, setTawkPromptVisible(value) { state.tawkPromptVisible = value; },
    signupForm: { fullName: 'Test Patient', email: patient.email, password: 'Test-only', phone: '09123456789' },
    googleProfileForm: { fullName: 'Test Patient', phone: '09123456789' },
    signUp: async () => { events.push(['create-email']); return patient; },
    completeGooglePatientProfile: async () => { events.push(['complete-google']); return patient; },
    enqueueAuthStorage: task => task(),
    saveAuthSession: async () => { events.push(['save-session']); },
    removeCache: async key => { events.push(['remove-cache', key]); },
    loadCachedPatientData: async () => { events.push(['load-data']); return { privateRecord: true }; },
    switchAuthMode: (mode, email) => { events.push(['auth-mode', mode, email]); },
    emptyLoginForm: () => ({ email: '', password: '' }),
    logoutPatient: async () => {
      c.authGenerationRef.current++;
      c.sessionRef.current = null;
      c.pinGateRef.current = null;
      state.session = null; state.gate = null; state.success = '';
      events.push(['logout']);
    },
    pinNeedsLock: (last, now) => now < last || now - last >= 600_000,
  };
  c.accountPinAccess = {
    unlock: (session, pin) => c.patientPin.verify(session.uid, pin),
    enroll: (session, pin) => c.patientPin.set(session.uid, pin),
    recover: (session, pin, token) => {
      if (token !== 'reset-grant') throw new Error('Missing reset grant');
      return c.patientPin.set(session.uid, pin);
    },
  };
  const actions = vm.runInNewContext(compiled, c);
  return { c, state, events, ...actions };
}

test('normal login saves a locked session, then only opens Home after PIN verification', async () => {
  const f = fixture();
  await f.finishPatientSignIn(patient);
  assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.state.session, null);
  assert.deepEqual(f.events, [['save-session'], ['secure-set', 'alphastar.auth.last-active.v1', '0']]);
  f.c.patientPin.verify = async () => { throw new Error('Incorrect PIN'); };
  const eventCountBeforeWrongPin = f.events.length;
  await assert.rejects(f.submitPatientPin('000000')); assert.equal(f.events.length, eventCountBeforeWrongPin);
  f.c.patientPin.verify = async () => {};
  await f.submitPatientPin('123456');
  assert.equal(f.state.session.uid, patient.uid); assert.equal(f.state.gate, null);
  assert.equal(f.state.screen, 'dashboard'); assert.equal(f.state.screenWhenUnlocked, 'dashboard');
  assert.equal(f.events.filter(event => event[0] === 'load-data').length, 1);
  assert.deepEqual(f.events.filter(event => event[0] === 'save-session').length, 2);
  assert.equal(f.events.some(event => event[0] === 'secure-set' && event[2] !== '0'), true);
});

test('email signup creates account only on confirmed PIN and OK returns to regular login', async () => {
  const f = fixture(); f.showPinGate({ kind: 'emailSignup', email: patient.email, registrationToken: 'verified-otp' });
  assert.equal(f.events.length, 0);
  await f.submitPatientPin('012345');
  assert.deepEqual(f.events, [['create-email'], ['save-pin', patient.uid, '012345']]);
  assert.match(f.state.success, /created successfully/); assert.equal(f.state.session, null);
  f.finishPinAccountSuccess(); assert.equal(f.state.gate, null);
  assert.deepEqual(f.events.at(-1), ['auth-mode', 'login', patient.email]);
});

test('an existing account during PIN confirmation offers sign-in without saving a new PIN', async () => {
  for (const [error, guidance] of [
    [new Error('Email is already registered. Please use a different email or login instead.'), /original sign-in method/],
    [Object.assign(new Error('Use Google'), { code: 'PATIENT_SIGNUP_USE_GOOGLE' }), /Continue with Google/],
  ]) {
    const f = fixture();
    f.showPinGate({ kind: 'emailSignup', email: patient.email, registrationToken: 'verified-otp' });
    f.c.signUp = async () => { throw error; };
    await f.submitPatientPin('123456');
    assert.deepEqual(f.events, [['auth-mode', 'login', patient.email]]);
    assert.equal(f.state.gate, null);
    assert.equal(f.state.session, null);
    assert.match(f.state.error, guidance);
  }
});

test('Google signup completes profile then PIN and OK opens PIN login, not Home', async () => {
  const f = fixture(); f.showPinGate({ kind: 'googleSignup', email: patient.email, session: patient });
  f.c.setAuthNoticesAccepted(true);
  await f.submitPatientPin('123456');
  assert.deepEqual(f.events, [['complete-google'], ['save-pin', patient.uid, '123456'], ['save-session']]);
  assert.match(f.state.success, /created successfully/);
  f.finishPinAccountSuccess(); assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.state.session, null);
  assert.equal(f.state.authNoticesAccepted, false);
});

test('a secure-storage failure retries saving the PIN without creating the account again', async () => {
  const f = fixture(); f.showPinGate({ kind: 'emailSignup', email: patient.email });
  const save = f.c.patientPin.set;
  f.c.patientPin.set = async () => { throw new Error('Storage failure'); };
  await assert.rejects(f.submitPatientPin('123456'));
  assert.equal(f.state.success, ''); assert.equal(f.c.pinSubmissionRef.current, false);
  f.c.patientPin.set = save;
  await f.submitPatientPin('123456');
  assert.equal(f.events.filter(e => e[0] === 'create-email').length, 1);
  assert.match(f.state.success, /created successfully/);
});

test('Forgot PIN confirms the new PIN, saves a locked account, and opens PIN login on Continue', async () => {
  const f = fixture(); f.showPinGate({ kind: 'unlock', email: patient.email, session: patient });
  await f.recoverPatientPin();
  assert.equal(f.state.recoveryOpen, true); assert.equal(f.state.recoveryEmail, patient.email);
  assert.equal(f.state.session, null); assert.equal(f.events.some(e => e[0] === 'logout'), false);
  const recovered = { ...patient, idToken: 'recovered-token', refreshToken: 'recovered-refresh' };
  let savedSession;
  f.c.saveAuthSession = async session => { savedSession = session; f.events.push(['save-session']); };
  f.completePatientPinRecoveryVerification({ ...recovered, pinResetToken: 'reset-grant' });
  assert.equal(f.state.recoveryOpen, false); assert.equal(f.state.gate.kind, 'pinRecovery');
  await f.submitPatientPin('012345');
  assert.deepEqual(f.events, [
    ['save-pin', patient.uid, '012345'],
    ['secure-set', 'alphastar.auth.last-active.v1', '0'],
    ['save-session'],
  ]);
  assert.equal(savedSession.uid, patient.uid);
  assert.equal(savedSession.idToken, recovered.idToken);
  assert.equal(savedSession.refreshToken, recovered.refreshToken);
  assert.equal(Object.hasOwn(savedSession, 'pinResetToken'), false, 'One-use reset grant is never persisted');
  assert.equal(f.state.gate.kind, 'pinRecovery'); assert.equal(f.state.session, null);
  assert.match(f.state.success, /PIN was successfully changed/);
  f.finishPinAccountSuccess();
  assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.state.session, null);
  assert.equal(f.state.gate.session.idToken, recovered.idToken);
  assert.equal(f.state.success, '');
  assert.equal(f.events.some(e => e[0] === 'logout' || e[0] === 'auth-mode' || e[0] === 'load-data'), false);
  assert.equal(f.c.pinCreatedSessionRef.current, null);
  assert.equal(f.c.pinResetTokenRef.current, '');
  f.c.patientPin.verify = async () => { throw new Error('Incorrect PIN'); };
  await assert.rejects(f.submitPatientPin('000000'), /Incorrect PIN/);
  assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.state.session, null);
  f.c.patientPin.verify = async () => {};
  await f.submitPatientPin('012345');
  assert.equal(f.state.gate, null);
  assert.equal(f.state.session.idToken, recovered.idToken);
  assert.equal(f.events.filter(e => e[0] === 'load-data').length, 1);
});

test('Forgot PIN keeps the Google identity even when the password account uses the same email', async () => {
  const f = fixture();
  const google = { ...patient, uid: 'google-patient', authProviderId: 'google.com' };
  f.showPinGate({ kind: 'unlock', email: google.email, session: google });
  await f.recoverPatientPin();
  assert.equal(f.state.recoveryProvider, 'google.com');
  assert.equal(f.state.gate.session.uid, google.uid);
  assert.equal(f.state.session, null);
  f.completePatientPinRecoveryVerification({ ...google, pinResetToken: 'reset-grant' });
  await f.submitPatientPin('012345');
  f.finishPinAccountSuccess();
  assert.equal(f.state.gate.kind, 'unlock');
  assert.equal(f.state.gate.session.uid, google.uid);
  assert.equal(f.state.gate.session.authProviderId, 'google.com');
  assert.equal(f.state.session, null);
});

test('recovery from an idle lock uses the recovered session, not the previous active tokens', async () => {
  const f = fixture();
  f.c.sessionRef.current = patient; f.state.session = patient; f.state.data = { privateRecord: true };
  f.c.lastPatientActivityRef.current = Date.now();
  f.showPinGate({ kind: 'unlock', email: patient.email, session: patient });
  const recovered = { ...patient, idToken: 'fresh-token', refreshToken: 'fresh-refresh' };
  f.completePatientPinRecoveryVerification({ ...recovered, pinResetToken: 'reset-grant' });
  await f.submitPatientPin('123456');
  assert.equal(f.state.session, null); assert.equal(f.c.sessionRef.current, null);
  assert.equal(f.state.data, null); assert.equal(f.c.lastPatientActivityRef.current, 0);
  f.finishPinAccountSuccess();
  await f.submitPatientPin('123456');
  assert.equal(f.state.session.idToken, recovered.idToken);
  assert.equal(f.c.sessionRef.current.refreshToken, recovered.refreshToken);
});

test('recovery can retry a session-storage failure without losing its reset grant', async () => {
  const f = fixture();
  f.completePatientPinRecoveryVerification({ ...patient, pinResetToken: 'reset-grant' });
  const saveSession = f.c.saveAuthSession;
  f.c.saveAuthSession = async () => { throw new Error('Storage failure'); };
  await assert.rejects(f.submitPatientPin('123456'), /Storage failure/);
  assert.equal(f.state.success, ''); assert.equal(f.state.session, null);
  assert.equal(f.state.gate.kind, 'pinRecovery');
  assert.equal(f.c.pinResetTokenRef.current, 'reset-grant');
  assert.deepEqual(f.events.at(-1), ['secure-set', 'alphastar.auth.last-active.v1', '0']);
  f.c.saveAuthSession = saveSession;
  await f.submitPatientPin('123456');
  f.finishPinAccountSuccess();
  assert.equal(f.state.gate.kind, 'unlock');
});

test('logout during recovery confirmation cannot save or reopen the recovered account', async () => {
  const f = fixture(); let finish;
  f.completePatientPinRecoveryVerification({ ...patient, pinResetToken: 'reset-grant' });
  f.c.patientPin.set = () => new Promise(resolve => { finish = resolve; });
  const pending = f.submitPatientPin('123456');
  await f.c.logoutPatient(); finish(); await pending;
  assert.equal(f.state.session, null); assert.equal(f.state.gate, null); assert.equal(f.state.success, '');
  assert.equal(f.events.some(e => e[0] === 'save-session' || e[0] === 'secure-set'), false);
});

test('logout before a queued recovery write prevents restoring a stale session', async () => {
  const f = fixture(); let runStorage;
  f.completePatientPinRecoveryVerification({ ...patient, pinResetToken: 'reset-grant' });
  f.c.enqueueAuthStorage = task => new Promise(resolve => {
    runStorage = async () => { await task(); resolve(); };
  });
  const pending = f.submitPatientPin('123456');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof runStorage, 'function');
  await f.c.logoutPatient(); await runStorage(); await pending;
  assert.equal(f.state.session, null); assert.equal(f.state.gate, null); assert.equal(f.state.success, '');
  assert.equal(f.events.some(e => e[0] === 'save-session' || e[0] === 'secure-set'), false);
});

test('cleared device storage never silently creates or replaces a returning patient PIN', async () => {
  const f = fixture(); f.c.patientPin.has = async () => false;
  f.c.patientPin.verify = async () => { throw new Error('Your saved PIN is missing on this device. Use Forgot PIN.'); };
  await f.finishPatientSignIn(patient);
  assert.equal(f.state.gate.kind, 'unlock');
  await assert.rejects(f.submitPatientPin('123456'), /Use Forgot PIN/);
  assert.equal(f.state.session, null);
  assert.equal(f.state.gate.kind, 'unlock');
  assert.equal(f.events.filter(e => e[0] === 'save-pin').length, 0, 'No replacement PIN is created');
  assert.equal(f.events.filter(e => e[0] === 'load-data').length, 0, 'Private data remains gated');
  await f.recoverPatientPin();
  assert.equal(f.state.recoveryOpen, true);
  assert.equal(f.state.recoveryEmail, patient.email);
});

test('returning patients cannot be routed into PIN creation by a local-storage lookup failure', async () => {
  const f = fixture();
  f.c.patientPin.has = async () => { throw new Error('Secure storage unavailable'); };
  await f.finishPatientSignIn(patient);
  assert.equal(f.state.gate.kind, 'unlock');
  assert.equal(f.state.session, null);
  assert.deepEqual(f.events, [['save-session'], ['secure-set', 'alphastar.auth.last-active.v1', '0']]);
});

test('setup remains locked if the PIN cannot be saved, then allows retry', async () => {
  const f = fixture(); f.showPinGate({ kind: 'setup', email: patient.email, session: patient });
  const savePin = f.c.patientPin.set;
  f.c.patientPin.set = async () => { throw new Error('Storage failure'); };
  await assert.rejects(f.submitPatientPin('123456'), /Storage failure/);
  assert.equal(f.state.session, null); assert.equal(f.state.gate.kind, 'setup');
  assert.equal(f.c.pinSubmissionRef.current, false);
  f.c.patientPin.set = savePin;
  await f.submitPatientPin('123456');
  assert.equal(f.state.gate, null); assert.equal(f.state.session.uid, patient.uid);
});

test('opening Home after a verified PIN does not wait for session persistence', async () => {
  const f = fixture(); f.showPinGate({ kind: 'unlock', email: patient.email, session: patient });
  f.c.saveAuthSession = async () => { throw new Error('Offline storage failure'); };
  await f.submitPatientPin('123456');
  assert.equal(f.state.gate, null); assert.equal(f.state.session.uid, patient.uid);
});

test('logout during setup confirmation cannot reopen the patient session', async () => {
  const f = fixture(); let finish;
  f.showPinGate({ kind: 'setup', email: patient.email, session: patient });
  f.c.patientPin.set = () => new Promise(resolve => { finish = resolve; });
  const pending = f.submitPatientPin('123456');
  await f.c.logoutPatient(); finish(); await pending;
  assert.equal(f.state.session, null);
  assert.equal(f.events.some(e => e[0] === 'save-session'), false);
});

test('first touch after expiry locks before it can extend the idle deadline', () => {
  const f = fixture(); f.c.sessionRef.current = patient;
  f.c.lastPatientActivityRef.current = Date.now() - 600_001;
  const previous = f.c.lastPatientActivityRef.current;
  f.recordPatientActivity(); assert.equal(f.state.gate.kind, 'unlock');
  assert.equal(f.c.lastPatientActivityRef.current, previous);
});

test('duplicate submissions and logout during async account creation cannot enter Home', async () => {
  const f = fixture(); let finish;
  f.showPinGate({ kind: 'emailSignup', email: patient.email });
  f.c.signUp = () => new Promise(resolve => { finish = resolve; });
  const first = f.submitPatientPin('123456');
  await assert.rejects(f.submitPatientPin('123456'), /Please wait/);
  await f.c.logoutPatient(); finish(patient); await first;
  assert.equal(f.state.session, null); assert.equal(f.state.success, '');
  assert.equal(f.c.pinCreatedSessionRef.current, null);
});

test('the ten-minute idle PIN unlock returns every previous form to Home before removing the gate, without reloading the account or clearing drafts', async () => {
  for (const previous of ['records', 'appointments', 'reschedule', 'profile', 'securitySettings', 'schedule', 'notifications', 'privacyPolicy', 'chat', 'humanSupport']) {
    const f = fixture(); const savedData = { privateRecord: true };
    f.c.sessionRef.current = patient; f.state.session = patient; f.state.data = savedData;
    f.c.setScreen(previous); f.c.lastPatientActivityRef.current = Date.now() - 600000;
    const draft = { notes: 'Unfinished appointment notes', studentName: 'Draft Patient' };
    f.state.draft = draft;
    f.state.profileDetailsOpen = true; f.state.recordsFormOpen = true; f.state.scheduleHistoryOpen = true;
    f.state.recordsSavedFormOpen = true; f.state.appointmentSuccessVisible = true; f.state.logoutConfirmVisible = true;
    f.state.cancelTarget = { id: 'appointment' }; f.state.rescheduleTarget = { id: 'appointment' };
    f.state.tawkBubbleOpen = true; f.state.humanSupportBubbleOpen = true; f.state.tawkPromptVisible = true;
    f.c.scheduleNotificationReturnRef.current = { patientId: patient.uid, returnScreen: previous };
    f.c.assistantPrivacyReturnRef.current = { patientId: patient.uid, screen: previous };
    f.lockPatientIfIdle(); assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.state.screen, previous);
    await f.submitPatientPin('012345');
    assert.equal(f.state.screen, 'dashboard'); assert.equal(f.state.screenWhenUnlocked, 'dashboard'); assert.equal(f.state.gate, null);
    for (const flag of ['profileDetailsOpen', 'recordsFormOpen', 'scheduleHistoryOpen', 'recordsSavedFormOpen', 'appointmentSuccessVisible', 'logoutConfirmVisible', 'tawkBubbleOpen', 'humanSupportBubbleOpen', 'tawkPromptVisible']) assert.equal(f.state[flag], false, `${previous}: ${flag}`);
    assert.equal(f.state.rescheduleTarget, null); assert.equal(f.state.cancelTarget, null); assert.equal(f.state.chatAnimation, 0);
    assert.equal(f.c.previousScreenRef.current, 'dashboard'); assert.equal(f.c.scheduleNotificationReturnRef.current, null); assert.equal(f.c.assistantPrivacyReturnRef.current, null);
    assert.equal(f.state.session, patient); assert.equal(f.state.data, savedData); assert.equal(f.state.draft, draft);
    assert.equal(f.events.some(event => ['save-session', 'load-data', 'remove-cache', 'logout'].includes(event[0])), false);
    assert.equal(f.events.some(event => event[0] === 'secure-set' && Number(event[2]) > 0), true);
  }
});

test('wrong PIN or logout during idle verification never navigates to Home or dismisses the gate early', async () => {
  const f = fixture(); f.c.sessionRef.current = patient; f.state.session = patient; f.c.setScreen('records');
  f.showPinGate({ kind: 'unlock', email: patient.email, session: patient });
  f.c.patientPin.verify = async () => { throw new Error('Incorrect PIN'); };
  await assert.rejects(f.submitPatientPin('000000'), /Incorrect PIN/);
  assert.equal(f.state.screen, 'records'); assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.state.screenWhenUnlocked, undefined);
  let finish; f.c.patientPin.verify = () => new Promise(resolve => { finish = resolve; });
  const pending = f.submitPatientPin('012345'); assert.equal(f.state.screen, 'records');
  await f.c.logoutPatient(); finish(); await pending;
  assert.equal(f.state.session, null); assert.equal(f.state.screen, 'records');
});

test('an idle unlock cannot clear or replace the stored SMPE, profile, booking or reschedule drafts', () => {
  for (const name of ['resetPatientWorkspace', 'closeMedicalForm', 'openScreen', 'completePatientPin']) {
    assert.doesNotMatch(functions.get(name), /patientDrafts\.(clearAccount|remove)|clear\w*Draft\(|setAppointmentForm\(|setProfileForm\(/);
  }
});

test('normal form navigation waits for the draft decision but a successful PIN unlock closes the form', async () => {
  const f = fixture();
  f.c.sessionRef.current = patient;
  f.state.session = patient;
  f.c.setScreen('records');
  f.c.setRecordsFormOpen(true);
  let confirmLeave;
  f.c.recordsLeaveRequestRef.current = leave => { confirmLeave = leave; };
  f.openScreen('profile');
  assert.equal(f.state.screen, 'records');
  assert.equal(f.state.recordsFormOpen, true);
  confirmLeave();
  assert.equal(f.state.screen, 'profile');
  assert.equal(f.state.recordsFormOpen, false);
  f.c.setScreen('records');
  f.c.setRecordsFormOpen(true);
  f.c.recordsLeaveRequestRef.current = () => assert.fail('PIN unlock must not ask to leave the previous form');
  f.showPinGate({ kind: 'unlock', email: patient.email, session: patient });
  await f.submitPatientPin('012345');
  assert.equal(f.state.screen, 'dashboard');
  assert.equal(f.state.recordsFormOpen, false);
  assert.equal(f.c.recordsLeaveRequestRef.current, null);
});

test('PIN logout confirmation opens without signing out; No keeps the same account and locked screen', () => {
  const f = fixture(); const draft = { notes: 'Unfinished booking' };
  f.c.sessionRef.current = patient; f.state.session = patient; f.state.draft = draft;
  f.showPinGate({ kind: 'unlock', email: patient.email, session: patient });
  const gate = f.state.gate;
  const generation = f.c.authGenerationRef.current;
  f.requestPatientLogout();
  assert.equal(f.c.authGenerationRef.current, generation, 'Opening the popup does not invalidate unrelated account refreshes');
  assert.equal(f.state.logoutConfirmVisible, true); assert.equal(f.state.gate, gate);
  assert.equal(f.state.session, patient); assert.equal(f.state.draft, draft); assert.deepEqual(f.events, []);
  f.cancelPatientLogout();
  assert.equal(f.state.logoutConfirmVisible, false); assert.equal(f.state.gate, gate);
  assert.equal(f.state.session, patient); assert.equal(f.state.draft, draft); assert.deepEqual(f.events, []);
});

test('opening PIN logout confirmation cancels a late unlock instead of closing the popup or entering Home', async () => {
  for (const alreadyActive of [false, true]) {
    const f = fixture(); let finish;
    if (alreadyActive) { f.c.sessionRef.current = patient; f.state.session = patient; }
    f.c.setScreen('records'); f.showPinGate({ kind: 'unlock', email: patient.email, session: patient });
    f.c.patientPin.verify = () => new Promise(resolve => { finish = resolve; });
    const pending = f.submitPatientPin('012345');
    f.requestPatientLogout(); finish(); await pending;
    assert.equal(f.state.logoutConfirmVisible, true); assert.equal(f.state.gate.kind, 'unlock');
    assert.equal(f.state.screen, 'records'); assert.equal(f.state.session, alreadyActive ? patient : null);
    assert.equal(f.events.some(event => ['save-session', 'load-data', 'logout'].includes(event[0])), false);
    f.cancelPatientLogout();
    f.c.patientPin.verify = async () => {}; await f.submitPatientPin('012345');
    assert.equal(f.state.screen, 'dashboard'); assert.equal(f.state.gate, null);
  }
});

test('Yes confirms logout from the PIN screen and a late PIN check cannot revive the account', async () => {
  const f = fixture(); let finish;
  f.showPinGate({ kind: 'unlock', email: patient.email, session: patient });
  f.c.patientPin.verify = () => new Promise(resolve => { finish = resolve; });
  const pending = f.submitPatientPin('012345'); f.requestPatientLogout(); f.confirmPatientLogout();
  assert.equal(f.state.logoutConfirmVisible, false); assert.equal(f.state.gate, null); assert.equal(f.state.session, null);
  assert.equal(f.events.filter(event => event[0] === 'logout').length, 1);
  finish(); await pending;
  assert.equal(f.state.session, null); assert.equal(f.events.some(event => event[0] === 'load-data'), false);
});

test('Profile logout confirmation does not invalidate a session until Yes, and pending logout ignores repeat requests', () => {
  const f = fixture(); f.c.sessionRef.current = patient; f.state.session = patient;
  const generation = f.c.authGenerationRef.current;
  f.requestPatientLogout(); assert.equal(f.c.authGenerationRef.current, generation);
  f.cancelPatientLogout(); assert.equal(f.state.session, patient); assert.deepEqual(f.events, []);
  f.c.logoutPendingRef.current = true;
  f.requestPatientLogout(); f.confirmPatientLogout();
  assert.equal(f.state.logoutConfirmVisible, false); assert.deepEqual(f.events, []);
});
