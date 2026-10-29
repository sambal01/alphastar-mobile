'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript'), React = require('react');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) { if (predicate(node)) return node; return ts.forEachChild(node, child => find(predicate, child)); }
const code = name => find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(ast);
const compile = value => ts.transpileModule(value, { compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText;
function fixture() {
  const events = [], alerts = [], errors = [], writes = [];
  let complete, fail;
  const c = {
    React, Modal: 'Modal', View: 'View', Text: 'Text', Pressable: 'Button', styles: {},
    screen: 'appointments', appointmentSuccessVisible: false, loading: false,
    session: { uid: 'synthetic-one', email: 'patient@example.invalid' }, sessionRef: { current: { uid: 'synthetic-one' } },
    bookingSubmissionRef: { current: false }, data: { appointments: [] }, profileForm: { phone: '' }, patientName: 'Synthetic Patient',
    appointmentForm: { serviceName: 'Synthetic service', serviceIds: ['synthetic-service'], date: '2026-11-05', time: '07:00', notes: 'Synthetic draft' },
    toIso: () => '2026-11-04T23:00:00Z', hasPendingPatientAppointment: rows => rows.some(row => row.status === 'pending'),
    Alert: { alert: (...args) => alerts.push(args) }, showError: error => errors.push(error),
    createAppointment: (session, input) => { writes.push({ session, input }); return new Promise((resolve, reject) => { complete = resolve; fail = reject; }); },
    clearAppointmentDraft: (value, expected) => { events.push('draft-cleared'); assert.equal(expected, c.appointmentForm); c.appointmentForm = value; },
    refreshData: async () => { events.push('refreshed'); c.data.appointments = [{ id: 'synthetic-created', status: 'pending' }]; },
    openScreen: screen => { events.push('screen:' + screen); c.screen = screen; },
    setLoading: value => { c.loading = value; }, setAppointmentSuccessVisible: value => { c.appointmentSuccessVisible = value; events.push('popup:' + value); },
  };
  vm.runInNewContext(compile(code('submitAppointment')), c);
  const modal = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Modal' && node.openingElement.attributes.getText(ast).includes('appointmentSuccessVisible'));
  return { c, events, alerts, errors, writes, complete: () => complete({ name: 'synthetic-created' }), fail: () => fail(Error('Synthetic slot conflict')),
    modal: () => vm.runInNewContext(compile('(' + modal.getText(ast) + ')'), c) };
}

test('a saved booking shows its confirmation over Book Appointment, clears the draft only after success, and blocks repeat sends', async () => {
  const f = fixture(), pending = f.c.submitAppointment();
  await f.c.submitAppointment(); assert.equal(f.writes.length, 1); assert.equal(f.events.length, 0);
  assert.equal(f.c.appointmentSuccessVisible, false); assert.equal(f.c.loading, true);
  f.complete(); await pending;
  assert.equal(f.c.screen, 'appointments'); assert.equal(f.c.appointmentSuccessVisible, true);
  assert.deepEqual(f.events, ['draft-cleared', 'refreshed', 'screen:appointments', 'popup:true']);
  assert.equal(f.c.appointmentForm.notes, ''); assert.equal(f.c.appointmentForm.time, '');
  assert.equal(f.c.bookingSubmissionRef.current, false); assert.equal(f.c.loading, false);
  await f.c.submitAppointment(); assert.equal(f.writes.length, 1); assert.equal(f.alerts.length, 1);
});

test('failed booking leaves the review draft in Book Appointment without a success popup', async () => {
  const f = fixture(), before = f.c.appointmentForm, pending = f.c.submitAppointment(); f.fail(); await pending;
  assert.equal(f.c.appointmentForm, before); assert.equal(f.c.screen, 'appointments'); assert.equal(f.c.appointmentSuccessVisible, false);
  assert.equal(f.errors.length, 1); assert.deepEqual(f.events, []); assert.equal(f.c.bookingSubmissionRef.current, false);
});

test('a late successful response cannot open a booking popup or clear another signed-in patient draft', async () => {
  const f = fixture(), before = f.c.appointmentForm, pending = f.c.submitAppointment();
  f.c.sessionRef.current = { uid: 'synthetic-two' }; f.c.screen = 'dashboard'; f.complete(); await pending;
  assert.equal(f.c.appointmentForm, before); assert.equal(f.c.screen, 'dashboard'); assert.equal(f.c.appointmentSuccessVisible, false);
  assert.deepEqual(f.events, []);
});

test('Done and Android Back only dismiss the booking popup; Notifications remains an explicit choice', async () => {
  for (const action of ['Done', 'back', 'Notifications']) {
    const f = fixture(); f.c.appointmentSuccessVisible = true;
    let tree; await act(() => { tree = create(f.modal()); });
    assert.equal(tree.root.findByType('Modal').props.visible, true);
    await act(() => action === 'back' ? tree.root.findByType('Modal').props.onRequestClose()
      : tree.root.findAllByType('Button').find(button => button.findAllByType('Text').some(text => text.props.children === action)).props.onPress());
    assert.equal(f.c.appointmentSuccessVisible, false);
    assert.equal(f.c.screen, action === 'Notifications' ? 'notifications' : 'appointments');
    await act(() => tree.unmount());
  }
});

test('the confirmation is never visible on Home, Schedule, Notifications or another section', async () => {
  for (const screen of ['dashboard', 'schedule', 'notifications', 'profile', 'records']) {
    const f = fixture(); f.c.screen = screen; f.c.appointmentSuccessVisible = true;
    let tree; await act(() => { tree = create(f.modal()); });
    assert.equal(tree.root.findByType('Modal').props.visible, false, screen);
    await act(() => tree.unmount());
  }
});
