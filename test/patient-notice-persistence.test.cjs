const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}
const action = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'acknowledgeAuthenticatorNotice');
assert.ok(action);
const code = ts.transpileModule(action.getText(ast) + '; exports.open = acknowledgeAuthenticatorNotice;', {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const session = { uid: 'patient-a', idToken: 'fictional-session', email: 'patient@example.test' };
function fixture(work = async () => undefined) {
  const calls = [], state = { profile: { userId: 'patient-a', fullName: 'Fictional patient', street: 'Saved street' }, form: { userId: 'patient-a', street: 'Saved street' } };
  const scope = { exports: {}, session, sessionRef: { current: session }, authGenerationRef: { current: 0 },
    markAuthenticatorNoticeSeen: () => calls.push('seen'),
    updateProfile: async (active, patch) => { calls.push(['patch', active.uid, JSON.parse(JSON.stringify(patch))]); return work(); },
    setProfileForm: update => { calls.push('form'); state.form = update(state.form); },
    setData: update => { calls.push('data'); state.profile = update({ profile: state.profile }).profile; },
  };
  vm.runInNewContext(code, scope);
  return { calls, state, scope, open: scope.exports.open, async flush() { await new Promise(setImmediate); } };
}

test('opening Authenticator acknowledges immediately and persists only a boolean preference, not MFA settings or personal data', async () => {
  const f = fixture(); assert.equal(f.open(), undefined);
  assert.equal(f.calls[0], 'seen'); await f.flush();
  assert.deepEqual(f.calls[1], ['patch', 'patient-a', { authenticatorNoticeSeen: true }]);
  assert.equal(f.state.profile.authenticatorNoticeSeen, true); assert.equal(f.state.form.authenticatorNoticeSeen, true);
  assert.equal(f.state.profile.fullName, 'Fictional patient'); assert.equal(f.state.form.street, 'Saved street');
  assert.doesNotMatch(action.getText(ast), /enablePatientAuthenticator|disablePatientAuthenticator|recoveryCodes|private_key/);
});

test('failed preference persistence does not block Security Settings or undo the local acknowledgment', async () => {
  const f = fixture(async () => { throw new Error('Fictional offline connection'); });
  assert.doesNotThrow(() => f.open()); await f.flush();
  assert.equal(f.calls[0], 'seen'); assert.equal(f.calls.includes('data'), false);
  assert.equal(f.state.form.street, 'Saved street');
});

test('late preference responses never overwrite another account or a new same-UID session', async () => {
  for (const change of ['account', 'generation', 'logout']) {
    let finish; const f = fixture(() => new Promise(resolve => { finish = resolve; }));
    f.open();
    if (change === 'account') f.scope.sessionRef.current = { uid: 'patient-b' };
    if (change === 'generation') f.scope.authGenerationRef.current++;
    if (change === 'logout') f.scope.sessionRef.current = null;
    finish(); await f.flush(); assert.equal(f.calls.includes('data'), false, change); assert.equal(f.calls.includes('form'), false, change);
  }
  const old = fixture(); old.scope.sessionRef.current = { uid: 'patient-b' }; old.open(); await old.flush();
  assert.deepEqual(old.calls, ['seen'], 'A stale UI callback cannot patch the new patient');
});

test('profile attention waits for the loaded current account and uses saved address details instead of a temporary form', () => {
  const readiness = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'profileAttentionReady');
  const attention = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'profileDetailsNeedAttention');
  const evaluate = (data, profileForm) => vm.runInNewContext(`const ${readiness.getText(ast)}; const ${attention.getText(ast)}; ({ ready: profileAttentionReady, attention: profileDetailsNeedAttention });`, {
    session, data, profileForm, missingHomeAddressFields: profile => profile.street ? [] : ['Street'],
  });
  assert.equal(evaluate(null, { userId: 'patient-a' }).attention, false);
  assert.equal(evaluate({ profile: { userId: 'patient-b' } }, { userId: 'patient-a' }).attention, false);
  assert.equal(evaluate({ profile: { userId: 'patient-a' } }, { userId: '' }).attention, false);
  assert.equal(evaluate({ profile: { userId: 'patient-a', street: 'Saved street' } }, { userId: 'patient-a', street: '' }).attention, false);
  assert.equal(evaluate({ profile: { userId: 'patient-a', street: '' } }, { userId: 'patient-a' }).attention, true);
  assert.match(source, /profileNeedsAttention=\{profileDetailsNeedAttention\}/);
  assert.match(source, /item === "profile" && profileDetailsNeedAttention/);
});
