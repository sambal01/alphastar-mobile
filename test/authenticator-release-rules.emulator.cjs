// Local, fictional demo project only. No production URLs or credentials.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const project = 'demo-alphastar-authenticator';
const token = (uid, claims = {}) => {
  const now = Math.floor(Date.now() / 1000);
  return `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({
    iss: `https://securetoken.google.com/${project}`, aud: project, sub: uid, user_id: uid,
    iat: now, exp: now + 3600, auth_time: now, firebase: { sign_in_provider: 'password' }, ...claims,
  })).toString('base64url')}.`;
};
async function request(url, method = 'GET', body, auth = 'owner', contentType = 'application/json') {
  assert.ok(url.startsWith('http://127.0.0.1:'), 'Never send emulator traffic to the live project');
  const response = await fetch(url, { method, headers: { Authorization: `Bearer ${auth}`, 'Content-Type': contentType },
    ...(body === undefined ? {} : { body: contentType === 'application/json' ? JSON.stringify(body) : body }) });
  const result = await response.text(); return { status: response.status, result };
}
const database = (path, method = 'GET', value, auth = 'owner') => request(`http://127.0.0.1:9029/${path}.json?ns=${project}${auth === 'owner' ? '' : `&auth=${encodeURIComponent(auth)}`}`, method, value, auth);
const firestore = (path, method = 'GET', value, auth = 'owner') => request(`http://127.0.0.1:8099/v1/projects/${project}/databases/(default)/documents/${path}`, method, value, auth);
const allowed = (result, label) => assert.ok(result.status >= 200 && result.status < 300, `${label}: ${result.status} ${result.result}`);
const denied = (result, label) => assert.ok([401, 403].includes(result.status), `${label}: ${result.status} ${result.result}`);
async function policy(enabled, revision, blocked = false) {
  allowed(await database('patientAuthenticator/patientA', 'PUT', { enabled, revision, provider: 'password', ...(blocked ? { transition: { hash: 'synthetic-operation' } } : {}) }), 'seed RTDB policy');
  allowed(await firestore('patientSecurity/patientA', 'PATCH', { fields: { enabled: { booleanValue: enabled }, revision: { stringValue: revision }, provider: { stringValue: 'password' }, blocked: { booleanValue: blocked }, generation: { integerValue: '1' } } }), 'seed Firestore policy');
}
(async () => {
  // The CLI may seed only its default RTDB namespace. Explicitly install the
  // real rules in THIS isolated demo namespace so no open-emulator defaults
  // can turn an authorization test into an accidental admin-only test.
  allowed(await database('.settings/rules', 'PUT', JSON.parse(fs.readFileSync('security/authenticator/database.rules.json', 'utf8'))), 'load RTDB rules');
  const raw = token('patientA');
  const proof = token('patientA', { firebase: { sign_in_provider: 'custom' }, alphastarMfaRevision: 'revision-one', alphastarMfaProvider: 'password' });
  allowed(await database('', 'PUT', { users: { patientA: { role: 'patient' }, staffA: { role: 'staff' } }, patientProfiles: { patientA: { userId: 'patientA' } }, medicalRecords: { record: { userId: 'patientA' } } }), 'seed RTDB');
  allowed(await firestore('patientProfiles/patientA', 'PATCH', { fields: { userId: { stringValue: 'patientA' } } }), 'seed Firestore');
  allowed(await database('users/adminA', 'PUT', { role: 'admin' }), 'seed audit administrator');
  allowed(await database('auditLogs/server-audit', 'PUT', { action: 'patient_account_created', actorId: 'patientA', actorRole: 'patient' }), 'seed canonical audit');
  const staffToken = token('staffA', { role: 'staff' }), adminToken = token('adminA', { role: 'admin', admin: true });
  for (const auth of [raw, proof]) {
    denied(await database('auditLogs/forged-audit', 'PUT', { action: 'patient_login', actorId: 'adminA', actorRole: 'admin' }, auth), 'patient cannot forge RTDB audit');
    denied(await database('auditLogs/server-audit', 'DELETE', undefined, auth), 'patient cannot erase RTDB audit');
    denied(await firestore('auditLogs/forged-audit', 'PATCH', { fields: { actorId: { stringValue: 'adminA' } } }, auth), 'patient cannot forge Firestore audit');
  }
  allowed(await database('auditLogs/staff-audit', 'PUT', { action: 'synthetic_staff_action', actorId: 'staffA' }, staffToken), 'clinic audit creation remains permitted');
  denied(await database('auditLogs', 'GET', undefined, staffToken), 'Staff cannot read System Logs');
  allowed(await database('auditLogs', 'GET', undefined, adminToken), 'Admin reads patient activity');
  allowed(await firestore('auditLogs/server-audit', 'PATCH', { fields: { action: { stringValue: 'patient_account_created' } } }), 'seed Firestore audit');
  denied(await firestore('auditLogs/server-audit', 'GET', undefined, staffToken), 'Staff cannot read Firestore audit');
  allowed(await firestore('auditLogs/server-audit', 'GET', undefined, adminToken), 'Admin reads Firestore audit');
  const readAll = auth => Promise.all([database('patientProfiles/patientA', 'GET', undefined, auth), firestore('patientProfiles/patientA', 'GET', undefined, auth)]);
  for (const [index, result] of (await readAll(raw)).entries()) allowed(result, `legacy access ${index}`);
  await policy(true, 'revision-one');
  for (const [index, result] of (await readAll(raw)).entries()) denied(result, `first-factor-only bypass ${index}`);
  for (const [index, result] of (await readAll(proof)).entries()) allowed(result, `verified MFA access ${index}`);
  for (const invalid of [token('patientA', { alphastarMfaRevision: 'revision-one', alphastarMfaProvider: 'password' }), token('patientA', { firebase: { sign_in_provider: 'custom' }, alphastarMfaRevision: 'revision-one', alphastarMfaProvider: 'google.com' })]) {
    for (const [index, result] of (await readAll(invalid)).entries()) denied(result, `wrong proof/provider ${index}`);
  }
  denied(await database('patientProfiles/patientA', 'PATCH', { phone: 'synthetic' }, raw), 'raw-token RTDB write');
  denied(await firestore('patientProfiles/patientA', 'PATCH', { fields: { userId: { stringValue: 'patientA' } } }, raw), 'raw-token Firestore write');
  for (const auth of [raw, proof, token('staffA', { role: 'staff' })]) {
    denied(await database('patientAuthenticator/patientA', 'GET', undefined, auth), 'backend-only authenticator state');
    denied(await database('patientAuthenticator/patientA', 'PUT', { enabled: false }, auth), 'client cannot disable MFA');
    denied(await firestore('patientSecurity/patientA', 'PATCH', { fields: { enabled: { booleanValue: false } } }, auth), 'client cannot forge mirrored policy');
  }
  await policy(true, 'revision-one', true);
  for (const [index, result] of (await readAll(proof)).entries()) denied(result, `transition blocks even old verified sessions ${index}`);
  await policy(true, 'revision-two');
  for (const [index, result] of (await readAll(proof)).entries()) denied(result, `old proof cannot survive re-enrollment ${index}`);
  await policy(false, 'revision-three');
  for (const [index, result] of (await readAll(raw)).entries()) allowed(result, `disabled keeps normal access ${index}`);
  // Exercise the real Admin SDK transaction/serialization behavior as well as
  // rules. In particular RTDB removes null descendants from prepared updates.
  assert.equal(process.env.FIREBASE_DATABASE_EMULATOR_HOST, '127.0.0.1:9029');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8099');
  const backendRequire = require('node:module').createRequire(require('node:path').resolve('backend/package.json'));
  const { initializeApp, deleteApp, applicationDefault } = backendRequire('firebase-admin/app');
  const { getDatabase } = backendRequire('firebase-admin/database');
  const { getFirestore } = backendRequire('firebase-admin/firestore');
  const OTPAuth = backendRequire('otpauth');
  const { createPatientAuthenticator, writePatientAuthenticatorPolicy } = require('../backend/src/patient-authenticator');
  const instance = initializeApp({ projectId: project, databaseURL: `https://${project}.firebaseio.com`, credential: { getAccessToken: async () => ({ access_token: 'owner', expires_in: 3600 }) } }, 'authenticator-local-test');
  const firestoreInstance = initializeApp({ projectId: project, credential: applicationDefault() }, 'authenticator-firestore-local-test');
  const db = getDatabase(instance), fsdb = getFirestore(firestoreInstance);
  let now = 59000;
  const owner = { uid: 'servicePatient', email: 'service@example.test', authProviderId: 'password' };
  const service = createPatientAuthenticator({ enabled: true, encryptionKey: 'a'.repeat(64), now: () => now, getDatabase: () => db,
    writePolicy: (uid, value) => writePatientAuthenticatorPolicy(fsdb, uid, value) });
  try {
    const { createPatientAuditWriter } = require('../backend/src/patient-audit');
    const audit = createPatientAuditWriter({ getDatabase: () => db });
    assert.equal(await audit(owner, 'patient_account_created'), true);
    assert.equal(await audit(owner, 'patient_account_created'), true);
    const audits = Object.values((await db.ref('auditLogs').get()).val()).filter(row => row.actorId === owner.uid);
    assert.equal(audits.length, 1);
    assert.equal(audits[0].details.authProvider, 'Email and password');
    const { mutateSmpe, submitSmpe } = require('../backend/src/smpe-routes');
    await db.ref('users/' + owner.uid).set({ role: 'patient', fullName: 'Synthetic Service Patient', email: owner.email });
    const form = { personalBackground: { firstName: 'NEVER-AUDIT-MEDICAL-ANSWERS' }, medicalHistory: {}, physicalAssessment: {} };
    const ids = { recordKey: 'emulator-smpe-record', medicalRecordId: 'SMPE-EMULATOR-001' };
    const submitted = await mutateSmpe(db, root => submitSmpe(root, form, owner, ids, Date.parse('2026-10-24T08:00:00Z')));
    assert.equal((await db.ref('medicalRecords/' + ids.recordKey + '/revision').get()).val(), 1);
    const savedAudit = (await db.ref('auditLogs/' + submitted.audit.id).get()).val();
    assert.equal(savedAudit.details.revision, 1);
    assert.equal(savedAudit.actorRole, 'patient');
    assert.ok(!JSON.stringify(savedAudit).includes('NEVER-AUDIT-MEDICAL-ANSWERS'));
    await assert.rejects(mutateSmpe(db, root => submitSmpe(root, form, { uid: 'patientA' }, { ...ids, editing: true }, Date.now())), cause => cause.status === 403);
    assert.equal((await db.ref('medicalRecords/' + ids.recordKey + '/revision').get()).val(), 1);
    assert.equal(Object.values((await db.ref('auditLogs').get()).val()).filter(row => row.targetId === ids.recordKey).length, 1);
    const setup = await service.setup(owner);
    const currentCode = () => new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(setup.secret), digits: 6, period: 30 }).generate({ timestamp: now });
    const enabled = await service.enable(owner, setup.setupToken, currentCode());
    assert.equal((await db.ref(`patientAuthenticator/${owner.uid}/enabled`).get()).val(), true);
    assert.ok(!JSON.stringify((await db.ref(`patientAuthenticator/${owner.uid}`).get()).val()).includes(setup.secret));
    now += 30000;
    const sessions = { email: owner.email, idToken: 'synthetic-primary', refreshToken: 'synthetic-refresh' };
    const a = await service.challenge(owner, sessions), b = await service.challenge(owner, sessions);
    const raced = await Promise.allSettled([service.verify(a.challengeToken, currentCode()), service.verify(b.challengeToken, currentCode())]);
    assert.equal(raced.filter(value => value.status === 'fulfilled').length, 1);
    await service.disable(owner, 'e'.repeat(64), enabled.recoveryCodes[0]);
    const saved = (await db.ref(`patientAuthenticator/${owner.uid}`).get()).val();
    assert.equal(saved.enabled, false); assert.equal(saved.secret, undefined); assert.equal(saved.recoveryHashes, undefined);
    assert.equal((await fsdb.doc(`patientSecurity/${owner.uid}`).get()).data().enabled, false);
    console.log('PASS: real Admin SDK enrollment, concurrent one-use verification, policy mirroring and secret cleanup.');
  } finally { await fsdb.terminate(); await deleteApp(instance); await deleteApp(firestoreInstance); }
  console.log('PASS: RTDB and Firestore reject first-factor bypass, forged/stale proof and policy changes; disabled accounts keep normal access.');
})().catch(error => { console.error(error); process.exitCode = 1; });
