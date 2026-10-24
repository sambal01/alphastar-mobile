const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { getConfig } = require('@expo/config');

const root = path.resolve(__dirname, '..');
const { expo: configured } = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const nativeGradle = path.join(root, 'android/app/build.gradle');

test('resolved Expo release version and Android build number match app.json', () => {
  const { exp } = getConfig(root, { skipPlugins: true });
  assert.match(configured.version, /^\d+\.\d+\.\d+$/);
  assert.ok(Number.isSafeInteger(configured.android.versionCode) && configured.android.versionCode > 0);
  assert.equal(exp.version, configured.version);
  assert.equal(exp.android.versionCode, configured.android.versionCode);
  assert.equal(exp.android.package, 'com.alphastar.mobile');
});

test('existing native Android project uses the same release version and build number', { skip: !fs.existsSync(nativeGradle) }, () => {
  const source = fs.readFileSync(nativeGradle, 'utf8');
  assert.equal(Number(source.match(/^\s*versionCode\s+(\d+)\s*$/m)?.[1]), configured.android.versionCode);
  assert.equal(source.match(/^\s*versionName\s+"([^"]+)"\s*$/m)?.[1], configured.version);
});
