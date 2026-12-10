const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const examinations = require('./helpers/examinations.cjs');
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
  /^(schoolId|medicalHistory(Prompt|Header|Empty|RecordsButton)|record(Status|Submitted|Detail|Search|List|LandingHeader|LandingNext|StartContent|Personal|Guardian|Section|Safety|FlowActions|FlowPrimary)|smpe(FormHeader|HeaderTitle|Preview|Print)|bookAppointmentHeader|mintSectionHeader|notification(Header|Title|BackButton))/.test(node.name?.getText(ast)));
function styles(width = 360) {
  return evaluate(`({${selectedStyles.map(node => node.getText(ast)).join(',')}})`, {
    typography, cardSurface, colors, headerDividerShadow, SCREEN: { width }, clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
  });
}
async function fixture(records = [], options = {}) {
  const calls = [], prints = [], alerts = [];
  const resetScroll = () => options.onResetScroll?.();
  const historyBackRequestRef = { current: null };
  const leaveRequestRef = { current: null }, backHandlers = {};
  let draftState, replaceRecords, closeEditor;
  const rememberedDrafts = new Map();
  const context = {
    ...examinations,
    React, Fragment: React.Fragment, useState: React.useState, useMemo: React.useMemo,
    useEffect: React.useEffect, useRef: React.useRef, styles: styles(options.width || 360),
    usePatientDraft: (_, name, initial) => {
      const [draft, setDraft] = React.useState(() => rememberedDrafts.get(name) || ({ ...initial(), schoolIdPhoto: require('../backend/test/helpers/school-id'), ...options.draft }));
      draftState = draft;
      return [draft, next => setDraft(previous => {
        const value = typeof next === 'function' ? next(previous) : next;
        if (options.rememberDrafts && value !== previous) rememberedDrafts.set(name, value);
        return value;
      }), next => { rememberedDrafts.delete(name); setDraft(next || initial()); }, true];
    },
    useKeyboardFormScroll: () => ({ resetToTop: resetScroll }), useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
    useWindowDimensions: () => ({ width: options.width || 360, fontScale: options.fontScale || 1 }), submittedSmpeHeaderLayout,
    Keyboard: { addListener: () => ({ remove() {} }), dismiss() {} },
    BackHandler: { addEventListener: (name, callback) => { backHandlers[name] = callback; return { remove() { delete backHandlers[name]; } }; } },
    Platform: { OS: 'android' },
    personalBackgroundFields: options.realPreview ? smpePersonalFields : [['firstName', 'First name']],
    guardianPersonalFieldKeys: options.realPreview ? new Set(['guardianName', 'relationship', 'guardianContactNumber']) : new Set(),
    personalChoiceOptions: {}, keyboardPersonalFieldKeys: ['firstName'],
    medicalHistoryQuestions: options.realQuestions ? smpeQuestions : [['allergy', 'Allergy']],
    physicalAssessmentFields: options.realPreview ? smpePhysicalFields : [['remarks', 'Remarks']],
    profileLogoImage: 'logo', medicalHistoryImage: 'medical-history', approvedFormImage: 'approved-form', recordSafetyImage: 'safety', patientDrafts: { peek: (_, name) => options.rememberDrafts ? rememberedDrafts.get(name) : undefined,
      persist: async (uid, name, value) => { await options.persistDraft?.(uid, name, value); rememberedDrafts.set(name, value); } }, formatDate: value => value || '',
    friendlyErrorMessage: error => error.message,
    exportSmpePdf: async data => { calls.push('print'); prints.push(data); await options.launchPrint?.(data); }, Alert: { alert: (...values) => alerts.push(values) },
    fetch: () => { throw new Error('The cellular connection is unavailable'); },
    StyleSheet: { absoluteFill: { position: 'absolute', inset: 0 } },
    require: path => { assert.ok(['../assets/SMAPE.jpg','../assets/MAPE.jpg'].includes(path)); return 'bundled-medical-template'; },
  };
  for (const name of ['ScrollView', 'View', 'Text', 'TextInput', 'AppIcon', 'Image', 'Pressable', 'PrimaryButton', 'SmpeFormPreview', 'SchoolIdPreview', 'KeyboardAvoidingView', 'FloatingPatientInput', 'Modal', 'ActivityIndicator', 'DateOfBirthPicker', 'ChoiceField', 'ExaminationKindSelector']) context[name] = name;
  if (!options.realPreview) {
    context.examinationPersonalFields = () => context.personalBackgroundFields;
    context.examinationContactFields = context.guardianPersonalFieldKeys;
  }
  context.ExaminationFormPreview = examinations.preview({
    ScrollView:'ScrollView',View:'View',Text:'Text',Image:'Image',
    StyleSheet:{create:rules=>rules,absoluteFill:{position:'absolute',inset:0}},
    useWindowDimensions:context.useWindowDimensions,
  });
  context.PreviousMedicalForms = examinations.previousFormsComponent({
    View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:rules=>rules},
  });
  if (options.realPreview) {
    context.getSmpeRemarks = evaluate(`${functionCode('getSmpeRemarks')}; getSmpeRemarks`, context);
    context.SmpeFormPreview = evaluate(`${functionCode('SmpeFormPreview')}; SmpeFormPreview`, context);
  }
  const Records = evaluate(`${functionCode('isPatientSubmittedSmpeRecord')}; ${functionCode('Records')}; Records`, context);
  function RecordsHost() {
    const [recordRows, setRecordRows] = React.useState(records);
    replaceRecords = setRecordRows;
    const [statusRecordId, setStatusRecordId] = React.useState(options.statusRecordId || null);
    const [formOpen, setFormOpen] = React.useState(options.formOpen ?? true);
    const [formType, setFormType] = React.useState(options.formType || 'smape');
    closeEditor = () => setFormOpen(false);
    const onHistoryRecordChange = React.useCallback(id => {
      if (options.trackRecords) calls.push(['record', id]);
      setStatusRecordId(id);
    }, []);
    const onStepChange = React.useCallback(step => calls.push(['step', step]), []);
    return React.createElement(Records, {
      key: options.interactive ? formType : undefined,
      patientUid: options.patientUid || 'fixture', formType, onChooseForm: value => {
        calls.push(['choose',value]);
        if (options.interactive) { setFormType(value); setFormOpen(true); }
      }, busy: options.busy ?? false, recordsReady: options.recordsReady ?? true, formOpen: options.interactive ? formOpen : options.formOpen ?? true, openLatestRecordForEdit: options.openLatestRecordForEdit ?? false,
      onFormOpenChange: value => { if (options.trackForm) calls.push(['form', value]); if (options.interactive) setFormOpen(value); },
      onSavedRecordOpenChange() {}, onOpenNotifications() {}, onOpenPrivacyPolicy: () => calls.push('privacy'),
      onOpenMedicalRecords: () => calls.push('records'), onSubmit: options.onSubmit || (() => {}), profile: null,
      onOpenFormHistory: () => calls.push('form-history'),
      statusOnly: options.statusOnly ?? true, statusRecordId, records: recordRows,
      initialStep: options.interactive ? 1 : options.initialStep, onStepChange: options.trackSteps ? onStepChange : undefined,
      historyBackRequestRef, onHistoryRecordChange, leaveRequestRef,
    });
  }
  let tree;
  await act(() => { tree = create(React.createElement(RecordsHost)); });
  return { tree, calls, prints, alerts, draft: () => draftState, text: () => JSON.stringify(tree.toJSON()),
    viewButton(recordId) { return tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel?.startsWith('View SMAPE Record') && (!recordId || node.props.accessibilityLabel.endsWith(recordId))); },
    actionButton(recordId) { return tree.root.findAllByType('Pressable').find(node => /^Export SMAPE PDF/.test(node.props.accessibilityLabel || '') && (!recordId || node.props.accessibilityLabel.endsWith(recordId))) || this.viewButton(recordId); },
    async updateRecords(next) { await act(() => replaceRecords(next)); },
    async backToMedicalRecords() { assert.ok(options.interactive); await act(() => closeEditor()); },
    async search(value) { await act(() => tree.root.findByType('TextInput').props.onChangeText(value)); },
    async backToHistory() {
      assert.equal(typeof historyBackRequestRef.current, 'function', 'The fixed header can return to the History list');
      await act(() => historyBackRequestRef.current());
    },
    historyBackRequestRef, leaveRequestRef, backHandlers,
    async close() { await act(() => tree.unmount()); },
  };
}
for (const type of ['smape', 'mape']) test(type + ' form viewer has no Previous Forms control and preserves the saved form, archives and patient draft', async () => {
  const original = { id: 'return-visit', userId: 'fixture', examinationType: type, medicalRecordId: type.toUpperCase() + '-RETURN',
    patientSubmitted: true, recordType: 'patient_medical_record', status: 'Approved', revision: 1,
    submittedAt: '2025-11-13T01:00:00Z', reviewedAt: '2025-11-13T02:00:00Z',
    personalBackground: { firstName: 'Archived original patient information' }, physicalAssessment: { remarks: 'Archived original measurements' } };
  const current = { ...original, revision: 3, status: 'Pending', submittedAt: '2026-11-13T01:00:00Z',
    personalBackground: { firstName: 'Current patient information' }, physicalAssessment: { remarks: 'Current measurements' }, reviewHistory: [original] };
  const f = await fixture([current], { formType: type, draft: { personal: { firstName: 'Unsaved patient draft' } } });
  const draftBefore = JSON.stringify(f.draft()), dataBefore = JSON.stringify(current);
  const view = f.tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel?.startsWith('View ' + type.toUpperCase() + ' Record'));
  await act(() => view.props.onPress());
  assert.equal(f.tree.root.findAllByType('Pressable').filter(node => typeof node.props.accessibilityState?.expanded === 'boolean').length, 0);
  assert.doesNotMatch(f.text(), /Previous Forms|Current Form|Archived original patient information|Unsaved patient draft/);
  assert.match(f.text(), /Current patient information/);
  assert.equal(f.tree.root.findAllByType('TextInput').length, 0);
  const logo = f.tree.root.findByType('Image');
  const title = f.tree.root.findAllByType('Text').find(node => node.props.children === examinations.examinationForms[type].title);
  assert.ok(title, 'The selected examination title is shown inside the form card');
  assert.equal(title.parent, logo.parent);
  assert.ok(logo.parent.children.indexOf(logo) < logo.parent.children.indexOf(title), 'The circular logo is above the examination title');
  assert.equal(flattenStyle(logo.props.style).alignSelf, 'center');
  assert.equal(flattenStyle(logo.props.style).backgroundColor, 'transparent');
  assert.equal(flattenStyle(title.props.style).textAlign, 'center');
  assert.equal(JSON.stringify(f.draft()), draftBefore); assert.equal(JSON.stringify(current), dataBefore);
  await f.backToHistory(); await act(() => f.tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel?.startsWith('View ' + type.toUpperCase() + ' Record')).props.onPress());
  assert.match(f.text(), /Current patient information/);
  await f.close();
});

test('empty Medical History uses the history illustration and Submitted forms (0), with no Alphastar/SMAPE heading', async () => {
  const f = await fixture();
  assert.doesNotMatch(f.text(), /Student Medical|Physical Examination|Alphastar Clinic logo/);
  assert.match(f.text(), /No records submitted yet/);
  assert.match(f.text(), /You don’t have any submitted medical forms yet\. Open Medical Form to /);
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
  assert.equal(card.findAllByType('View').length, 1, 'No logo tile, SMAPE heading row, or internal divider remains');
  const link = card.findAllByType('Text').find(node => node.props.accessibilityLabel === 'Go to Medical Form');
  assert.ok(link); assert.equal(link.props.accessibilityRole, 'link'); assert.equal(link.props.children, 'get started.');
  assert.equal(link.props.style.color, colors.accent); assert.equal(link.props.style.textDecorationLine, 'underline');
  await act(() => link.props.onPress()); assert.deepEqual(f.calls, ['records']);
  assert.equal(card.findAllByType('Pressable').length, 0, 'Use the inline link instead of a filled CTA, like Appointment Schedule');
  assert.doesNotMatch(source, /medicalHistoryFormIcon/);
  await f.close();
});

test('empty Medical Form History matches the unframed Medical Records layout and retains safe text and image sizing', async () => {
  const scheduleSource = fs.readFileSync('src/components/ScheduleHistory.tsx', 'utf8');
  const scheduleAst = ts.createSourceFile('ScheduleHistory.tsx', scheduleSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const scheduleStyles = find(node => ts.isVariableDeclaration(node) && node.name?.getText(scheduleAst) === 'styles', scheduleAst);
  const names = ['emptyCard', 'emptyTitle', 'emptyText', 'inlineLink', 'listTitle', 'scheduleEmptyIllustration'];
  const properties = scheduleStyles.initializer.arguments[0].properties.filter(node => names.includes(node.name?.getText(scheduleAst)));
  const expected = evaluate(`({${properties.map(node => node.getText(scheduleAst)).join(',')}})`, { cardSurface, colors, typography });
  const clinicalAst = ts.createSourceFile('ClinicalHistory.tsx', fs.readFileSync('src/components/ClinicalHistory.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const clinicalStyles = find(node => ts.isVariableDeclaration(node) && node.name?.getText(clinicalAst) === 'styles', clinicalAst);
  const emptyCard = clinicalStyles.initializer.arguments[0].properties.find(node => node.name?.getText(clinicalAst) === 'emptyCard');
  expected.emptyCard = evaluate(`({${emptyCard.getText(clinicalAst)}})`, {}).emptyCard;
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
    const innerWidth = width - 2 * s.recordStatusContent.padding - 2 * s.medicalHistoryEmptyCard.paddingHorizontal;
    assert.ok(innerWidth >= s.medicalHistoryEmptyIllustration.width, 'The centered image fits within the card on supported phones');
    assert.equal(s.medicalHistoryEmptyCard.height, undefined, 'Text can grow at larger font settings');
    for (const key of ['backgroundColor', 'borderWidth', 'borderColor', 'shadowColor', 'elevation']) assert.equal(s.medicalHistoryEmptyCard[key], undefined, 'No white card, border or shadow');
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
  const f = await fixture([{ id: 'saved', patientSubmitted: true, recordType: 'patient_medical_record', personalBackground: { firstName: 'Fictional' }, submittedAt: '2026-10-08', status: 'Approved', medicalRecordId: 'SMAPE-fixture' }]);
  assert.match(f.text(), /Approved/); assert.match(f.text(), /SMAPE-fixture/);
  assert.doesNotMatch(f.text(), /No records submitted yet/);
  const print = f.viewButton();
  assert.ok(print); await act(() => print.props.onPress()); assert.deepEqual(f.calls, []);
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.personalBackground.firstName, 'Fictional');
  await f.backToHistory();
  await f.search('Fictional'); assert.match(f.text(), /Matching medical history/); assert.match(f.text(), /Approved/);
  await f.search('not-found'); assert.match(f.text(), /No medical history matches that search/);
  await f.search(''); assert.match(f.text(), /SMAPE-fixture/);
  await f.close();
});

test('Medical History uses non-clickable white/teal cards, stacked status and inset submission details', async () => {
  const record = { id: 'saved', patientSubmitted: true, recordType: 'patient_medical_record',
    submittedAt: '2026-10-08T03:20:00Z', medicalRecordId: 'SMAPE-FICTIONAL-LONG-REFERENCE', personalBackground: { firstName: 'Fictional' } };
  for (const width of [316, 320, 360, 390, 480, 768]) for (const fontScale of [1, 1.3, 2]) {
    const f = await fixture([record], { width, fontScale });
    const title = f.tree.root.findByProps({ children: 'Student Medical & Physical Examination' });
    const header = title.parent, card = header.parent, style = flattenStyle(card.props.style);
    assert.equal(card.type, 'View'); assert.equal(card.props.onPress, undefined);
    assert.equal(card.props.accessibilityRole, undefined); assert.equal(header.props.onPress, undefined);
    assert.equal(style.backgroundColor, '#ffffff'); assert.equal(style.borderColor, '#0f8f82'); assert.equal(style.borderWidth, 2);
    assert.equal(style.borderRadius, 14); assert.equal(style.padding, 18);
    assert.equal(title.props.numberOfLines, undefined, 'The full form title wraps at large font sizes');
    assert.equal(title.props.allowFontScaling, undefined);
    const logo = card.findByType('Image');
    assert.equal(logo.props.source, 'logo'); assert.equal(logo.props.resizeMode, 'contain');
    assert.equal(flattenStyle(logo.props.style).alignSelf, 'center');
    const badge = f.tree.root.findByProps({ children: 'Pending' });
    assert.equal(header, badge.parent.parent); assert.equal(flattenStyle(badge.parent.props.style).alignSelf, 'flex-start');
    assert.equal(flattenStyle(badge.parent.props.style).backgroundColor, '#e7f8f2');
    const panel = f.tree.root.findByProps({ children: 'Submission details' }).parent;
    assert.equal(panel.props.style.backgroundColor, '#f4fbf9'); assert.equal(panel.props.style.borderRadius, 14);
    const id = f.tree.root.findByProps({ children: record.medicalRecordId });
    assert.equal(id.props.selectable, true); assert.equal(id.props.numberOfLines, undefined);
    const button = f.viewButton(record.medicalRecordId);
    assert.ok(button); assert.equal(button.props.style({ pressed: false })[0].backgroundColor, '#ffffff');
    assert.equal(button.props.style({ pressed: true })[1].backgroundColor, '#e7f8f2');
    assert.ok(button.props.style({ pressed: false })[0].minHeight >= 48);
    assert.equal(card.findAllByType('Pressable').length, 1, 'Only the explicit View action is clickable');
    await act(() => button.props.onPress());
    assert.equal(f.tree.root.findByType('SmpeFormPreview').props.personalBackground.firstName, 'Fictional');
    await f.close();
  }
});

test('completed SMAPE shows separate View and Print actions; search cards are not clickable either', async () => {
  const record = { id: 'saved', medicalRecordId: 'SMAPE-COMPLETE', patientSubmitted: true, recordType: 'patient_medical_record',
    status: 'Approved', submittedAt: '2026-10-08', personalBackground: { firstName: 'Fictional' } };
  const f = await fixture([record]);
  for (const search of ['', 'SMAPE-COMPLETE', 'Approved']) {
    if (search) await f.search(search);
    const title = f.tree.root.findByProps({ children: 'Student Medical & Physical Examination' });
    const card = title.parent.parent;
    assert.equal(card.type, 'View'); assert.equal(card.props.onPress, undefined);
    assert.equal(card.findAllByType('Pressable').length, 2);
    assert.ok(f.viewButton()); assert.match(f.actionButton().props.accessibilityLabel, /^Export/);
    assert.ok(card.findAllByType('Text').some(node => node.props.children === 'Approved'));
    assert.equal(f.calls.length, 0); assert.equal(f.prints.length, 0);
  }
  assert.equal(record.status, 'Approved', 'Completed is presentation only; staff approval data is never rewritten');
  await f.close();
});

test('submitted forms are newest first without a sort control and each View button opens its own saved form', async () => {
  const records = [
    { id: 'older', medicalRecordId: 'SMAPE-OLDER', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-06', status: 'Approved', personalBackground: { firstName: 'Older' } },
    { id: 'newer', medicalRecordId: 'SMAPE-NEWER', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-08', status: 'Pending Review', personalBackground: { firstName: 'Newer' } },
    { id: 'clinic', medicalRecordId: 'NON-SMAPE', recordType: 'clinic_note', recordedAt: '2026-10-09' },
  ];
  const before = JSON.stringify(records), f = await fixture(records);
  const title = f.tree.root.findAllByType('Text').find(node => node.props.accessibilityRole === 'header');
  assert.equal(title.props.children.join(''), 'Submitted Forms (2)');
  const buttons = f.tree.root.findAllByType('Pressable').filter(node => node.props.accessibilityLabel?.startsWith('View SMAPE Record'));
  assert.deepEqual(buttons.map(node => node.props.accessibilityLabel), ['View SMAPE Record SMAPE-NEWER', 'View SMAPE Record SMAPE-OLDER']);
  await act(() => buttons[1].props.onPress());
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.personalBackground.firstName, 'Older');
  await f.backToHistory();
  await act(() => f.viewButton('SMAPE-NEWER').props.onPress());
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.personalBackground.firstName, 'Newer');
  assert.equal(f.prints.length, 0, 'Viewing does not launch Android print services');
  await f.backToHistory();
  assert.equal(JSON.stringify(records), before, 'Restyling and viewing do not change submitted data');
  await f.search('Older'); assert.match(f.text(), /Matching medical history/); assert.doesNotMatch(f.text(), /SMAPE-NEWER/);
  const result = f.tree.root.findAllByType('Pressable').find(node => node.props.accessibilityHint === 'Opens this saved medical record');
  await act(() => result.props.onPress());
  assert.equal(f.tree.root.findAllByType('TextInput').length, 0);
  assert.equal(f.tree.root.findByType('SmpeFormPreview').props.personalBackground.firstName, 'Older');
  await f.close();
});

test('notification-selected SMAPE and all review status colors remain accurate in the new cards', async () => {
  for (const [status, color] of [['Approved', '#187245'], ['Rejected', '#b42318'], ['Needs Correction', '#995c00']]) {
    const f = await fixture([
      { id: 'older', medicalRecordId: 'SMAPE-SELECTED', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-06', status, staffRemarks: 'Fictional clinic feedback' },
      { id: 'newer', medicalRecordId: 'SMAPE-NEWER', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-08', status: 'Pending Review' },
    ], { statusRecordId: 'older' });
    assert.ok(f.viewButton('SMAPE-SELECTED')); assert.ok(f.viewButton('SMAPE-NEWER'));
    assert.match(f.text(), /Fictional clinic feedback/);
    const label = f.tree.root.findAllByType('Text').find(node => node.props.children === (status === 'Approved' ? 'Approved' : status));
    assert.equal(Object.assign({}, ...label.props.style.filter(Boolean)).color, color);
    await f.close();
  }
});

test('a missing selected record never falls back to another patient submission, and Back restores the full list', async () => {
  const record = { id: 'available', medicalRecordId: 'SMAPE-AVAILABLE', patientSubmitted: true,
    recordType: 'patient_medical_record', personalBackground: { firstName: 'Fictional available record' } };
  const f = await fixture([record], { statusRecordId: 'unavailable', initialStep: 6, realPreview: true });
  assert.match(f.text(), /Record unavailable/);
  assert.doesNotMatch(f.text(), /Fictional available record|Patient Information/);
  assert.equal(f.tree.root.findAllByType('Image').length, 0);
  assert.equal(f.tree.root.findAllByType('TextInput').length, 0);
  assert.equal(f.tree.root.findAllByType('Pressable').filter(node => node.props.accessibilityLabel === 'Print SMAPE record').length, 0);
  await f.backToHistory();
  assert.ok(f.viewButton('SMAPE-AVAILABLE'));
  assert.equal(f.tree.root.findByType('TextInput').props.value, '');
  await f.close();
});

test('repeated View taps open the selected record immediately even if networking and printing fail', async () => {
  const f = await fixture([
    { id: 'older', medicalRecordId: 'SMAPE-OLDER', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-06' },
    { id: 'newer', medicalRecordId: 'SMAPE-NEWER', patientSubmitted: true, recordType: 'patient_medical_record', submittedAt: '2026-10-08' },
  ], { launchPrint: () => { throw new Error('Android print services are unavailable'); }, trackSteps: true });
  const press = f.viewButton('SMAPE-OLDER').props.onPress;
  await act(() => { press(); press(); });
  assert.equal(f.prints.length, 0);
  assert.deepEqual(f.alerts, []);
  assert.equal(f.tree.root.findAllByType('SmpeFormPreview').length, 1);
  assert.deepEqual(f.calls, [['step', 0], ['step', 6]]);
  assert.equal(f.tree.root.findAllByType('ActivityIndicator').length, 0);
  assert.doesNotMatch(f.text(), /Opening SMAPE Record/);
  await f.backToHistory(); assert.ok(f.viewButton('SMAPE-NEWER'));
  await f.close();
});

test('the native SMAPE viewer shows a centered transparent logo above clean saved text without the broken form image, search or extra back button', async () => {
  const record = { id: 'cellular', medicalRecordId: 'SMAPE-CELLULAR', patientSubmitted: true,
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
  assert.doesNotMatch(f.text(), /Submitted SMAPE information|Back to Medical History|Original Alphastar SMAPE form/);
  assert.equal(f.prints.length, 0); assert.deepEqual(f.alerts, []);
  assert.equal(f.tree.root.findAllByType('TextInput').length, 0, 'Viewing has no search bar or editable medical fields');
  assert.equal(JSON.stringify(record), before);
  assert.equal(JSON.stringify(f.draft()), draftBefore, 'Viewing leaves the unfinished SMAPE draft untouched');
  await f.backToHistory(); assert.ok(f.viewButton());
  assert.equal(JSON.stringify(f.draft()), draftBefore); await f.close();
});

test('approved card printing uses only that saved record, guards duplicate taps and leaves viewing available after failure', async () => {
  let rejectPrint;
  const older = { id: 'older', medicalRecordId: 'SMAPE-OLDER', patientSubmitted: true, recordType: 'patient_medical_record', status: 'Approved', submittedAt: '2026-10-06',
    personalBackground: { firstName: 'Older fictional patient' }, medicalHistory: { allergy: 'yes' },
    medicalHistoryDetails: { allergy: 'Fictional allergy' }, physicalAssessment: { remarks: 'Fictional older note' } };
  const f = await fixture([older, { ...older, id: 'newer', medicalRecordId: 'SMAPE-NEWER', submittedAt: '2026-10-08', personalBackground: { firstName: 'Newer fictional patient' } }], {
    realPreview: true, launchPrint: () => new Promise((_, reject) => { rejectPrint = reject; }),
  });
  const printButton = () => f.actionButton('SMAPE-OLDER');
  assert.ok(printButton()); assert.match(printButton().props.accessibilityHint, /Downloads this saved form as a PDF/);
  const press = printButton().props.onPress;
  let pendingPrint;
  await act(() => { pendingPrint = press(); press(); });
  assert.equal(f.prints.length, 1); assert.equal(printButton().props.disabled, true);
  assert.deepEqual(JSON.parse(JSON.stringify(f.prints[0])), { patientPhoto:'', examinationType:'smape', personalBackground: older.personalBackground, medicalHistory: older.medicalHistory,
    medicalHistoryDetails: older.medicalHistoryDetails, physicalAssessment: older.physicalAssessment });
  await act(async () => { rejectPrint(new Error('Print services unavailable')); await pendingPrint; });
  assert.deepEqual(f.alerts, [['Unable to export PDF', 'Print services unavailable']]);
  assert.equal(printButton().props.disabled, false);
  await act(() => f.viewButton('SMAPE-OLDER').props.onPress());
  assert.match(f.text(), /Older fictional patient/);
  assert.doesNotMatch(f.text(), /Print SMAPE record|Print your SMAPE record/);
  await f.backToHistory(); await act(() => f.viewButton('SMAPE-NEWER').props.onPress());
  assert.match(f.text(), /Newer fictional patient/); assert.equal(f.prints.length, 1);
  await f.close();
});

test('only approved records print; other statuses view, and card taps never start printing', async () => {
  for (const status of [undefined, 'Pending Review', 'Needs Correction', 'Rejected', 'Approved']) {
    const record = { id: 'saved', medicalRecordId: 'SMAPE-STATUS', patientSubmitted: true, recordType: 'patient_medical_record', status, personalBackground: { firstName: 'Fictional status patient' } };
    const f = await fixture([record], { realPreview: true });
    assert.match(f.actionButton().props.accessibilityLabel, status === 'Approved' ? /^Export SMAPE PDF/ : /^View SMAPE Record/);
    if (status === 'Approved') {
      await act(async () => f.actionButton().props.onPress());
      assert.equal(f.prints.length, 1); assert.equal(f.historyBackRequestRef.current, null, 'Printing does not navigate into the viewer');
    } else {
      await act(() => f.actionButton().props.onPress()); assert.equal(f.prints.length, 0); await f.backToHistory();
    }
    const prints = f.prints.length;
    await act(() => f.viewButton().props.onPress());
    assert.equal(f.prints.length, prints, 'Only the View button opens the record; it never prints');
    assert.match(f.text(), /Fictional status patient/);
    assert.doesNotMatch(f.text(), /Print SMAPE record|Print your SMAPE record|Opening print preview/);
    assert.equal(f.tree.root.findAllByType('TextInput').length, 0);
    await f.close();
  }
});

test('realtime staff approval changes the action without losing the patient draft or printing stale measurements', async () => {
  const pending = { id: 'live', medicalRecordId: 'SMAPE-LIVE', patientSubmitted: true, recordType: 'patient_medical_record', status: 'Pending Review', physicalAssessment: { height: '150' } };
  const f = await fixture([pending], { draft: { physical: { height: '999' } } });
  assert.match(f.actionButton().props.accessibilityLabel, /^View SMAPE Record/);
  const approved = { ...pending, status: 'Approved', physicalAssessment: { height: '160' } };
  await f.updateRecords([approved]); assert.match(f.actionButton().props.accessibilityLabel, /^Export/);
  const previousPrintHandler = f.actionButton().props.onPress;
  await act(async () => previousPrintHandler());
  assert.equal(f.prints[0].physicalAssessment.height, '160'); assert.equal(f.draft().physical.height, '999');
  await f.updateRecords([{ ...approved, status: 'Needs Correction' }]);
  assert.match(f.actionButton().props.accessibilityLabel, /^View SMAPE Record/);
  await act(async () => previousPrintHandler());
  assert.equal(f.prints.length, 1, 'Even an old callback cannot print a version that is no longer approved');
  await f.close();
});

test('a search result opens its read-only viewer immediately and clears the search that would hide it', async () => {
  const f = await fixture([{ id: 'record', medicalRecordId: 'SMAPE-SEARCH', patientSubmitted: true,
    recordType: 'patient_medical_record', personalBackground: { firstName: 'Fictional search patient' } }]);
  await f.search('SMAPE-SEARCH');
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
    assert.equal(s.medicalHistoryEmptyCard.backgroundColor, undefined);
    assert.equal(s.medicalHistoryEmptyLink.color, s.recordListArrow.backgroundColor);
    assert.equal(s.medicalHistoryRecordsButtonText.color, '#0f766e');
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
    screen: 'records', recordsExaminationType:options.formType || 'smape', recordsResumeStep:options.step || 1, recordsFormOpen: options.formOpen ?? false, recordsSavedFormOpen: options.savedFormOpen ?? false,
    medicalHistoryReturnScreen: history ? options.returnScreen || 'profile' : null,
    medicalHistoryDetailOpen: Boolean(history && options.detailOpen),
    assistantMedicalRecordReturnRef: { current: null }, session: { uid: 'fixture' },
    recordsLeaveRequestRef: { current: null },
    setRecordsFormOpen: value => options.calls?.push(['form', value]),
    setRecordsSavedFormOpen: value => options.calls?.push(['saved', value]),
    returnFromMedicalHistory: options.onHistoryBack || (() => options.calls?.push(options.detailOpen ? ['history'] : ['profile'])),
  });
}

test('both Fill up and View/edit SMAPE have a fixed Security Settings divider without moving their title or back button', () => {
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
    assert.equal(title.props.children, 'PERSONAL INFORMATION');
    assert.equal(titleStyle.color, '#0f766e');
    assert.equal(titleStyle.fontSize, 20); assert.equal(titleStyle.lineHeight, 28);
    assert.equal(titleStyle.flex, 1); assert.equal(titleStyle.minWidth, 0);
    assert.equal(title.props.numberOfLines, 2); assert.equal(title.props.adjustsFontSizeToFit, true);
    assert.equal(back.props.accessibilityLabel, 'Back to Medical Form');
    assert.equal(back.props.children.props.name, 'chevron-left');
    assert.equal(back.props.children.props.size, 24); assert.equal(back.props.children.props.color, '#0f766e');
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
    assert.equal(children[0].props.children, 'Medical Form');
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
  assert.equal(titles.length, 1); assert.equal(titles[0].props.children, 'Medical Form History');
  assert.equal(headerStyle.alignItems, 'center'); assert.equal(headerStyle.minHeight, 64);
  assert.equal(headerStyle.paddingTop, headerStyle.paddingBottom);
  assert.ok(headerStyle.minHeight >= styles().notificationBackButton.height + headerStyle.paddingTop + headerStyle.paddingBottom);
  assert.equal(children[1].props.style.paddingTop, undefined, 'No leftover subtitle or title offset moves the divider');
  assert.doesNotMatch(source, /View your submitted medical forms\.|medicalHistoryHeaderSubtitle/);
});

test('Medical Form History aligns its arrow and natural-height title without shrinking the back target', () => {
  for (const width of [316, 320, 360, 390, 480, 768]) for (const detailOpen of [false, true]) {
    const calls = [], header = recordsHeader(true, width, { detailOpen, calls });
    const [back, copy] = React.Children.toArray(header.props.children);
    const [title] = React.Children.toArray(copy.props.children);
    const backStyle = flattenStyle(back.props.style({ pressed: false }));
    const titleStyle = flattenStyle(title.props.style);
    assert.equal(backStyle.width, 44); assert.equal(backStyle.height, 44);
    assert.equal(backStyle.alignSelf, 'center'); assert.equal(backStyle.flexShrink, 0);
    assert.equal(copy.props.style.justifyContent, 'center'); assert.equal(copy.props.style.minHeight, backStyle.height);
    assert.equal(copy.props.style.minWidth, 0); assert.equal(copy.props.style.flex, 1);
    assert.equal(titleStyle.flex, undefined, 'A column title must not collapse with flex: 1');
    assert.equal(titleStyle.flexShrink, 1); assert.equal(titleStyle.includeFontPadding, false);
    assert.equal(titleStyle.textAlignVertical, 'center'); assert.equal(titleStyle.textAlign, 'left');
    assert.equal(titleStyle.fontSize, 20); assert.equal(titleStyle.fontFamily, typography.medicalPageTitle.fontFamily);
    assert.equal(title.props.numberOfLines, 1); assert.equal(title.props.adjustsFontSizeToFit, true);
    back.props.onPress(); assert.deepEqual(calls, [detailOpen ? ['history'] : ['profile']]);
    const formBack = React.Children.toArray(recordsHeader(false, width, { formOpen: true }).props.children)[0];
    assert.equal(flattenStyle(formBack.props.style({ pressed: false })).height, 38, 'Other form headers are unchanged');
  }
});

test('the fixed detail header says Your Medical Form and its arrow returns to Medical History', () => {
  for (const width of [320, 360, 390, 768]) {
    const calls = [], header = recordsHeader(true, width, { detailOpen: true, calls });
    const [back, titleCopy] = React.Children.toArray(header.props.children);
    const [title] = React.Children.toArray(titleCopy.props.children);
    assert.equal(title.props.children, 'Your Medical Form');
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
  const record = { id: 'aligned', medicalRecordId: 'SMAPE-ALIGNED', patientSubmitted: true, recordType: 'patient_medical_record',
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
    assert.equal(detailRows.length, smpePersonalFields.length + smpeQuestions.length + smpePhysicalFields.length + 2);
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
    assert.doesNotMatch(f.text(), /Submitted SMAPE information|Back to Medical History/);
    await f.backToHistory();
    assert.equal(f.historyBackRequestRef.current, null);
    assert.equal(f.tree.root.findByType('TextInput').props.value, '');
    assert.deepEqual(f.calls, [['record', record.id], ['record', null]]);
    assert.equal(JSON.stringify(record), original);
    await f.close();
    assert.equal(f.historyBackRequestRef.current, null, 'Unmounting cannot leave a stale detail handler');
  }
});

test('SMAPE and MAPE previews use their unmodified templates and six aligned vital cells', async () => {
  const data={personalBackground:{firstName:'Fictional Patient'},medicalHistory:{},medicalHistoryDetails:{},physicalAssessment:{height:'165',weight:'60',bloodPressure:'120/80',pulseRate:'72',respiratoryRate:'18',temperature:'36.5'}};
  const before=JSON.stringify(data);
  for(const type of ['smape','mape'])for(const width of [320,390,768]){
    const Preview=examinations.preview({View:'View',Text:'Text',Image:'Image',ScrollView:'ScrollView',StyleSheet:{create:v=>v,absoluteFill:{position:'absolute',inset:0}},useWindowDimensions:()=>({width})});
    let tree;await act(()=>{tree=create(React.createElement(Preview,{...data,examinationType:type,questions:smpeQuestions}));});
    const image=tree.root.findByType('Image');assert.ok(image.props.source.uri.endsWith(type.toUpperCase()+'-preview.png'));assert.equal(image.props.resizeMode,'stretch');
    const paper=tree.root.findAllByType('View').find(node=>node.props.accessibilityLabel?.startsWith('Read-only preview'));assert.ok(Math.abs(paper.props.style.width/paper.props.style.height-595.2756/841.8898)<.00001);
    assert.equal(tree.root.findAllByType('Text').filter(node=>node.props.children==='III. VITAL SIGN').length,0,'The genuine template heading is not covered by a mask');
    const values=tree.root.findAllByType('Text').filter(node=>Object.values(data.physicalAssessment).includes(node.props.children));assert.equal(values.length,type==='smape'?6:5);
    for(const value of values){const style=flattenStyle(value.props.style);assert.ok(style.top/paper.props.style.height>.92&&style.top+style.height<=paper.props.style.height);assert.ok(style.left+style.width<=paper.props.style.width);}
    await act(()=>tree.update(React.createElement(Preview,{...data,examinationType:type,questions:smpeQuestions,showForm:false})));assert.equal(tree.root.findAllByType('Image').length,0);await act(()=>tree.unmount());
  }
  assert.equal(JSON.stringify(data),before);
});

test('SMAPE and MAPE printing preserves template geometry, escaping and all six measurements', () => {
  const data={personalBackground:{firstName:'Fictional <Patient>'},medicalHistory:{},medicalHistoryDetails:{},physicalAssessment:{height:'165',weight:'60',bloodPressure:'120/80',pulseRate:'72',respiratoryRate:'18',temperature:'36.5'}};
  const before=JSON.stringify(data);
  for(const type of ['smape','mape']){
    const html=examinations.buildExaminationPrintHtml({...data,examinationType:type},'/9j/2Q==',smpeQuestions);
    assert.ok(html.includes('aria-label="'+type.toUpperCase()+' form"'));assert.match(html,/Fictional &lt;Patient&gt;/);assert.equal((html.match(/class="answer vital"/g)||[]).length,type==='smape'?6:5);
    assert.doesNotMatch(html,/class="smpe-vitals-title"|<script>/);for(const [key,value] of Object.entries(data.physicalAssessment))if(type==='smape'||key!=='temperature')assert.ok(html.includes('>'+value+'</div>'));
  }
  assert.equal(JSON.stringify(data),before);
});

test('Medical Form has the privacy banner, no search or template cards, and requires patient type before Next', async () => {
 const f=await fixture([], {statusOnly:false,formOpen:false,trackForm:true});
 assert.equal(f.tree.root.findAllByType('TextInput').length,0);
 const images=f.tree.root.findAllByType('Image');assert.equal(images.length,1);assert.equal(images[0].props.source,'safety');
 assert.equal(flattenStyle(images[0].props.style).width,'110.6253%');
 const safety=f.tree.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Keep your records safe. Learn more about privacy');
 assert.equal(flattenStyle(safety.props.style).aspectRatio,1807/596);
 await act(()=>f.tree.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Keep your records safe. Learn more about privacy').props.onPress());
 assert.deepEqual(f.calls,['privacy']);f.calls.length=0;
 const selector=()=>f.tree.root.findByType('ExaminationKindSelector');
 assert.equal(selector().props.value,null);
 const next=()=>f.tree.root.findAllByType('Pressable').find(n=>n.findAllByType('Text').some(t=>t.props.children==='Continue'));
 assert.equal(next().props.disabled,true);
 await act(()=>selector().props.onChange('smape'));assert.equal(next().props.disabled,false);
 await act(()=>next().props.onPress());assert.deepEqual(f.calls,[['form',true]]);
 await f.close();
});
test('Next, Back and Submit scroll with both forms instead of staying in a sticky footer', async () => {
 for (const formType of ['smape','mape']) for (const initialStep of [1,2,4]) {
  const f=await fixture([],{formType,initialStep,statusOnly:false,realPreview:true});
  const scroll=f.tree.root.findByType('ScrollView');
  const action=f.tree.root.findAllByType('PrimaryButton').find(node=>node.props.label===(initialStep===4?'Submit':'Continue'));
  assert.ok(action);
  let ancestor=action.parent;while(ancestor&&ancestor!==scroll)ancestor=ancestor.parent;
  assert.equal(ancestor,scroll,'Form actions belong to the scrollable content');
  assert.equal(f.tree.root.findAllByType('ExaminationKindSelector').length,0);
  await f.close();
 }
});

test('Non-student selects MAPE without submitting or deleting drafts', async () => {
 const f=await fixture([], {statusOnly:false,formOpen:false});
 await act(()=>f.tree.root.findByType('ExaminationKindSelector').props.onChange('mape'));
 await act(()=>f.tree.root.findAllByType('Pressable').find(n=>n.findAllByType('Text').some(t=>t.props.children==='Continue')).props.onPress());
 assert.deepEqual(f.calls,[['choose','mape']]); await f.close();
});

test('both patient types open for editing while the initial records sync is pending', async () => {
  for (const kind of ['smape', 'mape']) {
    const f = await fixture([], { statusOnly: false, formOpen: false, interactive: true, busy: true, recordsReady: false });
    try {
      const selector = f.tree.root.findByType('ExaminationKindSelector');
      await act(() => selector.props.onChange(kind));
      const start = f.tree.root.findAllByType('Pressable').find(node => node.props.accessibilityState?.disabled === false);
      assert.ok(start, `${kind} is selectable while records are loading`);
      await act(() => start.props.onPress());
      assert.equal(f.tree.root.findAllByType('ExaminationKindSelector').length, 0);
      const continueButton = f.tree.root.findByType('PrimaryButton');
      assert.equal(continueButton.props.label, 'Continue');
      assert.equal(continueButton.props.disabled, false);
    } finally {
      await f.close();
    }
  }
});

test('SMAPE and MAPE Next open Medical History at the top without clearing answers or resetting while answering', async () => {
  for (const formType of ['smape', 'mape']) {
    let resets = 0;
    const f = await fixture([], { formType, statusOnly: false, initialStep: 1,
      draft: { personal: { firstName: 'Synthetic' } }, onResetScroll: () => resets++ });
    const next = () => f.tree.root.findAllByType('PrimaryButton').find(node => node.props.label === 'Continue');
    const firstScroll = f.tree.root.findByType('ScrollView');
    assert.equal(resets, 1);
    await act(() => next().props.onPress());
    assert.match(f.text(), /Answer every question with Yes or No/);
    const historyScroll = f.tree.root.findByType('ScrollView');
    assert.notEqual(historyScroll, firstScroll, 'Each section has a new native viewport instead of inheriting its offset');
    assert.equal(resets, 2);
    assert.equal(f.draft().personal.firstName, 'Synthetic');
    const yes = f.tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Yes'));
    await act(() => yes.props.onPress());
    assert.equal(f.draft().history.allergy, 'yes');
    assert.equal(resets, 2, 'Answer changes must not force the patient back to the top');
    assert.equal(f.tree.root.findByType('ScrollView'), historyScroll);
    await act(() => next().props.onPress());
    assert.equal(resets, 3);
    const back = f.tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Back'));
    await act(() => back.props.onPress());
    assert.match(f.text(), /Answer every question with Yes or No/);
    assert.equal(resets, 4);
    assert.equal(f.draft().history.allergy, 'yes');
    await f.close();
  }
});

test('invalid Patient Information stays on the same viewport and history browsing is not reset', async () => {
  let resets = 0;
  const f = await fixture([], { statusOnly: false, initialStep: 1, onResetScroll: () => resets++ });
  const scroll = f.tree.root.findByType('ScrollView');
  await act(() => f.tree.root.findByType('PrimaryButton').props.onPress());
  assert.match(f.text(), /This field is required/);
  assert.equal(resets, 1);
  assert.equal(f.tree.root.findByType('ScrollView'), scroll);
  await f.close();
  const history = await fixture([], { statusOnly: true, onResetScroll: () => resets++ });
  assert.equal(resets, 1, 'The form-only reset does not interfere with the saved-record history list');
  await history.close();
});

test('MAPE opens with its own fields without copying another account’s SMAPE record', async () => {
  const student={id:'student',userId:'another-account',examinationType:'smape',recordType:'patient_medical_record',patientSubmitted:true,personalBackground:{firstName:'Student-only value',school:'Student-only school'}};
  const f=await fixture([student],{formType:'mape',statusOnly:false,formOpen:true,initialStep:1,realPreview:true});
  const inputs=f.tree.root.findAllByType('FloatingPatientInput').map(node=>node.props.accessibilityLabel);
  assert.ok(inputs.includes('Present Address'));assert.ok(inputs.includes('Requested By'));assert.ok(!inputs.includes('Company / Occupation'));
  assert.ok(!inputs.includes('School'));assert.ok(!inputs.includes("Guardian's Name"));assert.doesNotMatch(f.text(),/Student-only value|Student-only school/);await f.close();
});

test('MAPE submission uses its own type and draft, not another saved SMAPE form', async () => {
  let submitted;
  const draft={personal:{firstName:'Synthetic adult',companyOccupation:'Synthetic company',emergencyContactName:'Synthetic contact'},history:{allergy:'no'},details:{},physical:{height:'170'}};
  const f=await fixture([],{formType:'mape',statusOnly:false,formOpen:true,initialStep:4,draft,onSubmit:async input=>{submitted=input;return{id:'synthetic-new',examinationType:'mape'};}});
  const submit=f.tree.root.findAllByType('PrimaryButton').find(node=>node.props.label==='Submit');assert.ok(submit);
  await act(()=>submit.props.onPress());assert.equal(submitted.examinationType,'mape');assert.equal(submitted.personalBackground.companyOccupation,'Synthetic company');assert.equal(submitted.recordId,undefined);await f.close();
});

test('MAPE Requested By is optional while other patient fields remain validated',async()=>{
 const personal={lastName:'Patient',firstName:'Synthetic',middleName:'Sample',presentAddress:'Synthetic address',age:'24',sex:'Female',civilStatus:'Single',contactNumber:'09123456789',requestedBy:''};
 const f=await fixture([],{formType:'mape',statusOnly:false,initialStep:1,realPreview:true,trackSteps:true,draft:{personal}});
 const requested=f.tree.root.findAllByType('FloatingPatientInput').find(n=>n.props.accessibilityLabel==='Requested By');assert.equal(requested.props.label,'Requested By (optional)');
 await act(()=>f.tree.root.findByType('PrimaryButton').props.onPress());assert.match(f.text(),/Answer every question/);assert.doesNotMatch(f.text(),/This field is required/);await f.close();
});

test('both forms use teal top headings for PERSONAL INFORMATION, Medical History and Review & Submit',()=>{
 for(const formType of ['smape','mape']) for(const [step,expected]of [[1,'PERSONAL INFORMATION'],[2,'Medical History'],[4,'Review & Submit']]){
  const header=recordsHeader(false,320,{formOpen:true,formType,step});const title=React.Children.toArray(header.props.children)[1];
  assert.equal(title.props.children,expected);assert.equal(flattenStyle(title.props.style).color,'#0f766e');
 }
});

for(const formType of ['smape','mape'])test(formType+' Back offers Save draft and leave or Keep editing, never submits or clears the form',async()=>{
 const saved=[],f=await fixture([],{statusOnly:false,formType,initialStep:1,formOpen:true,draft:{personal:{firstName:'Synthetic draft'}},persistDraft:async(...args)=>saved.push(args)});
 let leaves=0;await act(()=>f.leaveRequestRef.current(()=>leaves++));
 assert.equal(f.alerts[0][0],'Save draft before leaving?');assert.equal(f.alerts[0][1],undefined,'No comment text below the title');assert.equal(leaves,0);
 await act(()=>f.alerts[0][2][0].onPress());assert.equal(leaves,0);assert.equal(saved.length,0);
 await act(()=>f.leaveRequestRef.current(()=>leaves++));
 await act(async()=>{f.alerts[1][2][1].onPress();await new Promise(done=>setImmediate(done));});
 assert.equal(leaves,1);assert.equal(saved.length,1);assert.equal(saved[0][0],'fixture');assert.equal(saved[0][1],formType==='smape'?'smpe':'mape');
 assert.equal(saved[0][2].personal.firstName,'Synthetic draft');assert.equal(f.draft().personal.firstName,'Synthetic draft');
 assert.equal(f.calls.filter(c=>c==='clear').length,0);await f.close();
});

test('Save draft failure keeps the editor open and Android Back uses the same prompt',async()=>{
 const f=await fixture([],{statusOnly:false,initialStep:2,formOpen:true,persistDraft:async()=>{throw Error('Disk full');}});
 await act(()=>f.backHandlers.hardwareBackPress());assert.equal(f.alerts[0][0],'Save draft before leaving?');
 await act(async()=>{f.alerts[0][2][1].onPress();await new Promise(done=>setImmediate(done));});
 assert.equal(f.alerts[1][0],'Draft could not be saved');assert.match(f.alerts[1][1],/answers are still open/);
 assert.ok(f.tree.root.findAllByType('PrimaryButton').some(node=>node.props.label==='Continue'));await f.close();
});

test('form section prompts use one type style and the completed form title is centered',()=>{
 const form=functionCode('Records');
 assert.match(form,/<Text style=\{\[styles.medicalHistoryPrompt, styles.recordPersonalPrompt\]\}>YOUR PERSONAL DETAILS/);
 assert.match(form,/<Text style=\{\[styles.medicalHistoryPrompt, styles.recordPersonalPrompt\]\}>\{formType === "mape" \? "EMERGENCY CONTACT" : "GUARDIAN INFORMATION"/);
 assert.equal(styles().recordPersonalPrompt.marginBottom,0);
 assert.equal(styles().recordPersonalSectionHeader.marginBottom,8);
 assert.equal(styles().recordPersonalFieldGroup.gap,8);
 assert.equal(styles().recordGuardianSectionHeader.marginBottom,0);
 assert.match(form,/<Text style=\{\[styles.medicalHistoryPrompt, step === 4 && styles.recordReviewPrompt\]\}>\{step === 6/);
 assert.equal(styles().recordSubmittedCardTitle.textAlign,'center');
 assert.equal(styles().recordFlowPrimaryWrap.width,styles().recordFlowPrimaryWrapSingle.width);
});

test('item 26 is optional SMAPE remarks or MAPE last menstrual period, after the 25 Yes/No questions',async()=>{
 for(const formType of ['smape','mape']){
  const f=await fixture([],{formType,statusOnly:false,initialStep:2,realQuestions:true});
  const extra=f.tree.root.findAllByType('TextInput').find(n=>n.props.accessibilityLabel===(formType==='smape'?'Remarks':'Last Menstrual Period'));
  assert.ok(extra);assert.equal(f.tree.root.findAllByType('Pressable').filter(n=>n.findAllByType('Text').some(t=>t.props.children==='Yes')).length,25);
  await act(()=>extra.props.onChangeText(formType==='smape'?'Patient-provided note':'2026-10-20'));
  assert.equal(formType==='smape'?f.draft().details.otherMedicalCondition:f.draft().personal.lastMenstrualPeriod,formType==='smape'?'Patient-provided note':'2026-10-20');await f.close();
 }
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

test('a restored SMAPE editor opens its saved form step immediately and still reports changes without resubmitting', async () => {
  const f = await fixture([], { statusOnly: false, initialStep: 2, trackSteps: true });
  assert.match(f.text(), /Answer every question with Yes or No/);
  assert.doesNotMatch(f.text(), /Open SMAPE form/);
  assert.deepEqual(f.calls, [['step', 2]]);
  const back = f.tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Back'));
  // Choosing Back is still explicit navigation, unrelated to app resume.
  assert.ok(back);
  await f.close();
});

test('SMAPE contains exactly the original 25 questions and removes the entire Other medical condition card', async () => {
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
  assert.doesNotMatch(f.text(), /Other medical condition/);
  assert.match(f.text(), /26\. Remarks/);
  assert.equal(f.tree.root.findByType('TextInput').props.value,'Fictional legacy detail','Previously saved notes remain available');
  assert.equal(history.otherMedicalCondition, 'yes', 'Opening the form does not delete saved legacy answers');
  await f.close();
});

test('answering the 25 visible questions permits Next without a hidden question 26 answer', async () => {
  const history = Object.fromEntries(smpeQuestions.map(([key]) => [key, 'no']));
  const f = await fixture([], { statusOnly: false, initialStep: 2, realQuestions: true, trackSteps: true, draft: { history } });
  const next = f.tree.root.findAllByType('PrimaryButton').find(node => node.props.label === 'Continue');
  assert.ok(next); assert.equal(next.props.disabled, false);
  await act(() => next.props.onPress());
  assert.match(f.text(), /Review your medical record before submitting/);
  assert.doesNotMatch(f.text(), /This field is required/);
  assert.deepEqual(f.calls, [['step', 2], ['step', 4]]);
  await f.close();
});

test('legacy saved answers remain in the original record and viewer payload, not as an extra History row', async () => {
  const record = { id: 'legacy', patientSubmitted: true, recordType: 'patient_medical_record', status: 'Approved',
    medicalHistory: { otherMedicalCondition: 'yes' }, medicalHistoryDetails: { otherMedicalCondition: 'Fictional legacy detail' } };
  const before = JSON.stringify(record);
  const f = await fixture([record], { realQuestions: true, initialStep: 6 });
  const visibleText = f.tree.root.findAllByType('Text').map(node => node.props.children).join(' ');
  assert.match(visibleText, /Patient Information/);
  assert.doesNotMatch(visibleText, /Submitted SMAPE information/);
  assert.doesNotMatch(visibleText, /Other medical condition/);
  assert.match(visibleText, /Fictional legacy detail/);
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

test('SMAPE print remarks omit question 26 for new forms and keep older affirmative details without a numbered card', () => {
  const remarks = evaluate(`${functionCode('getSmpeRemarks')}; getSmpeRemarks`, { medicalHistoryQuestions: smpeQuestions });
  assert.equal(remarks({}, {}, {}), '');
  assert.equal(remarks({ otherMedicalCondition: 'no' }, {}, {}), '', 'Legacy backend default does not recreate the removed question');
  assert.equal(remarks({ otherMedicalCondition: 'yes' }, { otherMedicalCondition: 'Fictional legacy detail' }, {}), 'Other medical condition: Yes — Fictional legacy detail');
  assert.equal(remarks({ frequentSevereHeadache: 'yes' }, { frequentSevereHeadache: 'Fictional headache detail' }, { remarks: 'Fictional clinic note' }), '1. Fictional headache detail; Fictional clinic note');
  assert.doesNotMatch(remarks({ otherMedicalCondition: 'yes' }, {}, {}), /26\./);
});

test('legacy vital-sign steps skip directly to review; patient forms never expose clinical inputs', async () => {
  for (const formType of ['smape','mape']) {
    const record={id:'saved',examinationType:formType,patientSubmitted:true,recordType:'patient_medical_record',physicalAssessment:{height:'165',weight:'60'}};
    const f=await fixture([record],{formType,statusOnly:false,realPreview:true,initialStep:3,draft:{recordId:'saved',physical:{height:'999',weight:'999'}}});
    const inputs=()=>f.tree.root.findAllByType('FloatingPatientInput');
    assert.equal(inputs().length,0);
    assert.match(f.text(),/Medical form already submitted/);assert.doesNotMatch(f.text(),/Vital Sign|999/);
    await f.updateRecords([{...record,physicalAssessment:{height:'166',weight:'61'}}]);
    assert.equal(inputs().length,0);
    await f.close();
    const fresh=await fixture([],{formType,statusOnly:false,realPreview:true,initialStep:3});for(const input of fresh.tree.root.findAllByType('FloatingPatientInput'))assert.equal(input.props.editable,true);await fresh.close();
  }
});

test('SMAPE and MAPE submit only patient answers, never measurements left in old drafts', async () => {
  for (const formType of ['smape','mape']) {
    let submitted;
    const f=await fixture([],{formType,statusOnly:false,initialStep:4,draft:{physical:{height:'999',weight:'999',remarks:'Old draft'}},onSubmit:async input=>{submitted=input;return {id:'saved',status:'Pending'};}});
    const submit=f.tree.root.findAllByType('PrimaryButton').find(node=>node.props.label==='Submit');assert.ok(submit);
    await act(()=>submit.props.onPress());
    assert.equal(submitted.examinationType,formType);assert.ok(Object.values(submitted.physicalAssessment).every(value=>value===''));
    await f.close();
  }
});

const pairedSubmissions = ['smape', 'mape'].map((kind, index) => ({
  id: kind + '-saved', examinationType: kind, medicalRecordId: kind.toUpperCase() + '-SYNTHETIC',
  patientSubmitted: true, recordType: 'patient_medical_record', status: index ? 'Approved' : 'Pending Review',
  submittedAt: '2026-11-04T01:00:00Z', personalBackground: { firstName: kind + '-patient' },
  physicalAssessment: { height: index ? '170' : '165' },
}));

test('submitted forms show the latest square Approved artwork and an inline history link without a review-status caption', async () => {
  assert.match(source, /const approvedFormImage = require\("\.\.\/assets\/Approved\.png"\)/);
  for (const formType of ['smape', 'mape']) for (const status of ['Pending Review', 'Approved', 'Rejected']) {
    const record = { ...pairedSubmissions[0], examinationType: formType, status };
    const f = await fixture([record], { formType, statusOnly: false, formOpen: false, initialStep: 0 });
    const panel = f.tree.root.findByProps({ testID: 'submitted-medical-form' });
    const illustration = panel.findByType('Image');
    assert.equal(illustration.props.source, 'approved-form');
    assert.equal(illustration.props.resizeMode, 'contain');
    assert.equal(flattenStyle(panel.props.style).alignItems, 'center');
    assert.equal(flattenStyle(panel.props.style).backgroundColor, undefined, 'No white card behind the status');
    const review = panel.findAllByType('Text').find(node => Array.isArray(node.props.children) && node.props.children[0] === 'Review status: ');
    assert.equal(review, undefined);
    assert.equal(flattenStyle(illustration.props.style).width, 210);
    assert.equal(flattenStyle(illustration.props.style).height, 210);
    assert.equal(f.tree.root.findAllByType('ExaminationKindSelector').length, 0);
    assert.equal(f.tree.root.findAllByType('TextInput').length, 0);
    await act(() => panel.findAllByType('Text').find(node => node.props.accessibilityLabel === 'View form history').props.onPress());
    assert.ok(f.calls.includes('form-history'));
    assert.deepEqual(record, { ...pairedSubmissions[0], examinationType: formType, status }, 'Rendering does not change the saved form');
    await f.close();
  }
});

test('Medical Records and Medical Form share the same page-heading font and size', () => {
  assert.equal(styles().recordLandingHeaderTitle.fontSize, typography.medicalPageTitle.fontSize);
  assert.equal(styles().recordLandingHeaderTitle.lineHeight, typography.medicalPageTitle.lineHeight);
  assert.equal(styles().recordLandingHeaderTitle.fontFamily, typography.medicalPageTitle.fontFamily);
  assert.match(fs.readFileSync('src/components/ClinicalHistory.tsx', 'utf8'), /title: \{ \.\.\.typography\.medicalPageTitle,/);
});

test('accepted submission locks immediately, even if live records are delayed or an old button callback fires again',async()=>{
 let finish,count=0;
 const f=await fixture([],{statusOnly:false,initialStep:4,onSubmit:()=>{count++;return new Promise(resolve=>finish=resolve);}});
 const press=f.tree.root.findByType('PrimaryButton').props.onPress;let pending;
 await act(()=>{pending=press();press();});assert.equal(count,1);
 await act(async()=>{finish({...pairedSubmissions[0],id:'accepted'});await pending;});
 assert.match(f.text(),/Medical form already submitted/);assert.equal(f.tree.root.findAllByType('ExaminationKindSelector').length,0);
 await act(()=>press());assert.equal(count,1);await f.close();
});

test('a submission arriving from another device closes editing without clearing the local draft',async()=>{
 let count=0;
 const f=await fixture([],{statusOnly:false,initialStep:4,draft:{personal:{firstName:'Unsaved local answer'}},onSubmit:()=>count++});
 const press=f.tree.root.findByType('PrimaryButton').props.onPress;
 await f.updateRecords([pairedSubmissions[0]]);assert.match(f.text(),/Medical form already submitted/);
 await act(()=>press());assert.equal(count,0);assert.equal(f.draft().personal.firstName,'Unsaved local answer');await f.close();
});

test('failed first submission keeps the draft editable for retry; unknown records cannot be submitted',async()=>{
 let count=0;
 const f=await fixture([],{statusOnly:false,initialStep:4,onSubmit:async()=>{if(!count++)throw Error('Synthetic offline failure');return pairedSubmissions[0];}});
 await act(()=>f.tree.root.findByType('PrimaryButton').props.onPress());
 assert.equal(f.alerts[0][0],'Unable to submit');assert.equal(f.tree.root.findAllByType('PrimaryButton').length,1);
 await act(()=>f.tree.root.findByType('PrimaryButton').props.onPress());assert.equal(count,2);assert.match(f.text(),/Medical form already submitted/);await f.close();
 const waiting=await fixture([],{statusOnly:false,initialStep:4,recordsReady:false,onSubmit:()=>count++});
 const button=waiting.tree.root.findByType('PrimaryButton');assert.equal(button.props.disabled,true);
 await act(()=>button.props.onPress());assert.equal(count,2);await waiting.close();
});

test('Medical Form and Medical Records use the same uppercase Personal Information title style',()=>{
 const title=React.Children.toArray(recordsHeader(false,390,{formOpen:false}).props.children).at(-1);
 const style=flattenStyle(title.props.style);
 assert.equal(title.props.children,'Medical Form');assert.equal(style.fontFamily,typography.appBarFont.fontFamily);
 assert.equal(style.fontSize,20);assert.equal(style.lineHeight,28);assert.equal(style.color,'#0f766e');assert.equal(style.textTransform,'uppercase');
 const clinical=fs.readFileSync('src/components/ClinicalHistory.tsx','utf8');
 assert.match(clinical,/title: \{ \.\.\.typography.medicalPageTitle,/);
 assert.doesNotMatch(clinical,/Your medical records/);
});

test('patient inputs remain unchanged inside full-width white cards, with an optional square photo at the end',async()=>{
 for(const formType of ['smape','mape']){
  const photo='data:image/jpeg;base64,synthetic-photo';
  const f=await fixture([],{formType,statusOnly:false,formOpen:true,initialStep:1,realPreview:true,draft:{patientPhoto:photo}});
  for(const input of f.tree.root.findAllByType('FloatingPatientInput')){
   const card=flattenStyle(input.props.containerStyle);assert.equal(card.width,'100%');assert.equal(card.backgroundColor,undefined,'The validation area must not inherit a white background');assert.equal(card.padding,0);assert.equal(card.minHeight,76);assert.equal(card.borderWidth,undefined);
  }
  assert.equal(f.tree.root.findAllByType('ExaminationKindSelector').length,0,'The patient type selector only appears on the landing page');
  assert.equal(f.tree.root.findAllByType('Image').find(node=>node.props.accessibilityLabel==='Attached patient photo').props.source.uri,photo);
  const remove=f.tree.root.findAllByType('Pressable').find(node=>node.findAllByType('Text').some(text=>text.props.children==='Remove photo'));
  await act(()=>remove.props.onPress());assert.equal(f.draft().patientPhoto,'');await f.close();
 }
});

test('submitting a photo keeps it with the private saved form; vital signs remain clinic-only',async()=>{
 const photo='data:image/jpeg;base64,synthetic-photo';let saved;
 const f=await fixture([],{statusOnly:false,formOpen:true,initialStep:4,draft:{patientPhoto:photo},onSubmit:async input=>{saved=input;return{id:'saved-photo'};}});
 await act(()=>f.tree.root.findAllByType('PrimaryButton').find(node=>node.props.label==='Submit').props.onPress());
 assert.equal(saved.patientPhoto,photo);assert.ok(Object.values(saved.physicalAssessment).every(value=>value===''));await f.close();
});

test('submitted forms stay in Profile history and the Form landing no longer offers another patient type', async () => {
 const f=await fixture(pairedSubmissions,{statusOnly:false,formOpen:false});
 assert.equal(f.tree.root.findAllByType('Pressable').filter(n=>/View or edit/.test(n.props.accessibilityLabel||'')).length,0);
 assert.equal(f.tree.root.findAllByType('ExaminationKindSelector').length,0);assert.match(f.text(),/Medical form already submitted/);await f.close();
 const records=fs.readFileSync('src/components/ClinicalHistory.tsx','utf8');
 assert.match(records,/Medical Records/);assert.doesNotMatch(records,/View \/ edit|onEditForm|examinationApplicationStatus/);
 assert.match(functionCode('Profile'),/>Account<\/Text>[\s\S]*onPress=\{onOpenMedicalHistory\}[^\n]*text="Medical Form History"/);
 assert.doesNotMatch(records, /onOpenForms|onOpenPrivacy|require\([^\n]*medicalrecordspage/);
});

test('one submitted form blocks both patient types and links to read-only history, including restored editor links', async () => {
 for(const kind of ['smape','mape'])for(const status of ['Pending','Approved','Rejected','Needs Correction']){
  const f=await fixture([{...pairedSubmissions.find(row=>row.examinationType===kind),status}],{formType:kind==='smape'?'mape':'smape',statusOnly:false,formOpen:true,initialStep:4,openLatestRecordForEdit:true});
  assert.match(f.text(),/Medical form already submitted/);
  assert.equal(f.tree.root.findAllByType('FloatingPatientInput').length,0);
  assert.equal(f.tree.root.findAllByType('ExaminationKindSelector').length,0);
  assert.equal(f.tree.root.findAllByType('PrimaryButton').length,0);
  const history=f.tree.root.findAllByType('Text').find(n=>n.props.accessibilityLabel==='View form history');
  await act(()=>history.props.onPress());assert.ok(f.calls.includes('form-history'));await f.close();
 }
});

test('student Continue requires separate school-ID proof, while non-student forms do not collect it', async () => {
  for (const formType of ['smape', 'mape']) {
    const f = await fixture([], { formType, statusOnly: false, formOpen: true, initialStep: 1,
      draft: { schoolIdPhoto: '', patientPhoto: 'data:image/jpeg;base64,portrait-not-student-proof', personal: { firstName: 'Synthetic' } } });
    assert.equal(f.tree.root.findAllByProps({ testID: 'student-school-id' }).length, formType === 'smape' ? 1 : 0);
    await act(() => f.tree.root.findByType('PrimaryButton').props.onPress());
    if (formType === 'smape') { assert.match(f.text(), /Attach your school ID to verify/); assert.equal(f.draft().schoolIdPhoto, ''); assert.ok(!f.calls.some(call => Array.isArray(call) && call[0] === 'step' && call[1] === 2)); }
    else assert.match(f.text(), /Answer every question with Yes or No/);
    await f.close();
  }
});

test('restored student review cannot submit without school-ID proof; a supplied proof is preserved separately from the optional portrait', async () => {
  for (const hasProof of [false, true]) {
    let received;
    const proof = hasProof ? require('../backend/test/helpers/school-id') : '';
    const f = await fixture([], { statusOnly: false, formOpen: true, initialStep: 4,
      draft: { schoolIdPhoto: proof, patientPhoto: 'portrait', personal: { firstName: 'Synthetic' } },
      onSubmit: async value => { received = value; return { id: 'saved', ...value }; } });
    await act(() => f.tree.root.findAllByType('PrimaryButton').find(button => button.props.label === 'Submit').props.onPress());
    if (hasProof) { assert.equal(received.schoolIdPhoto, proof); assert.equal(received.patientPhoto, 'portrait'); assert.ok(Object.values(received.physicalAssessment).every(value => value === '')); }
    else { assert.equal(received, undefined); assert.match(f.text(), /Attach your school ID to verify/); assert.equal(f.draft().patientPhoto, 'portrait'); }
    await f.close();
  }
});

test('saving an unfinished student draft retains the school-ID attachment without sending it', async () => {
  let saved, sent = false;
  const proof = require('../backend/test/helpers/school-id');
  const f = await fixture([], { statusOnly: false, formOpen: true, initialStep: 1, persistDraft: async (_uid, _name, value) => { saved = value; }, onSubmit: async () => { sent = true; } });
  await act(() => f.leaveRequestRef.current(() => {}));
  const buttons = f.alerts.at(-1)[2]; await act(async () => { buttons.find(button => button.text === 'Save draft and leave').onPress(); await Promise.resolve(); });
  assert.equal(saved.schoolIdPhoto, proof); assert.equal(sent, false); await f.close();
});

test('switching patient type preserves separate unsaved SMAPE and MAPE answers', async () => {
 const f=await fixture([],{interactive:true,rememberDrafts:true,statusOnly:false,formOpen:false,realPreview:true});
 for(const [kind,expected,replacement] of [['smape','','Edited student'],['smape','Edited student',null],['mape','','Edited adult'],['smape','Edited student',null],['mape','Edited adult',null]]){
  await act(()=>f.tree.root.findByType('ExaminationKindSelector').props.onChange(kind));
  await act(()=>f.tree.root.findAllByType('Pressable').find(n=>n.findAllByType('Text').some(t=>t.props.children==='Continue')).props.onPress());
  const input=f.tree.root.findAllByType('FloatingPatientInput').find(n=>n.props.accessibilityLabel==='First Name');assert.equal(input.props.value,expected);
  if(replacement)await act(()=>input.props.onChangeText(replacement));assert.equal(f.draft().recordId,null);await f.backToMedicalRecords();
 }
 await f.close();
});

test('legacy non-history navigation cannot reopen a submitted form for editing', async () => {
  for (const formType of ['smape', 'mape']) {
    const f = await fixture(pairedSubmissions, { formType, statusOnly: false, initialStep: 6, realPreview: true, trackSteps: true });
    assert.equal(f.tree.root.findAllByType('FloatingPatientInput').length,0);
    assert.match(f.text(),/Medical form already submitted/);
    assert.equal(f.tree.root.findAllByType('SmpeFormPreview').length, 0);
    assert.equal(f.calls.some(call => call[0] === 'step' && call[1] === 6), false);
    await f.close();
  }
});

test('notifications show every submitted form and explicit View still opens only the selected record', async () => {
  for (const records of [pairedSubmissions, pairedSubmissions.slice(0, 1), pairedSubmissions.slice(1)]) {
    for (const selected of records) {
      const f = await fixture(records, { statusRecordId: selected.id, realPreview: true });
      const actions = () => f.tree.root.findAllByType('Pressable').filter(node => /^View (SMAPE|MAPE) Record/.test(node.props.accessibilityLabel || ''));
      assert.equal(actions().length, records.length);
      for (const record of records) {
        const action = actions().find(node => node.props.accessibilityLabel === 'View ' + record.examinationType.toUpperCase() + ' Record ' + record.medicalRecordId);
        assert.ok(action);
        await act(() => action.props.onPress());
        assert.match(f.text(), new RegExp(record.personalBackground.firstName));
        const other = pairedSubmissions.find(candidate => candidate.id !== record.id);
        assert.equal(f.tree.root.findAllByType('Text').some(node => node.props.children === other.personalBackground.firstName), false,
          `Viewing ${record.id} after notification ${selected.id}; names: ${f.tree.root.findAllByType('Text').map(node => node.props.children).filter(value => String(value).includes('-patient')).join(',')}`);
        assert.equal(f.tree.root.findAllByType('Image').filter(node => node.props.source === 'bundled-medical-template').length, 0);
        await f.backToHistory();
        assert.equal(actions().length, records.length);
      }
      await f.close();
    }
  }
});

test('opening Medical History from either notification resets stale editor state and preserves notification Back', () => {
  for (const screen of ['notifications', 'profile', 'records']) {
    const calls = [], context = { screen, recordsStepRef: { current: 6 }, previousScreenRef: { current: 'profile' },
      medicalHistoryReturnRef: { current: null }, medicalHistoryRecordIdRef: { current: 'mape-saved' }, medicalHistoryNotificationsReturnRef: { current: 'dashboard' },
      setRecordsResumeStep: value => calls.push(['step', value]), setOpenLatestRecordForEdit: value => calls.push(['edit', value]),
      setRecordsSavedFormOpen: value => calls.push(['saved', value]), setRecordsFormOpen: value => calls.push(['form', value]), openScreen: value => calls.push(['screen', value]),
    };
    evaluate(`${functionCode('openMedicalHistory')}; openMedicalHistory();`, context);
    assert.equal(context.recordsStepRef.current, 0);
    assert.equal(context.medicalHistoryRecordIdRef.current, null);
    assert.equal(context.medicalHistoryReturnRef.current, screen === 'records' ? 'records' : screen === 'notifications' ? 'notifications' : 'profile');
    assert.deepEqual(calls, [['step', 0], ['edit', false], ['saved', false], ['form', true], ['screen', 'records']]);
  }
});
for (const formType of ['smape', 'mape']) test(formType + ' View form history returns to Medical Form after leaving the saved record and History list', () => {
  const events = [], context = { screen: 'records', recordsStepRef: { current: 0 }, previousScreenRef: { current: 'dashboard' },
    medicalHistoryReturnRef: { current: null }, medicalHistoryRecordIdRef: { current: null }, medicalHistoryNotificationsReturnRef: { current: 'dashboard' }, medicalHistoryDetailBackRef: { current: null },
    setRecordsResumeStep: value => events.push(['step', value]), setOpenLatestRecordForEdit: value => events.push(['edit', value]), setRecordsSavedFormOpen: value => events.push(['saved', value]),
    setRecordsFormOpen: value => events.push(['form', value]), openScreen: value => events.push(['open', value]), setScreen: value => events.push(['screen', value]),
  };
  const navigation = evaluate(`${functionCode('openMedicalHistory')}; ${functionCode('returnFromMedicalHistory')}; ({ openMedicalHistory, returnFromMedicalHistory })`, context);
  navigation.openMedicalHistory(); assert.equal(context.medicalHistoryReturnRef.current, 'records');
  let header = recordsHeader(true, 360, { formType, returnScreen: 'records', onHistoryBack: navigation.returnFromMedicalHistory });
  let back = React.Children.toArray(header.props.children)[0]; assert.equal(back.props.accessibilityLabel, 'Back to Medical Form');
  context.medicalHistoryRecordIdRef.current = 'selected-form';
  context.medicalHistoryDetailBackRef.current = () => { events.push(['detail', 'history']); context.medicalHistoryDetailBackRef.current = null; };
  navigation.returnFromMedicalHistory(); assert.equal(context.medicalHistoryReturnRef.current, 'records', 'Record Back first returns to the History list');
  back.props.onPress();
  assert.equal(context.medicalHistoryReturnRef.current, null); assert.equal(context.medicalHistoryRecordIdRef.current, null);
  assert.deepEqual(events.slice(-2), [['form', false], ['screen', 'records']], 'History Back restores the Medical Form landing, not Profile');
  assert.equal(context.previousScreenRef.current, 'dashboard');
});
test('reopening the same history preserves its original return destination', () => {
  for (const origin of ['records', 'profile', 'notifications']) {
    const context = { screen: 'records', recordsStepRef: { current: 0 }, medicalHistoryReturnRef: { current: origin }, medicalHistoryRecordIdRef: { current: null },
      setRecordsResumeStep() {}, setOpenLatestRecordForEdit() {}, setRecordsSavedFormOpen() {}, setRecordsFormOpen() {}, openScreen() {},
    };
    evaluate(`${functionCode('openMedicalHistory')}; openMedicalHistory();`, context);
    assert.equal(context.medicalHistoryReturnRef.current, origin);
  }
});

test('submitted-form heading fits one centered line at normal sizes and stays readable with large text', async () => {
 for(const formType of ['smape','mape']) for(const width of [316,320,360,390,480,768]) for(const fontScale of [1,1.15,1.3,2]) {
  const saved={id:'saved-'+formType,examinationType:formType,patientSubmitted:true,recordType:'patient_medical_record',status:'Pending'};
  const f=await fixture([saved],{formType,width,fontScale,statusOnly:false});
  const heading=f.tree.root.findAllByType('Text').find(node=>node.props.children==='Medical form already submitted');
  assert.ok(heading);const style=flattenStyle(heading.props.style);
  assert.equal(style.fontSize,17);assert.equal(style.lineHeight,24);assert.equal(style.textAlign,'center');assert.equal(style.alignSelf,'stretch');
  assert.equal(heading.props.numberOfLines,fontScale<=1.15?1:undefined);
  assert.equal(heading.props.adjustsFontSizeToFit,fontScale<=1.15);
  assert.notEqual(heading.props.allowFontScaling,false);
  assert.equal(heading.props.minimumFontScale,0.8);
  assert.equal(f.tree.root.findAllByType('ExaminationKindSelector').length,0,'Existing submission remains locked');
  await f.close();
 }
});

test('SMAPE and MAPE notification taps open the combined History list and ignore notices for another patient', () => {
  const calls = [], context = { session: { uid: 'synthetic-owner' }, screen: 'notifications',
    isNotificationRead: () => true, navLabels: { records: 'Medical Records' }, screenTitles: {},
    openMedicalHistory: (...args) => calls.push(args), Alert: { alert() { throw new Error('A medical-record notice should open History'); } },
  };
  const open = evaluate(`${functionCode('notificationTargetScreen')}; ${functionCode('openNotification')}; openNotification`, context);
  for (const type of ['smape', 'mape']) open({ id: type + '-notice', userId: 'synthetic-owner', type: 'medical_record',
    referenceType: 'medicalRecords', referenceId: type + '-saved', title: type.toUpperCase() + ' approved', read: true });
  assert.deepEqual(calls, [[], []], 'The clicked form does not restrict the submitted forms list');
  open({ id: 'other-owner', userId: 'someone-else', type: 'medical_record', referenceType: 'medicalRecords' });
  assert.equal(calls.length, 2);
});
