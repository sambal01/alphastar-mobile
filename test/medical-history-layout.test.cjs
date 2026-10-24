const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { cardSurface, colors, headerDividerShadow } = require('./helpers/theme-layout.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}
function functionCode(name) {
  const node = find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node, name);
  return node.getText(ast);
}
function evaluate(code, context) {
  return vm.runInNewContext(ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText, context);
}
const questionDeclaration = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'medicalHistoryQuestions');
const smpeQuestions = evaluate(`const ${questionDeclaration.getText(ast)}; medicalHistoryQuestions`, {});
function declaredValue(name) {
  const declaration = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === name);
  return evaluate(`const ${declaration.getText(ast)}; ${name}`, {});
}
const smpePersonalFields = declaredValue('personalBackgroundFields');
const smpePhysicalFields = declaredValue('physicalAssessmentFields');
const smpeLayoutExports = {};
evaluate(fs.readFileSync('src/lib/smpeSubmittedHeader.ts', 'utf8'), { exports: smpeLayoutExports });
const { submittedSmpeHeaderLayout } = smpeLayoutExports;
const typographyExports = {};
evaluate(fs.readFileSync('src/theme/typography.ts', 'utf8'), { exports: typographyExports });
const { typography } = typographyExports;
const flattenStyle = style => Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style;
const stylesNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
const selectedStyles = stylesNode.initializer.arguments[0].properties.filter(node =>
  /^(medicalHistory(Header|Empty|RecordsButton)|record(Status|Submitted|Detail|Search|ListArrow|LandingHeader)|smpe(FormHeader|HeaderTitle|Preview|Print)|bookAppointmentHeader|mintSectionHeader|notification(Header|Title|BackButton))/.test(node.name?.getText(ast)));
function styles(width = 360) {
  return evaluate(`({${selectedStyles.map(node => node.getText(ast)).join(',')}})`, {
    typography, cardSurface, colors, headerDividerShadow, SCREEN: { width }, clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
  });
}
async function fixture(records = [], options = {}) {
  const calls = [], prints = [], alerts = [];
  const historyBackRequestRef = { current: null };
  let draftState, replaceRecords;
  const context = {
    React, Fragment: React.Fragment, useState: React.useState, useMemo: React.useMemo,
    useEffect: React.useEffect, useRef: React.useRef, styles: styles(options.width || 360),
    usePatientDraft: (_, __, initial) => {
      const [draft, setDraft] = React.useState(() => ({ ...initial(), ...options.draft }));
      draftState = draft;
      return [draft, setDraft, next => setDraft(next || initial()), true];
    },
    useKeyboardFormScroll: () => ({}), useSafeAreaInsets: () => ({ top: 0 }),
    useWindowDimensions: () => ({ width: options.width || 360, fontScale: options.fontScale || 1 }), submittedSmpeHeaderLayout,
    Keyboard: { addListener: () => ({ remove() {} }), dismiss() {} },
    Platform: { OS: 'android' },
    personalBackgroundFields: options.realPreview ? smpePersonalFields : [['firstName', 'First name']],
    guardianPersonalFieldKeys: options.realPreview ? new Set(['guardianName', 'relationship', 'guardianContactNumber']) : new Set(),
    personalChoiceOptions: {}, keyboardPersonalFieldKeys: ['firstName'],
    medicalHistoryQuestions: options.realQuestions ? smpeQuestions : [['allergy', 'Allergy']],
    physicalAssessmentFields: options.realPreview ? smpePhysicalFields : [['remarks', 'Remarks']],
    profileLogoImage: 'logo', medicalHistoryImage: 'medical-history', recordSafetyImage: 'safety', patientDrafts: { peek: () => undefined }, formatDate: value => value || '',
    friendlyErrorMessage: error => error.message,
    launchSmpePrintPreview: async data => { calls.push('print'); prints.push(data); await options.launchPrint?.(data); }, Alert: { alert: (...values) => alerts.push(values) },
    fetch: () => { throw new Error('The cellular connection is unavailable'); },
    StyleSheet: { absoluteFill: { position: 'absolute', inset: 0 } },
    require: path => { assert.equal(path, '../assets/SMPE.jpg'); return 'bundled-smpe-template'; },
  };
  for (const name of ['ScrollView', 'View', 'Text', 'TextInput', 'AppIcon', 'Image', 'Pressable', 'PrimaryButton', 'SmpeFormPreview', 'KeyboardAvoidingView', 'FloatingPatientInput', 'Modal', 'ActivityIndicator']) context[name] = name;
  if (options.realPreview) {
    context.getSmpeRemarks = evaluate(`${functionCode('getSmpeRemarks')}; getSmpeRemarks`, context);
    context.SmpeFormPreview = evaluate(`${functionCode('SmpeFormPreview')}; SmpeFormPreview`, context);
  }
  const Records = evaluate(`${functionCode('isPatientSubmittedSmpeRecord')}; ${functionCode('Records')}; Records`, context);
  function RecordsHost() {
    const [recordRows, setRecordRows] = React.useState(records);
    replaceRecords = setRecordRows;
    const [statusRecordId, setStatusRecordId] = React.useState(options.statusRecordId || null);
    const onHistoryRecordChange = React.useCallback(id => {
      if (options.trackRecords) calls.push(['record', id]);
      setStatusRecordId(id);
    }, []);
    const onStepChange = React.useCallback(step => calls.push(['step', step]), []);
    return React.createElement(Records, {
      patientUid: options.patientUid || 'fixture', busy: false, formOpen: options.formOpen ?? true, openLatestRecordForEdit: false,
      onFormOpenChange: value => { if (options.trackForm) calls.push(['form', value]); },
      onSavedRecordOpenChange() {}, onOpenNotifications() {}, onOpenPrivacyPolicy() {},
      onOpenMedicalRecords: () => calls.push('records'), onSubmit() {}, profile: null,
      statusOnly: options.statusOnly ?? true, statusRecordId, records: recordRows,
      initialStep: options.initialStep, onStepChange: options.trackSteps ? onStepChange : undefined,
      historyBackRequestRef, onHistoryRecordChange,
    });
  }
  let tree;
  await act(() => { tree = create(React.createElement(RecordsHost)); });
  return { tree, calls, prints, alerts, draft: () => draftState, text: () => JSON.stringify(tree.toJSON()),
    viewButton(recordId) { return tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel?.startsWith('View SMPE Record') && (!recordId || node.props.accessibilityLabel.endsWith(recordId))); },
    actionButton(recordId) { return tree.root.findAllByType('Pressable').find(node => /^(Print|View) your SMPE record/.test(node.props.accessibilityLabel || '') && (!recordId || node.props.accessibilityLabel.endsWith(recordId))); },
    async updateRecords(next) { await act(() => replaceRecords(next)); },
    async search(value) { await act(() => tree.root.findByType('TextInput').props.onChangeText(value)); },
    async backToHistory() {
      assert.equal(typeof historyBackRequestRef.current, 'function', 'The fixed header can return to the History list');
      await act(() => historyBackRequestRef.current());
    },
    historyBackRequestRef,
    async close() { await act(() => tree.unmount()); },
  };
}
test('empty Medical History uses the history illustration and Submitted forms (0), with no Alphastar/SMPE heading', async () => {
  const f = await fixture();
  assert.doesNotMatch(f.text(), /Student Medical|Physical Examination|Alphastar Clinic logo/);
  assert.match(f.text(), /No records submitted yet/);
  assert.match(f.text(), /You don’t have any submitted medical forms yet\. Open Medical Records to /);
  assert.doesNotMatch(source, /Medical Records is where you can start a new medical form\./i);
  const input = f.tree.root.findByType('TextInput');
  assert.equal(input.props.placeholder, 'Search medical records');
  assert.equal(input.props.accessibilityLabel, 'Search medical history');
  const [illustration] = f.tree.root.findAllByType('Image');
  assert.equal(f.tree.root.findAllByType('Image').length, 1);
  assert.equal(illustration.props.accessibilityLabel, 'Medical history illustration');
  assert.equal(illustration.props.source, 'medical-history'); assert.equal(illustration.props.resizeMode, 'contain');
  assert.equal(illustration.props.style.backgroundColor, 'transparent');
  const card = illustration.parent;
  const sectionTitle = f.tree.root.findAllByType('Text').find(node => node.props.accessibilityRole === 'header');
  assert.equal(sectionTitle.props.children, 'Submitted forms (0)');
  assert.equal(card.findAllByType('Text').includes(sectionTitle), false, 'The count is above, not inside, the card');
  const scrollChildren = f.tree.root.findByType('ScrollView').children;
  assert.equal(scrollChildren[1], sectionTitle);
  assert.equal(scrollChildren[2], card);
  assert.equal(card.findAllByType('View').length, 1, 'No logo tile, SMPE heading row, or internal divider remains');
  const link = card.findAllByType('Text').find(node => node.props.accessibilityLabel === 'Go to Medical Records');
  assert.ok(link); assert.equal(link.props.accessibilityRole, 'link'); assert.equal(link.props.children, 'get started.');
  assert.equal(link.props.style.color, colors.accent); assert.equal(link.props.style.textDecorationLine, 'underline');
  await act(() => link.props.onPress()); assert.deepEqual(f.calls, ['records']);
  assert.equal(card.findAllByType('Pressable').length, 0, 'Use the inline link instead of a filled CTA, like Appointment Schedule');
  assert.doesNotMatch(source, /medicalHistoryFormIcon/);
  await f.close();
});

test('empty Medical History matches Appointment Schedule card, type, colors, spacing and safe image size', async () => {
  const scheduleSource = fs.readFileSync('src/components/ScheduleHistory.tsx', 'utf8');
  const scheduleAst = ts.createSourceFile('ScheduleHistory.tsx', scheduleSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const scheduleStyles = find(node => ts.isVariableDeclaration(node) && node.name?.getText(scheduleAst) === 'styles', scheduleAst);
  const names = ['emptyCard', 'emptyTitle', 'emptyText', 'inlineLink', 'listTitle', 'scheduleEmptyIllustration'];
  const properties = scheduleStyles.initializer.arguments[0].properties.filter(node => names.includes(node.name?.getText(scheduleAst)));
  const expected = evaluate(`({${properties.map(node => node.getText(scheduleAst)).join(',')}})`, { cardSurface, colors, typography });
  for (const width of [316, 320, 360, 390, 480, 768]) for (const fontScale of [1, 1.3, 2]) {
    const s = styles(width);
    for (const [actual, target] of [
      ['medicalHistoryEmptyCard', 'emptyCard'], ['medicalHistoryEmptyTitle', 'emptyTitle'],
      ['medicalHistoryEmptyText', 'emptyText'], ['medicalHistoryEmptyLink', 'inlineLink'],
    ]) assert.deepEqual(JSON.parse(JSON.stringify(s[actual])), JSON.parse(JSON.stringify(expected[target])));
    for (const [key, value] of Object.entries(expected.listTitle)) assert.equal(s.medicalHistoryEmptySectionTitle[key], value);
    assert.equal(s.medicalHistoryEmptySectionTitle.marginBottom, 12);
    for (const [key, value] of Object.entries(expected.scheduleEmptyIllustration)) assert.equal(s.medicalHistoryEmptyIllustration[key], value);
    assert.equal(s.medicalHistoryEmptyIllustration.maxWidth, '100%');
    const innerWidth = width - 2 * s.recordStatusContent.padding - 2 * s.medicalHistoryEmptyCard.paddingHorizontal - 2 * s.medicalHistoryEmptyCard.borderWidth;
    assert.ok(innerWidth >= s.medicalHistoryEmptyIllustration.width, 'The centered image fits within the card on supported phones');
    assert.equal(s.medicalHistoryEmptyCard.height, undefined, 'Text can grow at larger font settings');
    const f = await fixture([], { width, fontScale });
    const title = f.tree.root.findAllByType('Text').find(node => node.props.children === 'No records submitted yet');
    assert.equal(title.props.numberOfLines, undefined); assert.notEqual(title.props.allowFontScaling, false);
    assert.equal(f.tree.root.findByType('ScrollView').props.showsVerticalScrollIndicator, false);
    await f.close();
  }
  const image = find(node => ts.isVariableDeclaration(node) && node.name?.getText(ast) === 'medicalHistoryImage');
  assert.equal(image.initializer.arguments[0].text, '../assets/medical history.png');
  const png = fs.readFileSync('assets/medical history.png');
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0);
});

test('empty History does not count clinic records or confuse an empty search with Submitted forms (0)', async () => {
  const f = await fixture([{ id: 'clinic', recordType: 'clinic_note', recordedAt: '2026-10-09' }]);
  assert.match(f.text(), /Submitted forms \(0\)/);
  await f.search('not-found');
  assert.match(f.text(), /No medical history matches that search/);
  assert.doesNotMatch(f.text(), /Submitted forms \(0\)|No records submitted yet/);
  assert.equal(f.tree.root.findAllByType('Image').length, 0);
  await f.search(''); assert.match(f.text(), /No records submitted yet/);
  assert.deepEqual(f.calls, [], 'No form opens until the patient taps the link');
  await f.close();
});
test('the History layout keeps submitted statuses, searching, and in-app record viewing intact', async () => {
  const f = await fixture([{ id: 'saved', patientSubmitted: true, recordType: 'patient_medical_record', personalBackground: { firstName: 'Fictional' }, submittedAt: '2026-10-08', status: 'Approved', medicalRecordId: 'SMPE-fixture' }]);
  assert.match(f.text(), /Approved/); assert.match(f.text(), /SMPE-fixture/);
  assert.doesNotMatch(f.text(), /No records submitted yet/);
  const print = f.viewButton();
  assert.ok(print); await act(() => print.props.onPress()); assert.deepEqual(f.calls, []);
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.personalBackground.firstName, 'Fictional');
  await f.backToHistory();
  await f.search('Fictional'); assert.match(f.text(), /Matching medical history/); assert.match(f.text(), /Approved/);
  await f.search('not-found'); assert.match(f.text(), /No medical history matches that search/);
  await f.search(''); assert.match(f.text(), /SMPE-fixture/);
  await f.close();
});

test('submitted SMPE cards match the reference with plain icons, a pending badge, divider and teal View button', async () => {
  const record = { id: 'pending', patientSubmitted: true, recordType: 'patient_medical_record',
    submittedAt: '2026-10-08T03:20:00Z', medicalRecordId: 'SMPE-FICTIONAL-RECORD', personalBackground: { firstName: 'Fictional' } };
  for (const width of [320, 360, 390, 480, 768]) {
    const f = await fixture([record], { width });
    const visibleText = f.tree.root.findAllByType('Text').map(node => Array.isArray(node.props.children) ? node.props.children.join('') : node.props.children).join(' ').replace(/\s+/g, ' ');
    assert.match(visibleText, /Submitted Forms \(1\)/);
    assert.match(visibleText, /Student Medical & Physical Examination/);
    assert.match(visibleText, /Pending Review|Submitted On|Record ID|View SMPE Record/);
    assert.doesNotMatch(visibleText, /Latest first|Open SMPE records/);
    const logo = f.tree.root.findByType('Image');
    assert.equal(logo.props.source, 'logo'); assert.equal(logo.props.resizeMode, 'contain');
    assert.equal(flattenStyle(logo.props.style).backgroundColor, 'transparent');
    const header = logo.parent.parent;
    assert.equal(flattenStyle(header.props.style).flexWrap, 'nowrap');
    const card = header.parent.parent;
    const cardStyle = Object.assign({}, ...card.props.style);
    assert.equal(cardStyle.backgroundColor, '#ffffff'); assert.equal(cardStyle.borderRadius, 22);
    const contentStyle = flattenStyle(f.tree.root.findByType('ScrollView').props.contentContainerStyle);
    const innerWidth = width - 2 * contentStyle.paddingHorizontal - 2 * cardStyle.padding - 2 * cardStyle.borderWidth;
    assert.ok(innerWidth >= flattenStyle(logo.parent.props.style).minWidth, 'Logo/title can fit even on the narrowest phone');
    const icons = card.findAllByType('AppIcon');
    for (const name of ['calendar', 'file-text']) {
      const icon = icons.find(node => node.props.name === name);
      assert.ok(icon); assert.equal(icon.props.style.backgroundColor, 'transparent');
      assert.equal(icon.props.color, '#0f8f82'); assert.equal(icon.props.size, 26);
      assert.equal(icon.parent.props.style.backgroundColor, undefined, 'No colored tile behind a metadata icon');
      const copy = icon.parent.findAllByType('View').find(node => node.props.style?.minWidth === 0);
      assert.equal(copy.props.style.flex, 1);
      assert.ok(innerWidth - icon.props.style.width - icon.parent.props.style.gap > 0);
    }
    const status = card.findAllByType('Text').find(node => node.props.children === 'Pending Review');
    assert.equal(Object.assign({}, ...status.props.style).color, '#a86c12');
    assert.equal(Object.assign({}, ...status.parent.props.style.filter(Boolean)).backgroundColor, '#fff3cf');
    assert.ok(status.parent.findAllByType('AppIcon').some(node => node.props.name === 'clock'));
    assert.ok(card.findAllByType('View').some(node => node.props.style?.height === 1 && node.props.style?.backgroundColor === '#d7eee6'));
    const id = card.findAllByType('Text').find(node => node.props.children === record.medicalRecordId);
    assert.equal(id.props.selectable, true); assert.equal(id.props.numberOfLines, undefined, 'Long IDs wrap instead of disappearing');
    const button = f.actionButton(record.medicalRecordId);
    assert.equal(button.props.accessibilityRole, 'button'); assert.notEqual(button.props.disabled, true);
    assert.equal(button.props.style({ pressed: false })[0].backgroundColor, '#0f8f82');
    assert.equal(button.props.style({ pressed: true })[1].backgroundColor, '#0b766b');
    assert.ok(button.props.style({ pressed: false })[0].minHeight >= 48);
    assert.ok(button.findAllByType('AppIcon').some(node => node.props.name === 'arrow-right' && node.props.color === '#ffffff'));
    await f.close();
  }
});

test('Pending Review stays to the right of a complete two-line SMPE title at narrow phone and tablet widths', async () => {
  for (const width of [316, 320, 360, 390, 480, 768]) for (const fontScale of [1, 1.3, 2]) {
    const f = await fixture([{ id: 'pending', patientSubmitted: true, recordType: 'patient_medical_record', status: 'Pending Review' }], { width, fontScale });
    const title = f.tree.root.findAllByType('Text').find(node => node.props.accessibilityLabel === 'Student Medical & Physical Examination');
    const status = f.tree.root.findAllByType('Text').find(node => node.props.children === 'Pending Review');
    const heading = title.parent, badge = status.parent, header = heading.parent;
    assert.equal(header, badge.parent, 'Title and badge are in the same header row');
    assert.deepEqual(header.children, [heading, badge], 'Badge follows the title on the right');
    assert.equal(flattenStyle(header.props.style).flexWrap, 'nowrap');
    assert.equal(flattenStyle(header.props.style).alignItems, 'center');
    assert.equal(flattenStyle(heading.props.style).flex, 1); assert.equal(flattenStyle(heading.props.style).minWidth, 0);
    assert.equal(flattenStyle(badge.props.style).flexShrink, 0); assert.equal(flattenStyle(badge.props.style).alignSelf, 'center');
    assert.equal(flattenStyle(heading.findByType('Image').props.style).flexShrink, 0);
    assert.equal(title.props.children, 'Student Medical &\nPhysical Examination');
    assert.equal(title.props.numberOfLines, 2); assert.equal(title.props.adjustsFontSizeToFit, true); assert.equal(title.props.allowFontScaling, false);
    assert.equal(status.props.numberOfLines, 1); assert.equal(status.props.adjustsFontSizeToFit, true); assert.equal(status.props.allowFontScaling, false);
    const dimensions = submittedSmpeHeaderLayout(width - 50);
    assert.equal(flattenStyle(badge.props.style).width, dimensions.badgeWidth);
    assert.equal(flattenStyle(title.props.style).fontSize, dimensions.titleFontSize);
    assert.equal(flattenStyle(badge.props.style).marginLeft, undefined, 'The badge is its own fixed column, not a second-row auto margin');
    assert.ok(dimensions.titleWidth >= 120, 'There is enough space for both full title lines on supported phones');
    const textRight = dimensions.logoSize + dimensions.gap + dimensions.titleWidth;
    const badgeLeft = textRight + dimensions.gap;
    assert.equal(badgeLeft + dimensions.badgeWidth, width - 50, 'Title and badge occupy separate non-overlapping columns within the card');
    await act(() => header.props.onLayout({ nativeEvent: { layout: { width: width - 58 } } }));
    const measured = submittedSmpeHeaderLayout(width - 58);
    const newTitle = f.tree.root.findAllByType('Text').find(node => node.props.accessibilityLabel === 'Student Medical & Physical Examination');
    assert.equal(flattenStyle(newTitle.props.style).fontSize, measured.titleFontSize, 'Actual card width updates the font before a safe-area/inset can cut off text');
    assert.notEqual(f.viewButton().props.disabled, true);
    await f.close();
  }
});

test('submitted forms are newest first without a sort control and each View button opens its own saved form', async () => {
  const records = [
    { id: 'older', medicalRecordId: 'SMPE-OLDER', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-06', status: 'Approved', personalBackground: { firstName: 'Older' } },
    { id: 'newer', medicalRecordId: 'SMPE-NEWER', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-08', status: 'Pending Review', personalBackground: { firstName: 'Newer' } },
    { id: 'clinic', medicalRecordId: 'NON-SMPE', recordType: 'clinic_note', recordedAt: '2026-10-09' },
  ];
  const before = JSON.stringify(records), f = await fixture(records);
  const title = f.tree.root.findAllByType('Text').find(node => node.props.accessibilityRole === 'header');
  assert.equal(title.props.children.join(''), 'Submitted Forms (2)');
  const buttons = f.tree.root.findAllByType('Pressable').filter(node => node.props.accessibilityLabel?.startsWith('View SMPE Record'));
  assert.deepEqual(buttons.map(node => node.props.accessibilityLabel), ['View SMPE Record SMPE-NEWER', 'View SMPE Record SMPE-OLDER']);
  await act(() => buttons[1].props.onPress());
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.personalBackground.firstName, 'Older');
  await f.backToHistory();
  await act(() => f.viewButton('SMPE-NEWER').props.onPress());
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.personalBackground.firstName, 'Newer');
  assert.equal(f.prints.length, 0, 'Viewing does not launch Android print services');
  await f.backToHistory();
  assert.equal(JSON.stringify(records), before, 'Restyling and viewing do not change submitted data');
  await f.search('Older'); assert.match(f.text(), /Matching medical history/); assert.doesNotMatch(f.text(), /SMPE-NEWER/);
  const result = f.tree.root.findAllByType('Pressable').find(node => node.props.accessibilityHint === 'Opens this saved medical record');
  await act(() => result.props.onPress());
  assert.equal(f.tree.root.findAllByType('TextInput').length, 0);
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.personalBackground.firstName, 'Older');
  await f.close();
});

test('notification-selected SMPE and all review status colors remain accurate in the new cards', async () => {
  for (const [status, color] of [['Approved', '#187245'], ['Rejected', '#b42318'], ['Needs Correction', '#995c00']]) {
    const f = await fixture([
      { id: 'older', medicalRecordId: 'SMPE-SELECTED', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-06', status, staffRemarks: 'Fictional clinic feedback' },
      { id: 'newer', medicalRecordId: 'SMPE-NEWER', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-08', status: 'Pending Review' },
    ], { statusRecordId: 'older' });
    assert.ok(f.viewButton('SMPE-SELECTED')); assert.equal(f.viewButton('SMPE-NEWER'), undefined);
    assert.match(f.text(), /Fictional clinic feedback/);
    const label = f.tree.root.findAllByType('Text').find(node => node.props.children === status);
    assert.equal(Object.assign({}, ...label.props.style.filter(Boolean)).color, color);
    await f.close();
  }
});

test('a missing selected record never falls back to another patient submission, and Back restores the full list', async () => {
  const record = { id: 'available', medicalRecordId: 'SMPE-AVAILABLE', patientSubmitted: true,
    recordType: 'patient_medical_record', personalBackground: { firstName: 'Fictional available record' } };
  const f = await fixture([record], { statusRecordId: 'unavailable', initialStep: 6, realPreview: true });
  assert.match(f.text(), /Record unavailable/);
  assert.doesNotMatch(f.text(), /Fictional available record|Patient Information/);
  assert.equal(f.tree.root.findAllByType('Image').length, 0);
  assert.equal(f.tree.root.findAllByType('TextInput').length, 0);
  assert.equal(f.tree.root.findAllByType('Pressable').filter(node => node.props.accessibilityLabel === 'Print SMPE record').length, 0);
  await f.backToHistory();
  assert.ok(f.viewButton('SMPE-AVAILABLE'));
  assert.equal(f.tree.root.findByType('TextInput').props.value, '');
  await f.close();
});

test('repeated View taps open the selected record immediately even if networking and printing fail', async () => {
  const f = await fixture([
    { id: 'older', medicalRecordId: 'SMPE-OLDER', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-06' },
    { id: 'newer', medicalRecordId: 'SMPE-NEWER', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-08' },
  ], { launchPrint: () => { throw new Error('Android print services are unavailable'); }, trackSteps: true });
  const press = f.viewButton('SMPE-OLDER').props.onPress;
  await act(() => { press(); press(); });
  assert.equal(f.prints.length, 0);
  assert.deepEqual(f.alerts, []);
  assert.equal(f.tree.root.findAllByType('SmpeFormPreview').length, 1);
  assert.deepEqual(f.calls, [['step', 0], ['step', 6]]);
  assert.equal(f.tree.root.findAllByType('ActivityIndicator').length, 0);
  assert.doesNotMatch(f.text(), /Opening SMPE Record/);
  await f.backToHistory(); assert.ok(f.viewButton('SMPE-NEWER'));
  await f.close();
});

test('the native SMPE viewer shows a centered transparent logo above clean saved text without the broken form image, search or extra back button', async () => {
  const record = { id: 'cellular', medicalRecordId: 'SMPE-CELLULAR', patientSubmitted: true,
    recordType: 'patient_medical_record', status: 'Approved',
    personalBackground: { firstName: 'Fictional patient', lastName: 'Sample', dateOfBirth: '2008-10-08', guardianName: 'Fictional guardian' },
    medicalHistory: { frequentSevereHeadache: 'yes' },
    medicalHistoryDetails: { frequentSevereHeadache: 'Fictional headache detail' },
    physicalAssessment: { height: '165', bloodPressure: '110/70', remarks: 'Fictional clinic note' } };
  const before = JSON.stringify(record);
  const f = await fixture([record], { realPreview: true, realQuestions: true, formOpen: false,
    draft: { personal: { firstName: 'Unsubmitted draft' } },
    launchPrint: () => { throw new Error('Print services unavailable'); } });
  const draftBefore = JSON.stringify(f.draft());
  await act(() => f.viewButton().props.onPress());
  assert.equal(f.tree.root.findAllByType('Image').length, 1, 'Only the transparent clinic logo is mounted, not the broken form picture');
  const logo = f.tree.root.findByType('Image');
  assert.equal(logo.props.source, 'logo'); assert.equal(logo.props.resizeMode, 'contain');
  assert.equal(logo.props.accessibilityLabel, 'Alphastar Clinic logo');
  assert.equal(logo.parent.children[0], logo, 'The logo is the first item inside the white record card');
  assert.equal(flattenStyle(logo.parent.props.style).backgroundColor, '#ffffff');
  assert.equal(flattenStyle(logo.props.style).alignSelf, 'center');
  assert.equal(flattenStyle(logo.props.style).backgroundColor, 'transparent');
  assert.equal(f.tree.root.findAllByType('ScrollView').length, 1, 'Only the vertical page remains; no sideways form image');
  assert.equal(f.tree.root.findByType('ScrollView').props.horizontal, undefined);
  const preview = f.tree.root.find(node => typeof node.type === 'function' && node.type.name === 'SmpeFormPreview');
  assert.equal(preview.props.showForm, false);
  assert.match(f.text(), /Fictional patient/); assert.match(f.text(), /Fictional guardian/);
  assert.match(f.text(), /2008-10-08/); assert.match(f.text(), /165/); assert.match(f.text(), /110\/70/);
  assert.match(f.text(), /Fictional headache detail/); assert.match(f.text(), /Fictional clinic note/);
  assert.doesNotMatch(f.text(), /Unsubmitted draft/);
  assert.doesNotMatch(f.text(), /Submitted SMPE information|Back to Medical History|Original Alphastar SMPE form/);
  assert.equal(f.prints.length, 0); assert.deepEqual(f.alerts, []);
  assert.equal(f.tree.root.findAllByType('TextInput').length, 0, 'Viewing has no search bar or editable medical fields');
  assert.equal(JSON.stringify(record), before);
  assert.equal(JSON.stringify(f.draft()), draftBefore, 'Viewing leaves the unfinished SMPE draft untouched');
  await f.backToHistory(); assert.ok(f.viewButton());
  assert.equal(JSON.stringify(f.draft()), draftBefore); await f.close();
});

test('approved card printing uses only that saved record, guards duplicate taps and leaves viewing available after failure', async () => {
  let rejectPrint;
  const older = { id: 'older', medicalRecordId: 'SMPE-OLDER', patientSubmitted: true, recordType: 'patient_medical_record', status: 'Approved', submittedAt: '2026-10-06',
    personalBackground: { firstName: 'Older fictional patient' }, medicalHistory: { allergy: 'yes' },
    medicalHistoryDetails: { allergy: 'Fictional allergy' }, physicalAssessment: { remarks: 'Fictional older note' } };
  const f = await fixture([older, { ...older, id: 'newer', medicalRecordId: 'SMPE-NEWER', submittedAt: '2026-10-08', personalBackground: { firstName: 'Newer fictional patient' } }], {
    realPreview: true, launchPrint: () => new Promise((_, reject) => { rejectPrint = reject; }),
  });
  const printButton = () => f.actionButton('SMPE-OLDER');
  assert.ok(printButton()); assert.match(printButton().props.accessibilityHint, /save the form as a PDF/);
  const press = printButton().props.onPress;
  let pendingPrint;
  await act(() => { pendingPrint = press(); press(); });
  assert.equal(f.prints.length, 1); assert.equal(printButton().props.disabled, true);
  assert.deepEqual(JSON.parse(JSON.stringify(f.prints[0])), { personalBackground: older.personalBackground, medicalHistory: older.medicalHistory,
    medicalHistoryDetails: older.medicalHistoryDetails, physicalAssessment: older.physicalAssessment });
  await act(async () => { rejectPrint(new Error('Print services unavailable')); await pendingPrint; });
  assert.deepEqual(f.alerts, [['Unable to open print preview', 'Print services unavailable']]);
  assert.equal(printButton().props.disabled, false);
  await act(() => f.viewButton('SMPE-OLDER').props.onPress());
  assert.match(f.text(), /Older fictional patient/);
  assert.doesNotMatch(f.text(), /Print SMPE record|Print your SMPE record/);
  await f.backToHistory(); await act(() => f.viewButton('SMPE-NEWER').props.onPress());
  assert.match(f.text(), /Newer fictional patient/); assert.equal(f.prints.length, 1);
  await f.close();
});

test('only approved records print; other statuses view, and card taps never start printing', async () => {
  for (const status of [undefined, 'Pending Review', 'Needs Correction', 'Rejected', 'Approved']) {
    const record = { id: 'saved', medicalRecordId: 'SMPE-STATUS', patientSubmitted: true, recordType: 'patient_medical_record', status, personalBackground: { firstName: 'Fictional status patient' } };
    const f = await fixture([record], { realPreview: true });
    assert.match(f.actionButton().props.accessibilityLabel, status === 'Approved' ? /^Print your SMPE record/ : /^View your SMPE record/);
    if (status === 'Approved') {
      await act(async () => f.actionButton().props.onPress());
      assert.equal(f.prints.length, 1); assert.equal(f.historyBackRequestRef.current, null, 'Printing does not navigate into the viewer');
    } else {
      await act(() => f.actionButton().props.onPress()); assert.equal(f.prints.length, 0); await f.backToHistory();
    }
    const prints = f.prints.length;
    await act(() => f.viewButton().props.onPress());
    assert.equal(f.prints.length, prints, 'Tapping the card overview only opens the record');
    assert.match(f.text(), /Fictional status patient/);
    assert.doesNotMatch(f.text(), /Print SMPE record|Print your SMPE record|Opening print preview/);
    assert.equal(f.tree.root.findAllByType('TextInput').length, 0);
    await f.close();
  }
});

test('realtime staff approval changes the action without losing the patient draft or printing stale measurements', async () => {
  const pending = { id: 'live', medicalRecordId: 'SMPE-LIVE', patientSubmitted: true, recordType: 'patient_medical_record', status: 'Pending Review', physicalAssessment: { height: '150' } };
  const f = await fixture([pending], { draft: { physical: { height: '999' } } });
  assert.match(f.actionButton().props.accessibilityLabel, /^View your/);
  const approved = { ...pending, status: 'Approved', physicalAssessment: { height: '160' } };
  await f.updateRecords([approved]); assert.match(f.actionButton().props.accessibilityLabel, /^Print your/);
  const previousPrintHandler = f.actionButton().props.onPress;
  await act(async () => previousPrintHandler());
  assert.equal(f.prints[0].physicalAssessment.height, '160'); assert.equal(f.draft().physical.height, '999');
  await f.updateRecords([{ ...approved, status: 'Needs Correction' }]);
  assert.match(f.actionButton().props.accessibilityLabel, /^View your/);
  await act(async () => previousPrintHandler());
  assert.equal(f.prints.length, 1, 'Even an old callback cannot print a version that is no longer approved');
  await f.close();
});

test('a search result opens its read-only viewer immediately and clears the search that would hide it', async () => {
  const f = await fixture([{ id: 'record', medicalRecordId: 'SMPE-SEARCH', patientSubmitted: true,
    recordType: 'patient_medical_record', personalBackground: { firstName: 'Fictional search patient' } }]);
  await f.search('SMPE-SEARCH');
  const result = f.tree.root.findAllByType('Pressable').find(node => node.props.accessibilityHint === 'Opens this saved medical record');
  await act(() => result.props.onPress());
  assert.equal(f.tree.root.findAllByType('TextInput').length, 0);
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.personalBackground.firstName, 'Fictional search patient');
  await f.backToHistory();
  assert.equal(f.tree.root.findByType('TextInput').props.value, '', 'Search is cleared when the patient returns to History');
  assert.equal(f.prints.length, 0); await f.close();
});
test('History header is left aligned, fits narrow phones, and retains the existing mint/white/teal colors', () => {
  const header = find(node => ts.isJsxElement(node) && node.openingElement.attributes.getText(ast).includes('styles.medicalHistoryHeaderCopy'));
  assert.ok(header); assert.doesNotMatch(header.getText(ast), /View your submitted medical forms\./);
  assert.equal(header.children.filter(ts.isJsxElement).length, 1, 'The header has only its title, with no empty subtitle row');
  const title = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Text', header);
  assert.match(title.openingElement.attributes.getText(ast), /numberOfLines=\{1\}/);
  assert.match(title.openingElement.attributes.getText(ast), /adjustsFontSizeToFit/);
  for (const width of [320, 360, 390, 480]) {
    const s = styles(width);
    assert.equal(s.medicalHistoryHeaderTitle.textAlign, 'left'); assert.equal(s.medicalHistoryHeaderCopy.minWidth, 0);
    assert.equal(s.mintSectionHeader.backgroundColor, '#c9f7e9'); assert.equal(s.recordStatusContent.backgroundColor, '#c9f7e9');
    assert.equal(s.recordStatusCard.backgroundColor, '#ffffff'); assert.equal(s.recordStatusCard.borderColor, '#bde4da');
    assert.equal(s.medicalHistoryEmptyCard.backgroundColor, '#ffffff');
    assert.equal(s.medicalHistoryEmptyLink.color, s.recordListArrow.backgroundColor);
    assert.equal(s.medicalHistoryRecordsButtonText.color, '#ffffff');
    assert.ok(width - 2 * s.recordStatusContent.padding - 2 * s.recordStatusCard.padding > 0);
  }
});
test('Medical History has the same thin header divider as Security Settings', () => {
  const securitySource = fs.readFileSync('src/components/SecuritySettings.tsx', 'utf8');
  const securityAst = ts.createSourceFile('SecuritySettings.tsx', securitySource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function securityFind(node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(securityAst) === 'header') return node.initializer.getText(securityAst);
    return ts.forEachChild(node, securityFind);
  }
  const securityHeader = evaluate(`(${securityFind(securityAst)})`, { headerDividerShadow });
  assert.equal(styles().medicalHistoryHeader.borderBottomWidth, securityHeader.borderBottomWidth);
  assert.equal(styles().medicalHistoryHeader.borderBottomColor, securityHeader.borderBottomColor);
  const header = find(node => ts.isJsxElement(node) && node.openingElement.attributes.getText(ast).includes('styles.bookAppointmentHeader'));
  assert.match(header.openingElement.attributes.getText(ast), /screen === "records" && medicalHistoryReturnScreen && styles.medicalHistoryHeader/);
});

function recordsHeader(history = false, width = 360, options = {}) {
  const header = find(node => ts.isJsxElement(node) && node.openingElement.attributes.getText(ast).includes('styles.bookAppointmentHeader'));
  return evaluate(`(${header.getText(ast)})`, {
    React, View: 'View', Text: 'Text', Pressable: 'Pressable', AppIcon: 'AppIcon', styles: styles(width),
    screen: 'records', recordsFormOpen: options.formOpen ?? false, recordsSavedFormOpen: options.savedFormOpen ?? false,
    medicalHistoryReturnScreen: history ? 'profile' : null,
    medicalHistoryDetailOpen: Boolean(history && options.detailOpen),
    assistantMedicalRecordReturnRef: { current: null }, session: { uid: 'fixture' },
    setRecordsFormOpen: value => options.calls?.push(['form', value]),
    setRecordsSavedFormOpen: value => options.calls?.push(['saved', value]),
    returnFromMedicalHistory: () => options.calls?.push(options.detailOpen ? ['history'] : ['profile']),
  });
}

test('both Fill up and Save/edit SMPE have a fixed Security Settings divider without moving their title or back button', () => {
  const securityAst = ts.createSourceFile('SecuritySettings.tsx', fs.readFileSync('src/components/SecuritySettings.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function securityHeaderStyle(node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(securityAst) === 'header') return node.initializer.getText(securityAst);
    return ts.forEachChild(node, securityHeaderStyle);
  }
  const securityHeader = evaluate(`(${securityHeaderStyle(securityAst)})`, { headerDividerShadow });
  for (const width of [320, 360, 390, 768]) for (const savedFormOpen of [false, true]) {
    const calls = [];
    const header = recordsHeader(false, width, { formOpen: true, savedFormOpen, calls });
    const headerStyle = Object.assign({}, ...header.props.style.filter(Boolean));
    const [back, title] = React.Children.toArray(header.props.children);
    const titleStyle = Object.assign({}, ...title.props.style.filter(Boolean));
    assert.equal(headerStyle.borderBottomWidth, securityHeader.borderBottomWidth);
    assert.equal(headerStyle.borderBottomColor, securityHeader.borderBottomColor);
    assert.equal(headerStyle.backgroundColor, '#c9f7e9'); assert.equal(headerStyle.flexShrink, 0);
    assert.equal(headerStyle.minHeight, 54); assert.equal(headerStyle.paddingTop, 2);
    assert.equal(headerStyle.paddingHorizontal, styles(width).notificationHeader.paddingHorizontal);
    assert.equal(title.props.children, savedFormOpen ? 'Save/edit your SMPE form' : 'Fill up your SMPE Form');
    assert.equal(titleStyle.fontSize, 20); assert.equal(titleStyle.lineHeight, 28);
    assert.equal(titleStyle.flex, 1); assert.equal(titleStyle.minWidth, 0);
    assert.equal(title.props.numberOfLines, 1); assert.equal(title.props.adjustsFontSizeToFit, true);
    assert.equal(back.props.accessibilityLabel, 'Back to Medical Records');
    assert.equal(back.props.children.props.name, 'chevron-left');
    assert.equal(back.props.children.props.size, 24); assert.equal(back.props.children.props.color, '#111827');
    back.props.onPress(); assert.deepEqual(calls, [['form', false], ['saved', false]]);
  }
  const header = find(node => ts.isJsxElement(node) && node.openingElement.attributes.getText(ast).includes('styles.smpeFormHeader'));
  assert.ok(header);
  for (let parent = header.parent; parent; parent = parent.parent) {
    if (ts.isJsxElement(parent)) assert.doesNotMatch(parent.openingElement.tagName.getText(ast), /ScrollView/);
  }
  assert.match(header.openingElement.attributes.getText(ast), /screen === "records" && recordsFormOpen && !medicalHistoryReturnScreen && styles.smpeFormHeader/);
});

test('Medical Records has a single fixed left-aligned heading at the same left edge as Book Appointment', () => {
  assert.doesNotMatch(source, /recordsicon\.png|recordHeaderImage|recordLandingHero|View and manage your medical records in one place\./);
  for (const width of [320, 360, 390, 768]) {
    const header = recordsHeader(false, width);
    const headerStyle = Object.assign({}, ...header.props.style.filter(Boolean));
    const children = React.Children.toArray(header.props.children);
    assert.equal(children.length, 1, 'No icon, subtitle, or arrow placeholder is mounted');
    assert.equal(children[0].props.children, 'Medical Records');
    const titleStyle = Object.assign({}, ...children[0].props.style.filter(Boolean));
    assert.equal(titleStyle.textAlign, 'left'); assert.equal(titleStyle.minWidth, 0);
    assert.equal(children[0].props.numberOfLines, 1); assert.equal(children[0].props.adjustsFontSizeToFit, true);
    assert.equal(headerStyle.paddingHorizontal, styles(width).bookAppointmentHeader.paddingHorizontal);
    assert.equal(headerStyle.paddingLeft, styles(width).bookAppointmentHeader.paddingLeft);
    assert.equal(headerStyle.paddingLeft, 26, 'Add a small left inset only to the two landing headings');
    assert.equal(headerStyle.paddingTop, styles(width).bookAppointmentHeader.paddingTop);
    assert.equal(headerStyle.paddingTop, 24, 'The Medical Records header has a little more top spacing');
    assert.equal(headerStyle.borderBottomWidth, styles(width).medicalHistoryHeader.borderBottomWidth);
    assert.equal(headerStyle.borderBottomColor, styles(width).medicalHistoryHeader.borderBottomColor);
    assert.equal(headerStyle.backgroundColor, '#c9f7e9'); assert.equal(headerStyle.flexShrink, 0);
    assert.ok(headerStyle.minHeight >= titleStyle.lineHeight + headerStyle.paddingTop + headerStyle.paddingBottom);
  }
  const header = find(node => ts.isJsxElement(node) && node.openingElement.attributes.getText(ast).includes('styles.bookAppointmentHeader'));
  let conditional = header.parent;
  while (conditional && !ts.isBinaryExpression(conditional)) conditional = conditional.parent;
  assert.ok(conditional);
  const condition = conditional.left.getText(ast);
  assert.match(condition, /screen === "records"/);
  assert.doesNotMatch(condition, /recordsFormOpen|medicalHistoryReturnScreen/, 'The landing heading is not excluded from the shared fixed header');
});

test('Medical History keeps its back button and moves the divider below a compact title-only header', () => {
  const header = recordsHeader(true);
  const headerStyle = Object.assign({}, ...header.props.style.filter(Boolean));
  const children = React.Children.toArray(header.props.children);
  assert.equal(children[0].type, 'Pressable'); assert.equal(children[0].props.accessibilityLabel, 'Back to Profile');
  const titles = React.Children.toArray(children[1].props.children);
  assert.equal(titles.length, 1); assert.equal(titles[0].props.children, 'Medical History');
  assert.equal(headerStyle.alignItems, 'center'); assert.equal(headerStyle.minHeight, 64);
  assert.equal(headerStyle.paddingTop, headerStyle.paddingBottom);
  assert.ok(headerStyle.minHeight >= styles().notificationBackButton.height + headerStyle.paddingTop + headerStyle.paddingBottom);
  assert.equal(children[1].props.style.paddingTop, undefined, 'No leftover subtitle or title offset moves the divider');
  assert.doesNotMatch(source, /View your submitted medical forms\.|medicalHistoryHeaderSubtitle/);
});

test('the fixed detail header says Your SMPE Record and its arrow returns to Medical History', () => {
  for (const width of [320, 360, 390, 768]) {
    const calls = [], header = recordsHeader(true, width, { detailOpen: true, calls });
    const [back, titleCopy] = React.Children.toArray(header.props.children);
    const [title] = React.Children.toArray(titleCopy.props.children);
    assert.equal(title.props.children, 'Your SMPE Record');
    assert.equal(title.props.numberOfLines, 1); assert.equal(title.props.adjustsFontSizeToFit, true);
    assert.equal(back.props.accessibilityLabel, 'Back to Medical History');
    assert.equal(back.props.children.props.name, 'chevron-left');
    back.props.onPress(); assert.deepEqual(calls, [['history']]);
  }
  const calls = [], detailBackRef = { current: () => { calls.push('history'); detailBackRef.current = null; } };
  const context = {
    medicalHistoryDetailBackRef: detailBackRef,
    medicalHistoryReturnRef: { current: 'profile' }, medicalHistoryRecordIdRef: { current: 'saved' },
    previousScreenRef: { current: 'profile' }, medicalHistoryNotificationsReturnRef: { current: 'dashboard' },
    setRecordsFormOpen: value => calls.push(['form', value]), setScreen: value => calls.push(['screen', value]),
  };
  const goBack = evaluate(`${functionCode('returnFromMedicalHistory')}; returnFromMedicalHistory`, context);
  goBack(); assert.deepEqual(calls, ['history'], 'Opening the record does not change the original History return destination');
  assert.equal(context.medicalHistoryReturnRef.current, 'profile');
  goBack(); assert.deepEqual(calls, ['history', ['form', false], ['screen', 'profile']]);
  assert.equal(context.medicalHistoryReturnRef.current, null);
});

test('saved detail rows use stacked left-aligned labels and wrapping values without changing submitted data', async () => {
  const record = { id: 'aligned', medicalRecordId: 'SMPE-ALIGNED', patientSubmitted: true, recordType: 'patient_medical_record',
    personalBackground: { firstName: 'Fictional patient with a long name', emailAddress: 'fictional.long.patient@example.invalid',
      guardianName: 'Fictional guardian with a long name' },
    medicalHistory: { frequentSevereHeadache: 'yes' }, medicalHistoryDetails: { frequentSevereHeadache: 'Fictional detail that must wrap below its question' },
    physicalAssessment: { height: '165', remarks: 'Fictional clinic remarks' } };
  const original = JSON.stringify(record);
  for (const width of [320, 360, 390, 480, 768]) for (const fontScale of [1, 1.3, 2]) {
    const f = await fixture([record], { width, fontScale, realPreview: true, realQuestions: true, trackRecords: true });
    assert.equal(f.historyBackRequestRef.current, null);
    await act(() => f.viewButton().props.onPress());
    assert.equal(f.tree.root.findAllByType('Image').length, 1);
    const logo = f.tree.root.findByType('Image');
    const logoStyle = flattenStyle(logo.props.style);
    assert.equal(logo.props.source, 'logo'); assert.equal(logo.props.resizeMode, 'contain');
    assert.equal(logoStyle.alignSelf, 'center'); assert.equal(logoStyle.backgroundColor, 'transparent');
    assert.equal(logoStyle.width, logoStyle.height); assert.ok(logoStyle.width <= width - 72);
    assert.equal(logoStyle.position, undefined, 'The logo stays above the text instead of covering medical details');
    assert.equal(logo.parent.children[0], logo); assert.equal(flattenStyle(logo.parent.props.style).backgroundColor, '#ffffff');
    assert.equal(f.tree.root.findAllByType('TextInput').length, 0);
    const s = styles(width);
    const rows = f.tree.root.findAllByType('View').filter(node => node.props.style === s.recordSubmittedDetailRow);
    // Each extracted fixture owns its own style objects; compare the named shape rather than identity.
    const detailRows = rows.length ? rows : f.tree.root.findAllByType('View').filter(node => {
      const style = flattenStyle(node.props.style);
      return style?.gap === s.recordSubmittedDetailRow.gap && style?.paddingVertical === s.recordSubmittedDetailRow.paddingVertical
        && style?.borderBottomColor === s.recordSubmittedDetailRow.borderBottomColor;
    });
    assert.equal(detailRows.length, smpePersonalFields.length + smpeQuestions.length + smpePhysicalFields.length + 1);
    for (const row of detailRows) {
      const style = flattenStyle(row.props.style);
      assert.notEqual(style.flexDirection, 'row');
      const texts = row.findAllByType('Text'); assert.equal(texts.length, 2);
      for (const text of texts) {
        assert.equal(flattenStyle(text.props.style).textAlign, 'left');
        assert.equal(text.props.numberOfLines, undefined, 'Long saved names and answers remain readable');
        assert.notEqual(text.props.allowFontScaling, false);
      }
    }
    assert.match(f.text(), /Patient Information|Guardian Information|Medical History|Vital Sign/);
    assert.match(f.text(), /fictional.long.patient@example.invalid|Fictional clinic remarks/);
    assert.doesNotMatch(f.text(), /Submitted SMPE information|Back to Medical History/);
    await f.backToHistory();
    assert.equal(f.historyBackRequestRef.current, null);
    assert.equal(f.tree.root.findByType('TextInput').props.value, '');
    assert.deepEqual(f.calls, [['record', record.id], ['record', null]]);
    assert.equal(JSON.stringify(record), original);
    await f.close();
    assert.equal(f.historyBackRequestRef.current, null, 'Unmounting cannot leave a stale detail handler');
  }
});

test('mobile SMPE preview uses the desktop III. VITAL SIGN mask and preserves all six measurement cells', async () => {
  const data = { personalBackground: { firstName: 'Fictional Patient' }, medicalHistory: {}, medicalHistoryDetails: {},
    physicalAssessment: { height: '165', weight: '60', bloodPressure: '120/80', pulseRate: '72', respiratoryRate: '18', temperature: '36.5' } };
  const before = JSON.stringify(data);
  for (const width of [320, 390, 768]) {
    const context = { React, useState: React.useState, useWindowDimensions: () => ({ width, fontScale: 2 }),
      View: 'View', Text: 'Text', Image: 'Image', ScrollView: 'ScrollView', styles: styles(width),
      medicalHistoryQuestions: smpeQuestions, StyleSheet: { absoluteFill: { position: 'absolute', inset: 0 } },
      require: asset => { assert.equal(asset, '../assets/SMPE.jpg'); return 'smpe-template'; } };
    context.getSmpeRemarks = evaluate(`${functionCode('getSmpeRemarks')}; getSmpeRemarks`, context);
    const Preview = evaluate(`${functionCode('SmpeFormPreview')}; SmpeFormPreview`, context);
    let tree;
    await act(() => { tree = create(React.createElement(Preview, data)); });
    const heading = tree.root.findAllByType('Text').find(node => node.props.children === 'III. VITAL SIGN');
    assert.ok(heading, 'Section III has only the concise heading');
    const style = flattenStyle(heading.props.style), previewWidth = width - 32;
    assert.equal(style.left, '2%'); assert.equal(style.top, '89%');
    assert.equal(style.width, '57.43%'); assert.equal(style.height, '2.9%');
    assert.equal(style.backgroundColor, '#ffffff'); assert.equal(style.color, '#087f3c');
    assert.equal(style.fontWeight, '700'); assert.equal(style.fontSize, previewWidth * 0.0205);
    assert.equal(style.paddingLeft, previewWidth * 0.0143);
    assert.equal(heading.props.accessibilityRole, 'header'); assert.equal(heading.props.allowFontScaling, false);
    const values = tree.root.findAllByType('Text').filter(node => Object.values(data.physicalAssessment).includes(node.props.children));
    assert.equal(values.length, 6);
    for (const value of values) assert.ok(parseFloat(flattenStyle(value.props.style).top) > 91.9, 'Measurements remain below the title and labels');
    await act(() => tree.update(React.createElement(Preview, { ...data, showForm: false })));
    assert.equal(tree.root.findAllByType('Image').length, 0, 'Saved text-only viewing remains unchanged');
    assert.equal(tree.root.findAllByType('Text').length, 0);
    await act(() => tree.unmount());
  }
  assert.equal(JSON.stringify(data), before, 'Preview rendering cannot change submitted values');
});

test('mobile printed SMPE has the matching Section III heading without moving its canonical vital columns', () => {
  const context = { medicalHistoryQuestions: smpeQuestions, smpePrintWidth: 595, smpePrintHeight: 595 * 2768 / 2159 };
  const print = evaluate(`${functionCode('escapeSmpeHtml')}; ${functionCode('getSmpeRemarks')}; ${functionCode('buildSmpePrintHtml')}; buildSmpePrintHtml`, context);
  const data = { personalBackground: { firstName: 'Fictional <Patient>' }, medicalHistory: {}, medicalHistoryDetails: {},
    physicalAssessment: { height: '165', weight: '60', bloodPressure: '120/80', pulseRate: '72', respiratoryRate: '18', temperature: '36.5' } };
  const before = JSON.stringify(data), html = print(data, 'synthetic-template');
  assert.equal((html.match(/<div class="smpe-vitals-title">III\. VITAL SIGN<\/div>/g) || []).length, 1);
  assert.match(html, /\.smpe-vitals-title\{[^}]*left:2%;top:89%;width:57\.43%;height:2\.9%/);
  assert.match(html, /padding-left:1\.43%;background:#fff;color:#087f3c/);
  assert.match(html, /Fictional &lt;Patient&gt;/);
  assert.equal((html.match(/class="vital-entry"/g) || []).length, 6);
  for (const value of Object.values(data.physicalAssessment)) assert.ok(html.includes('>' + value + '</div>'));
  assert.equal(JSON.stringify(data), before);
});

test('the simplified Medical Records page still searches and opens the SMPE form', async () => {
  const f = await fixture([], { statusOnly: false, formOpen: false, trackForm: true });
  const scroll = f.tree.root.findByType('ScrollView');
  assert.equal(React.Children.toArray(scroll.props.children)[0].type, 'View');
  assert.equal(scroll.findByType('TextInput').props.accessibilityLabel, 'Search medical records');
  assert.doesNotMatch(f.text(), /View and manage your medical records|recordsicon/);
  await f.search('not-found'); assert.match(f.text(), /No medical record matches that search/);
  await f.search('Student'); assert.match(f.text(), /Student Medical & Physical Examination/);
  const open = f.tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'Open SMPE form');
  assert.ok(open); await act(() => open.props.onPress());
  assert.deepEqual(f.calls, [['form', true]]);
  assert.equal(f.tree.root.findAllByType('Image').some(node => node.props.source === 'safety'), false, 'The opened editor replaces the landing artwork');
  await f.close();
});
test('Go to Medical Records leaves History mode without clearing patient drafts or submitting a form', () => {
  const events = [], context = { Keyboard: { dismiss() {} }, medicalHistoryReturnRef: { current: 'profile' },
    medicalHistoryRecordIdRef: { current: 'old' }, medicalHistoryNotificationsReturnRef: { current: 'notifications' },
    setRecordsFormOpen: value => events.push(['form', value]), setRecordsSavedFormOpen: value => events.push(['saved', value]),
    setOpenLatestRecordForEdit: value => events.push(['edit', value]), openScreen: value => events.push(['screen', value]),
  };
  evaluate(`${functionCode('openMedicalRecordsFromHistory')}; openMedicalRecordsFromHistory();`, context);
  assert.equal(context.medicalHistoryReturnRef.current, null); assert.equal(context.medicalHistoryRecordIdRef.current, null);
  assert.deepEqual(events, [['form', false], ['saved', false], ['edit', false], ['screen', 'records']]);
  assert.doesNotMatch(functionCode('openMedicalRecordsFromHistory'), /clear\w*Draft|patientDrafts\.|onSubmit|submitMedicalRecord/);
  const effect = find(node => ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect' && node.getText(ast).includes('returnFromMedicalHistory();'));
  assert.match(effect.getText(ast), /\[screen, recordsFormOpen\]/, 'Leaving History also removes its hardware-back handler');
});

test('a restored SMPE editor opens its saved form step immediately and still reports changes without resubmitting', async () => {
  const f = await fixture([], { statusOnly: false, initialStep: 2, trackSteps: true });
  assert.match(f.text(), /Answer every question with Yes or No/);
  assert.doesNotMatch(f.text(), /Open SMPE form/);
  assert.deepEqual(f.calls, [['step', 2]]);
  const back = f.tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Back'));
  // Choosing Back is still explicit navigation, unrelated to app resume.
  assert.ok(back);
  await f.close();
});

test('SMPE contains exactly the original 25 questions and removes the entire Other medical condition card', async () => {
  assert.equal(smpeQuestions.length, 25);
  assert.equal(smpeQuestions[0][0], 'frequentSevereHeadache');
  assert.equal(smpeQuestions[24][0], 'delayedMenstruation');
  assert.equal(smpeQuestions.some(([key]) => key === 'otherMedicalCondition'), false);
  const history = { ...Object.fromEntries(smpeQuestions.map(([key]) => [key, 'no'])), otherMedicalCondition: 'yes' };
  const f = await fixture([], { statusOnly: false, initialStep: 2, realQuestions: true,
    draft: { history, details: { otherMedicalCondition: 'Fictional legacy detail' } } });
  const labels = f.tree.root.findAllByType('Text').filter(node => Array.isArray(node.props.children) && node.props.children[1] === '. ');
  assert.equal(labels.length, 25, 'No question 26 or empty question card is mounted');
  for (const [index, label] of labels.entries()) {
    assert.deepEqual(label.props.children, [index + 1, '. ', smpeQuestions[index][1]]);
    assert.equal(label.parent.findAllByType('Pressable').length, 2);
  }
  assert.doesNotMatch(f.text(), /Other medical condition|Fictional legacy detail/);
  assert.equal(f.tree.root.findAllByType('TextInput').length, 0, 'The removed details box is not rendered');
  assert.equal(history.otherMedicalCondition, 'yes', 'Opening the form does not delete saved legacy answers');
  await f.close();
});

test('answering the 25 visible questions permits Next without a hidden question 26 answer', async () => {
  const history = Object.fromEntries(smpeQuestions.map(([key]) => [key, 'no']));
  const f = await fixture([], { statusOnly: false, initialStep: 2, realQuestions: true, trackSteps: true, draft: { history } });
  const next = f.tree.root.findAllByType('PrimaryButton').find(node => node.props.label === 'Next');
  assert.ok(next); assert.equal(next.props.disabled, false);
  await act(() => next.props.onPress());
  assert.match(f.text(), /Enter available measurements/);
  assert.doesNotMatch(f.text(), /This field is required/);
  assert.deepEqual(f.calls, [['step', 2], ['step', 3]]);
  await f.close();
});

test('legacy saved answers remain in the original record and viewer payload, not as an extra History row', async () => {
  const record = { id: 'legacy', patientSubmitted: true, recordType: 'patient_medical_record', status: 'Approved',
    medicalHistory: { otherMedicalCondition: 'yes' }, medicalHistoryDetails: { otherMedicalCondition: 'Fictional legacy detail' } };
  const before = JSON.stringify(record);
  const f = await fixture([record], { realQuestions: true, initialStep: 6 });
  const visibleText = f.tree.root.findAllByType('Text').map(node => node.props.children).join(' ');
  assert.match(visibleText, /Patient Information/);
  assert.doesNotMatch(visibleText, /Submitted SMPE information/);
  assert.doesNotMatch(visibleText, /Other medical condition|Fictional legacy detail/);
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.medicalHistory.otherMedicalCondition, 'yes');
  await f.backToHistory();
  const print = f.viewButton();
  assert.ok(print); await act(() => print.props.onPress());
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.medicalHistory.otherMedicalCondition, 'yes');
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.medicalHistoryDetails.otherMedicalCondition, 'Fictional legacy detail');
  assert.equal(f.prints.length, 0);
  assert.equal(JSON.stringify(record), before);
  await f.close();
});

test('SMPE print remarks omit question 26 for new forms and keep older affirmative details without a numbered card', () => {
  const remarks = evaluate(`${functionCode('getSmpeRemarks')}; getSmpeRemarks`, { medicalHistoryQuestions: smpeQuestions });
  assert.equal(remarks({}, {}, {}), '');
  assert.equal(remarks({ otherMedicalCondition: 'no' }, {}, {}), '', 'Legacy backend default does not recreate the removed question');
  assert.equal(remarks({ otherMedicalCondition: 'yes' }, { otherMedicalCondition: 'Fictional legacy detail' }, {}), 'Other medical condition: Yes — Fictional legacy detail');
  assert.equal(remarks({ frequentSevereHeadache: 'yes' }, { frequentSevereHeadache: 'Fictional headache detail' }, { remarks: 'Fictional clinic note' }), '1. Fictional headache detail; Fictional clinic note');
  assert.doesNotMatch(remarks({ otherMedicalCondition: 'yes' }, {}, {}), /26\./);
});
