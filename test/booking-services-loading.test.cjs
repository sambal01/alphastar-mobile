const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}
function evaluate(code, context) {
  return vm.runInNewContext(ts.transpileModule(code, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText, context);
}
const declaration = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Appointments');
const stylesNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
const styleNames = new Set(['bookingServicesScrollContent', 'bookingServicesStatus', 'bookingServicesStatusFill', 'bookingServicesStatusText', 'bookingActiveContent', 'bookingActiveText', 'bookingActiveLink', 'bookingActiveLinkText', 'bookingActiveFooter', 'bookingNextButton', 'bookingInactiveNext', 'bookingInactiveNextText']);
const styleNodes = stylesNode.initializer.arguments[0].properties.filter(node => styleNames.has(node.name?.getText(ast)));
const styles = evaluate(`({${styleNodes.map(node => node.getText(ast)).join(',')}})`, { typography: { bodySmall: {} } });
const flatten = value => Array.isArray(value) ? Object.assign({}, ...value.filter(Boolean)) : value;
const activeServices = { services: [{ service_id: 'service', service_name: 'Fixture service', status: 'active' }] };

async function fixture(width = 360, appointments = [], initialStep = 0) {
  const requests = [], changes = [], submissions = [], listeners = new Set(), intervals = new Set();
  let currentSession = { uid: 'fixture', idToken: 'fixture-token' };
  let currentAppointments = appointments;
  const context = {
    React, Error, useState: React.useState, useEffect: React.useEffect, useRef: React.useRef,
    useWindowDimensions: () => ({ width, fontScale: 1 }),
    useKeyboardFormScroll: () => ({ scrollRef: { current: null } }),
    bookingRequest: (session, path) => new Promise((resolve, reject) => requests.push({ session, path, resolve, reject })),
    patientBookingServices: [{ id: 'service', name: 'Fixture service' }], missingHomeAddressFields: () => [],
    clinicDate: () => '2026-10-08', isBookingDate: () => true,
    styles: { ...styles, profileDetailsModalContent: { paddingBottom: 16 } }, Platform: { OS: 'android' },
    Keyboard: { dismiss() {} },
    AppState: { currentState: 'active', addEventListener: (_event, handler) => {
      listeners.add(handler); return { remove: () => listeners.delete(handler) };
    } },
    setInterval: handler => { intervals.add(handler); return handler; },
    clearInterval: handler => intervals.delete(handler),
  };
  for (const name of ['View', 'Text', 'Pressable', 'TextInput', 'ScrollView', 'PrimaryButton', 'AppIcon', 'Modal', 'SafeAreaView', 'KeyboardAvoidingView', 'ProfileDetailsForm', 'BookingDatePicker', 'ActivityIndicator']) context[name] = name;
  const activeGuard = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'hasPendingPatientAppointment');
  const Appointments = evaluate(`${activeGuard.getText(ast)}; ${declaration.getText(ast)}; Appointments`, context);
  const props = () => ({
    session: currentSession, busy: false, appointments: currentAppointments, initialStep, profile: {},
    form: { date: '2026-10-20', time: '', notes: 'Existing draft', serviceName: '', serviceIds: [] },
    onChange: value => changes.push(value), onSaveProfile() {}, onSubmit: () => submissions.push('submit'), onViewSchedule: () => submissions.push('view-schedule'),
  });
  let tree;
  await act(() => { tree = create(React.createElement(Appointments, props())); });
  return {
    tree, requests, changes, submissions, intervals, listeners,
    text: () => tree.root.findAllByType('Text').map(node => node.props.children).filter(value => typeof value === 'string'),
    spinners: () => tree.root.findAllByType('ActivityIndicator'),
    retry: () => tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Retry services')),
    next: () => tree.root.findByType('PrimaryButton'),
    scroll: () => tree.root.findAllByType('ScrollView').find(node => node.props.showsVerticalScrollIndicator === false),
    async resolve(index, result = activeServices) { await act(async () => { requests[index].resolve(result); }); },
    async reject(index) { await act(async () => { requests[index].reject(new Error('Unable to connect. Please retry.')); }); },
    async updateToken() {
      currentSession = { ...currentSession, idToken: 'refreshed-token' };
      await act(() => tree.update(React.createElement(Appointments, props())));
    },
    async setAppointments(rows) { currentAppointments=rows; await act(()=>tree.update(React.createElement(Appointments,props()))); },
    async close() { await act(() => tree.unmount()); },
  };
}

test('pending services show a centered Loading message and teal spinner within the available service area', async () => {
  for (const width of [316, 320, 360, 390, 480, 768]) {
    const f = await fixture(width);
    assert.deepEqual(f.requests.map(request => request.path), ['/services']);
    assert.ok(f.text().includes('Loading...'));
    assert.ok(!f.text().some(text => text.includes('No services are available')));
    assert.equal(f.retry(), undefined);
    assert.equal(f.spinners().length, 1);
    const spinner = f.spinners()[0];
    assert.equal(spinner.props.color, '#0f8f82');
    assert.equal(spinner.props.accessibilityLabel, 'Loading services');
    const status = spinner.parent;
    const statusStyle = flatten(status.props.style);
    assert.equal(status.props.accessibilityLiveRegion, 'polite');
    assert.equal(statusStyle.alignItems, 'center');
    assert.equal(statusStyle.justifyContent, 'center');
    assert.equal(statusStyle.alignSelf, 'stretch');
    assert.equal(statusStyle.flex, 1);
    assert.ok(statusStyle.minHeight >= 100);
    assert.equal(statusStyle.position, undefined, 'Use normal layout, not fixed screen coordinates');
    const scroll = f.scroll();
    assert.equal(flatten(scroll.props.contentContainerStyle).flexGrow, 1);
    assert.ok(!scroll.findAllByType('PrimaryButton').length, 'Next remains outside the scroll and loading block');
    assert.equal(f.next().props.disabled, true);
    assert.deepEqual(f.changes, []); assert.deepEqual(f.submissions, []);
    await f.close();
  }
});

test('successful loading replaces the spinner with only active allowed services and enables selection normally', async () => {
  const f = await fixture();
  await f.resolve(0, { services: [
    ...activeServices.services,
    { service_id: 'inactive', service_name: 'Inactive', status: 'inactive' },
    { service_id: 'other', service_name: 'Other', status: 'active' },
  ] });
  assert.equal(f.spinners().length, 0);
  assert.ok(!f.text().includes('Loading...'));
  assert.ok(f.text().includes('Fixture service')); assert.ok(!f.text().includes('Inactive')); assert.ok(!f.text().includes('Other'));
  assert.equal(flatten(f.scroll().props.contentContainerStyle).flexGrow, undefined);
  const service = f.tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Fixture service'));
  await act(() => service.props.onPress());
  assert.equal(f.changes[0].serviceIds[0], 'service');
  assert.equal(f.changes[0].notes, 'Existing draft'); assert.deepEqual(f.submissions, []);
  await f.close();
});

test('a failed fetch stops loading, offers Retry services and returns to loading while retry is pending', async () => {
  const f = await fixture();
  await f.reject(0);
  assert.equal(f.spinners().length, 0);
  assert.ok(f.text().includes('Unable to connect. Please retry.'));
  await act(() => f.retry().props.onPress());
  assert.equal(f.requests.length, 2);
  assert.ok(f.text().includes('Loading...'));
  assert.ok(!f.text().includes('Unable to connect. Please retry.'));
  assert.equal(f.retry(), undefined);
  await act(() => {
    for (const handler of f.intervals) handler();
    for (const handler of f.listeners) handler('active');
  });
  assert.equal(f.requests.length, 2, 'Foregrounding and timer cannot start duplicate in-flight requests');
  await f.resolve(1);
  assert.equal(f.spinners().length, 0);
  assert.ok(f.text().includes('Fixture service'));
  assert.deepEqual(f.changes, []); assert.deepEqual(f.submissions, []);
  await f.close();
});

test('a genuinely empty catalog does not leave a fake indefinite loader and can be retried', async () => {
  const f = await fixture();
  await f.resolve(0, { services: [] });
  assert.equal(f.spinners().length, 0);
  assert.ok(f.text().includes('Please try loading the services again.'));
  assert.equal(f.next().props.disabled, true);
  await act(() => f.retry().props.onPress());
  assert.ok(f.text().includes('Loading...'));
  await f.resolve(1);
  assert.ok(f.text().includes('Fixture service'));
  await f.close();
});

test('an obsolete request cannot clear the refreshed session loader or replace its services', async () => {
  const f = await fixture();
  await f.updateToken();
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[1].session.idToken, 'refreshed-token');
  await f.resolve(0);
  assert.equal(f.spinners().length, 1);
  assert.ok(!f.text().includes('Fixture service'));
  await f.resolve(1);
  assert.equal(f.spinners().length, 0);
  assert.ok(f.text().includes('Fixture service'));
  await f.close();
});

test('leaving the form clears foreground and retry subscriptions without changing drafts or submitting', async () => {
  const f = await fixture();
  assert.equal(f.intervals.size, 1); assert.equal(f.listeners.size, 1);
  await f.close();
  assert.equal(f.intervals.size, 0); assert.equal(f.listeners.size, 0);
  await f.resolve(0);
  assert.equal(f.requests.length, 1);
  assert.deepEqual(f.changes, []); assert.deepEqual(f.submissions, []);
});

test('an active appointment keeps the booking title and steps but hides offers and disables Next; terminal records restore booking',async()=>{
  const f=await fixture();await f.resolve(0);
  for(const status of ['pending','reschedule_requested','approved','confirmed','scheduled','on_the_way','in_progress']){
    await f.setAppointments([{id:'synthetic',status}]);
    assert.ok(f.text().includes('You already have an active home-service appointment.'));
    assert.ok(f.text().includes('Alphastar Home Service'));
    assert.ok(!f.text().includes('Fixture service'));
    assert.ok(!f.text().includes('Select a service'));
    assert.equal(f.tree.root.findAllByType('PrimaryButton').length,0);
    const steps = f.tree.root.findAllByType('Pressable').filter(node => node.props.accessibilityLabel?.startsWith('Step '));
    assert.equal(steps.length, 5); assert.ok(steps.every(node => node.props.disabled && node.props.accessibilityState.disabled));
    const next = f.tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'Next');
    assert.equal(next.props.disabled, true); assert.equal(next.props.accessibilityState.disabled, true); assert.equal(next.props.onPress, undefined);
    assert.equal(flatten(next.props.style).backgroundColor, '#e2e8e5');
    assert.equal(f.spinners().length, 0); assert.equal(f.intervals.size, 0);
  }
  for(const status of ['completed','cancelled','expired']){
    await f.setAppointments([{id:'synthetic',status}]);assert.equal(f.tree.root.findAllByType('PrimaryButton').length,1);
  }
  assert.deepEqual(f.submissions,[]);await f.close();
});

test('active booking state fits the original card, skips catalog loading, and links only to Schedule', async () => {
  for (const width of [316, 320, 390, 480, 768]) {
    const f = await fixture(width, [{ id: 'synthetic', status: 'on_the_way' }], 4);
    assert.equal(f.requests.length, 0); assert.equal(f.spinners().length, 0);
    assert.equal(f.tree.root.findAllByType('PrimaryButton').length, 0);
    const selected = f.tree.root.findAllByType('Pressable').filter(node => node.props.accessibilityState?.selected);
    assert.equal(selected.length, 1); assert.equal(selected[0].props.accessibilityLabel, 'Step 1: Service');
    const link = f.tree.root.findByProps({ accessibilityRole: 'link' });
    assert.equal(link.props.accessibilityLabel, 'Go to your active appointment schedule');
    assert.ok(link.findAllByType('Text').some(node => node.props.children === 'You already have an active home-service appointment.'));
    assert.ok(link.findAllByType('Text').some(node => node.props.children === 'Go to your active appointment schedule.'));
    assert.equal(flatten(link.props.style).minHeight, 44);
    await act(() => link.props.onPress()); assert.deepEqual(f.submissions, ['view-schedule']);
    assert.deepEqual(f.changes, []); assert.equal(styles.bookingActiveFooter.alignItems, 'flex-end');
    assert.ok(styles.bookingNextButton.width < width - 64);
    await f.close();
  }
});
