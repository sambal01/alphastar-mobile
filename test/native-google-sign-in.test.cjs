const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/lib/nativeGoogleSignIn.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function validGoogleModule() {
  const unexpectedCall = () => assert.fail('loading the library must not start authentication');
  return {
    GoogleSignin: {
      configure: unexpectedCall,
      hasPlayServices: unexpectedCall,
      signOut: unexpectedCall,
      signIn: unexpectedCall,
      getTokens: unexpectedCall,
    },
    isErrorWithCode: unexpectedCall,
    statusCodes: {},
  };
}

function runtime(options = {}) {
  const module = { exports: {} };
  const googleModule = Object.hasOwn(options, 'googleModule') ? options.googleModule : validGoogleModule();
  const nativeModule = Object.hasOwn(options, 'nativeModule') ? options.nativeModule : {};
  let googleImports = 0;
  vm.runInNewContext(compiled, {
    module,
    exports: module.exports,
    require: name => {
      if (name === './firebase') return { googleSignInConfig: { webClientId: 'test-client' } };
      if (name === 'react-native') {
        return {
          Platform: { OS: options.platform || 'android' },
          TurboModuleRegistry: {
            get: name => {
              assert.equal(name, 'RNGoogleSignin');
              return nativeModule;
            },
          },
        };
      }
      if (name === '@react-native-google-signin/google-signin') {
        googleImports += 1;
        return googleModule;
      }
      throw new Error(`Unexpected import: ${name}`);
    },
  }, { filename: 'nativeGoogleSignIn.ts' });
  return {
    getNativeGoogleSignIn: module.exports.getNativeGoogleSignIn,
    googleModule,
    get googleImports() { return googleImports; },
  };
}

test('loading the helper does not import the native Google package', () => {
  const r = runtime();
  assert.equal(typeof r.getNativeGoogleSignIn, 'function');
  assert.equal(r.googleImports, 0);
});

test('web never imports the native Google package even if a native module is reported', () => {
  const r = runtime({ platform: 'web' });
  assert.equal(r.getNativeGoogleSignIn(), null);
  assert.equal(r.getNativeGoogleSignIn(), null);
  assert.equal(r.googleImports, 0);
});

for (const platform of ['android', 'ios']) {
  test(`${platform} without RNGoogleSignin remains safe across repeated taps`, () => {
    const r = runtime({ platform, nativeModule: null });
    for (let tap = 0; tap < 3; tap += 1) {
      assert.equal(r.getNativeGoogleSignIn(), null);
    }
    assert.equal(r.googleImports, 0);
  });
}

test('a valid native build loads and returns the Google library only on request', () => {
  for (const platform of ['android', 'ios']) {
    const r = runtime({ platform });
    assert.equal(r.googleImports, 0);
    assert.equal(r.getNativeGoogleSignIn(), r.googleModule);
    assert.equal(r.googleImports, 1);
  }
});

test('an undefined Google package export returns null', () => {
  const r = runtime({ googleModule: undefined });
  assert.equal(r.getNativeGoogleSignIn(), null);
  assert.equal(r.googleImports, 1);
});

test('a missing GoogleSignin export returns null', () => {
  const googleModule = validGoogleModule();
  delete googleModule.GoogleSignin;
  const r = runtime({ googleModule });
  assert.equal(r.getNativeGoogleSignIn(), null);
});

test('a Google library with missing or non-callable methods returns null', () => {
  for (const method of ['configure', 'hasPlayServices', 'signOut', 'signIn', 'getTokens', 'isErrorWithCode']) {
    for (const invalidValue of [undefined, 'not a function']) {
      const googleModule = validGoogleModule();
      const owner = method === 'isErrorWithCode' ? googleModule : googleModule.GoogleSignin;
      owner[method] = invalidValue;
      const r = runtime({ googleModule });
      assert.equal(r.getNativeGoogleSignIn(), null, `${method} must be callable`);
    }
  }
});

test('a Google library without a statusCodes object returns null', () => {
  for (const statusCodes of [undefined, null, 'not an object']) {
    const googleModule = { ...validGoogleModule(), statusCodes };
    const r = runtime({ googleModule });
    assert.equal(r.getNativeGoogleSignIn(), null);
  }
});
