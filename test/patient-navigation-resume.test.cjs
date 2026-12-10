const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { examinationDraftName } = require('./helpers/examinations.cjs');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const compile = code => ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText;
function load(file) {
  const mod = { exports: {} };
  vm.runInNewContext(compile(fs.readFileSync(file, 'utf8')), { module: mod, exports: mod.exports });
  return mod.exports;
}
const { patientNavigation } = load('src/lib/patientNavigation.ts');
const { shouldRequirePinOnResume, pinNeedsLock } = load('src/lib/pinVault.ts');
const { createPatientDraftStore } = load('src/lib/patientDraftStore.ts');
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = ['persistPatientNavigation', 'restorePatientNavigation', 'resumeSavedPatientSession',
  'handlePatientAppStateChange', 'showPinGate', 'lockPatientIfIdle', 'persistPatientActivity'];
const functions = new Map();
function walk(node) {
  if (ts.isFunctionDeclaration(node) && names.includes(node.name?.text)) functions.set(node.name.text, node.getText(ast));
  ts.forEachChild(node, walk);
}
walk(ast);
assert.equal(functions.size, names.length);
const code = compile([...functions.values()].join('\n') + '\n({' + names.join(',') + '})');
const patient = { uid: 'patient-a', email: 'fictional@example.test', idToken: 'test-only', refreshToken: 'test-only' };
function fixture(saved = {}, options = {}) {
  const events = [], state = { screen: 'dashboard', session: null, gate: null, resumeVersion: 0 };
  let now = 1_800_000_000_000;
  const disk = new Map();
  const drafts = options.drafts || createPatientDraftStore({
    read: async key => disk.get(key) || null, write: async (key, value) => disk.set(key, value),
    remove: async key => disk.delete(key), keys: async () => [...disk.keys()],
  }, () => now);
  if (!options.drafts) drafts.save(patient.uid, 'navigation', patientNavigation(saved));
  const ctx = {
    Date: { now: () => now }, Platform: { OS: 'android' }, Keyboard: { dismiss() {} }, console: { warn() {} },
    patientNavigation, examinationDraftName, shouldRequirePinOnResume, pinNeedsLock, patientDrafts: drafts,
    patientNavigationRef: { current: patientNavigation(saved) }, restoredPatientUidRef: { current: null },
    sessionRef: { current: null }, pinGateRef: { current: null }, logoutPendingRef: { current: false },
    appStateRef: { current: 'active' }, googlePickerOpenRef: { current: false },
    recordRemotePatientActivity() { events.push(['remote-activity']); },
    lastPatientActivityRef: { current: now }, lastPatientActivityPersistedRef: { current: 0 },
    previousScreenRef: { current: 'dashboard' }, medicalHistoryReturnRef: { current: null },
    medicalHistoryNotificationsReturnRef: { current: 'dashboard' }, medicalHistoryRecordIdRef: { current: null },
    scheduleNotificationReturnRef: { current: null }, recordsStepRef: { current: 0 }, bookingStepRef: { current: 0 },
    refreshCoordinator: { invalidate() { events.push(['invalidate']); } },
    ACTIVITY_PERSIST_INTERVAL_MS: 30_000, PRIVATE_LAST_ACTIVE_KEY: 'activity', privateStoreOptions: {},
    enqueueAuthStorage: async task => task(), SecureStore: { setItemAsync: async (...args) => events.push(['activity', ...args]) },
    loadCachedPatientData: options.loadCache || (async () => options.cache || { appointments: [{ id: 'a' }], records: [], cachedAt: 'cached' }),
    setPinGate(value) { state.gate = value; }, setScreen(value) { state.screen = value; events.push(['screen', value]); },
    setSession(value) { state.session = value; }, setShowIntro(value) { state.intro = value; },
    setData(value) { state.data = value; }, setLastSyncedAt() {}, setSyncMessage() {}, setSyncStatus() {},
    setRecordsExaminationType(value) { state.examinationType = value; },
    setRecordsResumeStep(value) { state.smpeStep = value; }, setBookingResumeStep(value) { state.bookingStep = value; },
    setProfileDetailsOpen(value) { state.profileDetailsOpen = value; }, setRecordsFormOpen(value) { state.recordsFormOpen = value; },
    setRecordsSavedFormOpen(value) { state.recordsSavedFormOpen = value; }, setScheduleHistoryOpen(value) { state.scheduleHistoryOpen = value; },
    setRescheduleTarget(value) { state.rescheduleTarget = value; }, setGooglePickerSuppressed(value) { ctx.googlePickerOpenRef.current = value; },
    setPrivacyCovered(value) { state.covered = value; }, setResumeVersion(update) { state.resumeVersion = update(state.resumeVersion); },
  };
  return { ctx, state, events, drafts, disk, now: () => now, advance: ms => { now += ms; }, ...vm.runInNewContext(code, ctx) };
}

test('navigation metadata whitelists pages and excludes answers, passwords, PINs and OTPs', () => {
  const nav = patientNavigation({ screen: 'records', recordsFormOpen: true, smpeStep: 2,
    password: 'private', pin: '123456', otp: '987654', answers: { secret: true }, profileDetailsOpen: true });
  assert.equal(nav.screen, 'records'); assert.equal(nav.smpeStep, 2); assert.equal(nav.profileDetailsOpen, false);
  assert.doesNotMatch(JSON.stringify(nav), /private|123456|987654|secret|answers|password/);
  for (const malformed of [null, false, [], { screen: 'admin', smpeStep: 99 }, { screen: 'records', recordsFormOpen: 'true' }]) {
    const result = patientNavigation(malformed); assert.equal(result.smpeStep, 0); assert.equal(result.recordsFormOpen, false);
  }
  assert.equal(patientNavigation({ screen: 'records', recordsFormOpen: true, smpeStep: 99 }).smpeStep, 1);
  assert.equal(patientNavigation({ screen: 'records', recordsFormOpen: true, smpeStep: 5 }).smpeStep, 1);
  assert.equal(patientNavigation({ screen: 'appointments', bookingStep: 4 }).bookingStep, 0);
  assert.equal(patientNavigation({ screen: 'appointments', bookingStep: 5 }).bookingStep, 0);
});

test('ten-second Home-button/app-switch round trips preserve every mounted patient form without navigating', async () => {
  for (const screen of ['dashboard', 'clinicalHistory', 'records', 'profile', 'securitySettings', 'notifications', 'privacyPolicy', 'termsAndConditions', 'chat', 'humanSupport']) {
    const f = fixture({ screen, recordsFormOpen: screen === 'records', smpeStep: 3, profileDetailsOpen: screen === 'profile' });
    f.ctx.sessionRef.current = patient; f.state.session = patient; f.state.screen = screen;
    const editor = { text: 'Unfinished notes', step: 3 }; f.state.editor = editor;
    f.handlePatientAppStateChange('inactive'); f.handlePatientAppStateChange('background');
    assert.equal(f.state.covered, true); f.advance(10_000); f.handlePatientAppStateChange('active');
    assert.equal(f.state.covered, false); assert.equal(f.state.screen, screen); assert.equal(f.state.gate, null);
    assert.equal(f.state.editor, editor); assert.equal(f.state.session, patient);
    assert.equal(f.events.some(event => event[0] === 'screen'), false);
    await f.drafts.flush(); assert.equal((await f.drafts.read(patient.uid, 'navigation')).screen, screen);
    assert.equal(f.events.filter(event => event[0] === 'activity').length, 1, 'background timestamp is written once');
  }
});

test('legacy saved-form preview resumes Patient Information while explicit History details retain their selected record', async () => {
  for (const examinationType of ['smape', 'mape']) {
    const saved = { screen: 'records', recordsFormOpen: true, recordsSavedFormOpen: true, examinationType, smpeStep: 6 };
    assert.equal(patientNavigation(saved).smpeStep, 1);
    const f = fixture(saved);
    await f.resumeSavedPatientSession(patient, f.now() - 10_000, () => true);
    assert.equal(f.state.smpeStep, 1);
    assert.equal(f.state.examinationType, examinationType);
    for (const destination of ['profile', 'notifications']) {
      const history = patientNavigation({ ...saved, medicalHistoryReturn: destination, medicalHistoryRecordId: 'exact-' + examinationType });
      assert.equal(history.smpeStep, 6);
      assert.equal(history.medicalHistoryRecordId, 'exact-' + examinationType);
    }
  }
});

test('warm resume at the ten-minute boundary opens the PIN gate without resetting the activity deadline or revealing Home early', () => {
  const f = fixture({ screen: 'records', recordsFormOpen: true, smpeStep: 2 });
  f.ctx.sessionRef.current = patient; f.state.session = patient; f.state.screen = 'records';
  const activity = f.ctx.lastPatientActivityRef.current;
  f.handlePatientAppStateChange('background'); f.advance(600_000); f.handlePatientAppStateChange('active');
  assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.state.screen, 'records');
  assert.equal(f.ctx.lastPatientActivityRef.current, activity); assert.equal(f.events.some(event => event[0] === 'screen'), false);
});

test('a cold restart within ten minutes restores the exact page, editor and form step instead of Home', async () => {
  for (const saved of [
    { screen: 'records', recordsFormOpen: true, recordsSavedFormOpen: true, smpeStep: 3 },
    { screen: 'appointments', bookingStep: 4 }, { screen: 'profile', profileDetailsOpen: true },
    { screen: 'schedule', scheduleHistoryOpen: true, scheduleNotificationReturn: 'profile' },
    { screen: 'reschedule', rescheduleAppointmentId: 'a', scheduleNotificationReturn: 'dashboard' },
    { screen: 'securitySettings' }, { screen: 'termsAndConditions', previousScreen: 'profile' }, { screen: 'notifications', previousScreen: 'profile' },
    { screen: 'records', recordsFormOpen: true, medicalHistoryReturn: 'notifications', medicalHistoryRecordId: 'saved' },
    { screen: 'records', recordsFormOpen: true, smpeStep: 6, medicalHistoryReturn: 'profile', medicalHistoryRecordId: 'older-smpe' },
    { screen: 'records', recordsFormOpen: true, smpeStep: 6, medicalHistoryReturn: 'notifications', medicalHistoryRecordId: 'notified-smpe' },
  ]) {
    const f = fixture(saved); await f.drafts.flush();
    // A new store represents a genuinely new JS process, not a memory peek.
    const restarted = createPatientDraftStore({ read: async key => f.disk.get(key), write: async () => {}, remove: async () => {}, keys: async () => [...f.disk.keys()] }, f.now);
    f.ctx.patientDrafts = restarted;
    await f.resumeSavedPatientSession(patient, f.now() - 10_000, () => true);
    assert.equal(f.state.screen, patientNavigation(saved).screen); assert.equal(f.state.session, patient); assert.equal(f.state.gate, null);
    assert.equal(f.state.smpeStep, patientNavigation(saved).smpeStep);
    assert.equal(f.state.bookingStep, patientNavigation(saved).bookingStep);
    assert.equal(f.state.profileDetailsOpen, saved.profileDetailsOpen === true);
    assert.equal(f.state.recordsFormOpen, saved.recordsFormOpen === true);
    assert.equal(f.ctx.restoredPatientUidRef.current, patient.uid);
    assert.equal(f.ctx.medicalHistoryReturnRef.current, saved.medicalHistoryReturn || null);
    assert.equal(f.ctx.medicalHistoryRecordIdRef.current, saved.medicalHistoryRecordId || null);
  }
});

test('expired, missing, future and locked cold-start timestamps never read or restore the previous form', async () => {
  for (const last of [null, 0, Number.NaN, 1_800_000_000_001, 1_800_000_000_000 - 600_000]) {
    const f = fixture({ screen: 'records', recordsFormOpen: true, smpeStep: 3 }, { drafts: { read() { throw new Error('Must not hydrate an expired page'); } } });
    await f.resumeSavedPatientSession(patient, last, () => true);
    assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.state.session, null);
    assert.equal(f.events.some(event => event[0] === 'screen'), false);
  }
});
test('Medical Form history keeps its Medical Form return destination after a cold restart', async () => {
  for (const examinationType of ['smape', 'mape']) for (const smpeStep of [0, 6]) {
    const saved = { screen: 'records', previousScreen: 'dashboard', recordsFormOpen: true, examinationType, smpeStep, medicalHistoryReturn: 'records', medicalHistoryRecordId: smpeStep === 6 ? 'selected-form' : null };
    const f = fixture(saved); await f.drafts.flush();
    f.ctx.patientDrafts = createPatientDraftStore({ read: async key => f.disk.get(key), write: async () => {}, remove: async () => {}, keys: async () => [...f.disk.keys()] }, f.now);
    await f.resumeSavedPatientSession(patient, f.now() - 10_000, () => true);
    assert.equal(f.state.screen, 'records'); assert.equal(f.state.recordsFormOpen, true); assert.equal(f.state.smpeStep, smpeStep);
    assert.equal(f.state.examinationType, examinationType); assert.equal(f.ctx.medicalHistoryReturnRef.current, 'records');
    assert.equal(f.ctx.medicalHistoryRecordIdRef.current, saved.medicalHistoryRecordId);
  }
  assert.equal(patientNavigation({ screen: 'profile', medicalHistoryReturn: 'records' }).medicalHistoryReturn, null, 'History origins are only retained on the records screen');
});

test('opening an older SMPE saves its exact record ID and detail step; detail Back keeps the History destination', async () => {
  const f = fixture({ screen: 'records', recordsFormOpen: true, smpeStep: 0,
    medicalHistoryReturn: 'notifications', medicalHistoryNotificationsReturn: 'profile' });
  f.ctx.sessionRef.current = patient;
  f.ctx.persistPatientNavigation = f.persistPatientNavigation;
  let records;
  const findRecords = node => {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'Records') records = node;
    ts.forEachChild(node, findRecords);
  };
  findRecords(ast); assert.ok(records);
  const callback = name => {
    const attribute = records.attributes.properties.find(item => item.name?.getText(ast) === name);
    assert.ok(attribute?.initializer?.expression, name);
    return vm.runInNewContext(compile(`(${attribute.initializer.expression.getText(ast)})`), f.ctx);
  };
  const select = callback('onHistoryRecordChange'), stepChanged = callback('onStepChange');
  select('older-smpe'); stepChanged(6); await f.drafts.flush();
  let saved = await f.drafts.read(patient.uid, 'navigation');
  assert.equal(saved.medicalHistoryRecordId, 'older-smpe'); assert.equal(saved.smpeStep, 6);
  assert.equal(f.state.smpeStep, 6); assert.equal(saved.medicalHistoryReturn, 'notifications');
  select(null); stepChanged(0); await f.drafts.flush();
  saved = await f.drafts.read(patient.uid, 'navigation');
  assert.equal(saved.medicalHistoryRecordId, null); assert.equal(saved.smpeStep, 0);
  assert.equal(saved.screen, 'records'); assert.equal(saved.recordsFormOpen, true);
  assert.equal(saved.medicalHistoryReturn, 'notifications');
  assert.equal(saved.medicalHistoryNotificationsReturn, 'profile');
});

test('the PIN is rechecked if the ten-minute deadline expires during asynchronous storage hydration', async () => {
  let finish;
  const f = fixture({ screen: 'records', recordsFormOpen: true }, { loadCache: () => new Promise(resolve => { finish = resolve; }) });
  const restoring = f.resumeSavedPatientSession(patient, f.now() - 599_999, () => true);
  f.advance(1); finish({ appointments: [] }); await restoring;
  assert.equal(f.state.gate.kind, 'unlock'); assert.equal(f.state.session, null);
  assert.equal(f.events.some(event => event[0] === 'screen'), false);
});

test('cold-start form answers are hydrated before the editor becomes visible, without submitting or changing them', async () => {
  for (const [screen, form, flags] of [
    ['records', 'smpe', { recordsFormOpen: true, smpeStep: 2 }], ['profile', 'profile', { profileDetailsOpen: true }],
  ]) {
    const reads = [], draft = { notes: 'Unfinished fixture text' };
    const f = fixture({ screen, ...flags });
    f.drafts.save(patient.uid, form, draft); await f.drafts.flush();
    const restarted = createPatientDraftStore({
      read: async key => { reads.push(key); return f.disk.get(key); }, write: async () => {}, remove: async () => {}, keys: async () => [...f.disk.keys()],
    }, f.now);
    f.ctx.patientDrafts = restarted;
    f.ctx.setScreen = value => { assert.equal(restarted.peek(patient.uid, form)?.notes, draft.notes); f.state.screen = value; };
    await f.resumeSavedPatientSession(patient, f.now() - 10_000, () => true);
    assert.equal(f.state.screen, screen); assert.equal(restarted.peek(patient.uid, form).notes, draft.notes);
    assert.equal(reads.length, 2, 'navigation and the relevant form draft are read before showing the editor');
  }
});

test('logout or an unmounted startup during hydration cannot restore a patient or navigate', async () => {
  let finish, current = true;
  const f = fixture({ screen: 'profile', profileDetailsOpen: true }, { loadCache: () => new Promise(resolve => { finish = resolve; }) });
  const restoring = f.resumeSavedPatientSession(patient, f.now() - 10_000, () => current);
  current = false; finish({ appointments: [] }); await restoring;
  assert.equal(f.state.session, null); assert.equal(f.ctx.restoredPatientUidRef.current, null);
  assert.equal(f.events.some(event => event[0] === 'screen'), false);
});

test('last-form state stays account-scoped; logout deletes it and locked backgrounding cannot overwrite it', async () => {
  const f = fixture({ screen: 'records', recordsFormOpen: true }); await f.drafts.flush();
  assert.equal(await f.drafts.read('another-patient', 'navigation'), undefined);
  f.ctx.sessionRef.current = patient; f.ctx.pinGateRef.current = { kind: 'unlock' };
  f.ctx.patientNavigationRef.current = patientNavigation({ screen: 'dashboard' }); f.persistPatientNavigation();
  assert.equal((await f.drafts.read(patient.uid, 'navigation')).screen, 'records');
  await f.drafts.clearAccount(patient.uid); assert.equal(await f.drafts.read(patient.uid, 'navigation'), undefined);
});

test('an outdated rescheduling destination opens Home', async () => {
  const f = fixture({ screen: 'reschedule', rescheduleAppointmentId: 'deleted' }, { cache: { appointments: [] } });
  await f.resumeSavedPatientSession(patient, f.now() - 10_000, () => true);
  assert.equal(f.state.screen, 'dashboard'); assert.equal(f.state.rescheduleTarget, null);
});

test('session-init reset effects cannot wipe a freshly restored History return path or reschedule target', () => {
  const effects = [];
  function find(node) {
    if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect' &&
      node.arguments[0].getText(ast).includes('restoredPatientUidRef.current === session.uid')) effects.push(node.arguments[0].getText(ast));
    ts.forEachChild(node, find);
  }
  find(ast); assert.equal(effects.length, 2);
  for (const effect of effects) vm.runInNewContext(compile(`(${effect})();`), {
    session: patient, restoredPatientUidRef: { current: patient.uid },
  }); // Any unexpected reset references would throw here.
  assert.doesNotMatch(functions.get('handlePatientAppStateChange'), /setScreen|openScreen|resetPatientWorkspace|activatePatientSession/);
});

test('restored booking keeps its Time/Notes/Review steps and rechecks slot availability without moving the patient or auto-submitting', async () => {
  let declaration;
  function find(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'Appointments') declaration = node.getText(ast);
    ts.forEachChild(node, find);
  }
  find(ast); assert.ok(declaration);
  let slotMounts = 0;
  function Slots(props) {
    React.useEffect(() => { slotMounts++; props.onValidity(true); }, []);
    return React.createElement('Slots', props);
  }
  const ctx = {
    React, useState: React.useState, useEffect: React.useEffect, useRef: React.useRef,
    useWindowDimensions: () => ({ fontScale: 1 }), useKeyboardFormScroll: () => ({ scrollRef: { current: null }, bottomInset: 0 }),
    bookingRequest: async () => ({ services: [{ service_id: 'service', service_name: 'Service', status: 'active' }] }),
    patientBookingServices: [{ id: 'service', name: 'Service' }], missingHomeAddressFields: () => [],
    clinicDate: () => '2026-10-08', isBookingDate: () => true, formatDate: value => value, toIso: () => '2026-10-20T14:00:00',
    styles: { profileDetailsModalContent: { paddingBottom: 16 } }, Platform: { OS: 'android' }, Keyboard: { dismiss() {} },
    AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
    setInterval: () => 1, clearInterval() {}, ServiceTimeSlots: Slots,
  };
  for (const name of ['KeyboardAvoidingView', 'View', 'Pressable', 'ScrollView', 'Text', 'TextInput', 'PrimaryButton', 'AppIcon', 'Modal', 'SafeAreaView', 'ProfileDetailsForm', 'BookingDatePicker']) ctx[name] = name;
  let guard = '';
  function guardVisitor(node) { if (ts.isFunctionDeclaration(node) && node.name?.text === 'hasPendingPatientAppointment') guard=node.getText(ast); ts.forEachChild(node,guardVisitor); }
  guardVisitor(ast);
  const Appointments = vm.runInNewContext(compile(guard + '\n' + declaration + '\nAppointments;'), ctx);
  for (const initialStep of [2, 3, 4]) {
    const steps = [], submissions = []; let tree;
    await act(() => { tree = create(React.createElement(Appointments, {
      initialStep, session: patient, busy: false, appointments: [], profile: { address: 'Fixture address' },
      form: { date: '2026-10-20', time: '14:00', notes: 'Draft notes', serviceName: 'Service', serviceIds: ['service'] },
      onStepChange: step => steps.push(step), onChange() {}, onSaveProfile() {}, onSubmit: () => submissions.push('submit'),
    })); });
    assert.deepEqual(steps, [initialStep]); assert.deepEqual(submissions, []);
    const selectedStep = tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel?.startsWith('Step') && node.props.accessibilityState.selected);
    assert.equal(selectedStep.props.accessibilityLabel, `Step ${initialStep + 1}: ${['Service', 'Date', 'Time', 'Notes', 'Review'][initialStep]}`);
    const slots = tree.root.findByType('Slots');
    assert.equal(slots.props.selected, '14:00');
    if (initialStep > 2) assert.equal(slots.parent.parent.props.style.display, 'none');
    if (initialStep === 4) {
      let submit = tree.root.findAllByType('PrimaryButton').find(node => node.props.label === 'Submit appointment');
      assert.equal(submit.props.disabled, false);
      await act(() => slots.props.onValidity(false));
      submit = tree.root.findAllByType('PrimaryButton').find(node => node.props.label === 'Submit appointment');
      assert.equal(submit.props.disabled, true, 'a refreshed/unavailable time can never be submitted');
      assert.deepEqual(steps, [4]); assert.deepEqual(submissions, []);
    }
    await act(() => tree.unmount());
  }
  assert.equal(slotMounts, 3);
});
