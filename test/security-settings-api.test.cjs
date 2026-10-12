const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/lib/api.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const session = { uid: 'patient', email: 'patient@example.test', authProviderId: 'password', idToken: 'old', refreshToken: 'old-refresh' };
function fixture(responses = []) {
  const calls = [], mod = { exports: {} };
  vm.runInNewContext(code, { module: mod, exports: mod.exports, Error, TypeError, AbortController, setTimeout, clearTimeout, URLSearchParams,
    require: name => name === './firebase' ? {
      firebaseConfig: { apiKey: 'test-key' }, alphastarApiBaseUrl: 'https://clinic.example.test/api', alphastarApiBaseUrlCandidates: ['https://clinic.example.test/api'],
    } : {},
    fetch: async (url, options) => {
      calls.push({ url, body: options.headers['Content-Type'] === 'application/x-www-form-urlencoded' ? Object.fromEntries(new URLSearchParams(options.body)) : JSON.parse(options.body), headers: options.headers });
      const response = responses.shift();
      if (!response) throw new Error('Unexpected request');
      if (response instanceof Error) throw response;
      return { ok: !response.status || response.status === 200, status: response.status || 200, json: async () => response.body || response };
    },
  });
  return { api: mod.exports, calls };
}

const passwords = ['OldPassword1!', 'NewPassword1!', 'NewPassword1!'];
const proof = { challengeToken: 'challenge', code: '123456' };
const challenge = { challengeToken: 'challenge', maskedEmail: 'p***@example.test', expiresIn: 300, resendAfterSeconds: 30, expiresAt: '2026-10-08T00:05:00Z', serverNow: '2026-10-08T00:00:00Z' };
const replacement = { localId: 'patient', idToken: 'new', refreshToken: 'new-refresh' };

test('password code send and confirmation are authenticated/provider-bound; only OTP confirmation returns replacement tokens', async () => {
  const f = fixture([challenge, replacement]);
  assert.equal((await f.api.beginPatientPasswordChange(session, ...passwords)).challengeToken, proof.challengeToken);
  const updated = await f.api.changePatientPassword(session, ...passwords, proof);
  assert.deepEqual(JSON.parse(JSON.stringify(updated)), { ...session, idToken: 'new', refreshToken: 'new-refresh' });
  assert.equal(f.calls[0].url, 'https://clinic.example.test/api/patient-auth/password-change/otp/send');
  assert.equal(f.calls[1].url, 'https://clinic.example.test/api/patient-auth/password-change/otp/confirm');
  const input = { currentPassword: passwords[0], password: passwords[1], confirmPassword: passwords[2], authProviderId: 'password' };
  assert.deepEqual(f.calls[0].body, input); assert.deepEqual(f.calls[1].body, { ...input, ...proof });
  for (const call of f.calls) { assert.equal(call.headers.Authorization, 'Bearer old'); assert.equal('uid' in call.body, false); assert.equal('email' in call.body, false); }
  assert.equal(f.calls.some(call => call.url.includes('accounts:update')), false);
  assert.equal(session.idToken, 'old');
});

test('a response for a different UID cannot replace the signed-in patient session', async () => {
  const f = fixture([{ ...replacement, localId: 'another-patient' }]);
  await assert.rejects(f.api.changePatientPassword(session, ...passwords, proof), /may have changed.*new password/);
  assert.equal(f.calls.length, 1);
});

test('Google account password mutation is refused before any API request', async () => {
  const f = fixture();
  await assert.rejects(f.api.changePatientPassword({ ...session, authProviderId: 'google.com' }, ...passwords, proof), /Google manages/);
  await assert.rejects(f.api.beginPatientPasswordChange({ ...session, authProviderId: 'google.com' }, ...passwords), /Google manages/);
  assert.equal(f.calls.length, 0);
});

test('missing current password, weak new password, mismatch and unchanged password are validated before requests', async () => {
  for (const [current, next, confirm, expected] of [
    ['', 'NewPassword1!', 'NewPassword1!', /current password/],
    ['OldPassword1!', 'weak', 'weak', /at least 8/],
    ['OldPassword1!', 'NewPassword1!', 'different', /do not match/],
    ['OldPassword1!', 'OldPassword1!', 'OldPassword1!', /different password/],
  ]) {
    const f = fixture(); await assert.rejects(f.api.beginPatientPasswordChange(session, current, next, confirm), expected);
    await assert.rejects(f.api.changePatientPassword(session, current, next, confirm, proof), expected); assert.equal(f.calls.length, 0);
  }
});

test('wrong current password and wrong/expired codes cannot report success or invoke the recovery login', async () => {
  const wrong = fixture([{ status: 400, body: { error: 'Current password is incorrect' } }]);
  await assert.rejects(wrong.api.beginPatientPasswordChange(session, ...passwords), /Current password is incorrect/);
  assert.equal(wrong.calls.length, 1);
  for (const [status, code, error] of [[400, 'PATIENT_PASSWORD_CHANGE_CODE_INVALID', 'Incorrect code'], [410, 'PATIENT_PASSWORD_CHANGE_CODE_EXPIRED', 'Code expired']]) {
    const f = fixture([{ status, body: { code, error } }]);
    await assert.rejects(f.api.changePatientPassword(session, ...passwords, proof), new RegExp(error)); assert.equal(f.calls.length, 1);
  }
});

test('malformed mutation response explains that the patient must sign in with the new password', async () => {
  const f = fixture([{ localId: 'patient' }]);
  await assert.rejects(f.api.changePatientPassword(session, ...passwords, proof), /may have changed.*new password/);
});

test('a lost password-update response is recovered only by same-UID login with the new password', async () => {
  const f = fixture([new TypeError('Network request failed'), replacement]);
  const updated = await f.api.changePatientPassword(session, ...passwords, proof);
  assert.equal(updated.idToken, 'new'); assert.equal(f.calls[1].url, 'https://clinic.example.test/api/auth/login'); assert.equal(f.calls[1].body.password, passwords[1]);
  assert.equal(f.calls.filter(call => call.url.endsWith('/otp/confirm')).length, 1);
  const other = fixture([new TypeError('Network request failed'), { ...replacement, localId: 'other' }]);
  await assert.rejects(other.api.changePatientPassword(session, ...passwords, proof), /may have changed/);
  const offline = fixture([new TypeError('Network request failed'), new TypeError('Network request failed')]);
  await assert.rejects(offline.api.changePatientPassword(session, ...passwords, proof), /Unable to confirm.*Forgot password/);
});

test('missing/incomplete OTP proof prevents any password change request', async () => {
  for (const value of [undefined, { ...proof, code: '123' }, { ...proof, challengeToken: '' }]) {
    const f = fixture(); await assert.rejects(f.api.changePatientPassword(session, ...passwords, value), /6-digit code/); assert.equal(f.calls.length, 0);
  }
});

test('email-send failure/malformed challenge cannot open OTP verification', async () => {
  for (const response of [{}, { ...challenge, expiresIn: 0 }, { ...challenge, expiresIn: '300' }]) {
    const f = fixture([response]); await assert.rejects(f.api.beginPatientPasswordChange(session, ...passwords), /Unable to send/);
  }
  const f = fixture([{ status: 503, body: { error: 'Verification email is unavailable' } }]);
  await assert.rejects(f.api.beginPatientPasswordChange(session, ...passwords), /email is unavailable/);
});

test('expired ID token is refreshed for OTP sending only for the same UID', async () => {
  const f = fixture([{ status: 401, body: { error: 'Token expired' } }, { user_id: 'patient', id_token: 'fresh', refresh_token: 'fresh-refresh' }, challenge]);
  await f.api.beginPatientPasswordChange(session, ...passwords);
  assert.equal(f.calls[2].headers.Authorization, 'Bearer fresh');
  const other = fixture([{ status: 401, body: { error: 'Token expired' } }, { user_id: 'other', id_token: 'fresh' }]);
  await assert.rejects(other.api.beginPatientPasswordChange(session, ...passwords), /original patient account/); assert.equal(other.calls.length, 2);
});

test('an ambiguous server-to-Firebase response is recovered with new-password login, never a second mutation', async () => {
  const f = fixture([{ status: 503, body: { code: 'PATIENT_PASSWORD_CHANGE_UNCONFIRMED', error: 'Unable to confirm' } }, replacement]);
  assert.equal((await f.api.changePatientPassword(session, ...passwords, proof)).idToken, 'new'); assert.equal(f.calls.length, 2);
});

test('PIN change approval and commit are authenticated, provider-bound requests with no client UID', async () => {
  const f = fixture([{ changeToken: 'a'.repeat(64), expiresAt: Date.now() + 300000 }, { ok: true }]);
  const google = { ...session, authProviderId: 'google.com' };
  const grant = await f.api.beginPatientAccountPinChange(google, '012345');
  await f.api.changePatientAccountPin(google, '654321', grant.changeToken);
  assert.equal(f.calls[0].url, 'https://clinic.example.test/api/patient-auth/pin/beginChange');
  assert.equal(f.calls[1].url, 'https://clinic.example.test/api/patient-auth/pin/change');
  for (const call of f.calls) { assert.equal(call.headers.Authorization, 'Bearer old'); assert.equal(call.body.authProviderId, 'google.com'); assert.equal('uid' in call.body, false); }
  assert.equal(f.calls[1].body.changeToken, grant.changeToken);
});

test('invalid PIN approvals and older backend responses fail without allowing local-only changes', async () => {
  const malformed = fixture([{ changeToken: 'invalid', expiresAt: Date.now() }]);
  await assert.rejects(malformed.api.beginPatientAccountPinChange(session, '012345'), /Unable to verify/);
  const old = fixture([{ status: 404, body: { error: 'No endpoint' } }]);
  await assert.rejects(old.api.beginPatientAccountPinChange(session, '012345'), /backend update/);
});

test('a consumed change approval can recover a lost response only with successful server verification of the new PIN', async () => {
  const approved = fixture([{ status: 403, body: { code: 'PATIENT_PIN_CHANGE_REQUIRED', error: 'Approval expired' } }, { ok: true }]);
  await approved.api.changePatientAccountPin(session, '654321', 'a'.repeat(64));
  assert.equal(approved.calls[1].url, 'https://clinic.example.test/api/patient-auth/pin/verify');
  assert.equal(approved.calls[1].body.pin, '654321');
  const denied = fixture([{ status: 403, body: { code: 'PATIENT_PIN_CHANGE_REQUIRED', error: 'Approval expired' } }, { status: 400, body: { code: 'PATIENT_PIN_INCORRECT', error: 'Incorrect PIN' } }]);
  await assert.rejects(denied.api.changePatientAccountPin(session, '654321', 'a'.repeat(64)), /Approval expired/);
});
