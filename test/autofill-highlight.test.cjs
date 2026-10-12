const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { applyAutofillHighlight } = require('../plugins/with-android-autofill-highlight');

test('only the Android autofilled overlay becomes transparent, preserving the app and splash themes', () => {
  const styles = { resources: { style: [
    { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [
      { $: { name: 'android:editTextBackground' }, _: '@drawable/rn_edit_text_material' },
      { $: { name: 'android:autofilledHighlight' }, _: '@drawable/yellow' },
      { $: { name: 'colorPrimary' }, _: '@color/colorPrimary' },
    ] },
    { $: { name: 'Theme.App.SplashScreen', parent: 'AppTheme' }, item: [
      { $: { name: 'android:windowBackground' }, _: '@drawable/splashscreen_logo' },
    ] },
  ] } };
  const splashBefore = structuredClone(styles.resources.style[1]);
  assert.equal(applyAutofillHighlight(styles), styles);
  const theme = styles.resources.style[0];
  assert.equal(theme.$.parent, 'Theme.AppCompat.DayNight.NoActionBar');
  assert.deepEqual(theme.item, [
    { $: { name: 'android:editTextBackground' }, _: '@drawable/rn_edit_text_material' },
    { $: { name: 'colorPrimary' }, _: '@color/colorPrimary' },
    { $: { name: 'android:autofilledHighlight' }, _: '@android:color/transparent' },
  ]);
  assert.deepEqual(styles.resources.style[1], splashBefore);
  const first = structuredClone(styles);
  applyAutofillHighlight(styles);
  assert.deepEqual(styles, first, 'Regeneration must not duplicate the highlight override');
});

test('autofill theme override can be added to a new theme and fails clearly if AppTheme is missing', () => {
  const styles = { resources: { style: [{ $: { name: 'AppTheme' } }] } };
  applyAutofillHighlight(styles);
  assert.equal(styles.resources.style[0].item[0]._, '@android:color/transparent');
  assert.throws(() => applyAutofillHighlight({ resources: {} }), /AppTheme is missing/);
});

test('the plugin is registered for future Expo prebuilds without disabling saved-password autofill', () => {
  const config = require('../app.config');
  assert.ok(config.plugins.includes('./plugins/with-android-autofill-highlight'));
  assert.ok(config.plugins.includes('./plugins/with-android-password-mask'));
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /autoComplete="username"/);
  assert.match(app, /autoComplete="current-password"/);
  assert.match(app, /importantForAutofill="yes"/);
  const plugin = fs.readFileSync('plugins/with-android-autofill-highlight.js', 'utf8');
  assert.doesNotMatch(plugin, /importantForAutofill|setAutofillHints|backgroundColor|PasswordTransformation/);
});
