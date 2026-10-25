const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { headerDividerShadow } = require('./helpers/theme-layout.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const typographyExports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/theme/typography.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: typographyExports });
const typography = typographyExports.typography;

function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}

function evaluate(code, context) {
  const compiled = ts.transpileModule(code, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return vm.runInNewContext(compiled, context);
}

const headerNode = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'View' &&
  node.openingElement.attributes.getText(ast).includes('styles.bookAppointmentHeader'));
assert.ok(headerNode, 'Missing booking-specific fixed header');

function appStyles(names, width = 360) {
  const stylesNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
  const properties = stylesNode.initializer.arguments[0].properties.filter(node => names.has(node.name?.getText(ast)));
  return evaluate(`({${properties.map(node => node.getText(ast)).join(',')}})`, {
    typography, headerDividerShadow, SCREEN: { width }, clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
  });
}

function bookingHeader(width) {
  const styleNames = new Set([
    'notificationHeader', 'mintSectionHeader', 'bookAppointmentHeader',
    'notificationTitle', 'bookAppointmentHeaderTitle', 'bookAppointmentHeaderCopy',
  ]);
  return evaluate(`(${headerNode.getText(ast)});`, {
    React, View: 'View', Text: 'Text', screen: 'appointments',
    styles: appStyles(styleNames, width), recordsFormOpen: false, medicalHistoryReturnScreen: null,
  });
}

const flatten = styles => Array.isArray(styles) ? Object.assign({}, ...styles.filter(Boolean)) : styles;
const headerCopy = header => React.Children.toArray(header.props.children).find(child => child.type === 'View');
const headerTitle = header => React.Children.toArray(headerCopy(header).props.children).find(child => child.props.accessibilityRole === 'header');

test('Book Appointment restores the original mint, left-aligned title-only header at small phone and tablet widths', () => {
  for (const width of [320, 360, 390, 480, 768]) {
    const header = bookingHeader(width);
    const title = headerTitle(header);
    const headerStyle = flatten(header.props.style);
    const titleStyle = flatten(title.props.style);
    assert.equal(title.props.children, 'Book Appointment');
    assert.equal(titleStyle.textAlign, 'left');
    assert.equal(headerStyle.paddingHorizontal, 18);
    assert.equal(headerStyle.paddingLeft, 26);
    assert.equal(headerStyle.alignItems, 'center');
    assert.equal(headerStyle.flexShrink, 0);
    assert.equal(headerCopy(header).props.style.flex, 1);
    assert.equal(titleStyle.minWidth, 0);
    assert.ok(headerStyle.minHeight >= titleStyle.lineHeight + headerStyle.paddingTop + headerStyle.paddingBottom);
    assert.equal(headerStyle.backgroundColor, '#c9f7e9'); assert.equal(titleStyle.color, '#111827');
    assert.equal(React.Children.toArray(headerCopy(header).props.children).length, 1);
    assert.ok(width - headerStyle.paddingLeft - headerStyle.paddingHorizontal > 0);
  }
});

test('the booking heading fits on one line and stays outside the scrolling form', () => {
  const header = bookingHeader(320);
  const title = headerTitle(header);
  assert.equal(title.props.accessibilityRole, 'header');
  assert.equal(title.props.numberOfLines, 1);
  assert.equal(title.props.adjustsFontSizeToFit, true);
  assert.equal(title.props.ellipsizeMode, 'tail');
  assert.equal(title.props.minimumFontScale, 0.8);
  assert.equal(title.props.maxFontSizeMultiplier, 1.2);
  const formScroll = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Animated.ScrollView');
  assert.ok(formScroll && headerNode.end < formScroll.pos, 'Keep the header above, not inside, the scrolling form');
});

test('the booking header has no back arrow and moves the Alphastar subtitle back into the original white card', () => {
  const header = bookingHeader(320);
  const copy = headerCopy(header);
  const children = React.Children.toArray(copy.props.children);
  assert.deepEqual(children.map(child => child.props.children), ['Book Appointment']);
  assert.equal(React.Children.toArray(header.props.children).length, 1, 'No arrow or blank arrow placeholder occupies the title edge');
  const booking = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Appointments');
  assert.match(booking.getText(ast), /style=\{styles\.bookingTitle\}>Alphastar Home Service/);
  assert.doesNotMatch(booking.getText(ast), /AlphaStar Home Service/);
  assert.doesNotMatch(source, /bookAppointmentHeaderSubtitle/);
});

test('Book Appointment and Medical Records use exactly the same font, heading spacing and thin divider', () => {
  for (const width of [320, 360, 480, 768]) {
    const styles = appStyles(new Set(['notificationTitle', 'recordLandingHeaderTitle', 'recordLandingHeader']), width);
    const title = flatten(headerTitle(bookingHeader(width)).props.style);
    const expectedTitle = flatten([styles.notificationTitle, styles.recordLandingHeaderTitle]);
    for (const property of ['fontFamily', 'fontWeight', 'fontSize', 'lineHeight', 'textAlign', 'color', 'minWidth']) {
      assert.equal(title[property], expectedTitle[property], property);
    }
    const header = flatten(bookingHeader(width).props.style);
    for (const property of ['paddingHorizontal', 'paddingLeft', 'paddingTop', 'paddingBottom', 'minHeight', 'borderBottomWidth', 'borderBottomColor']) {
      assert.equal(header[property], styles.recordLandingHeader[property], property);
    }
    assert.equal(header.paddingTop, 24, 'Both headings have six more units of top spacing than before');
  }
});

test('the two title-only headings add eight units of left space without moving the right edge or other headers', () => {
  for (const width of [316, 320, 360, 390, 480, 768]) {
    const base = appStyles(new Set(['notificationHeader', 'recordLandingHeader', 'medicalHistoryHeader']), width);
    const book = flatten(bookingHeader(width).props.style);
    for (const header of [book, base.recordLandingHeader]) {
      const left = header.paddingLeft ?? header.paddingHorizontal;
      const right = header.paddingRight ?? header.paddingHorizontal;
      assert.equal(left, 26); assert.equal(right, 18);
      assert.equal(left - right, 8);
      assert.ok(width - left - right >= 272, 'Keep usable title width on small phones');
      assert.equal(header.paddingTop, 24); assert.equal(header.paddingBottom, 14);
      assert.equal(header.borderBottomWidth, 1); assert.equal(header.borderBottomColor, '#abdace');
    }
    assert.equal(base.notificationHeader.paddingLeft, undefined, 'Do not move form and schedule back buttons');
    assert.equal(base.medicalHistoryHeader.paddingLeft, undefined);
    assert.equal(base.medicalHistoryHeader.paddingHorizontal, 18);
  }
});

test('the booking header uses the same thin divider as Security Settings', () => {
  const security = fs.readFileSync(path.join(__dirname, '../src/components/SecuritySettings.tsx'), 'utf8');
  const securityAst = ts.createSourceFile('SecuritySettings.tsx', security, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function securityHeader(node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(securityAst) === 'header') return node.initializer.getText(securityAst);
    return ts.forEachChild(node, securityHeader);
  }
  const expected = evaluate(`(${securityHeader(securityAst)})`, { headerDividerShadow });
  const actual = flatten(bookingHeader(360).props.style);
  assert.equal(actual.borderBottomWidth, expected.borderBottomWidth);
  assert.equal(actual.borderBottomColor, expected.borderBottomColor);
});

test('booking content reserves space for the bottom navigation only while it is visible', () => {
  const host = find(node => ts.isPropertyAssignment(node) && node.name.getText(ast) === 'paddingBottom' && node.initializer.getText(ast) === 'keyboardVisible ? 12 : bottomNavHeight + 8');
  assert.ok(host, 'Keep controls above the bottom navigation without wasting that space while the keyboard is open');
  const expression = host.initializer.getText(ast);
  assert.equal(evaluate(expression, { keyboardVisible: false, bottomNavHeight: 78 }), 86);
  assert.equal(evaluate(expression, { keyboardVisible: true, bottomNavHeight: 78 }), 12);
  assert.match(source, /screen === "appointments" && styles\.bookingAppPage/);
  assert.doesNotMatch(source, /screen === "appointments" \? "light" : "dark"/);
  assert.equal(appStyles(new Set(['bookingAppPage'])).bookingAppPage.backgroundColor, '#c9f7e9');
});

test('the original-color booking steps and four connectors fit inside the white card without changing form answers', async () => {
  const booking = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Appointments');
  const stylesNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
  const properties = stylesNode.initializer.arguments[0].properties.filter(node => node.name?.getText(ast).startsWith('bookingStep') || ['bookingPanel', 'bookingTitle'].includes(node.name?.getText(ast)));
  const styles = evaluate(`({${properties.map(node => node.getText(ast)).join(',')}})`, { typography });
  for (const width of [320, 360, 768]) {
    const changes = [], submissions = [], steps = [];
    const context = {
      React, useState: React.useState, useEffect: React.useEffect, useRef: React.useRef,
      useWindowDimensions: () => ({ width, fontScale: 1.3 }), useKeyboardFormScroll: () => ({ scrollRef: { current: null } }),
      bookingRequest: async () => ({ services: [{ service_id: 'service', service_name: 'Service', status: 'active' }] }),
      patientBookingServices: [{ id: 'service', name: 'Service' }], missingHomeAddressFields: () => [],
      clinicDate: () => '2026-10-08', isBookingDate: () => true,
      styles: { ...styles, profileDetailsModalContent: { paddingBottom: 16 } }, Platform: { OS: 'android' },
      Keyboard: { dismiss() {} }, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
      setInterval: () => 1, clearInterval() {},
    };
    for (const name of ['View', 'Text', 'Pressable', 'TextInput', 'ScrollView', 'PrimaryButton', 'AppIcon', 'Modal', 'SafeAreaView', 'KeyboardAvoidingView', 'ProfileDetailsForm', 'BookingDatePicker', 'ActivityIndicator']) context[name] = name;
    const guard = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'hasPendingPatientAppointment');
    const Appointments = evaluate(`${guard.getText(ast)}; ${booking.getText(ast)}; Appointments`, context);
    let tree;
    await act(() => { tree = create(React.createElement(Appointments, {
      session: { uid: 'fixture', idToken: 'fixture-token' }, busy: false, appointments: [],
      form: { date: '2026-10-20', time: '', notes: 'Existing draft', serviceName: 'Service', serviceIds: ['service'] },
      profile: {}, onChange: value => changes.push(value), onSaveProfile() {}, onSubmit: () => submissions.push('submit'),
      onStepChange: value => steps.push(value),
    })); });
    const buttons = tree.root.findAllByType('Pressable').filter(node => node.props.accessibilityLabel?.startsWith('Step'));
    assert.equal(buttons.length, 5);
    assert.deepEqual(buttons.map(node => node.props.accessibilityLabel), ['Step 1: Service', 'Step 2: Date', 'Step 3: Time', 'Step 4: Notes', 'Step 5: Review']);
    const row = buttons[0].parent;
    assert.equal(row.props.style.backgroundColor, undefined); assert.equal(row.props.style.flexDirection, 'row');
    assert.equal(row.props.style.flexShrink, 0);
    const panel = flatten(row.parent.props.style);
    assert.equal(panel.backgroundColor, '#ffffff');
    assert.equal(row.parent.children[0].props.children, 'Alphastar Home Service');
    const cellWidth = (width - 2 * panel.marginHorizontal - 2 * panel.paddingHorizontal - 2 * panel.borderWidth - 2 * row.props.style.paddingHorizontal) / 5;
    assert.ok(cellWidth >= 44); assert.ok(styles.bookingStepDot.width <= cellWidth);
    for (const button of buttons) {
      assert.equal(button.props.style({ pressed: false })[0].flex, 1);
      assert.equal(button.props.style({ pressed: false })[0].minWidth, 0);
      const label = button.findAllByType('Text').at(-1);
      assert.equal(label.props.numberOfLines, 1); assert.equal(label.props.adjustsFontSizeToFit, true);
    }
    const connectors = row.findAllByType('View').filter(node => Array.isArray(node.props.style) && node.props.style[0] === styles.bookingStepConnector);
    assert.equal(connectors.length, 4); assert.equal(connectors.at(-1).parent, buttons[3]);
    assert.equal(connectors[0].props.pointerEvents, 'none');
    const activeDot = buttons[0].findAllByType('View').find(node => Array.isArray(node.props.style) && node.props.style[0] === styles.bookingStepDot);
    assert.equal(activeDot.props.style[1].backgroundColor, '#0f8f82');
    assert.equal(flatten(connectors[0].props.style).backgroundColor, '#e8eeeb');
    assert.equal(buttons[3].props.disabled, true, 'Restyling cannot bypass service/date/time validation');
    await act(() => buttons[1].props.onPress());
    assert.equal(tree.root.findAllByType('BookingDatePicker').length, 1);
    assert.equal(flatten(row.findAllByType('View').filter(node => Array.isArray(node.props.style) && node.props.style[0] === styles.bookingStepConnector)[0].props.style).backgroundColor, '#0f8f82');
    await act(() => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'Step 1: Service').props.onPress());
    assert.deepEqual(steps, [0, 1, 0]); assert.deepEqual(changes, []); assert.deepEqual(submissions, []);
    await act(() => tree.unmount());
  }
});

async function progressFixture({ initialStep = 0, validDate = true, validSlot = true, time = '14:00' } = {}) {
  const steps = [], submissions = [], changes = [];
  const declaration = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Appointments');
  const stylesNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
  const names = new Set(stylesNode.initializer.arguments[0].properties.map(node => node.name?.getText(ast)).filter(name => name.startsWith('bookingStep')));
  const styles = appStyles(names);
  const context = {
    React, useState: React.useState, useEffect: React.useEffect, useRef: React.useRef,
    useWindowDimensions: () => ({ width: 360, fontScale: 1 }), useKeyboardFormScroll: () => ({ scrollRef: { current: null } }),
    bookingRequest: async () => ({ services: [{ service_id: 'service', service_name: 'Service', status: 'active' }] }),
    patientBookingServices: [{ id: 'service', name: 'Service' }], missingHomeAddressFields: () => [],
    clinicDate: () => '2026-10-08', isBookingDate: () => validDate, formatDate: value => value, toIso: () => '2026-10-20T14:00:00',
    styles: { ...styles, profileDetailsModalContent: { paddingBottom: 16 } }, Platform: { OS: 'android' },
    Keyboard: { dismiss() {} }, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
    setInterval: () => 1, clearInterval() {},
    ServiceTimeSlots: props => {
      React.useEffect(() => { props.onValidity(validSlot); }, []);
      return React.createElement('Slots', props);
    },
  };
  for (const name of ['View', 'Text', 'Pressable', 'TextInput', 'ScrollView', 'PrimaryButton', 'AppIcon', 'Modal', 'SafeAreaView', 'KeyboardAvoidingView', 'ProfileDetailsForm', 'BookingDatePicker', 'ActivityIndicator']) context[name] = name;
  context.BookingDatePicker = props => {
    React.useEffect(() => { props.onValidity(validDate); }, []);
    return React.createElement('DatePicker', props);
  };
  const guard = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'hasPendingPatientAppointment');
  const Appointments = evaluate(`${guard.getText(ast)}; ${declaration.getText(ast)}; Appointments`, context);
  let tree;
  await act(() => { tree = create(React.createElement(Appointments, {
    initialStep, session: { uid: 'fixture', idToken: 'fixture-token' }, busy: false, appointments: [], profile: {},
    form: { date: '2026-10-20', time, notes: 'Existing draft', serviceName: 'Service', serviceIds: ['service'] },
    onChange: value => changes.push(value), onSaveProfile() {}, onSubmit: () => submissions.push('submit'), onStepChange: value => steps.push(value),
  })); });
  return { tree, steps, submissions, changes,
    buttons: () => tree.root.findAllByType('Pressable').filter(node => node.props.accessibilityLabel?.startsWith('Step')),
    async press(index) { await act(() => this.buttons()[index].props.onPress()); },
    activeLines() { return this.buttons().slice(0, 4).map(button => {
      const line = button.findAllByType('View').find(node => Array.isArray(node.props.style) && node.props.style[0] === styles.bookingStepConnector);
      return flatten(line.props.style).backgroundColor === '#0f8f82';
    }); },
    async close() { await act(() => tree.unmount()); },
  };
}

test('booking connectors update live through all five steps and reset correctly when returning to an earlier step', async () => {
  const f = await progressFixture();
  assert.deepEqual(f.activeLines(), [false, false, false, false]);
  for (let index = 1; index < 5; index++) {
    await f.press(index);
    assert.deepEqual(f.activeLines(), Array.from({ length: 4 }, (_, line) => line < index));
    assert.equal(f.buttons()[index].props.accessibilityState.selected, true);
  }
  await f.press(1); assert.deepEqual(f.activeLines(), [true, false, false, false]);
  await f.press(0); assert.deepEqual(f.activeLines(), [false, false, false, false]);
  assert.deepEqual(f.steps, [0, 1, 2, 3, 4, 1, 0]);
  assert.deepEqual(f.changes, []); assert.deepEqual(f.submissions, []);
  await f.close();
});

test('restored booking progress connects only the lines leading to the restored step without submitting', async () => {
  for (const initialStep of [0, 1, 2, 3, 4]) {
    const f = await progressFixture({ initialStep });
    assert.deepEqual(f.activeLines(), Array.from({ length: 4 }, (_, line) => line < initialStep));
    assert.deepEqual(f.steps, [initialStep]); assert.deepEqual(f.submissions, []); assert.deepEqual(f.changes, []);
    await f.close();
  }
});

test('invalid dates and unavailable times cannot advance or color future booking connectors', async () => {
  const date = await progressFixture({ validDate: false });
  assert.equal(date.buttons()[2].props.disabled, true); await date.press(2);
  assert.deepEqual(date.activeLines(), [false, false, false, false]);
  await date.press(1); assert.deepEqual(date.activeLines(), [true, false, false, false]);
  assert.deepEqual(date.steps, [0, 1]); await date.close();
  const time = await progressFixture({ initialStep: 2, validSlot: false });
  assert.equal(time.buttons()[3].props.disabled, true); await time.press(3);
  assert.deepEqual(time.activeLines(), [true, true, false, false]);
  assert.deepEqual(time.steps, [2]); assert.deepEqual(time.submissions, []); await time.close();
});
