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
const typographyModule = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/theme/typography.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: typographyModule });
const declaration = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Appointments');
const stylesNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
const names = new Set(['input', 'textArea', 'bookingNotesInput', 'bookingScroll', 'bookingTitle', 'bookingPanel',
  'bookingLabel', 'bookingIntro', 'bookingNextButton', 'bookingSubmitButton', 'card', 'cardMain',
  'profileDetailsModalContent', 'secondaryButton', 'secondaryText']);
const styles = evaluate(`({${stylesNode.initializer.arguments[0].properties
  .filter(node => names.has(node.name?.getText(ast)) || node.name?.getText(ast).startsWith('bookingStep'))
  .map(node => node.getText(ast)).join(',')}})`, { typography: typographyModule.typography });
const flatten = style => Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style;
const originalForm = { date: '2026-10-20', time: '14:00', notes: 'Please use the side entrance.', serviceName: 'Service', serviceIds: ['service'] };

async function fixture({ width = 360, height = 800, bottomInset = 0, initialStep = 3, fontScale = 1, busy = false } = {}) {
  const changes = [], submissions = [], steps = [], keyboard = [], visibility = [];
  let form = { ...originalForm }, tree;
  const bookingKeyboard = {
    scrollRef: { current: null }, bottomInset,
    onFocus: () => visibility.push('focus'), onBlur: () => visibility.push('blur'),
    keepFocusedVisible: () => visibility.push('measure'), onScroll() {},
  };
  const context = {
    React, useState: React.useState, useEffect: React.useEffect, useRef: React.useRef,
    useWindowDimensions: () => ({ width, height, fontScale }),
    useKeyboardFormScroll: key => key.startsWith('booking:') ? bookingKeyboard : { scrollRef: { current: null }, bottomInset: 0 },
    bookingRequest: async () => ({ services: [{ service_id: 'service', service_name: 'Service', status: 'active' }] }),
    patientBookingServices: [{ id: 'service', name: 'Service' }], missingHomeAddressFields: () => [],
    clinicDate: () => '2026-10-09', isBookingDate: () => true, formatDate: value => value,
    toIso: () => '2026-10-20T14:00:00', styles, Platform: { OS: 'android' },
    Keyboard: { dismiss: () => keyboard.push('dismiss') },
    AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }, setInterval: () => 1, clearInterval() {},
    ServiceTimeSlots: props => {
      React.useEffect(() => { props.onValidity(true); }, []);
      return React.createElement('Slots', props);
    },
  };
  for (const name of ['View', 'Text', 'Pressable', 'TextInput', 'ScrollView', 'PrimaryButton', 'AppIcon', 'Modal', 'SafeAreaView', 'KeyboardAvoidingView', 'ProfileDetailsForm', 'BookingDatePicker', 'ActivityIndicator']) context[name] = name;
  const activeGuard = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'hasPendingPatientAppointment');
  const Appointments = evaluate(`${activeGuard.getText(ast)}; ${declaration.getText(ast)}; Appointments`, context);
  const props = () => ({
    initialStep, session: { uid: 'patient', email: 'patient@example.test', idToken: 'test-token' },
    busy, appointments: [], form, profile: { address: 'Fixture complete address' },
    onChange: value => { form = value; changes.push(value); tree.update(React.createElement(Appointments, props())); },
    onStepChange: value => steps.push(value), onSaveProfile() {}, onSubmit: () => submissions.push({ ...form }),
  });
  await act(() => { tree = create(React.createElement(Appointments, props())); });
  return {
    tree, changes, submissions, steps, keyboard, visibility,
    input: () => tree.root.findByProps({ accessibilityLabel: 'Notes (optional)' }),
    scroll: () => tree.root.findAllByType('ScrollView').find(node => node.props.style === styles.bookingScroll),
    next: () => tree.root.findByType('PrimaryButton'),
    back: () => tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Back')),
    form: () => form,
    async enter(value) { await act(() => this.input().props.onChangeText(value)); },
    async close() { await act(() => tree.unmount()); },
  };
}

function contrast(first, second) {
  const luminance = hex => {
    const channels = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return channels.reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  };
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('Notes has readable text, a visible multiline box and enough padding on small phones and tablets', async () => {
  for (const width of [316, 320, 360, 390, 480, 768]) {
    const f = await fixture({ width, height: 500, fontScale: 1.3 });
    try {
      const input = f.input(), style = flatten(input.props.style);
      assert.equal(input.props.value, originalForm.notes);
      assert.equal(input.props.multiline, true); assert.equal(input.props.scrollEnabled, true);
      assert.equal(style.height, 144); assert.equal(style.minHeight, 144); assert.equal(style.flexShrink, 0);
      assert.equal(style.alignSelf, 'stretch'); assert.equal(style.position, undefined); assert.equal(style.opacity, undefined);
      assert.equal(style.fontSize, 16); assert.equal(style.lineHeight, 24); assert.equal(style.textAlignVertical, 'top');
      assert.equal(style.borderWidth, 1); assert.equal(style.borderRadius, 14); assert.equal(style.borderColor, '#9ccfc3');
      assert.equal(style.paddingTop, 12); assert.equal(style.paddingBottom, 12); assert.equal(style.paddingHorizontal, 14);
      assert.equal(input.props.selectionColor, '#0f8f82');
      assert.equal(input.props.underlineColorAndroid, 'transparent');
      assert.ok(contrast(style.color, style.backgroundColor) >= 4.5);
      assert.ok(contrast(input.props.placeholderTextColor, style.backgroundColor) >= 4.5);
      assert.ok(width - 2 * styles.bookingPanel.marginHorizontal - 2 * styles.bookingPanel.paddingHorizontal - 2 * style.paddingHorizontal > 200);
    } finally { await f.close(); }
  }
});

test('Notes headings scroll with the input instead of consuming its keyboard-resized viewport', async () => {
  const f = await fixture({ height: 500 });
  try {
    const scroll = f.scroll();
    assert.equal(scroll.props.style.flex, 1); assert.equal(scroll.props.style.minHeight, 0);
    assert.equal(scroll.props.scrollEnabled, undefined, 'The notes form remains scrollable');
    assert.equal(f.input().parent, scroll);
    const title = f.tree.root.findByProps({ children: 'Alphastar Home Service' });
    assert.equal(title.parent, scroll);
    const heading = scroll.findByProps({ accessibilityRole: 'header', children: 'Notes (optional)' });
    assert.equal(heading.parent, scroll);
    assert.equal(scroll.findAllByType('Pressable').filter(node => node.props.accessibilityLabel?.startsWith('Step')).length, 5);
    assert.equal(scroll.findAllByType('PrimaryButton').length, 0, 'Next stays reachable outside the scroll');
    assert.equal(scroll.findAllByType('Text').filter(node => node.props.children === 'Alphastar Home Service').length, 1);
  } finally { await f.close(); }
});

test('keyboard overlap reserves scroll space and text growth rechecks Notes visibility', async () => {
  for (const bottomInset of [0, 120, 280]) {
    const f = await fixture({ bottomInset });
    try {
      const scroll = f.scroll();
      assert.equal(flatten(scroll.props.contentContainerStyle).paddingBottom, 24 + bottomInset);
      assert.equal(scroll.props.keyboardShouldPersistTaps, 'handled'); assert.equal(scroll.props.keyboardDismissMode, 'on-drag');
      scroll.props.onFocus(); f.input().props.onContentSizeChange(); scroll.props.onLayout(); scroll.props.onContentSizeChange();
      assert.deepEqual(f.visibility, ['focus', 'measure', 'measure', 'measure']);
      assert.equal(f.input().props.maxLength, undefined, 'The visibility fix must not truncate saved notes');
    } finally { await f.close(); }
  }
});

test('long multiline Notes remain intact through Review, Back and explicit appointment submission', async () => {
  const f = await fixture();
  const notes = 'Please call at the gate.\nUse the side entrance.\n' + 'Additional directions for the clinic. '.repeat(35);
  try {
    await f.enter(notes);
    assert.equal(f.input().props.value, notes);
    for (const key of ['serviceName', 'serviceIds', 'date', 'time']) assert.deepEqual(f.form()[key], originalForm[key]);
    await act(() => f.next().props.onPress());
    assert.equal(f.keyboard.at(-1), 'dismiss'); assert.deepEqual(f.steps, [3, 4]);
    const review = f.scroll().findByProps({ children: notes.trim() });
    assert.equal(review.props.numberOfLines, undefined, 'Review displays the complete note');
    assert.equal(f.submissions.length, 0, 'Next does not submit the appointment');
    await act(() => f.back().props.onPress());
    assert.equal(f.keyboard.at(-1), 'dismiss'); assert.equal(f.input().props.value, notes);
    await act(() => f.next().props.onPress());
    assert.equal(f.next().props.disabled, false);
    await act(() => f.next().props.onPress());
    assert.equal(f.submissions.length, 1); assert.equal(f.submissions[0].notes, notes);
  } finally { await f.close(); }
});

test('Notes stays optional and returning to Time preserves both the selected slot and entered note', async () => {
  const f = await fixture();
  try {
    await act(() => f.back().props.onPress());
    assert.equal(f.tree.root.findByType('Slots').props.selected, originalForm.time);
    assert.equal(f.form().notes, originalForm.notes);
    await act(() => f.next().props.onPress());
    await f.enter('');
    assert.equal(f.next().props.disabled, false);
    await act(() => f.next().props.onPress());
    assert.ok(f.scroll().findByProps({ children: 'No notes added' }));
    assert.equal(f.form().notes, ''); assert.equal(f.submissions.length, 0);
  } finally { await f.close(); }
});

test('the other booking steps keep their original fixed branding and navigation checks', async () => {
  for (const initialStep of [0, 1, 2, 4]) {
    const f = await fixture({ initialStep, busy: true });
    try {
      const scroll = f.scroll();
      const title = f.tree.root.findByProps({ children: 'Alphastar Home Service' });
      assert.equal(title.parent, scroll.parent);
      assert.equal(scroll.findAllByType('Text').filter(node => node.props.children === 'Alphastar Home Service').length, 0);
      assert.equal(f.next().props.disabled, true);
      assert.deepEqual(f.steps, [initialStep]); assert.deepEqual(f.changes, []); assert.deepEqual(f.submissions, []);
    } finally { await f.close(); }
  }
});
