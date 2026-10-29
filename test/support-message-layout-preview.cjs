'use strict';
// Offline rendering of the real native form using React Native Web and synthetic values.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript'), assert = require('node:assert/strict');
const React = require('react'), RN = require('react-native-web'), { renderToStaticMarkup } = require('react-dom/server');
const { chromium } = require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
const root = path.resolve(__dirname, '..'), output = path.join(root, '.expo/support-message-layout');
function load(name, imports = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'src', name), 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true,
  } }).outputText, { module, exports: module.exports, require: key => key === 'react' ? React : imports[key] }); return module.exports;
}
const typography = load('theme/typography.ts');
const assistant = load('lib/clinicAssistant.ts'), support = load('lib/supportMessage.ts', { './clinicAssistant': assistant });
const Form = load('components/SupportMessageForm.tsx', { 'react-native': RN, '../theme/typography': typography,
  '../lib/supportMessage': support, './AppIcon': { __esModule: true, default: ({ name }) => React.createElement(RN.Text, { style: { color: '#305c53' } }, name === 'check' ? '✓' : '⌄') } }).default;
const fonts = ['400Regular', '600SemiBold'].map(weight => {
  const name = 'Inter_' + weight, bytes = fs.readFileSync(path.join(root, 'node_modules/@expo-google-fonts/inter', weight, name + '.ttf'));
  return `@font-face{font-family:${name};src:url(data:font/ttf;base64,${bytes.toString('base64')})}`;
}).join('');
let browser;
(async () => {
  fs.mkdirSync(output, { recursive: true });
  for (const language of ['english', 'tagalog']) {
    const Component = () => React.createElement(RN.View, { style: { backgroundColor: '#ffffff', padding: 10 } },
      React.createElement(RN.View, { style: { backgroundColor: '#0d847b', padding: 16 } }, React.createElement(RN.Text, { style: { color: '#ffffff', fontSize: 15, fontFamily: 'Inter_600SemiBold' } }, 'CHAT WITH US')),
      React.createElement(Form, { language, draft: support.blankSupportMessage(), onChange() {}, onPrepare() {}, onCancel() {} }));
    RN.AppRegistry.registerComponent('Support' + language, () => Component);
    const app = RN.AppRegistry.getApplication('Support' + language), html = renderToStaticMarkup(app.element);
    fs.writeFileSync(path.join(output, language + '.html'), '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + renderToStaticMarkup(app.getStyleElement()) + '<style>' + fonts + 'html,body{margin:0;background:#d1f1e8}</style>' + html);
  }
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage(); await page.route('**/*', route => /^(file:|data:)/.test(route.request().url()) ? route.continue() : route.abort());
  for (const width of [280, 320, 390, 480, 768]) for (const language of ['english', 'tagalog']) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('file:///' + path.join(output, language + '.html').replace(/\\/g, '/'));
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width} ${language} page fits`);
    const controls = await page.locator('textarea, [role="combobox"], [role="checkbox"], [role="button"]').evaluateAll(nodes => nodes.map(node => {
      const box = node.getBoundingClientRect(); return { left: box.left, right: box.right, height: box.height, role: node.getAttribute('role') };
    }));
    assert.ok(controls.length >= 5);
    for (const box of controls) { assert.ok(box.left >= 0 && box.right <= width, `${width} ${language} control fits`); assert.ok(box.height >= 44, 'Touch target fits'); }
    await page.screenshot({ path: path.join(output, `${width}-${language}.png`), fullPage: true });
  }
  console.log('PASS: Actual support form fits five widths in English/Tagalog, with readable fields, 44px controls and no horizontal scrolling. Offline synthetic previews only.');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); });
