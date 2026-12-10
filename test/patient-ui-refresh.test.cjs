'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript'), React = require('react');
const source = fs.readFileSync('src/App.tsx', 'utf8'), ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) { if (predicate(node)) return node; return ts.forEachChild(node, child => find(predicate, child)); }
const compile = code => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText;
function fn(name) { return find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(ast); }
const exportsValue = {}; vm.runInNewContext(compile(fs.readFileSync('src/theme/typography.ts', 'utf8')), { exports: exportsValue });
const typography = exportsValue.typography;
const flatten = value => Object.assign({}, ...(Array.isArray(value) ? value.filter(Boolean) : [value]));
const nodes = value => !value || typeof value !== 'object' ? [] : [value, ...React.Children.toArray(value.props?.children).flatMap(nodes)];
const content = value => typeof value === 'string' || typeof value === 'number' ? String(value) : React.Children.toArray(value?.props?.children).map(content).join('');
test('the dashboard shows only the assigned patient number below the existing greeting name, never a Firebase UID', () => {
  const dashboard = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Dashboard');
  const greeting = find(node => ts.isJsxElement(node) && node.openingElement.getText(ast).includes('styles.greetingRow'), dashboard);
  for (const patientId of ['PAT-926206', '']) {
    const tree = vm.runInNewContext(compile('(' + greeting.getText(ast) + ')'), { React, View: 'View', Image: 'Image', Text: 'Text', styles: {}, compactHome: false, homeGreetingImage: 'decor', profileLogoImage: 'logo', greetingText: 'Good morning', greetingName: 'Synthetic', patientId });
    assert.ok(content(tree).indexOf('Synthetic') < content(tree).indexOf('Patient ID: '));
    assert.ok(content(tree).includes(patientId || 'Not assigned'));
  }
  const mount = find(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'Dashboard');
  assert.match(mount.getText(ast), /patientId=\{data\?\.profile\?\.patientNumber \|\| ""\}/);
});
test('all requested page headings match Personal Information in face, size, line-height, uppercase treatment and teal', () => {
  const declaration = find(node => ts.isVariableDeclaration(node) && node.name?.getText(ast) === 'styles');
  const keys = ['smpeHeaderTitle', 'recordLandingHeaderTitle', 'medicalHistoryHeaderTitle', 'profileDetailsFixedTitle', 'privacyPolicyHeaderTitle', 'privacyPolicyTitle'];
  const rules = vm.runInNewContext(compile('({' + declaration.initializer.arguments[0].properties.filter(node => keys.includes(node.name?.getText(ast))).map(node => node.getText(ast)).join(',') + '})'), { typography });
  for (const key of keys) for (const field of ['fontFamily', 'fontWeight', 'fontSize', 'lineHeight', 'color', 'textTransform']) assert.equal(rules[key][field], typography.medicalPageTitle[field], key + '/' + field);
  assert.equal(typography.medicalPageTitle.fontSize, 20); assert.equal(typography.medicalPageTitle.color, '#0f766e');
  for (const [file, key] of [['src/components/ClinicalHistory.tsx', 'title'], ['src/components/SecuritySettings.tsx', 'headerTitle']]) {
    assert.ok(fs.readFileSync(file, 'utf8').includes(key + ': { ...typography.medicalPageTitle,'));
  }
});
test('Profile Staff Support exits to Profile on Back or completion without opening Chat With Us; assistant entry still returns to its menu', () => {
  for (const origin of ['profile', 'assistant']) for (const action of ['back', 'ended', 'device-back']) {
    const calls = [], context = { screen: 'profile', session: { uid: 'synthetic' }, previousScreenRef: { current: 'dashboard' }, humanSupportOriginRef: { current: 'assistant' }, humanSupportBackRequestRef: { current: null },
      tawkPromptProgress: { stopAnimation() {}, setValue() {} }, Keyboard: { dismiss() {} },
      setTawkPromptVisible() {}, setTawkPromptMounted() {}, setTawkBubbleOpen: value => calls.push(['bot', value]), setHumanSupportBubbleOpen: value => calls.push(['staff', value]), setScreen: value => calls.push(['screen', value]),
      setStaffChatReturnTo: value => calls.push(['destination', value]), setStaffChatMenuFor() {}, showTawkAssistant: () => calls.push(['show-bot']),
    };
    vm.runInNewContext(compile(['openHumanSupport', 'dismissHumanSupport', 'returnToAssistantMenu', 'closeHumanSupport'].map(fn).join('\n')), context);
    context.openHumanSupport(origin);
    context.humanSupportBackRequestRef.current = () => context.returnToAssistantMenu('staff');
    if (action === 'ended') context.returnToAssistantMenu(); else context.closeHumanSupport();
    assert.ok(calls.some(([kind, value]) => kind === 'screen' && value === 'profile'));
    assert.equal(calls.some(([kind]) => kind === 'show-bot'), origin === 'assistant', origin + '/' + action);
  }
  assert.match(source, /onOpenAgentSupport=\{\(\) => openHumanSupport\("profile"\)\}/);
});
test('the main Chat With Us menu no longer advertises appointment records', () => {
  const menu = find(node => ts.isVariableDeclaration(node) && node.name?.getText(ast) === 'assistantQuickActions');
  assert.doesNotMatch(menu.getText(ast), /My Appointment Records|id: "status"/);
  assert.ok(source.includes('"open-schedule", "status", "open-queue"'), 'Restored legacy action filtering is retained');
});

test('school-ID picking preserves the whole image, bounds native resizing and cleans only the generated temporary file', async () => {
  const picker = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'attachSchoolId');
  const calls = [], proof = 'QUJDRA==', contextValue = { uid: 'synthetic', active: true };
  const context = { photoBusyRef: { current: false }, formType: 'smape', submissionLockedRef: { current: false }, printContextRef: { current: contextValue }, patientUid: 'synthetic',
    setPhotoBusy: value => calls.push(['busy', value]),
    ImagePicker: { launchImageLibraryAsync: async options => { calls.push(['pick', options]); return { canceled: false, assets: [{ uri: 'file:///gallery-original.jpg', width: 2400, height: 1500 }] }; } },
    ImageManipulator: { manipulate: uri => { calls.push(['source', uri]); return { resize: size => calls.push(['resize', size]), renderAsync: async () => ({ saveAsync: async options => { calls.push(['save', options]); return { uri: 'file:///generated-id.jpg', base64: proof }; } }) }; } },
    SaveFormat: { JPEG: 'jpeg' }, FileSystem: { deleteAsync: async uri => calls.push(['delete', uri]) },
    setSmpeField: (key, value) => calls.push(['field', key, value]), setPersonalFieldErrors: update => { assert.equal(update({ schoolIdPhoto: 'missing', firstName: 'required' }).schoolIdPhoto, undefined); },
    Alert: { alert: (...args) => calls.push(['alert', ...args]) }, friendlyErrorMessage: error => error.message,
  };
  vm.runInNewContext(compile(picker.getText(ast) + ';this.pick = attachSchoolId;'), context);
  await context.pick();
  assert.equal(calls.find(([kind]) => kind === 'pick')[1].allowsEditing, false);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.find(([kind]) => kind === 'resize')[1])), { width: 1600, height: 1000 });
  assert.ok(calls.some(([kind, key, value]) => kind === 'field' && key === 'schoolIdPhoto' && value === 'data:image/jpeg;base64,' + proof));
  assert.deepEqual(calls.filter(([kind]) => kind === 'delete').map(row => row[1]), ['file:///generated-id.jpg']);
  assert.equal(context.photoBusyRef.current, false);
  calls.length = 0; context.formType = 'mape'; await context.pick(); assert.equal(calls.length, 0);
  context.formType = 'smape'; context.ImagePicker.launchImageLibraryAsync = async () => ({ canceled: true }); await context.pick();
  assert.equal(calls.some(([kind]) => kind === 'field'), false);
});
