const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { headerDividerShadow } = require('./helpers/theme-layout.cjs');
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
const typographyExports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/theme/typography.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: typographyExports });
const declaration = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Appointments');
const homeHeader = find(node => ts.isJsxElement(node) && node.openingElement.attributes.getText(ast).includes('styles.profileDetailsFixedHeader'));
const profile = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Profile');
const homeForm = find(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'ProfileDetailsForm', profile);
const stylesNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
const names = new Set(['notificationHeader', 'mintSectionHeader', 'notificationBackButton', 'notificationBackButtonPressed', 'notificationTitle',
  'profileDetailsFixedHeader', 'profileDetailsFixedTitle', 'profileContent', 'profileScreen', 'profileDetailsScreen', 'profileDetailsScreenSticky',
  'profileDetailsModalPage', 'profileDetailsModalContent', 'profileAppPage']);
function appStyles(width) {
  const properties = stylesNode.initializer.arguments[0].properties.filter(node => names.has(node.name?.getText(ast)));
  return evaluate(`({${properties.map(node => node.getText(ast)).join(',')}})`, {
    typography: typographyExports.typography, headerDividerShadow, SCREEN: { width, height: 800 }, homeSideMargin: 18,
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
  });
}
const flatten = style => Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style;
const session = { uid: 'patient', email: 'account@example.test', idToken: 'fixture-token' };
const originalForm = { date: '2026-10-20', time: '', serviceIds: ['service'], serviceName: 'Service', notes: 'Keep this booking draft' };

async function fixture(width = 360, bottomInset = 0) {
  let savedProfile = { userId: session.uid, fullName: 'Sample Patient', email: 'old-mirror@example.test' };
  const changes = [], saves = [], submissions = [], steps = [], scrolls = [], keyboard = [];
  const styles = appStyles(width);
  const scrollRef = { current: { scrollTo: value => scrolls.push(value) } };
  const context = {
    React, useState: React.useState, useEffect: React.useEffect, useRef: React.useRef,
    useWindowDimensions: () => ({ width, fontScale: 1 }),
    useKeyboardFormScroll: key => ({ scrollRef: key.startsWith('booking-profile:') ? scrollRef : { current: null }, bottomInset }),
    bookingRequest: async () => ({ services: [{ service_id: 'service', service_name: 'Service', status: 'active' }] }),
    patientBookingServices: [{ id: 'service', name: 'Service' }],
    missingHomeAddressFields: value => value.address ? [] : ['Home address'],
    clinicDate: () => '2026-10-09', isBookingDate: () => true, styles, Platform: { OS: 'android' },
    Keyboard: { dismiss: () => keyboard.push('dismiss') },
    AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }, setInterval: () => 1, clearInterval() {},
  };
  for (const name of ['View', 'Text', 'Pressable', 'TextInput', 'ScrollView', 'PrimaryButton', 'AppIcon', 'Modal', 'SafeAreaView', 'KeyboardAvoidingView', 'ProfileDetailsForm', 'BookingDatePicker', 'ActivityIndicator']) context[name] = name;
  const activeGuard = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'hasPendingPatientAppointment');
  const Appointments = evaluate(`${activeGuard.getText(ast)}; ${declaration.getText(ast)}; Appointments`, context);
  let tree;
  const props = () => ({
    session, busy: false, appointments: [], form: { ...originalForm }, profile: savedProfile,
    onChange: value => changes.push(value), onStepChange: value => steps.push(value), onSubmit: () => submissions.push('submit'),
    onSaveProfile: async value => {
      saves.push(value); savedProfile = { ...savedProfile, ...value };
      tree.update(React.createElement(Appointments, props()));
    },
  });
  await act(() => { tree = create(React.createElement(Appointments, props()), {
    createNodeMock: element => element.type === 'ScrollView' ? { scrollTo: value => scrolls.push(value) } : null,
  }); });
  const f = {
    tree, styles, changes, saves, submissions, steps, scrolls, keyboard,
    modal: () => tree.root.findAllByType('Modal').find(node => node.props.animationType === 'slide'),
    prompt: () => tree.root.findAllByType('Modal').find(node => node.props.animationType === 'fade'),
    next: () => tree.root.findByType('PrimaryButton'),
    form: () => f.modal().findByType('ProfileDetailsForm'),
    back: () => f.modal().findByProps({ accessibilityLabel: 'Back from Profile details' }),
    async open() {
      await act(() => f.next().props.onPress());
      assert.equal(f.prompt().props.visible, true);
      const go = f.prompt().findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Go to Profile details'));
      await act(() => go.props.onPress());
      assert.equal(f.prompt().props.visible, false); assert.equal(f.modal().props.visible, true);
    },
    async close() { await act(() => tree.unmount()); },
  };
  return f;
}

test('booking Profile Details matches the Home fixed header, title, back arrow and divider on phones and tablets', async () => {
  for (const width of [316, 320, 360, 390, 480, 768]) {
    const f = await fixture(width); await f.open();
    const expected = evaluate(`(${homeHeader.getText(ast)})`, {
      React, styles: f.styles, View: 'View', Text: 'Text', Pressable: 'Pressable', AppIcon: 'AppIcon', requestProfileDetailsBack() {},
    });
    const expectedChildren = React.Children.toArray(expected.props.children);
    const title = f.modal().findByProps({ accessibilityRole: 'header', children: 'Profile details' });
    const header = title.parent;
    assert.deepEqual(flatten(header.props.style), flatten(expected.props.style));
    assert.deepEqual(flatten(title.props.style), flatten(expectedChildren[1].props.style));
    for (const prop of ['allowFontScaling', 'adjustsFontSizeToFit', 'minimumFontScale', 'numberOfLines']) assert.equal(title.props[prop], expectedChildren[1].props[prop]);
    assert.equal(flatten(header.props.style).borderBottomWidth, 1);
    assert.equal(flatten(header.props.style).borderBottomColor, '#abdace');
    assert.equal(flatten(header.props.style).backgroundColor, '#c9f7e9');
    assert.equal(f.back().props.hitSlop, 8);
    const arrow = f.back().findByType('AppIcon');
    assert.equal(arrow.props.name, 'chevron-left'); assert.equal(arrow.props.size, 24); assert.equal(arrow.props.color, '#111827');
    assert.deepEqual(flatten(f.back().props.style({ pressed: false })), flatten(expectedChildren[0].props.style({ pressed: false })));
    for (let parent = header.parent; parent && parent !== f.modal(); parent = parent.parent) assert.notEqual(parent.type, 'ScrollView', 'The header must not scroll with the form');
    await f.close();
  }
});

test('both entry points use the same ProfileDetailsForm, form width, top spacing and keyboard-safe scrolling', async () => {
  for (const bottomInset of [0, 280]) {
    const f = await fixture(360, bottomInset); await f.open();
    const form = f.form();
    const expected = evaluate(`(${homeForm.getText(ast)})`, {
      React, ProfileDetailsForm: 'ProfileDetailsForm', email: session.email, profile: form.props.profile, patientName: 'Sample Patient',
      backRequestRef: { current: null }, onDetailsVisibleChange() {},
      profileScreenOffsetRef: { current: 0 }, onScrollToRequiredField() {}, onSaveProfile: form.props.onSave,
    });
    assert.equal(form.type, expected.type); assert.equal(form.props.hideInlineHeader, true);
    assert.equal(form.props.hideInlineHeader, expected.props.hideInlineHeader);
    assert.equal(form.props.email, session.email); assert.equal(form.props.profile.userId, session.uid);
    assert.equal(form.props.profile.fullName, 'Sample Patient');
    assert.equal(form.props.onSave, expected.props.onSave);
    assert.equal(form.parent.props.style, f.styles.profileScreen);
    assert.equal(form.parent.props.style.maxWidth, 560);
    const scroll = f.modal().findByType('ScrollView');
    const content = flatten(scroll.props.contentContainerStyle);
    assert.equal(content.paddingHorizontal, f.styles.profileContent.paddingHorizontal);
    assert.equal(content.paddingTop + f.styles.profileDetailsScreenSticky.paddingTop, 14, 'No duplicate inline-header or top padding');
    assert.equal(content.paddingBottom, 24 + bottomInset);
    assert.equal(scroll.props.keyboardShouldPersistTaps, 'handled'); assert.equal(scroll.props.keyboardDismissMode, 'on-drag');
    assert.equal(scroll.props.scrollEventThrottle, 16);
    assert.equal(f.modal().findByType('SafeAreaView').props.style.backgroundColor, f.styles.profileAppPage.backgroundColor);
    form.props.onScrollToFirstRequiredField(235);
    assert.equal(f.scrolls.at(-1).y, 235); assert.equal(f.scrolls.at(-1).animated, true);
    assert.equal(f.saves.length, 0); assert.deepEqual(f.changes, []); assert.deepEqual(f.submissions, []);
    await f.close();
  }
});

test('booking header and modal Android Back request the shared unsaved-changes guard before closing', async () => {
  const f = await fixture(); await f.open();
  let requests = 0;
  const ref = f.form().props.backRequestRef;
  ref.current = () => { requests++; };
  await act(() => f.back().props.onPress());
  await act(() => f.modal().props.onRequestClose());
  assert.equal(requests, 2);
  assert.equal(f.modal().props.visible, true, 'The form stays open until a draft choice is made');
  await act(() => f.form().props.onBack());
  assert.equal(f.modal().props.visible, false, 'Only the guarded completion callback closes the modal');
  assert.deepEqual(f.changes, []); assert.deepEqual(f.saves, []); assert.deepEqual(f.submissions, []);
  await f.close();
});

test('back arrow and Android Back close booking Profile Details without clearing or submitting the appointment', async () => {
  const f = await fixture(); await f.open();
  await act(() => f.back().props.onPress());
  assert.equal(f.modal().props.visible, false); assert.equal(f.keyboard.at(-1), 'dismiss');
  assert.deepEqual(f.steps, [0]); assert.deepEqual(f.changes, []); assert.deepEqual(f.saves, []); assert.deepEqual(f.submissions, []);
  await f.open();
  await act(() => f.modal().props.onRequestClose());
  assert.equal(f.modal().props.visible, false); assert.equal(f.keyboard.at(-1), 'dismiss');
  assert.deepEqual(f.steps, [0]); assert.deepEqual(f.changes, []); assert.deepEqual(f.submissions, []);
  await f.close();
});

test('saving uses the shared profile callback and returning resumes booking only after required details are complete', async () => {
  const f = await fixture(); await f.open();
  const updated = { address: 'Fixture complete address', zipCode: '1234', contactNumber: '09123456789' };
  await act(async () => { await f.form().props.onSave(updated); });
  assert.equal(f.saves.length, 1); assert.deepEqual(f.saves[0], updated);
  assert.equal(f.modal().props.visible, true, 'Saving does not unexpectedly navigate away from Profile Details');
  assert.deepEqual(f.changes, []); assert.deepEqual(f.submissions, []);
  await act(() => f.back().props.onPress());
  await act(() => f.next().props.onPress());
  assert.equal(f.prompt().props.visible, false);
  assert.equal(f.tree.root.findAllByType('BookingDatePicker').length, 1);
  assert.deepEqual(f.steps, [0, 1]);
  assert.deepEqual(f.changes, []); assert.deepEqual(f.submissions, []);
  await f.close();
});
