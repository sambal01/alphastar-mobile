const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/lib/api.ts'), 'utf8');
const ast = ts.createSourceFile('api.ts', source, ts.ScriptTarget.Latest, true);
function functionCode(name) {
  const node = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node);
  return node.getText(ast).replace(/^export /, '');
}
function runtime(user) {
  const writes = [];
  const code = ['hasPatientAccountStaffAccess', 'finishPatientSignIn', 'loadPatientData'].map(functionCode).join('\n');
  const result = vm.runInNewContext(ts.transpileModule(`${code}; ({hasPatientAccountStaffAccess, finishPatientSignIn, loadPatientData});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    get: async path => path.startsWith('users/') ? user : {},
    normalizeEmail: value => value.trim().toLowerCase(),
    patch: async (path, token, data) => { writes.push({path, data}); },
    post: async () => {}, writeFirestoreAuditLog: async () => {},
    queryPatientAppointments: async () => [], queryByUserId: async () => [],
  });
  return { ...result, writes };
}
const session = { uid: 'test-uid', email: 'patient@example.test', idToken: 'test-token' };

test('mobile login never rewrites the backend-owned role', async () => {
  const r = runtime({ role: 'patient', fullName: 'Test Patient' });
  assert.equal(await r.finishPatientSignIn(session), session);
  assert.equal(r.writes.length, 1);
  assert.ok(!Object.hasOwn(r.writes[0].data, 'role'));
  assert.ok(r.writes[0].data.lastLoginAt);
});

test('conflicting patient/staff roles reject login and cached-session refresh before profile writes', async () => {
  for (const user of [{ role: 'patient', accountRole: 'staff' }, { role: 'patient', userRole: ' ADMIN ' },
    { role: 'staff' }, { role: 'patient', staff: true }, { role: 'patient', admin: true }]) {
    const r = runtime(user);
    await assert.rejects(r.finishPatientSignIn(session), { status: 403, code: 'SESSION_INACTIVE' });
    await assert.rejects(r.loadPatientData(session), { status: 403, code: 'SESSION_INACTIVE' });
    assert.equal(r.writes.length, 0);
  }
});
