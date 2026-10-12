const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/lib/accountPinAccess.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
vm.runInNewContext(code, { module: mod, exports: mod.exports, Error });
const session = { uid: 'patient-password', email: 'same@gmail.com', authProviderId: 'password' };
function fixture() {
  const calls = [];
  const deps = {
    status: async s => { calls.push(['status', s.uid]); return { configured: true }; },
    create: async (s, pin) => { calls.push(['create', s.uid, pin]); },
    verify: async (s, pin) => { calls.push(['verify', s.uid, pin]); },
    reset: async (s, pin, token) => { calls.push(['reset', s.uid, pin, token]); },
    local: { verify: async (uid, pin) => { calls.push(['legacy', uid, pin]); }, set: async (uid, pin) => { calls.push(['cache', uid, pin]); } },
  };
  return { deps, calls, access: mod.exports.createAccountPinAccess(deps) };
}
test('reinstall/cleared data verifies the account PIN without creating a replacement', async () => {
  const f = fixture(); f.deps.local.verify = async () => { throw new Error('No device PIN'); };
  await f.access.unlock(session, '012345');
  assert.deepEqual(f.calls, [['status', session.uid], ['verify', session.uid, '012345'], ['cache', session.uid, '012345']]);
});
test('a legacy PIN is migrated only after the device verifies the entered PIN', async () => {
  const f = fixture(); f.deps.status = async () => ({ configured: false });
  await f.access.unlock(session, '012345');
  assert.deepEqual(f.calls, [['legacy', session.uid, '012345'], ['create', session.uid, '012345'], ['cache', session.uid, '012345']]);
});
test('missing/wrong legacy PIN cannot silently enroll a replacement', async () => {
  const f = fixture(); f.deps.status = async () => ({ configured: false });
  f.deps.local.verify = async () => { throw new Error('Use Forgot PIN'); };
  await assert.rejects(f.access.unlock(session, '123456'), /Forgot PIN/);
  assert.equal(f.calls.length, 0);
});
test('offline/backend failures and rejected remote PIN never fall back to a stale device PIN', async () => {
  for (const step of ['status', 'verify']) {
    const f = fixture(); f.deps[step] = async () => { throw new Error('Unavailable or incorrect PIN'); };
    await assert.rejects(f.access.unlock(session, '123456'));
    assert.equal(f.calls.some(value => ['legacy', 'cache', 'create'].includes(value[0])), false);
  }
});
test('enrollment retries verify an existing PIN, never overwrite it', async () => {
  const f = fixture(); await f.access.enroll(session, '123456');
  assert.equal(f.calls.some(value => value[0] === 'create'), false);
  assert.equal(f.calls[1][0], 'verify');
});
test('recovery carries the one-use grant; a retry proves the current PIN after grant consumption', async () => {
  const f = fixture(); await f.access.recover(session, '123456', 'grant');
  assert.deepEqual(f.calls[0], ['reset', session.uid, '123456', 'grant']);
  f.calls.length = 0;
  f.deps.reset = async () => { throw Object.assign(new Error('Used'), { code: 'PATIENT_PIN_RESET_REQUIRED' }); };
  await f.access.recover(session, '123456', 'grant');
  assert.deepEqual(f.calls, [['verify', session.uid, '123456'], ['cache', session.uid, '123456']]);
  await assert.rejects(f.access.recover(session, '123456', ''), /backend update/);
});
test('same-email Google and password accounts keep separate UID-bound PIN access', async () => {
  const f = fixture(); const google = { ...session, uid: 'patient-google', authProviderId: 'google.com' };
  await f.access.unlock(google, '654321');
  assert.equal(f.calls.every(value => value[1] === google.uid), true);
});
