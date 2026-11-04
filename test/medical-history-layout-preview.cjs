'use strict';
// Offline rendering of the actual Medical History card JSX with synthetic records.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript'), assert = require('node:assert/strict');
const React = require('react'), { renderToStaticMarkup } = require('react-dom/server'), RN = require('react-native-web');
const {examinationForms,examinationType,examinationReference}=require('./helpers/examinations.cjs');
const { chromium } = require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
const root = path.resolve(__dirname, '..'), output = path.join(root, '.expo/medical-history-layout');
const source = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) { if (predicate(node)) return node; return ts.forEachChild(node, child => find(predicate, child)); }
function evaluate(code, context) { return vm.runInNewContext(ts.transpileModule(code, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, context); }
const typographyModule = {}; evaluate(fs.readFileSync(path.join(root, 'src/theme/typography.ts'), 'utf8'), { exports: typographyModule });
const stylesNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
const properties = stylesNode.initializer.arguments[0].properties.filter(node => /^(recordList|recordStartContent|recordSubmitted|recordStatusCard|recordStatusRemarks|recordDetailStatus|recordStatusBadge|recordStatusText|medicalHistoryRecordsButton)/.test(node.name?.getText(ast)));
const styles = evaluate(`({${properties.map(node => node.getText(ast)).join(',')}})`, { typography: typographyModule.typography });
const cardNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'renderHistoryCard');
const renderCard = evaluate(`const ${cardNode.getText(ast)}; renderHistoryCard`, {
  examinationForms,examinationType,examinationReference,
  React, View: RN.View, Text: RN.Text, Pressable: RN.Pressable, ActivityIndicator: RN.ActivityIndicator, styles, printingRecordId: null,
  viewSubmittedRecord() {}, printSubmittedRecord() {},
  formatDate: value => new Date(value).toLocaleString('en-PH', { timeZone: 'Asia/Manila', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
});
const fonts = [['inter', '400Regular', 'Inter_400Regular'], ['inter', '600SemiBold', 'Inter_600SemiBold'], ['poppins', '600SemiBold', 'Poppins_600SemiBold']].map(([family, folder, name]) =>
  `@font-face{font-family:${name};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(root, 'node_modules/@expo-google-fonts', family, folder, name + '.ttf')).toString('base64')})}`).join('');
const rows = [
  { id: 'pending', examinationType: 'smape', medicalRecordId: 'SMAPE-SYNTHETIC-PENDING-VERY-LONG-REFERENCE-2026', status: 'Pending Review', submittedAt: '2026-10-29T04:07:00Z' },
  { id: 'approved', examinationType: 'mape', medicalRecordId: 'MAPE-SYNTHETIC-COMPLETED', status: 'Approved', submittedAt: '2026-10-28T03:20:00Z', staffRemarks: 'Synthetic staff review note.' },
];
const landingNode = find(node => ts.isCallExpression(node) && node.expression.getText(ast) === 'availableForms.map');
const renderLandingCard = evaluate(`(${landingNode.arguments[0].getText(ast)})`, {
  examinationForms, examinationType, React, View: RN.View, Text: RN.Text, Pressable: RN.Pressable, Image: RN.Image, styles,
  records: rows.map(record => ({ ...record, patientSubmitted: true })), isPatientSubmittedSmpeRecord: record => record.patientSubmitted === true,
  formType: 'smape', onChooseForm() {}, initialRecordOpened: { current: false }, openForm() {},
  profileLogoImage: { uri: 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'assets/alphastarlogo.png')).toString('base64') },
});
fs.mkdirSync(output, { recursive: true });
let browser;
(async () => {
  const component = () => React.createElement(RN.View, { style: { backgroundColor: '#c9f7e9', padding: 18, minHeight: '100vh' } },
    React.createElement(RN.Text, { style: { fontFamily: 'Inter_600SemiBold', fontSize: 22, color: '#214c44', marginBottom: 20 } }, 'Medical History'),
    ...rows.map(renderCard));
  RN.AppRegistry.registerComponent('MedicalHistoryPreview', () => component);
  const app = RN.AppRegistry.getApplication('MedicalHistoryPreview');
  const pagePath = path.join(output, 'history.html');
  fs.writeFileSync(pagePath, '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + renderToStaticMarkup(app.getStyleElement()) + '<style>' + fonts + 'html,body{margin:0}</style>' + renderToStaticMarkup(app.element));
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.route('**/*', route => /^(file|data):/.test(route.request().url()) ? route.continue() : route.abort());
  for (const width of [316, 320, 390, 480, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('file:///' + pagePath.replace(/\\/g, '/')); await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'No horizontal overflow at ' + width);
    assert.equal(await page.getByRole('button').count(), 3, 'Only two View buttons and approved Print are clickable');
    assert.equal(await page.getByText('Pending Review', { exact: true }).count(), 1);
    assert.equal(await page.getByText('Completed', { exact: true }).count(), 1);
    for (const label of ['View record', 'Print / PDF']) {
      for (const item of await page.getByText(label, { exact: true }).all()) {
        const box = await item.boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= width + .5, label + ' fits ' + width);
      }
    }
    await page.screenshot({ path: path.join(output, 'history-' + width + '.png'), fullPage: true });
  }
  RN.AppRegistry.registerComponent('MedicalRecordsPreview', () => () => React.createElement(RN.View,
    { style: { ...styles.recordStartContent, minHeight: '100vh' } },
    React.createElement(RN.Text, { style: { fontFamily: 'Inter_600SemiBold', fontSize: 22, color: '#214c44', marginBottom: 20 } }, 'Medical Records'),
    ...['smape', 'mape'].map(renderLandingCard)));
  const landing = RN.AppRegistry.getApplication('MedicalRecordsPreview');
  const landingPath = path.join(output, 'records.html');
  fs.writeFileSync(landingPath, '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + renderToStaticMarkup(landing.getStyleElement()) + '<style>' + fonts + 'html,body{margin:0}</style>' + renderToStaticMarkup(landing.element));
  for (const width of [316, 320, 390, 480, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('file:///' + landingPath.replace(/\\/g, '/')); await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Medical Records has no horizontal overflow at ' + width);
    assert.equal(await page.getByText('Complete', { exact: true }).count(), 2);
    for (const kind of ['SMAPE', 'MAPE']) {
      const button = page.getByRole('button', { name: 'View or edit ' + kind + ' form', exact: true });
      const box = await button.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width + .5 && box.height >= 40, kind + ' action fits ' + width);
    }
    const buttons = await page.getByRole('button').all();
    const first = await buttons[0].boundingBox(), second = await buttons[1].boundingBox();
    assert.equal(first.width, second.width); assert.equal(first.x, second.x, 'Actions align vertically');
    await page.screenshot({ path: path.join(output, 'records-' + width + '.png'), fullPage: true });
  }
  console.log('PASS: 10 responsive actual-card layouts; completed-form View/edit actions, history review statuses, wrapped references and no horizontal overflow. ' + output);
})().finally(async () => { if (browser) await browser.close(); }).catch(error => { console.error(error); process.exitCode = 1; });
