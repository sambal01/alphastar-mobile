const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const alphastarWebClientId = '269434063894-16erocn3nhbt06st8bhud2a7236fka9e.apps.googleusercontent.com';
const source = fs.readFileSync(path.join(__dirname, '../src/lib/firebase.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function loadGoogleConfig(env = {}) {
  const module = { exports: {} };
  vm.runInNewContext(compiled, {
    module,
    exports: module.exports,
    __DEV__: true,
    process: { env },
    require: name => name === 'react-native'
      ? { NativeModules: {}, Platform: { OS: 'android' } }
      : require(name),
  }, { filename: 'firebase.ts' });
  return module.exports.googleSignInConfig;
}

test('Alphastar uses its verified Web client ID without local Google variables', () => {
  const config = loadGoogleConfig();
  assert.equal(config.webClientId, alphastarWebClientId);
  assert.equal(config.iosClientId, '');
});

test('an explicit Web client ID is trimmed and takes precedence over the legacy ID', () => {
  const config = loadGoogleConfig({
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: '  explicit.apps.googleusercontent.com  ',
    EXPO_PUBLIC_GOOGLE_CLIENT_ID: 'legacy.apps.googleusercontent.com',
  });
  assert.equal(config.webClientId, 'explicit.apps.googleusercontent.com');
});

test('the legacy client ID still works when the Web client ID is absent or whitespace', () => {
  for (const webClientId of [undefined, '', ' \t ']) {
    const config = loadGoogleConfig({
      EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: webClientId,
      EXPO_PUBLIC_GOOGLE_CLIENT_ID: '  legacy.apps.googleusercontent.com  ',
    });
    assert.equal(config.webClientId, 'legacy.apps.googleusercontent.com');
  }
});

test('blank Google variables still allow the verified Alphastar default', () => {
  const config = loadGoogleConfig({
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: '   ',
    EXPO_PUBLIC_GOOGLE_CLIENT_ID: '\t',
  });
  assert.equal(config.webClientId, alphastarWebClientId);
});

test('another Firebase project never silently inherits the Alphastar client ID', () => {
  const config = loadGoogleConfig({
    EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'another-clinic',
  });
  assert.equal(config.webClientId, '');
});

test('another Firebase project can supply its own Web client ID', () => {
  const config = loadGoogleConfig({
    EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'another-clinic',
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: '  another.apps.googleusercontent.com  ',
  });
  assert.equal(config.webClientId, 'another.apps.googleusercontent.com');
});

test('the iOS client ID is trimmed independently from the Web client ID', () => {
  const config = loadGoogleConfig({
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: '  ios.apps.googleusercontent.com  ',
  });
  assert.equal(config.iosClientId, 'ios.apps.googleusercontent.com');
  assert.equal(config.webClientId, alphastarWebClientId);
  assert.equal(loadGoogleConfig({ EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: '  ' }).iosClientId, '');
});
