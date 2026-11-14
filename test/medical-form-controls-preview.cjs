'use strict';
// Offline visual QA of the real form controls. Synthetic data only; no backend requests.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const React = require('react'), RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const { controls, styles } = require('./helpers/medical-form-controls.cjs');
const { examinationPersonalFields } = require('./helpers/examinations.cjs');
const { chromium } = require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
const output = path.resolve('.expo/medical-form-controls');
const native = forceOpen => ({ ...RN, Animated: { Text: RN.Text, View: RN.View,
  Value: class { constructor(value) { this.value = forceOpen ? 1 : value; } interpolate({ outputRange }) { return outputRange[this.value ? 1 : 0]; } },
  timing: () => ({ start() {}, stop() {} }),
} });
const { FloatingPatientInput } = controls(native(false));
const openReact = { ...React, useState: value => React.useState(value === false ? true : value) };
const { ExaminationKindSelector } = controls(native(true), openReact);
const fonts = [['inter', '400Regular', 'Inter_400Regular'], ['inter', '600SemiBold', 'Inter_600SemiBold']].map(([family, folder, name]) =>
  `@font-face{font-family:${name};src:url(data:font/ttf;base64,${fs.readFileSync(path.join('node_modules/@expo-google-fonts', family, folder, name + '.ttf')).toString('base64')})}`).join('');
fs.mkdirSync(output, { recursive: true });
let browser;
(async () => {
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.route('**/*', route => /^(file|data):/.test(route.request().url()) ? route.continue() : route.abort());
  for (const kind of ['smape', 'mape']) {
    const fields = examinationPersonalFields(kind);
    const values = { firstName: 'Synthetic', lastName: 'Patient', emailAddress: 'synthetic@example.test', contactNumber: '09123456789',
      guardianContactNumber: '09123456789', emergencyContactNumber: '09123456789', presentAddress: 'Synthetic address for layout testing only' };
    RN.AppRegistry.registerComponent('MedicalFormControls', () => () => React.createElement(RN.View,
      { style: { backgroundColor: '#c9f7e9', padding: 16, gap: 14, minHeight: '100vh' } },
      React.createElement(RN.Text, { accessibilityRole: 'header', style: { color: '#175e55', fontSize: 22, fontWeight: '600' } }, 'Medical Form'),
      React.createElement(ExaminationKindSelector, { value: kind, onChange() {} }),
      ...fields.map(([key, label]) => React.createElement(FloatingPatientInput, { key, accessibilityLabel: label, label,
        value: values[key] || '', containerStyle: styles.recordPersonalGridItem, onChangeText() {} })),
      React.createElement(RN.Pressable, { accessibilityRole: 'button', style: styles.recordLandingNext }, React.createElement(RN.Text, { style: styles.recordLandingNextText }, 'Next'))));
    const app = RN.AppRegistry.getApplication('MedicalFormControls');
    const htmlPath = path.join(output, kind + '.html');
    fs.writeFileSync(htmlPath, '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
      + renderToStaticMarkup(app.getStyleElement()) + '<style>' + fonts + 'html,body{margin:0}</style>' + renderToStaticMarkup(app.element));
    for (const width of [320, 360, 390, 480, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('file:///' + htmlPath.replace(/\\/g, '/')); await page.evaluate(() => document.fonts.ready);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow at ' + kind + ' ' + width);
      const geometry = await page.locator('input').evaluateAll(inputs => inputs.map(input => {
        const box = input.getBoundingClientRect(), label = input.previousElementSibling.getBoundingClientRect(), css = getComputedStyle(input);
        return { name: input.getAttribute('aria-label'), label: { x: label.x, y: label.y, bottom: label.bottom, right: label.right },
          box: { x: box.x, y: box.y, height: box.height, bottom: box.bottom, right: box.right }, padding: parseFloat(css.paddingTop) };
      }));
      assert.equal(geometry.length, fields.length);
      for (const field of geometry) {
        assert.ok(field.box.height >= 76, field.name + ' has enough input height');
        assert.ok(field.label.x >= field.box.x + 10 && field.label.right <= field.box.right - 10, field.name + ' label fits horizontally');
        assert.ok(field.label.y >= field.box.y + 5 && field.label.bottom < field.box.bottom - 10, field.name + ' label stays inside the white input');
        assert.ok(field.padding >= 32, field.name + ' text clears the raised label');
      }
      const box = await page.getByTestId('examination-kind-box').boundingBox(), trigger = await page.getByTestId('examination-kind-trigger').boundingBox(), menu = await page.getByTestId('examination-kind-menu').boundingBox();
      assert.ok(Math.abs(trigger.y + trigger.height - menu.y) < 1, 'Dropdown is attached to its trigger');
      assert.ok(menu.x >= box.x && menu.x + menu.width <= box.x + box.width && menu.y + menu.height <= box.y + box.height, 'Options remain inside one box');
      assert.equal(await page.getByRole('button', { name: 'Student', exact: true }).count(), 1);
      assert.equal(await page.getByRole('button', { name: 'Non-student', exact: true }).count(), 1);
      await page.screenshot({ path: path.join(output, kind + '-' + width + '.png'), fullPage: true });
    }
  }
  console.log('PASS: 10 responsive SMAPE/MAPE control layouts; labels contained, attached menu, white inputs, no horizontal overflow. ' + output);
})().finally(async () => { if (browser) await browser.close(); }).catch(error => { console.error(error); process.exitCode = 1; });
