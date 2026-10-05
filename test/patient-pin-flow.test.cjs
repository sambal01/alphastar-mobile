const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = ['showPinGate', 'finishPatientSignIn', 'activatePatientSession', 'submitPatientPin',
  'completePatientPin', 'finishPinAccountSuccess', 'recoverPatientPin', 'lockPatientIfIdle', 'recordPatientActivity'];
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
  const state = { session: null, gate: null, success: '', error: '', data: null };
  const events = [];
  const c = {
    Error, Date, Platform: { OS: 'android' }, Keyboard: { dismiss() {} }, console: { warn() {} },
    refreshCoordinator: { invalidate() {} },
    authGenerationRef: { current: 0 }, pinRecoveryUidRef: { current: null },
    pinCreatedSessionRef: { current: null }, pinSubmissionRef: { current: false },
    pinGateRef: { current: null }, sessionRef: { current: null }, lastPatientActivityRef: { current: 0 },
    patientPin: {
      has: async () => true,
      set: async (uid, pin) => { events.push(['save-pin', uid, pin]); },
      verify: async (uid, pin) => { events.push(['verify-pin', uid, pin]); },
    },
    setPinGate: value => { state.gate = value; },
    setPinSuccess: value => { state.success = value; },
    setSession: value => { state.session = value; },
    setData: value => { state.data = value; },
    setAuthError: value => { state.error = value; },
    setLoginForm: () => {}, setSignupForm: () => {}, setGoogleProfileForm: () => {},
    setPendingGoogleSession: () => {}, resetOtpState() {},
    setLastSyncedAt() {}, setSyncMessage() {}, setSyncStatus() {}, setScreen() {},
    signupForm: { fullName: 'Test Patient', email: patient.email, password: 'Test-only', phone: '09123456789' },
    googleProfileForm: { fullName: 'Test Patient', phone: '09123456789' },
    signUp: async () => { events.push(['create-email']); return patient; },
    completeGooglePatientProfile: async () => { events.push(['complete-google']); return patient; },
    enqueueAuthStorage: task => task(),
    saveAuthSession: async () => { events.push(['save-session']); },
    loadCachedPatientData: async () => { events.push(['load-data']); return { privateRecord: true }; },
    switchAuthMode: (mode, email) => { events.push(['auth-mode', mode, email]); },
    emptyLoginForm: () => ({ email: '', password: '' }),
    logoutPatient: async () => { c.authGenerationRef.current++; c.sessionRef.current = null; state.session = null; events.push(['logout']); },
    pinNeedsLock: (last, now) => now < last || now - last >= 600_000,
  };
  const actions = vm.runInNewContext(compiled, c);
  return { c, state, events, ...actions };
}

test('normal login does not save a session or load private data until PIN verification succeeds', async () => {
  const f = fixture();
  await f.finishPatientSignIn(patient);
  assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.events.length, 0); assert.equal(f.state.session, null);
  f.c.patientPin.verify = async () => { throw new Error('Incorrect PIN'); };
  await assert.rejects(f.submitPatientPin('000000')); assert.equal(f.events.length, 0);
  f.c.patientPin.verify = async () => {};
  await f.submitPatientPin('123456');
  assert.equal(f.state.session.uid, patient.uid); assert.equal(f.state.gate, null);
  assert.deepEqual(f.events, [['save-session'], ['load-data']]);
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

test('Google signup completes profile then PIN and OK opens PIN login, not Home', async () => {
  const f = fixture(); f.showPinGate({ kind: 'googleSignup', email: patient.email, session: patient });
  await f.submitPatientPin('123456');
  assert.deepEqual(f.events, [['complete-google'], ['save-pin', patient.uid, '123456'], ['save-session']]);
  assert.match(f.state.success, /created successfully/);
  f.finishPinAccountSuccess(); assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.state.session, null);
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

test('Forgot PIN requires a fresh same-account login and never resets a different patient', async () => {
  const f = fixture(); f.showPinGate({ kind: 'unlock', email: patient.email, session: patient });
  await f.recoverPatientPin(); assert.equal(f.c.pinRecoveryUidRef.current, patient.uid);
  assert.match(f.state.error, /Sign in with your password or Google/);
  await f.finishPatientSignIn(patient); assert.equal(f.state.gate.kind, 'setup');
  assert.equal(f.events.some(e => e[0] === 'save-pin'), false);
  const other = fixture(); other.c.pinRecoveryUidRef.current = patient.uid;
  await other.finishPatientSignIn({ ...patient, uid: 'patient-b' });
  assert.equal(other.state.gate.kind, 'unlock'); assert.equal(other.c.pinRecoveryUidRef.current, null);
});

test('existing patients confirm their new PIN and enter Home without another PIN login', async () => {
  const f = fixture(); f.c.patientPin.has = async () => false;
  await f.finishPatientSignIn(patient); assert.equal(f.state.gate.kind, 'setup');
  await f.submitPatientPin('123456'); assert.equal(f.state.gate, null);
  assert.equal(f.state.session.uid, patient.uid);
  assert.deepEqual(f.events, [['save-pin', patient.uid, '123456'], ['save-session'], ['load-data']]);
});

test('PIN recovery confirmation enters Home only after fresh same-account authentication', async () => {
  const f = fixture(); f.showPinGate({ kind: 'unlock', email: patient.email, session: patient });
  await f.recoverPatientPin();
  await f.finishPatientSignIn(patient); assert.equal(f.state.gate.kind, 'setup');
  await f.submitPatientPin('012345');
  assert.equal(f.state.gate, null); assert.equal(f.state.session.uid, patient.uid);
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
