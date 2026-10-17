const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = ts.createSourceFile('App.tsx', fs.readFileSync('src/App.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let action;
function visit(node) { if (ts.isFunctionDeclaration(node) && node.name?.text === 'changeAuthenticatorSettings') action = node.getText(source); ts.forEachChild(node, visit); }
visit(source); assert.ok(action);
const compiled = ts.transpileModule(`${action}; exports.change = changeAuthenticatorSettings;`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const session = { uid: 'patient', email: 'patient@example.test', authProviderId: 'password', idToken: 'old', refreshToken: 'old-refresh' };
const updated = { ...session, idToken: 'approved', refreshToken: 'approved-refresh' };
function fixture(options = {}) {
  const calls = [], exports = {};
  const context = { exports, Error, sessionRef: { current: { ...session } }, authGenerationRef: { current: 0 }, logoutPendingRef: { current: false }, passwordChangePendingRef: { current: false }, pinGateRef: { current: null },
    refreshCoordinator: { invalidate() { calls.push(['invalidate']); } }, setLoading() {}, setRefreshing() {},
    setSession(value) { calls.push(['session', value]); }, showPinGate(value) { context.pinGateRef.current = value; },
    async enqueueAuthStorage(work) { await work(); }, async saveAuthSession(value) { if (options.storageFailure) throw Error('Synthetic storage error'); calls.push(['save', value]); },
  };
  vm.runInNewContext(compiled, context); return { context, calls, change: exports.change };
}
test('authenticator change pauses refresh, persists only replacement session and retains an active PIN lock', async () => {
  const f = fixture(); f.context.pinGateRef.current = { kind: 'unlock', session };
  const result = await f.change(async active => { assert.equal(active.uid, session.uid); assert.equal(f.context.passwordChangePendingRef.current, true); return { enabled: true, session: updated, recoveryCodes: ['synthetic'] }; });
  assert.equal(result.enabled, true); assert.equal(f.context.sessionRef.current.idToken, 'approved'); assert.equal(f.context.pinGateRef.current.kind, 'unlock'); assert.equal(f.context.pinGateRef.current.session.idToken, 'approved');
  assert.deepEqual(f.calls.find(value => value[0] === 'save')[1], updated); assert.equal(f.context.passwordChangePendingRef.current, false);
  assert.equal(JSON.stringify(f.calls).includes('synthetic'), false, 'Recovery codes never enter saved-session storage');
});
test('logout, same-UID re-login or another patient cannot be overwritten by a delayed authenticator update', async () => {
  for (const transition of ['logout', 'generation', 'other']) {
    const f = fixture(); await assert.rejects(f.change(async () => {
      if (transition === 'logout') { f.context.logoutPendingRef.current = true; f.context.sessionRef.current = null; }
      if (transition === 'generation') f.context.authGenerationRef.current++;
      if (transition === 'other') f.context.sessionRef.current = { uid: 'other' };
      return { enabled: true, session: updated };
    }), /Sign in again/);
    assert.equal(f.calls.some(value => value[0] === 'save' || value[0] === 'session'), false); assert.equal(f.context.passwordChangePendingRef.current, false);
  }
});
test('server mutation success plus local-storage failure reports a warning without falsely undoing MFA or losing recovery codes', async () => {
  const f = fixture({ storageFailure: true }); const result = await f.change(async () => ({ enabled: true, session: updated, recoveryCodes: ['synthetic'] }));
  assert.equal(result.enabled, true); assert.match(result.warning, /could not save/); assert.deepEqual(result.recoveryCodes, ['synthetic']);
});
test('wrong UID/provider and simultaneous security changes cannot replace credentials', async () => {
  for (const value of [{ ...updated, uid: 'other' }, { ...updated, authProviderId: 'google.com' }]) {
    const f = fixture(); await assert.rejects(f.change(async () => ({ enabled: true, session: value })), /different account/); assert.equal(f.context.sessionRef.current.idToken, 'old');
  }
  const f = fixture(); f.context.passwordChangePendingRef.current = true;
  await assert.rejects(f.change(async () => assert.fail('Must not call backend')), /Sign in again/);
});
