const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadFirebaseConfig(dev, env, scriptURL = '', platform = 'android', browserHost = '') {
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/firebase.ts'), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(compiled, {
    module, exports: module.exports, __DEV__: dev, process: {env},
    location: {hostname: browserHost},
    require: name => name === 'react-native'
      ? {NativeModules: {SourceCode: {scriptURL}}, Platform: {OS: platform}}
      : require(name),
  });
  return module.exports;
}

test('local development prefers the current Metro address over a stale LAN API', () => {
  const firebase = loadFirebaseConfig(true, {
    EXPO_PUBLIC_ALPHASTAR_API_BASE_URL: 'http://192.168.254.103:4000/api',
  }, 'http://192.168.254.104:8081/index.bundle');
  assert.equal(firebase.alphastarApiBaseUrlCandidates[0], 'http://192.168.254.104:4000/api');
  assert.deepEqual(Array.from(firebase.alphastarApiBaseUrlCandidates), [
    'http://192.168.254.104:4000/api',
    'http://192.168.254.103:4000/api',
  ]);
});

test('Expo Go on LAN does not try emulator or phone loopback addresses', () => {
  const firebase = loadFirebaseConfig(true, {}, 'http://192.168.254.104:8081/index.bundle');
  assert.deepEqual(Array.from(firebase.alphastarApiBaseUrlCandidates), [
    'http://192.168.254.104:4000/api',
  ]);
});

test('Android emulator translates Metro loopback to its host bridge', () => {
  const firebase = loadFirebaseConfig(true, {}, 'http://127.0.0.1:8081/index.bundle');
  assert.deepEqual(Array.from(firebase.alphastarApiBaseUrlCandidates), [
    'http://10.0.2.2:4000/api',
  ]);
});

test('a Metro tunnel is not mistaken for an HTTP backend host', () => {
  const firebase = loadFirebaseConfig(true, {
    EXPO_PUBLIC_ALPHASTAR_API_BASE_URL: 'http://192.168.254.104:4000/api',
  }, 'https://example.exp.direct/index.bundle');
  assert.deepEqual(Array.from(firebase.alphastarApiBaseUrlCandidates), [
    'http://192.168.254.104:4000/api',
  ]);
});

test('web uses its browser address rather than Android emulator addresses', () => {
  const firebase = loadFirebaseConfig(true, {}, '', 'web', '192.168.254.104');
  assert.deepEqual(Array.from(firebase.alphastarApiBaseUrlCandidates), [
    'http://192.168.254.104:4000/api',
  ]);
});

test('a release accepts only an explicitly configured HTTPS backend', () => {
  const privateBuild = loadFirebaseConfig(false, {
    EXPO_PUBLIC_ALPHASTAR_API_BASE_URL: 'http://192.168.254.103:4000/api',
  });
  assert.equal(privateBuild.alphastarApiBaseUrlCandidates.length, 0);
  const privateHttpsBuild = loadFirebaseConfig(false, {
    EXPO_PUBLIC_ALPHASTAR_API_BASE_URL: 'https://192.168.254.103:4000/api',
  });
  assert.equal(privateHttpsBuild.alphastarApiBaseUrlCandidates.length, 0);
  const hostedBuild = loadFirebaseConfig(false, {
    EXPO_PUBLIC_ALPHASTAR_API_BASE_URL: 'https://clinic-api.example.com/api',
  });
  assert.equal(hostedBuild.alphastarApiBaseUrlCandidates[0], 'https://clinic-api.example.com/api');
});

test('hosted development API does not fall back to a different local backend', () => {
  const firebase = loadFirebaseConfig(true, {
    EXPO_PUBLIC_ALPHASTAR_API_BASE_URL: 'https://clinic-api.example.com/api',
  }, 'http://192.168.254.104:8081/index.bundle');
  assert.deepEqual(Array.from(firebase.alphastarApiBaseUrlCandidates), [
    'https://clinic-api.example.com/api',
  ]);
});

test('launcher pairs Expo LAN host and API host and preserves hosted configuration', () => {
  const { expoEnvironment } = require('../scripts/start-realtime.js');
  const local = expoEnvironment({}, 'http://192.168.254.103:4000/api', '192.168.254.104', '4001');
  assert.equal(local.EXPO_PUBLIC_ALPHASTAR_API_BASE_URL, 'http://192.168.254.104:4001/api');
  assert.equal(local.EXPO_PUBLIC_ALPHASTAR_API_PORT, '4001');
  assert.equal(local.REACT_NATIVE_PACKAGER_HOSTNAME, '192.168.254.104');
  const hosted = expoEnvironment({}, 'https://clinic-api.example.com/api', '192.168.254.104', '4000');
  assert.equal(hosted.EXPO_PUBLIC_ALPHASTAR_API_BASE_URL, 'https://clinic-api.example.com/api');
  assert.equal(hosted.REACT_NATIVE_PACKAGER_HOSTNAME, undefined);
});

test('public API tries the next backend after a connection timeout', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/api.ts'), 'utf8');
  const compiled = ts.transpileModule(source + '\nexport { publicApiRequest };', {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const requests = [];
  vm.runInNewContext(compiled, {
    module, exports: module.exports, Error, AbortController,
    require: name => name === './firebase' ? {
      firebaseConfig: {}, alphastarApiBaseUrl: 'http://stale/api',
      alphastarApiBaseUrlCandidates: ['http://stale/api', 'http://working/api'],
    } : {},
    setTimeout: fn => setTimeout(fn, 5), clearTimeout,
    fetch: async (url, options) => {
      requests.push(url);
      if (url.startsWith('http://stale/')) {
        return new Promise((resolve, reject) => {
          options.signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true });
        });
      }
      return { ok: true, json: async () => ({ ok: true }) };
    },
  });
  const result = await module.exports.publicApiRequest('/probe', {});
  assert.equal(result.ok, true);
  assert.deepEqual(requests, ['http://stale/api/probe', 'http://working/api/probe']);
});
