const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const appText = fs.readFileSync('src/App.tsx', 'utf8');
const source = ts.createSourceFile('App.tsx', appText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = [];
function find(node) {
  if (ts.isFunctionDeclaration(node) && ['changeSignedInPassword', 'acceptChangedPassword'].includes(node.name?.text)) declarations.push(node.getText(source));
  ts.forEachChild(node, find);
}
find(source);
assert.equal(declarations.length, 2);
const code = ts.transpileModule(`${declarations.join('\n')}\nexports.change = changeSignedInPassword;`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const old = { uid: 'patient', email: 'p@example.test', authProviderId: 'password', idToken: 'old', refreshToken: 'old-refresh' };
const updated = { ...old, idToken: 'new', refreshToken: 'new-refresh' };
function fixture(options = {}) {
  const calls = [], exports = {};
  const ctx = {
    exports, Error,
    sessionRef: { current: { ...old } }, logoutPendingRef: { current: false }, passwordChangePendingRef: { current: false }, authGenerationRef: { current: 0 }, pinGateRef: { current: null },
    refreshCoordinator: { invalidate() { calls.push(['invalidate']); } },
    setLoading(value) { calls.push(['loading', value]); }, setRefreshing(value) { calls.push(['refreshing', value]); },
    setSession(value) { calls.push(['session', value]); }, showPinGate(value) { ctx.pinGateRef.current = value; calls.push(['gate', value]); },
    async saveAuthSession(value) { calls.push(['persist', value]); if (options.storageError) throw new Error('SecureStore unavailable'); },
    async enqueueAuthStorage(task) { if (options.beforeStorage) options.beforeStorage(ctx); return task(); },
    async changePatientPassword(...args) { calls.push(['request', ...args]); return options.change ? options.change(ctx) : { ...updated }; },
  };
  vm.runInNewContext(code, ctx);
  return { ctx, calls, change: exports.change };
}

test('password session change suspends refresh before requesting the mutation, persists tokens and keeps patient identity', async () => {
  let finish;
  const f = fixture({ change: () => new Promise(resolve => { finish = resolve; }) });
  const proof = { challengeToken: 'challenge', code: '123456' };
  const changing = f.change('current', 'next', 'confirm', proof);
  assert.equal(f.ctx.passwordChangePendingRef.current, true);
  assert.equal(f.calls[0][0], 'invalidate');
  assert.equal(f.calls.find(call => call[0] === 'request')[1].uid, old.uid);
  assert.deepEqual(f.calls.find(call => call[0] === 'request')[5], proof);
  await assert.rejects(f.change('current', 'next', 'confirm'), /before changing/);
  finish({ ...updated }); await changing;
  assert.equal(f.ctx.sessionRef.current.idToken, 'new');
  assert.deepEqual(f.calls.find(call => call[0] === 'persist')[1], updated);
  assert.equal(f.ctx.passwordChangePendingRef.current, false);
  assert.equal(f.calls.filter(call => call[0] === 'request').length, 1);
});

test('password change updates a PIN gate opened while the request was pending without unlocking it', async () => {
  const f = fixture({ change: ctx => { ctx.pinGateRef.current = { kind: 'unlock', email: old.email, session: old }; return updated; } });
  await f.change('current', 'next', 'confirm');
  assert.equal(f.ctx.pinGateRef.current.kind, 'unlock'); assert.equal(f.ctx.pinGateRef.current.session.idToken, 'new');
});

test('logout and same-account re-login during the mutation cannot restore the old operation session', async () => {
  const f = fixture({ change: ctx => { ctx.authGenerationRef.current++; ctx.sessionRef.current = { ...old, idToken: 'different-login' }; return updated; } });
  await assert.rejects(f.change('current', 'next', 'confirm'), /password was changed.*sign in again/);
  assert.equal(f.ctx.sessionRef.current.idToken, 'different-login');
  assert.equal(f.calls.some(call => call[0] === 'persist' || call[0] === 'session'), false);
  assert.equal(f.ctx.passwordChangePendingRef.current, false);
});

test('replacement credentials never overwrite another patient or a logged-out account', async () => {
  for (const outcome of ['other', 'logout']) {
    const f = fixture({ change: ctx => {
      if (outcome === 'other') ctx.sessionRef.current = { uid: 'other' };
      else { ctx.sessionRef.current = null; ctx.logoutPendingRef.current = true; }
      return updated;
    } });
    await assert.rejects(f.change('current', 'next', 'confirm'), /sign in again/);
    assert.equal(f.calls.some(call => call[0] === 'persist'), false);
  }
});

test('failed token persistence explains the password already changed and always releases refresh suspension', async () => {
  const f = fixture({ storageError: true });
  await assert.rejects(f.change('current', 'next', 'confirm'), /password was changed.*could not save.*new password/);
  assert.equal(f.ctx.passwordChangePendingRef.current, false); assert.equal(f.ctx.sessionRef.current.idToken, 'new');
});

test('failed password verification leaves the original session intact and releases refresh suspension', async () => {
  const f = fixture({ change: () => { throw new Error('Incorrect current password'); } });
  await assert.rejects(f.change('current', 'next', 'confirm'), /Incorrect current/);
  assert.equal(f.ctx.sessionRef.current.idToken, 'old'); assert.equal(f.ctx.passwordChangePendingRef.current, false);
  assert.equal(f.calls.some(call => call[0] === 'persist'), false);
});

test('a logout queued before credential persistence prevents any new saved session', async () => {
  const f = fixture({ beforeStorage: ctx => { ctx.sessionRef.current = null; ctx.logoutPendingRef.current = true; } });
  await f.change('current', 'next', 'confirm');
  assert.equal(f.calls.some(call => call[0] === 'persist'), false);
});
