const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const source = fs.readFileSync('src/lib/derivePatientPin.ts', 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function runtime(native, platform = { OS: 'android', Version: 36 }) {
  let fallbackCalls = 0;
  const mod = { exports: {} };
  vm.runInNewContext(code, { module: mod, exports: mod.exports, Error, require(name) {
    if (name === 'react-native') return { Platform: platform };
    if (name === 'expo') return { requireOptionalNativeModule: n => { assert.equal(n, 'AlphastarPinCrypto'); return native; } };
    if (name.endsWith('/pbkdf2.js')) return { pbkdf2Async: async (_, pin, salt, options) => {
      fallbackCalls++; assert.equal(options.c, 600_000);
      return crypto.pbkdf2Sync(pin, salt, options.c, options.dkLen, 'sha256');
    } };
    if (name.endsWith('/sha2.js')) return { sha256: 'sha256' };
    if (name.endsWith('/utils.js')) return {
      bytesToHex: b => Buffer.from(b).toString('hex'), hexToBytes: h => Buffer.from(h, 'hex'), utf8ToBytes: s => Buffer.from(s),
    };
    if (name === './pinVault') return { PIN_ITERATIONS: 600_000 };
    throw new Error(name);
  } });
  return { derive: mod.exports.derivePatientPin, fallbackCalls: () => fallbackCalls };
}
test('native PIN derivation is selected without running JS hashing', async () => {
  let called = 0;
  const r = runtime({ derivePin: async (pin, salt) => {
    called++; assert.equal(pin, '012345'); assert.equal(salt, '00'.repeat(32)); return 'ab'.repeat(32);
  } });
  assert.equal(await r.derive('012345', '00'.repeat(32)), 'ab'.repeat(32));
  assert.equal(called, 1); assert.equal(r.fallbackCalls(), 0);
});
test('native failure does not retry expensive work or silently downgrade', async () => {
  for (const native of [{ derivePin: async () => { throw new Error('Native failure'); } }, { derivePin: async () => 'invalid' }]) {
    const r = runtime(native);
    await assert.rejects(r.derive('012345', '00'.repeat(32)));
    assert.equal(r.fallbackCalls(), 0);
  }
});
test('development fallback preserves the existing verifier format', async () => {
  const r = runtime(null);
  assert.equal(await r.derive('012345', '00'.repeat(32)), crypto.pbkdf2Sync('012345', Buffer.alloc(32), 600_000, 32, 'sha256').toString('hex'));
  assert.equal(r.fallbackCalls(), 1);
});
test('Android 7 retains compatible verification instead of calling an unavailable algorithm', async () => {
  const r = runtime({ derivePin: async () => { throw new Error('Must not call'); } }, { OS: 'android', Version: 24 });
  assert.equal(await r.derive('012345', '00'.repeat(32)), crypto.pbkdf2Sync('012345', Buffer.alloc(32), 600_000, 32, 'sha256').toString('hex'));
  assert.equal(r.fallbackCalls(), 1);
});
test('actual Android Java core matches the old JS verifier and rejects invalid input', t => {
  const javaHome = process.env.JAVA_HOME || 'C:/Program Files/Android/Android Studio/jbr';
  const suffix = process.platform === 'win32' ? '.exe' : '';
  const javac = path.join(javaHome, 'bin', 'javac' + suffix);
  if (!fs.existsSync(javac)) { t.skip('JDK required for native compatibility test'); return; }
  const output = path.resolve('.expo/pin-crypto-test');
  fs.mkdirSync(output, { recursive: true });
  execFileSync(javac, ['-encoding', 'UTF-8', '-d', output,
    'modules/alphastar-pin-crypto/android/src/main/java/com/alphastar/pincrypto/PinDerivation.java', 'test/fixtures/PinDerivationCheck.java']);
  const [hash, milliseconds] = execFileSync(path.join(javaHome, 'bin', 'java' + suffix), ['-cp', output, 'PinDerivationCheck'], { encoding: 'utf8' }).trim().split(/\r?\n/);
  assert.equal(hash, crypto.pbkdf2Sync('012345', Buffer.alloc(32), 600_000, 32, 'sha256').toString('hex'));
  t.diagnostic(`Desktop JVM derivation: ${milliseconds} ms (not a phone benchmark).`);
});
test('both native implementations run asynchronously and preserve 600,000 rounds', () => {
  const kotlin = fs.readFileSync('modules/alphastar-pin-crypto/android/src/main/java/com/alphastar/pincrypto/AlphastarPinCryptoModule.kt', 'utf8');
  const swift = fs.readFileSync('modules/alphastar-pin-crypto/ios/AlphastarPinCryptoModule.swift', 'utf8');
  assert.match(kotlin, /AsyncFunction\("derivePin"\)/);
  assert.match(swift, /AsyncFunction\("derivePin"\)/);
  assert.match(swift, /600_000/); assert.match(swift, /kCCPRFHmacAlgSHA256/);
  assert.doesNotMatch(kotlin + swift, /runOnQueue\(.*[Mm][Aa][Ii][Nn]/);
});
