const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/lib/pinVault.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
vm.runInNewContext(code, { module: mod, exports: mod.exports });
const { createPinVault, pinNeedsLock, PIN_IDLE_MS, PIN_ITERATIONS } = mod.exports;
function fixture() {
  const storage = new Map();
  let time = 1_000_000;
  const deps = {
    read: async key => storage.get(key) ?? null,
    write: async (key, value) => { storage.set(key, value); },
    // Use real SHA-256 in the vault tests, and test production PBKDF2 below.
    derive: async (pin, salt) => crypto.createHash('sha256').update(pin + salt).digest('hex'),
    random: async () => crypto.randomBytes(32).toString('hex'),
    now: () => time,
  };
  return { deps, storage, vault: createPinVault(deps), advance: n => { time += n; } };
}

test('exactly six digits including leading zero; no raw PIN stored', async () => {
  const { vault, storage } = fixture();
  for (const bad of ['', '12345', '1234567', '12a456', '１２３４５６']) await assert.rejects(vault.set('a', bad));
  await vault.set('a', '012345');
  assert.equal(await vault.has('a'), true);
  assert.equal(await vault.has('b'), false);
  assert.equal([...storage.values()][0].includes('012345'), false);
  await vault.verify('a', '012345');
});

test('PIN records are isolated by UID and randomized even for matching PINs', async () => {
  const { vault, storage } = fixture();
  await vault.set('a', '123456'); await vault.set('b', '123456');
  const [a, b] = [...storage.values()].map(JSON.parse);
  assert.notEqual(a.salt, b.salt); assert.notEqual(a.hash, b.hash);
  await vault.set('a', '654321');
  await vault.verify('b', '123456');
  await assert.rejects(vault.verify('a', '123456'), /Incorrect/);
  await vault.verify('a', '654321');
});

test('correct PIN avoids a secure-storage write unless it clears previous failures', async () => {
  const f = fixture(); await f.vault.set('a', '123456');
  let writes = 0;
  const originalWrite = f.deps.write;
  f.deps.write = async (...args) => { writes++; return originalWrite(...args); };
  await f.vault.verify('a', '123456');
  assert.equal(writes, 0);
  await assert.rejects(f.vault.verify('a', '000000'), /Incorrect/);
  await f.vault.verify('a', '123456');
  assert.equal(writes, 2);
  assert.equal(JSON.parse([...f.storage.values()][0]).failures, 0);
});

test('failure counts and cooldown survive restart, logout and correct PIN during cooldown', async () => {
  const f = fixture(); await f.vault.set('a', '123456');
  for (let i = 0; i < 5; i++) await assert.rejects(f.vault.verify('a', '000000'));
  const restored = createPinVault(f.deps);
  await assert.rejects(restored.verify('a', '123456'), /wait 30 seconds/);
  f.advance(30_000);
  await restored.verify('a', '123456');
  assert.equal(JSON.parse([...f.storage.values()][0]).failures, 0);
});

test('ten incorrect attempts require account reauthentication even after time passes', async () => {
  const f = fixture(); await f.vault.set('a', '123456');
  for (let i = 0; i < 10; i++) { await assert.rejects(f.vault.verify('a', '000000')); f.advance(1_000_000); }
  await assert.rejects(createPinVault(f.deps).verify('a', '123456'), /Forgot PIN/);
  // Authorized reset is an explicit set; verify never overwrites the PIN.
  await f.vault.set('a', '654321'); await f.vault.verify('a', '654321');
});

test('parallel wrong attempts cannot bypass the counter', async () => {
  const f = fixture(); await f.vault.set('a', '123456');
  const attempts = await Promise.allSettled(Array.from({ length: 12 }, () => f.vault.verify('a', '000000')));
  assert.ok(attempts.every(a => a.status === 'rejected'));
  assert.equal(JSON.parse([...f.storage.values()][0]).failures, 5);
});

test('missing, corrupt, or unavailable storage fails closed', async () => {
  const f = fixture();
  await assert.rejects(f.vault.verify('a', '123456'), /Forgot PIN/);
  await f.vault.set('a', '123456');
  f.storage.set([...f.storage.keys()][0], '{bad');
  await assert.rejects(f.vault.has('a')); await assert.rejects(f.vault.verify('a', '123456'));
  f.deps.write = async () => { throw new Error('Storage unavailable'); };
  await assert.rejects(createPinVault(f.deps).set('a', '123456'), /Storage unavailable/);
});

test('idle lock applies at ten minutes, on long background resume and clock rollback', () => {
  assert.equal(PIN_IDLE_MS, 600_000);
  assert.equal(pinNeedsLock(1000, 600_999), false);
  assert.equal(pinNeedsLock(1000, 601_000), true);
  assert.equal(pinNeedsLock(1000, 9_000_000), true);
  assert.equal(pinNeedsLock(1000, 999), true);
});

test('production PBKDF2 matches native crypto and uses 600,000 iterations', async () => {
  const { pbkdf2Async } = await import('@noble/hashes/pbkdf2.js');
  const { sha256 } = await import('@noble/hashes/sha2.js');
  const { utf8ToBytes } = await import('@noble/hashes/utils.js');
  assert.equal(PIN_ITERATIONS, 600_000);
  const salt = crypto.randomBytes(32);
  const actual = await pbkdf2Async(sha256, utf8ToBytes('012345'), salt, { c: PIN_ITERATIONS, dkLen: 32, asyncTick: 8 });
  assert.equal(Buffer.from(actual).toString('hex'), crypto.pbkdf2Sync('012345', salt, PIN_ITERATIONS, 32, 'sha256').toString('hex'));
});

test('integration gates private UI, fresh login, restore, signup and PIN recovery', () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  const pinRender = app.indexOf('if (pinGate) {');
  assert.ok(pinRender < app.indexOf('const assistantPrivacyReturn ='));
  assert.match(app, /kind: "pinRecovery"/);
  assert.match(app, /await accountPinAccess\.unlock\(gate\.session, pin\)/);
  assert.match(app, /await accountPinAccess\.enroll\(created, pin\)/);
  assert.match(app, /await accountPinAccess\.recover\(created, pin, pinResetTokenRef\.current\)/);
  assert.match(app, /showPinGate\(\{ kind: "emailSignup", email: signupForm\.email\.trim\(\), registrationToken: verification\.registrationToken/);
  assert.match(app, /showPinGate\(\{ kind: "googleSignup"/);
  assert.match(app, /kind: "unlock", email: savedSession\.email, session: savedSession/);
  assert.match(app, /SecureStore\.setItemAsync\(PRIVATE_SESSION_KEY/);
  assert.match(app, /SecureStore\.deleteItemAsync\(PRIVATE_SESSION_KEY/);
  const native = fs.readFileSync('src/lib/patientPin.ts', 'utf8');
  assert.match(native, /WHEN_UNLOCKED_THIS_DEVICE_ONLY/);
  assert.doesNotMatch(native, /writeCache|AsyncStorage/);
});
