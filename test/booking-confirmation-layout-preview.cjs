'use strict';
// Actual booking notice/confirmation JSX and styles, offline synthetic preview only.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript'), assert = require('node:assert/strict');
const React = require('react'), RN = require('react-native-web'), { renderToStaticMarkup } = require('react-dom/server');
const { chromium } = require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
const source = fs.readFileSync('src/App.tsx', 'utf8'), ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) { if (predicate(node)) return node; return ts.forEachChild(node, child => find(predicate, child)); }
const compile = value => ts.transpileModule(value, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText;
function load(file) { const module = { exports: {} }; vm.runInNewContext(compile(fs.readFileSync(file, 'utf8')), { module, exports: module.exports }); return module.exports; }
const { typography } = load('src/theme/typography.ts'), { popup } = load('src/theme/popup.ts');
const styleNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles').initializer.arguments[0];
const names = new Set(['bookingPanel', 'bookingActiveContent', 'bookingActiveText', 'bookingActiveLink', 'bookingActiveLinkText', 'bookingActiveFooter', 'bookingNextButton', 'bookingInactiveNext', 'bookingInactiveNextText', 'resetSuccessBackdrop', 'resetSuccessCard', 'resetSuccessTitle', 'logoutConfirmActions', 'logoutConfirmNoButton', 'logoutConfirmYesButton', 'logoutConfirmNoText', 'logoutConfirmYesText']);
const stylesCode = '({' + styleNode.properties.filter(node => names.has(node.name?.getText(ast))).map(node => node.getText(ast)).join(',') + '})';
const notice = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Pressable' && node.openingElement.attributes.getText(ast).includes('accessibilityLabel="Go to your active appointment schedule"'));
const modal = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Modal' && node.openingElement.attributes.getText(ast).includes('appointmentSuccessVisible'));
const output = path.resolve('.expo/booking-confirmation-layout');
const fonts = [['inter', '400Regular', 'Inter_400Regular'], ['inter', '600SemiBold', 'Inter_600SemiBold'], ['poppins', '600SemiBold', 'Poppins_600SemiBold']].map(([family, weight, name]) =>
  `@font-face{font-family:${name};src:url(data:font/ttf;base64,${fs.readFileSync(path.join('node_modules/@expo-google-fonts', family, weight, name + '.ttf')).toString('base64')})}`).join('');
let browser;
(async () => {
  fs.mkdirSync(output, { recursive: true });
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage(); await page.route('**/*', route => /^(file:|data:)/.test(route.request().url()) ? route.continue() : route.abort());
  for (const width of [280, 320, 390, 480, 768]) for (const shown of [false, true]) {
    const styles = vm.runInNewContext(compile(stylesCode), { typography, popup, Math, sx: value => Math.round(value * width / 908) });
    const context = { React, ...RN, styles, screen: 'appointments', appointmentSuccessVisible: shown, onViewSchedule() {}, openScreen() {}, setAppointmentSuccessVisible() {},
      Modal: ({ visible, children }) => visible ? React.createElement(RN.View, { role: 'dialog', style: { position: 'fixed', inset: 0, display: 'flex' } }, children) : null };
    const Notice = () => vm.runInNewContext(compile('(' + notice.getText(ast) + ')'), context);
    const Confirmation = () => vm.runInNewContext(compile('(' + modal.getText(ast) + ')'), context);
    const Preview = () => React.createElement(RN.View, { style: { height: 844, backgroundColor: '#c9f7e9', paddingTop: 24, paddingBottom: 20 } },
      React.createElement(RN.Text, { style: { fontFamily: 'Inter_600SemiBold', fontSize: 24, color: '#031311', margin: 20 } }, 'Book Appointment'),
      React.createElement(RN.View, { style: [styles.bookingPanel, { flex: 1 }] },
        React.createElement(RN.Text, { style: { fontFamily: 'Inter_600SemiBold', fontSize: 20, color: '#173f3c' } }, 'Alphastar Home Service'),
        React.createElement(RN.View, { style: styles.bookingActiveContent }, React.createElement(Notice)),
        React.createElement(RN.View, { style: styles.bookingActiveFooter }, React.createElement(RN.Pressable, { disabled: true, accessibilityRole: 'button', accessibilityLabel: 'Next', style: [styles.bookingNextButton, styles.bookingInactiveNext] }, React.createElement(RN.Text, { style: styles.bookingInactiveNextText }, 'Next')))),
      React.createElement(Confirmation));
    const key = `Booking${width}${shown}`; RN.AppRegistry.registerComponent(key, () => Preview);
    const app = RN.AppRegistry.getApplication(key), file = path.join(output, key + '.html');
    fs.writeFileSync(file, '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + renderToStaticMarkup(app.getStyleElement()) + '<style>' + fonts + 'html,body{margin:0}</style>' + renderToStaticMarkup(app.element));
    await page.setViewportSize({ width, height: 844 }); await page.goto('file:///' + file.replace(/\\/g, '/')); await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `No sideways overflow ${width}`);
    const link = page.getByRole('link', { name: 'Go to your active appointment schedule' });
    assert.equal((await link.textContent()).replace(/\s+/g, ' ').trim(), 'You already have an active home-service appointment. Go to your active appointment schedule.');
    const linkBox = await link.boundingBox(); assert.ok(linkBox.height >= 44 && linkBox.x >= 0 && linkBox.x + linkBox.width <= width);
    assert.equal(await page.getByRole('button', { name: 'Next' }).isDisabled(), true);
    if (shown) {
      const dialog = page.getByRole('dialog'); assert.equal(await dialog.isVisible(), true);
      for (const name of ['Done', 'Notifications']) { const box = await page.getByRole('button', { name, exact: true }).boundingBox(); assert.ok(box.height >= 44 && box.x >= 0 && box.x + box.width <= width); }
      assert.ok((await dialog.textContent()).includes('Appointment request sent'));
    } else assert.equal(await page.getByRole('dialog').count(), 0);
    await page.screenshot({ path: path.join(output, `${width}-${shown ? 'confirmation' : 'notice'}.png`) });
  }
  console.log('PASS: Actual booking notice and confirmation fragments fit five widths; inline message/link, 44px targets, disabled Next and Book Appointment backdrop verified offline.');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); });
