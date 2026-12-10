'use strict';
// Offline geometry check of the actual header JSX/styles. No patient data or API calls.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict'), ts = require('typescript');
const React = require('react'), RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const { chromium } = require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
const { colors, headerDividerShadow } = require('./helpers/theme-layout.cjs');
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}
function evaluate(code, context) {
  return vm.runInNewContext(ts.transpileModule(code, { compilerOptions: {
    jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText, context);
}
const typographyExports = {};
evaluate(fs.readFileSync('src/theme/typography.ts', 'utf8'), { exports: typographyExports });
const header = find(node => ts.isJsxElement(node) && node.openingElement.attributes.getText(ast).includes('styles.bookAppointmentHeader'));
const declaration = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
const keys = new Set(['notificationHeader', 'notificationBackButton', 'notificationBackButtonPressed', 'notificationTitle',
  'mintSectionHeader', 'medicalHistoryHeader', 'medicalHistoryHeaderBack', 'medicalHistoryHeaderCopy', 'medicalHistoryHeaderTitle']);
const rules = declaration.initializer.arguments[0].properties.filter(node => keys.has(node.name?.getText(ast)));
const font = fs.readFileSync('node_modules/@expo-google-fonts/poppins/500Medium/Poppins_500Medium.ttf').toString('base64');
const output = path.resolve('.expo/medical-history-header'); fs.mkdirSync(output, { recursive: true });
let browser;
(async () => {
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.route('**/*', route => /^(file|data):/.test(route.request().url()) ? route.continue() : route.abort());
  let checks = 0;
  for (const width of [316, 320, 360, 390, 480, 768]) for (const scale of [1, 1.3, 2]) for (const detail of [false, true]) {
    const styles = evaluate('({' + rules.map(node => node.getText(ast)).join(',') + '})', {
      typography: typographyExports.typography, colors, headerDividerShadow, SCREEN: { width },
      clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    });
    for (const style of Object.values(styles)) {
      if (style.fontSize) style.fontSize *= scale;
      if (style.lineHeight) style.lineHeight *= scale;
    }
    const context = {
      React, View: RN.View, Text: RN.Text, Pressable: RN.Pressable, styles,
      AppIcon: props => React.createElement('svg', { width: props.size, height: props.size, viewBox: '0 0 24 24', 'aria-hidden': true },
        React.createElement('path', { d: 'm15 18-6-6 6-6', fill: 'none', stroke: props.color, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' })),
      screen: 'records', recordsFormOpen: false, medicalHistoryReturnScreen: 'profile', medicalHistoryDetailOpen: detail,
      recordsResumeStep: 1, assistantMedicalRecordReturnRef: { current: null }, session: { uid: 'synthetic' },
      returnFromMedicalHistory() {},
    };
    const Component = () => evaluate('(' + header.getText(ast) + ')', context);
    RN.AppRegistry.registerComponent('HistoryHeader', () => Component);
    const rendered = RN.AppRegistry.getApplication('HistoryHeader');
    await page.setViewportSize({ width, height: 844 });
    await page.setContent('<!doctype html>' + renderToStaticMarkup(rendered.getStyleElement()) +
      '<style>@font-face{font-family:Poppins_500Medium;src:url(data:font/ttf;base64,' + font +
      ')}html,body{margin:0;background:#c9f7e9}</style>' + renderToStaticMarkup(rendered.element));
    await page.evaluate(() => document.fonts.ready);
    const geometry = await page.evaluate(() => {
      const back = document.querySelector('[role="button"]'), title = document.querySelector('[role="heading"]');
      const arrow = back.querySelector('svg'), b = back.getBoundingClientRect(), t = title.getBoundingClientRect(), a = arrow.getBoundingClientRect();
      const h = back.parentElement.getBoundingClientRect();
      return { backWidth: b.width, backHeight: b.height, titleHeight: t.height,
        centerDifference: Math.abs((t.top + t.bottom) / 2 - (a.top + a.bottom) / 2),
        noOverlap: b.right <= t.left, fits: t.right <= innerWidth && b.left >= 0 && t.top >= h.top && t.bottom <= h.bottom,
        noPageOverflow: document.documentElement.scrollWidth <= innerWidth,
        title: title.textContent, buttonLabel: back.getAttribute('aria-label') };
    });
    assert.equal(geometry.backWidth, 44); assert.equal(geometry.backHeight, 44);
    assert.ok(geometry.titleHeight >= 28 * scale - 1, 'Natural title height is not collapsed');
    assert.ok(geometry.centerDifference < 1, 'Arrow/title vertical centers match: ' + JSON.stringify({ width, scale, detail, ...geometry }));
    assert.equal(geometry.noOverlap && geometry.fits && geometry.noPageOverflow, true);
    assert.equal(geometry.title, detail ? 'Your Medical Form' : 'Medical Form History');
    assert.equal(geometry.buttonLabel, detail ? 'Back to Medical History' : 'Back to Profile');
    if (scale === 1 && [320, 390].includes(width)) await page.screenshot({ path: path.join(output, (detail ? 'detail' : 'history') + '-' + width + '.png') });
    checks++;
  }
  console.log('PASS: ' + checks + ' actual history/detail header alignment layouts, 316–768px and 100–200% text. Native auto-fit remains covered by component tests; browser does not simulate native auto-fit. ' + output);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); });
