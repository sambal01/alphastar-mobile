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

function functionCode(name) {
  const node = find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node, `Missing function: ${name}`);
  return node.getText(ast);
}

function evaluate(code, context) {
  return vm.runInNewContext(ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, context);
}

const dateExports = {};
evaluate(fs.readFileSync(path.join(__dirname, '../src/lib/bookingDate.ts'), 'utf8'), { exports: dateExports });
const pendingAppointment = {
  id: 'appointment-1', recordKey: 'record-1', status: 'pending',
  serviceName: 'CBC', scheduledAt: '2026-10-05T01:00:00Z',
};

function runtime() {
  const requests = [];
  const refreshes = [];
  const notificationReads = [];
  const alerts = [];
  const errors = [];
  const context = {
    screen: 'schedule', loading: false, rescheduleTarget: null, scheduleHistoryOpen: false,
    session: { uid: 'patient-1' },
    patientDrafts: { remove: async () => {} },
    data: { appointments: [{ ...pendingAppointment }], notifications: [] },
    appointmentForm: { date: '2026-10-20', time: '14:00', serviceName: 'Urinalysis', serviceIds: ['urinalysis'], notes: 'Keep this draft' },
    clinicDate: () => '2026-10-02', isBookingDate: dateExports.isBookingDate,
    requestError: null, keyboardDismissals: 0,
    Keyboard: { dismiss() { context.keyboardDismissals++; } },
    Alert: { alert(...args) { alerts.push(args); } },
    setScreen(value) { context.screen = value; },
    setLoading(value) { context.loading = value; },
    setRescheduleTarget(value) { context.rescheduleTarget = value; },
    setScheduleHistoryOpen(value) { context.scheduleHistoryOpen = value; },
    setData(value) { context.data = typeof value === 'function' ? value(context.data) : value; },
    setAppointmentForm(value) { context.appointmentForm = typeof value === 'function' ? value(context.appointmentForm) : value; },
    isNotificationRead: notification => Boolean(notification.isRead),
    notificationTargetScreen: notification => notification.targetScreen || 'schedule',
    navLabels: {}, screenTitles: { schedule: 'Appointment Schedule' },
    async markPatientNotificationsRead(...args) {
      notificationReads.push(args);
      return args[1].map(notice => ({ status: 'fulfilled', value: { id: notice.id, readAt: '2026-10-18T00:00:00Z' } }));
    },
    sessionRef: { current: { uid: 'patient-1' } }, authGenerationRef: { current: 0 },
    notificationsActionRef: { current: false }, notificationReadsRef: { current: new Set() },
    setNotificationsAction(value) { context.notificationsAction = value; },
    setReadingNotificationIds(value) { context.readingNotificationIds = value; },
    refreshCoordinator: { invalidate() {} },
    async requestReschedule(...args) {
      requests.push(args);
      if (context.requestError) throw context.requestError;
    },
    async refreshData(...args) { refreshes.push(args); },
    isStaleAppointmentError: error => error.code === 'APPOINTMENT_NOT_FOUND',
    showError(error) { errors.push(error); },
  };
  for (const name of ['setProfileDetailsOpen', 'setRecordsFormOpen', 'setOpenLatestRecordForEdit', 'setRecordsResumeStep', 'setBookingResumeStep']) {
    context[name] = () => {};
  }
  for (const name of ['assistantPrivacyReturnRef', 'previousScreenRef', 'medicalHistoryReturnRef',
    'medicalHistoryRecordIdRef', 'assistantMedicalRecordReturnRef', 'assistantConversationResumeRef', 'scheduleNotificationReturnRef', 'recordsStepRef', 'bookingStepRef']) {
    context[name] = { current: null };
  }
  evaluate(['openScreen', 'beginReschedule', 'closeReschedule', 'closeSchedule', 'openNotification', 'saveNotificationReads', 'notificationOpensAppointmentHistory', 'closeNotificationScreen',
    'submitReschedule', 'isPatientRescheduleAllowed', 'toIso']
    .map(functionCode).join('\n'), context);
  return { context, requests, refreshes, notificationReads, alerts, errors };
}

test('booking link opens the active Schedule and Back returns to Book Appointment, including rescheduling', () => {
  const r = runtime(), draft = structuredClone(r.context.appointmentForm);
  r.context.screen = 'appointments'; r.context.openScreen('schedule');
  assert.equal(r.context.previousScreenRef.current, 'appointments');
  assert.equal(r.context.scheduleHistoryOpen, false);
  r.context.closeSchedule(); assert.equal(r.context.screen, 'appointments');
  r.context.openScreen('schedule'); r.context.beginReschedule(pendingAppointment);
  assert.equal(r.context.screen, 'reschedule');
  r.context.closeReschedule(); assert.equal(r.context.screen, 'schedule');
  assert.equal(r.context.previousScreenRef.current, 'appointments');
  r.context.setScheduleHistoryOpen(true); r.context.closeSchedule();
  assert.equal(r.context.screen, 'schedule'); assert.equal(r.context.scheduleHistoryOpen, false);
  r.context.closeSchedule(); assert.equal(r.context.screen, 'appointments');
  assert.deepEqual(r.context.appointmentForm, draft);
  r.context.openScreen('profile'); r.context.openScreen('schedule'); r.context.closeSchedule();
  assert.equal(r.context.screen, 'profile', 'A direct Profile visit cannot inherit the booking return path');
});

test('reschedule opens separately and Back returns to Profile without changing the booking draft', () => {
  const r = runtime();
  const draft = structuredClone(r.context.appointmentForm);
  r.context.beginReschedule(pendingAppointment);
  assert.equal(r.context.screen, 'reschedule');
  assert.equal(r.context.rescheduleTarget, pendingAppointment);
  assert.deepEqual(r.context.appointmentForm, draft);

  r.context.closeReschedule();
  assert.equal(r.context.screen, 'profile');
  assert.equal(r.context.rescheduleTarget, null);
  assert.equal(r.context.keyboardDismissals, 1);
  assert.deepEqual(r.context.appointmentForm, draft);

  r.context.beginReschedule(pendingAppointment);
  r.context.openScreen('appointments');
  assert.equal(r.context.rescheduleTarget, null);
  assert.deepEqual(r.context.appointmentForm, draft);
});

test('approved appointments cannot enter rescheduling and busy submissions keep their screen', async () => {
  const r = runtime();
  r.context.beginReschedule({ ...pendingAppointment, status: 'confirmed' });
  assert.equal(r.context.screen, 'schedule');
  assert.equal(r.context.rescheduleTarget, null);
  assert.match(r.alerts[0][0], /already approved/i);

  r.context.beginReschedule(pendingAppointment);
  r.context.loading = true;
  r.context.closeReschedule();
  await r.context.submitReschedule(pendingAppointment, '2026-10-06', '10:00');
  assert.equal(r.context.screen, 'reschedule');
  assert.equal(r.context.rescheduleTarget, pendingAppointment);
  assert.equal(r.context.keyboardDismissals, 0);
  assert.equal(r.requests.length, 0);
});

test('submission sends the reschedule selection and keeps the separate booking draft', async () => {
  const r = runtime();
  const draft = structuredClone(r.context.appointmentForm);
  r.context.beginReschedule(pendingAppointment);
  await r.context.submitReschedule(pendingAppointment, '2026-10-06', '10:30');
  assert.deepEqual(r.requests, [[r.context.session, 'record-1', '2026-10-06T02:30:00.000Z']]);
  assert.equal(r.refreshes.length, 1);
  assert.equal(r.context.screen, 'schedule');
  assert.equal(r.context.rescheduleTarget, null);
  assert.equal(r.context.loading, false);
  assert.match(r.alerts[0][0], /reschedule requested/i);
  assert.deepEqual(r.context.appointmentForm, draft);
});

test('ordinary request errors retain the reschedule target for retry', async () => {
  const r = runtime();
  r.context.requestError = new Error('Network unavailable');
  r.context.beginReschedule(pendingAppointment);
  await r.context.submitReschedule(pendingAppointment, '2026-10-06', '10:30');
  assert.equal(r.context.screen, 'reschedule');
  assert.equal(r.context.rescheduleTarget, pendingAppointment);
  assert.equal(r.context.loading, false);
  assert.deepEqual(r.errors, [r.context.requestError]);
  assert.equal(r.refreshes.length, 0);
});

test('latest approval and stale appointment errors return to the live schedule', async () => {
  const approved = runtime();
  approved.context.beginReschedule(pendingAppointment);
  approved.context.data.appointments[0].status = 'confirmed';
  await approved.context.submitReschedule(pendingAppointment, '2026-10-06', '10:30');
  assert.equal(approved.requests.length, 0);
  assert.equal(approved.context.screen, 'schedule');
  assert.equal(approved.context.rescheduleTarget, null);

  const stale = runtime();
  stale.context.beginReschedule(pendingAppointment);
  stale.context.requestError = Object.assign(new Error('Appointment removed'), { code: 'APPOINTMENT_NOT_FOUND' });
  await stale.context.submitReschedule(pendingAppointment, '2026-10-06', '10:30');
  assert.deepEqual(stale.refreshes, [[stale.context.session, true]]);
  assert.equal(stale.context.screen, 'schedule');
  assert.equal(stale.context.rescheduleTarget, null);
  assert.match(stale.alerts[0][0], /schedule updated/i);
});

test('invalid or past reschedule dates and missing times cannot submit', async () => {
  const r = runtime();
  r.context.beginReschedule(pendingAppointment);
  for (const [date, time] of [['2026-10-01', '10:30'], ['2026-02-30', '10:30'], ['2026-10-06', '']]) {
    await r.context.submitReschedule(pendingAppointment, date, time);
  }
  assert.equal(r.requests.length, 0);
  assert.equal(r.context.screen, 'reschedule');
  assert.equal(r.context.rescheduleTarget, pendingAppointment);
});

function openScheduleNotification(r, origin = 'dashboard', notice = {}) {
  r.context.screen = origin;
  r.context.openScreen('notifications');
  r.context.openNotification({ id: 'notice-1', isRead: true, type: 'appointment_pending', title: 'Appointment update', ...notice });
  assert.equal(r.context.screen, 'schedule');
}

test('staff appointment comments open a simple popup, mark only that notice read and stay in Notifications', async () => {
  const r = runtime();
  r.context.screen = 'profile'; r.context.openScreen('notifications');
  const notice = { id: 'home_update_message-one', userId: 'patient-1', type: 'appointment', referenceType: 'appointment',
    referenceId: 'record-1', title: 'Home-service appointment update', message: 'Our team is delayed by 15 minutes. Please keep your phone available.' };
  r.context.data.notifications = [notice, { id: 'other-notice', userId: 'patient-1', isRead: false }];
  r.context.openNotification(notice);
  assert.equal(r.context.screen, 'notifications'); assert.equal(r.context.previousScreenRef.current, 'profile');
  assert.equal(r.context.scheduleNotificationReturnRef.current, null); assert.equal(r.context.scheduleHistoryOpen, false);
  assert.equal(r.alerts.length, 1); assert.equal(r.alerts[0][0], 'Appointment update'); assert.equal(r.alerts[0][1], notice.message);
  assert.equal(r.alerts[0][2].length, 1); assert.equal(r.alerts[0][2][0].text, 'Close');
  assert.equal(r.alerts[0][2][0].style, 'cancel'); assert.equal(r.alerts[0][2][0].onPress, undefined, 'Closing cannot navigate away');
  assert.equal(r.context.data.notifications[0].isRead, undefined, 'Reading starts the save before changing the notification');
  await Promise.resolve(); await Promise.resolve();
  assert.equal(r.context.data.notifications[0].isRead, true); assert.equal(r.context.data.notifications[0].read, true);
  assert.equal(r.context.data.notifications[1].isRead, false);
  assert.equal(r.notificationReads.length, 1); assert.equal(r.notificationReads[0][0].uid, 'patient-1');
  assert.equal(r.notificationReads[0][1].length, 1); assert.equal(r.notificationReads[0][1][0].id, notice.id);
  await Promise.resolve(); await Promise.resolve();
  assert.equal(r.context.screen, 'notifications'); r.context.closeNotificationScreen(); assert.equal(r.context.screen, 'profile');
});

test('bulk notification read applies only confirmed rows and leaves failed or newly arrived notices unread', async () => {
  const r = runtime();
  const first = { id: 'first', userId: 'patient-1' }, failed = { id: 'failed', userId: 'patient-1' };
  const other = { id: 'private', userId: 'patient-2' }, arrived = { id: 'arrived', userId: 'patient-1' };
  r.context.data.notifications = [first, failed, other];
  let finish;
  r.context.markPatientNotificationsRead = (_session, notices) => {
    assert.deepEqual(Array.from(notices, notice => notice.id), ['first', 'failed']);
    return new Promise(resolve => { finish = resolve; });
  };
  const pending = r.context.saveNotificationReads(r.context.data.notifications, true);
  assert.equal(r.context.notificationsAction, 'read');
  assert.deepEqual(r.context.data.notifications, [first, failed, other]);
  r.context.data.notifications.push(arrived);
  finish([{ status: 'fulfilled', value: { id: 'first', readAt: '2026-10-18T00:00:00Z' } },
    { status: 'rejected', reason: 'offline' }]);
  await pending;
  assert.equal(r.context.notificationsAction, null);
  assert.deepEqual(Array.from(r.context.data.notifications, notice => [notice.id, Boolean(notice.isRead)]),
    [['first', true], ['failed', false], ['private', false], ['arrived', false]]);
  assert.deepEqual(r.errors, ['offline']);
});

test('a pending notification receipt cannot update a new sign-in or release its in-flight status', async () => {
  const r = runtime();
  const notice = { id: 'first', userId: 'patient-1' };
  let finish;
  r.context.markPatientNotificationsRead = () => new Promise(resolve => { finish = resolve; });
  const pending = r.context.saveNotificationReads([notice], true);
  r.context.authGenerationRef.current = 1;
  r.context.notificationsAction = 'new-session';
  r.context.data.notifications = [notice];
  finish([{ status: 'fulfilled', value: { id: 'first', readAt: '2026-10-18T00:00:00Z' } }]);
  await pending;
  assert.equal(r.context.notificationsAction, 'new-session');
  assert.equal(r.context.data.notifications[0].isRead, undefined);
  assert.equal(r.refreshes.length, 0);
});

test('each saved staff comment keeps its own text even after another update, cancellation or completion', () => {
  for (const status of ['approved', 'cancelled', 'completed']) {
    const r = runtime(); r.context.screen = 'notifications';
    r.context.data.appointments[0] = { ...r.context.data.appointments[0], status, staffUpdate: 'A newer comment.' };
    for (const [id, message] of [['one', 'First saved comment.'], ['two', 'Second saved comment.\nPlease keep your phone available.']]) {
      r.context.openNotification({ id: `home_update_${id}`, userId: 'patient-1', isRead: true,
        referenceId: 'record-1', type: 'appointment', title: 'Home-service appointment update', message });
      assert.equal(r.alerts.at(-1)[1], message); assert.equal(r.context.screen, 'notifications');
      assert.equal(r.context.scheduleHistoryOpen, false);
    }
    assert.equal(r.notificationReads.length, 0, 'Reopening read comments does not write another read receipt');
  }
});

test('legacy staff update titles open comments but ordinary appointment notices still open the saved schedule', () => {
  const r = runtime(); r.context.screen = 'notifications';
  for (const title of ['Home-service appointment update', 'HOME SERVICE APPOINTMENT UPDATE']) {
    r.context.openNotification({ id: 'legacy-id', userId: 'patient-1', isRead: true, type: 'appointment', title, message: 'Saved staff comment.' });
    assert.equal(r.alerts.at(-1)[1], 'Saved staff comment.'); assert.equal(r.context.screen, 'notifications');
  }
  r.context.openNotification({ id: 'ordinary-id', userId: 'patient-1', isRead: true, type: 'appointment', title: 'Appointment update', message: 'Appointment approved.' });
  assert.equal(r.context.screen, 'schedule'); assert.equal(r.alerts.length, 2);
});

test('another patient or a signed-out session cannot open or acknowledge a staff comment', () => {
  const r = runtime(); r.context.screen = 'notifications';
  const notice = { id: 'home_update_private', userId: 'another-patient', type: 'appointment', title: 'Home-service appointment update', message: 'Private comment.' };
  r.context.openNotification(notice);
  r.context.session = null; r.context.openNotification({ ...notice, userId: 'patient-1' });
  assert.equal(r.alerts.length, 0); assert.equal(r.notificationReads.length, 0); assert.equal(r.context.screen, 'notifications');
});

test('notification rescheduling returns through Schedule and Notifications without losing the original page', () => {
  for (const origin of ['dashboard', 'profile']) {
    const r = runtime();
    const draft = structuredClone(r.context.appointmentForm);
    openScheduleNotification(r, origin);
    assert.equal(r.context.scheduleNotificationReturnRef.current.patientId, r.context.session.uid);
    assert.equal(r.context.scheduleNotificationReturnRef.current.returnScreen, origin);
    for (let attempt = 0; attempt < 2; attempt++) {
      r.context.beginReschedule(pendingAppointment);
      assert.equal(r.context.screen, 'reschedule');
      r.context.closeReschedule();
      assert.equal(r.context.screen, 'schedule');
      assert.equal(r.context.rescheduleTarget, null);
      assert.equal(r.context.scheduleNotificationReturnRef.current.returnScreen, origin);
    }
    r.context.closeSchedule();
    assert.equal(r.context.screen, 'notifications');
    assert.equal(r.context.scheduleNotificationReturnRef.current, null);
    assert.equal(r.context.previousScreenRef.current, origin);
    r.context.closeNotificationScreen();
    assert.equal(r.context.screen, origin);
    assert.deepEqual(r.context.appointmentForm, draft);
  }
});

test('successful and stale notification reschedules preserve the return path to Notifications', async () => {
  for (const stale of [false, true]) {
    const r = runtime();
    openScheduleNotification(r);
    r.context.beginReschedule(pendingAppointment);
    if (stale) r.context.requestError = Object.assign(new Error('Appointment removed'), { code: 'APPOINTMENT_NOT_FOUND' });
    await r.context.submitReschedule(pendingAppointment, '2026-10-06', '10:30');
    assert.equal(r.context.screen, 'schedule');
    assert.equal(r.context.scheduleNotificationReturnRef.current.returnScreen, 'dashboard');
    r.context.closeSchedule();
    assert.equal(r.context.screen, 'notifications');
    r.context.closeNotificationScreen();
    assert.equal(r.context.screen, 'dashboard');
  }
});

test('appointment history opened from a terminal notice returns directly to Notifications with one Back', () => {
  const r = runtime();
  openScheduleNotification(r, 'dashboard', { type: 'appointment_completed', title: 'Appointment completed' });
  assert.equal(r.context.scheduleHistoryOpen, true);
  r.context.closeSchedule();
  assert.equal(r.context.screen, 'notifications');
  assert.equal(r.context.scheduleHistoryOpen, false);
  assert.equal(r.context.scheduleNotificationReturnRef.current, null);
  r.context.closeNotificationScreen();assert.equal(r.context.screen,'dashboard');
});

test('cancellation notice opens current cancelled record in history; an older notice cannot hide an active record', () => {
  const r=runtime();
  r.context.data.appointments[0].status='cancelled';
  openScheduleNotification(r,'profile',{referenceId:'record-1',type:'appointment',title:'Clinic schedule updated'});
  assert.equal(r.context.scheduleHistoryOpen,true);r.context.closeSchedule();assert.equal(r.context.screen,'notifications');
  r.context.data.appointments[0].status='approved';
  openScheduleNotification(r,'profile',{referenceId:'record-1',type:'appointment_cancelled',title:'Appointment cancelled'});
  assert.equal(r.context.scheduleHistoryOpen,false);
});

test('unrelated patients cannot open or mark read a notification, and direct history keeps its normal Back path', () => {
  const r=runtime();r.context.screen='notifications';
  r.context.openNotification({id:'other',userId:'another-patient',type:'appointment_cancelled',title:'Appointment cancelled'});
  assert.equal(r.context.screen,'notifications');assert.equal(r.context.scheduleHistoryOpen,false);
  r.context.openScreen('schedule');r.context.setScheduleHistoryOpen(true);r.context.closeSchedule();
  assert.equal(r.context.screen,'schedule');assert.equal(r.context.scheduleHistoryOpen,false);
});

test('leaving the notification schedule flow clears its origin and direct Profile navigation stays direct', () => {
  const r = runtime();
  openScheduleNotification(r);
  r.context.openScreen('profile');
  assert.equal(r.context.scheduleNotificationReturnRef.current, null);
  r.context.openScreen('schedule');
  r.context.beginReschedule(pendingAppointment);
  r.context.closeReschedule();
  assert.equal(r.context.screen, 'profile');
  r.context.openScreen('schedule');
  r.context.closeSchedule();
  assert.equal(r.context.screen, 'profile');
});

test('another patient cannot inherit a notification return path', () => {
  for (const screen of ['schedule', 'reschedule']) {
    const r = runtime();
    openScheduleNotification(r);
    if (screen === 'reschedule') r.context.beginReschedule(pendingAppointment);
    r.context.session = { uid: 'patient-2' };
    if (screen === 'reschedule') r.context.closeReschedule();
    else r.context.closeSchedule();
    assert.equal(r.context.screen, 'profile');
    assert.equal(r.context.scheduleNotificationReturnRef.current, null);
  }
});

function componentRuntime(dimensions = { height: 800, fontScale: 1 }) {
  const state = [];
  let cursor = 0;
  const hooks = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = { current: initial };
      return state[index];
    },
  };
  const imports = {
    react: hooks,
    '../lib/usePatientDraft': { usePatientDraft(uid, form, initial) { return hooks.useState(initial); } },
    'react-native': {
      View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', ActivityIndicator: 'ActivityIndicator',
      StyleSheet: { create: value => value }, useWindowDimensions: () => dimensions,
    },
    '../lib/booking': {
      clinicDate: date => date ? date.toISOString().slice(0, 10) : '2026-10-02',
      slotTimeLabel: time => ({ '10:30': '10:30 AM', '11:00': '11:00 AM' })[time] || time,
    },
    '../lib/bookingDate': dateExports,
    '../theme/layout': { cardSurface: {}, colors: {}, layout: {} },
    '../theme/typography': { typography: {} },
    './BookingDatePicker': { default: 'BookingDatePicker' },
    './ServiceTimeSlots': { default: 'ServiceTimeSlots' },
    './RescheduleConfirmation': { default: 'RescheduleConfirmation' },
    './AppIcon': { default: 'AppIcon' },
  };
  const componentExports = {};
  const componentSource = fs.readFileSync(path.join(__dirname, '../src/components/RescheduleAppointment.tsx'), 'utf8');
  const compiled = ts.transpileModule(componentSource, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: false },
  }).outputText;
  vm.runInNewContext(compiled, {
    exports: componentExports,
    require(name) {
      assert.ok(name in imports, `Unexpected component dependency: ${name}`);
      return name === 'react' ? { ...hooks, default: React } : imports[name];
    },
  });
  const props = {
    session: { uid: 'patient-1' }, appointment: pendingAppointment,
    appointments: [pendingAppointment], busy: false, onCancel() {}, async onSubmit() {},
  };
  const nodes = element => !element || typeof element !== 'object' ? []
    : [element, ...React.Children.toArray(element.props?.children).flatMap(nodes)];
  return {
    props,
    render() {
      cursor = 0;
      const tree = nodes(componentExports.default(props));
      const scroll = tree.find(node => node.type === 'ScrollView');
      return {
        nodes: tree,
        text: tree.filter(node => node.type === 'Text').map(node => React.Children.toArray(node.props.children)
          .filter(child => typeof child === 'string' || typeof child === 'number').join('')).join('\n'),
        actionsScroll: nodes(scroll).some(node => node.type === 'Pressable' && node.props.onPress === props.onCancel),
        picker: tree.find(node => node.type === 'BookingDatePicker'),
        slots: tree.find(node => node.type === 'ServiceTimeSlots'),
        cancel: tree.find(node => node.type === 'Pressable' && node.props.onPress === props.onCancel),
        submit: tree.find(node => node.type === 'Pressable' && node.props.onPress !== props.onCancel),
      };
    },
  };
}

test('the reschedule form requires an available date and slot and resets its selection when the date changes', () => {
  const r = componentRuntime();
  let tree = r.render();
  assert.equal(tree.picker.props.value, '2026-10-05');
  assert.equal(tree.slots.props.selected, '');
  assert.equal(tree.submit.props.disabled, true);
  assert.equal(tree.picker.props.initiallyExpanded, false);
  assert.equal(tree.slots.props.dateAvailable, false);
  assert.match(tree.text, /Choose an available date/);
  tree.picker.props.onValidity(true);
  tree = r.render();
  assert.equal(tree.slots.props.dateAvailable, true);
  assert.match(tree.text, /Select an available time to continue/);
  assert.doesNotMatch(tree.text, /New requested schedule/);

  tree.slots.props.onSelect('10:30');
  tree = r.render();
  assert.equal(tree.submit.props.disabled, true);
  assert.match(tree.text, /Checking your selected time/);
  tree.slots.props.onValidity(true);
  tree = r.render();
  assert.equal(tree.submit.props.disabled, false);
  assert.match(tree.text, /New requested schedule/);
  assert.ok(tree.text.includes(dateExports.bookingDateLabel('2026-10-05')));
  assert.match(tree.text, /10:30 AM/);

  tree.picker.props.onChange('2026-10-06');
  tree = r.render();
  assert.equal(tree.slots.props.date, '2026-10-06');
  assert.equal(tree.slots.props.selected, '');
  assert.equal(tree.submit.props.disabled, true);
  assert.doesNotMatch(tree.text, /New requested schedule|10:30 AM/);
  assert.equal(tree.slots.props.dateAvailable, false);
  assert.match(tree.text, /Choose an available date/);
  tree.picker.props.onValidity(true);
  tree = r.render();
  assert.match(tree.text, /Select an available time to continue/);
  tree.slots.props.onSelect('11:00');
  assert.equal(r.render().submit.props.disabled, true, 'A new date must revalidate the time');
  r.render().slots.props.onValidity(true);
  assert.equal(r.render().submit.props.disabled, false);

  r.props.busy = true;
  tree = r.render();
  assert.equal(tree.submit.props.disabled, true);
  assert.equal(tree.cancel.props.disabled, true);
  assert.match(tree.text, /Sending request/);
});

test('reschedule step numbers, calendar and current time have no badge backgrounds and the intro is removed', () => {
  const tree = componentRuntime().render();
  assert.doesNotMatch(tree.text, /Find a date and time that works better for you/);
  assert.doesNotMatch(tree.text, /Philippine time|Up to 3 home-service|One patient per time slot|Maximum three patients per day/);
  assert.match(tree.text, /Choose a date/);
  assert.match(tree.text, /Home-service time/);
  assert.match(tree.text, /Home-service appointment/);
  for (const label of ['1', '2']) {
    const number = tree.nodes.find(node => node.type === 'Text' && node.props.children === label);
    assert.ok(number, 'Step number remains readable');
    const parent = tree.nodes.find(node => React.Children.toArray(node.props.children).some(child => child.type === 'Text' && child.props.children === label));
    assert.ok(parent);
    assert.equal(Object.hasOwn(parent.props.style, 'backgroundColor'), false);
    assert.ok(parent.props.style.minHeight >= 28);
  }
  for (const name of ['calendar', 'clock']) {
    const icon = tree.nodes.find(node => node.type === 'AppIcon' && node.props.name === name && (name !== 'clock' || node.props.size === 14));
    const parent = tree.nodes.find(node => React.Children.toArray(node.props.children).some(child => child.type === 'AppIcon' && child.props.name === name && child.props.size === icon.props.size));
    assert.ok(parent, name + ' icon remains visible');
    assert.equal(Object.hasOwn(parent.props.style, 'backgroundColor'), false);
  }
  assert.equal(tree.submit.props.disabled, true, 'Appearance changes do not bypass slot validation');
});

test('reschedule actions scroll with content on short screens or with larger text', () => {
  assert.equal(componentRuntime().render().actionsScroll, false);
  assert.equal(componentRuntime({ height: 600, fontScale: 1 }).render().actionsScroll, true);
  assert.equal(componentRuntime({ height: 800, fontScale: 1.5 }).render().actionsScroll, true);
});

test('the reschedule form suppresses repeated submissions until the current request finishes', async () => {
  const r = componentRuntime();
  const calls = [];
  let finish;
  r.props.onSubmit = (date, time) => {
    calls.push([date, time]);
    return new Promise(resolve => { finish = resolve; });
  };
  let tree = r.render();
  tree.picker.props.onValidity(true);
  tree.slots.props.onSelect('10:30');
  tree.slots.props.onValidity(true);
  tree = r.render();
  tree.submit.props.onPress();
  assert.equal(calls.length,0,'Request first asks for confirmation');
  const dialog=r.render().nodes.find(node=>node.type==='RescheduleConfirmation');
  const pending = dialog.props.onConfirm();
  await dialog.props.onConfirm();
  assert.deepEqual(calls, [['2026-10-05', '10:30']]);
  finish();
  await pending;

  r.render().submit.props.onPress();
  const retry = r.render().nodes.find(node=>node.type==='RescheduleConfirmation').props.onConfirm();
  assert.equal(calls.length, 2);
  finish();
  await retry;
});

test('a full or unchecked date blocks stale time selections and confirmations while excluding the current appointment', async () => {
  const r = componentRuntime();
  let calls = 0;
  r.props.onSubmit = async () => { calls++; };
  let tree = r.render();
  assert.equal(tree.picker.props.excludedId, 'record-1');
  assert.equal(tree.slots.props.excludedId, 'record-1');
  tree.slots.props.onSelect('10:30');
  tree.slots.props.onValidity(true);
  tree = r.render();
  assert.equal(tree.submit.props.disabled, true, 'A stale available time cannot bypass the date check');
  tree.picker.props.onValidity(true);
  tree = r.render();
  assert.equal(tree.submit.props.disabled, false);
  tree.submit.props.onPress();
  assert.equal(r.render().nodes.find(node => node.type === 'RescheduleConfirmation').props.visible, true);
  tree.picker.props.onValidity(false);
  tree = r.render();
  assert.equal(tree.submit.props.disabled, true, 'A full-day refresh immediately blocks submission');
  assert.equal(tree.slots.props.dateAvailable, false);
  assert.doesNotMatch(tree.text, /New requested schedule/);
  await tree.nodes.find(node => node.type === 'RescheduleConfirmation').props.onConfirm();
  assert.equal(calls, 0, 'An open confirmation cannot send a request after the date becomes unavailable');
});
