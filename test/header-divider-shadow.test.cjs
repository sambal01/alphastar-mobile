const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { colors, headerDividerShadow } = require('./helpers/theme-layout.cjs');

function styleDefinitions(file, name) {
  const source = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function find(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) return node;
    return ts.forEachChild(node, find);
  }
  const definitions = find(ast).initializer.arguments[0].properties;
  return (names, width = 360) => vm.runInNewContext(`({${definitions
    .filter(node => names.includes(node.name?.getText(ast)))
    .map(node => node.getText(ast)).join(',')}})`, {
    colors, headerDividerShadow, typography: {}, SCREEN: { width }, tawkHeaderHeight: 54,
    clamp: (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value)),
  });
}
const appStyles = styleDefinitions('src/App.tsx', 'styles');
const securityStyles = styleDefinitions('src/components/SecuritySettings.tsx', 's');
const shadowKeys = Object.keys(headerDividerShadow);
const shadowOf = style => Object.fromEntries(shadowKeys.map(key => [key, style[key]]));
const headerNames = ['topBar', 'tawkHeader', 'homeHeader', 'patientSectionHeader',
  'bookAppointmentHeader', 'medicalHistoryHeader', 'recordLandingHeader',
  'smpeFormHeader', 'appointmentScheduleHeader', 'profileDetailsFixedHeader'];

test('shared header shadow is below the existing line only, without elevation or extra spacing', () => {
  assert.equal(headerDividerShadow.boxShadow.length, 1, 'Only one soft shadow, not stacked lines');
  const [shadow] = headerDividerShadow.boxShadow;
  assert.equal(shadow.offsetX, 0);
  assert.equal(shadow.offsetY, 4);
  assert.equal(shadow.blurRadius, 4);
  assert.equal(shadow.spreadDistance, -4);
  assert.equal(shadow.color, 'rgba(33, 76, 68, 0.16)');
  assert.ok(shadow.offsetY - shadow.spreadDistance >= shadow.blurRadius * 1.5,
    'Downward offset and negative spread keep the top blur inside the header');
  assert.equal(shadow.offsetY + shadow.spreadDistance, 0,
    'The shadow starts at the original bottom edge, not at a second separated line');
  for (const key of ['elevation', 'shadowColor', 'shadowOffset', 'shadowOpacity', 'shadowRadius']) {
    assert.equal(headerDividerShadow[key], undefined, 'No whole-header elevation halo');
  }
  assert.equal(headerDividerShadow.overflow, 'visible');
  assert.equal(headerDividerShadow.zIndex, 2);
  assert.ok(shadowKeys.every(key => !/padding|margin|height|width|border|position/i.test(key)),
    'The shared shadow must not change header geometry or move titles');
});

test('every existing app header divider uses exactly the same shadow and retains its line', () => {
  for (const width of [316, 320, 360, 390, 480, 768]) {
    const styles = appStyles(headerNames, width);
    for (const name of headerNames) {
      assert.deepEqual(shadowOf(styles[name]), { ...headerDividerShadow }, `${name} at ${width}`);
      assert.equal(styles[name].borderBottomWidth, 1, `${name} retains the existing divider`);
      assert.match(styles[name].borderBottomColor, /^#[\da-f]{6}$/i);
      assert.equal(styles[name].borderTopWidth, undefined, `${name} has no extra top line`);
      assert.equal(styles[name].borderWidth, undefined, `${name} has no extra frame`);
      assert.equal(styles[name].elevation, undefined, `${name} has no top elevation shadow`);
    }
    assert.equal(styles.homeHeader.backgroundColor, undefined, 'Home retains its previous inherited background');
    assert.equal(styles.patientSectionHeader.backgroundColor, '#ffffff');
    assert.equal(styles.bookAppointmentHeader.backgroundColor, colors.background);
  }
});

test('shadow keeps the established title spacing, header heights and scroll stacking', () => {
  for (const width of [316, 360, 768]) {
    const styles = appStyles([...headerNames, 'notificationHeader', 'privacyPolicyFixedHeader',
      'mintSectionHeader', 'recordSearchBox'], width);
    for (const name of ['bookAppointmentHeader', 'recordLandingHeader']) {
      assert.equal(styles[name].paddingLeft, 26);
      assert.equal(styles[name].paddingHorizontal, 18);
      assert.equal(styles[name].paddingTop, 24);
      assert.equal(styles[name].paddingBottom, 14);
      assert.equal(styles[name].minHeight, 70);
    }
    assert.equal(styles.profileDetailsFixedHeader.minHeight, 54);
    assert.equal(styles.medicalHistoryHeader.minHeight, 64);
    assert.equal(styles.privacyPolicyFixedHeader.height, 54);
    assert.equal(styles.notificationHeader.minHeight, 54);
    assert.equal(styles.notificationHeader.paddingTop, 2);
    assert.equal(styles.mintSectionHeader.backgroundColor, colors.background);
    assert.ok(styles.medicalHistoryHeader.zIndex > styles.recordSearchBox.zIndex,
      'Scrolling cards must not paint over the fixed header shadow');
  }
});

test('Security Settings uses the same shadow without changing its original page color or back control', () => {
  const styles = securityStyles(['header', 'page', 'back', 'divider']);
  assert.deepEqual(shadowOf(styles.header), { ...headerDividerShadow });
  assert.equal(styles.header.backgroundColor, undefined, 'Keep the previous inherited header background');
  assert.equal(styles.page.backgroundColor, '#c2ece3');
  assert.equal(styles.header.borderBottomWidth, 1);
  assert.equal(styles.header.borderBottomColor, '#abdace');
  assert.equal(styles.header.borderTopWidth, undefined);
  assert.equal(styles.header.borderWidth, undefined);
  assert.equal(styles.header.elevation, undefined);
  assert.equal(styles.header.minHeight, 64);
  assert.equal(styles.header.paddingHorizontal, 18);
  assert.equal(styles.header.paddingTop, 10);
  assert.equal(styles.header.paddingBottom, 10);
  assert.equal(styles.back.width, 38);
  assert.equal(styles.back.height, 38);
  assert.equal(styles.back.marginRight, 8);
  assert.ok(shadowKeys.every(key => styles.divider[key] === undefined), 'Menu row dividers stay flat');
});

test('record and card separators stay flat instead of adding shadows around form text', () => {
  const styles = appStyles(['recordReviewRow', 'recordSubmittedDivider']);
  for (const style of Object.values(styles)) {
    assert.ok(shadowKeys.every(key => style[key] === undefined));
  }
});
