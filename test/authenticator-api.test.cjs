const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/lib/api.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const session = { uid: 'patient', email: 'patient@example.test', authProviderId: 'password', idToken: 'signed', refreshToken: 'refresh' };
const challenge = { mfaRequired: true, challengeToken: `cGF0aWVudA.${'a'.repeat(64)}`, expiresIn: 300, email: session.email };
const setup = { secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', setupToken: 'a'.repeat(64), uri: 'otpauth://totp/Alphastar:test', expiresIn: 300 };
function fixture(responses) {
  const calls = [], mod = { exports: {} };
  vm.runInNewContext(code, { module: mod, exports: mod.exports, Error, TypeError, AbortController, setTimeout, clearTimeout, URLSearchParams,
    require: name => name === './firebase' ? { firebaseConfig: { apiKey: 'fictional-key' }, alphastarApiBaseUrl: 'https://clinic.example.test/api', alphastarApiBaseUrlCandidates: ['https://clinic.example.test/api'] } : {},
    fetch: async (url, options = {}) => {
      calls.push({ url, body: options.body ? options.headers?.['Content-Type'] === 'application/x-www-form-urlencoded' ? Object.fromEntries(new URLSearchParams(options.body)) : JSON.parse(options.body) : null, headers: options.headers });
      const response = responses.shift(); if (!response) throw new Error('Unexpected synthetic request');
      return { ok: !response.status || response.status === 200, status: response.status || 200, json: async () => response.body || response };
    },
  });
  return { api: mod.exports, calls };
}
test('password and Google login stop before profile reads/audits when the backend requires MFA', async () => {
  for (const provider of ['password', 'google.com']) {
    const f = fixture([challenge]);
    const login = provider === 'password' ? f.api.signIn(session.email, 'synthetic-password') : f.api.signInPatientWithGoogleCredential('synthetic-google');
    await assert.rejects(login, error => error instanceof f.api.PatientAuthenticatorRequired && error.challenge.authProviderId === provider && error.challenge.challengeToken === challenge.challengeToken);
    assert.equal(f.calls.length, 1); assert.equal(f.calls[0].headers.Authorization, undefined);
  }
});
test('malformed/expired authenticator challenges fail rather than persisting incomplete sessions', async () => {
  for (const value of [{ ...challenge, expiresIn: undefined }, { ...challenge, expiresIn: 0 }, { ...challenge, expiresIn: 301 }, { ...challenge, challengeToken: {} }, { ...challenge, challengeToken: 'invalid' }]) {
    const f = fixture([value]); await assert.rejects(f.api.signIn(session.email, 'synthetic'), /Unable to start authenticator/); assert.equal(f.calls.length, 1);
  }
});
test('settings requests use a bearer token and original provider, never a selected UID; malformed status cannot enable UI', async () => {
  const f = fixture([{ enabled: false, available: true, recoveryCodesRemaining: 0 }, { available: true }]);
  await f.api.loadPatientAuthenticatorStatus(session);
  assert.equal(f.calls[0].headers.Authorization, 'Bearer signed'); assert.deepEqual(f.calls[0].body, { authProviderId: 'password' });
  await assert.rejects(f.api.loadPatientAuthenticatorStatus(session), /Unable to check/);
});

test('automatic Google QR setup sends only its verified bearer session and recent-sign-in intent', async () => {
  const f = fixture([setup]); const owner = { ...session, authProviderId: 'google.com' };
  const result = await f.api.startPatientAuthenticatorSetup(owner, { useRecentSignIn: true });
  assert.equal(result.uri, setup.uri); assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].headers.Authorization, 'Bearer signed');
  assert.deepEqual(f.calls[0].body, { useRecentSignIn: true, authProviderId: 'google.com' });
  const older = fixture([{ status: 400, body: { error: 'Confirm your Google account to continue.' } }]);
  await assert.rejects(older.api.startPatientAuthenticatorSetup(owner, { useRecentSignIn: true }), /backend update/);
  assert.equal(older.calls.length, 1, 'An older backend must not cause a silent Google sign-in or auth bypass');
});

test('authenticator setup recovers an expired bearer token using the same account and exact password', async () => {
  const expired = { status: 401, body: { code: 'PATIENT_AUTHENTICATOR_UNAVAILABLE', error: 'Your sign-in expired. Please sign in again.' } };
  const renewed = { user_id: session.uid, id_token: 'renewed', refresh_token: 'renewed-refresh' };
  const currentPassword = ' synthetic password ';
  const f = fixture([expired, renewed, setup]);
  assert.equal((await f.api.startPatientAuthenticatorSetup(session, { currentPassword })).uri, setup.uri);
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls[0].headers.Authorization, 'Bearer signed');
  assert.deepEqual(f.calls[1].body, { grant_type: 'refresh_token', refresh_token: session.refreshToken });
  assert.equal(f.calls[2].headers.Authorization, 'Bearer renewed');
  assert.deepEqual(f.calls[2].body, { authProviderId: 'password', currentPassword });

  const enabled = { enabled: true, session: { ...session, idToken: 'approved' }, recoveryCodes: Array(8).fill('00000000-00000000-00000000-00000000') };
  const verify = fixture([expired, renewed, enabled]);
  assert.equal((await verify.api.enablePatientAuthenticator(session, setup.setupToken, '012345')).enabled, true);
  assert.equal(verify.calls[2].headers.Authorization, 'Bearer renewed');
  assert.deepEqual(verify.calls[2].body, { authProviderId: 'password', setupToken: setup.setupToken, code: '012345' });

  const other = fixture([expired, { ...renewed, user_id: 'other-patient' }, setup]);
  await assert.rejects(other.api.startPatientAuthenticatorSetup(session, { currentPassword }), /original patient account/);
  assert.equal(other.calls.length, 2);

  const denied = fixture([{ status: 400, body: { code: 'PATIENT_AUTHENTICATOR_UNAVAILABLE', error: 'Confirm your current account details and try again.' } }]);
  await assert.rejects(denied.api.startPatientAuthenticatorSetup(session, { currentPassword }), /Confirm your current account details/);
  assert.equal(denied.calls.length, 1);
});
test('another UID/provider cannot replace the account after enabling or disabling MFA', async () => {
  for (const replacement of [{ ...session, uid: 'other' }, { ...session, authProviderId: 'google.com' }]) {
    const f = fixture([{ enabled: false, session: replacement }]);
    await assert.rejects(f.api.disablePatientAuthenticator(session, { currentPassword: 'synthetic' }, 'a'.repeat(64), '012345'), /original patient account/);
  }
});
test('Google session turn-off sends no Google credential and retains only the existing signed-in session after server success', async () => {
  const owner = { ...session, authProviderId: 'google.com' };
  const f = fixture([{ enabled: false, reuseSession: true }]);
  const result = await f.api.disablePatientAuthenticator(owner, { useCurrentSession: true }, 'a'.repeat(64), '012345');
  assert.deepEqual(JSON.parse(JSON.stringify(result.session)), owner);
  assert.equal(f.calls[0].headers.Authorization, 'Bearer signed');
  assert.deepEqual(f.calls[0].body, { useCurrentSession: true, operationToken: 'a'.repeat(64), code: '012345', authProviderId: 'google.com' });
  assert.doesNotMatch(JSON.stringify(f.calls[0].body), /refreshToken|googleIdToken|currentPassword|uid/);
  const older = fixture([{ status: 400, body: { error: 'Confirm your Google account to continue.' } }]);
  await assert.rejects(older.api.disablePatientAuthenticator(owner, { useCurrentSession: true }, 'a'.repeat(64), '012345'), /backend update/);
  assert.equal(older.calls.length, 1);
});
test('session reuse is rejected for password/legacy requests, contradictory replacement accounts and unconfirmed OFF', async () => {
  for (const [owner, credential, response] of [
    [session, { useCurrentSession: true }, { enabled: false, reuseSession: true }],
    [{ ...session, authProviderId: 'google.com' }, {}, { enabled: false, reuseSession: true }],
    [{ ...session, authProviderId: 'google.com' }, { useCurrentSession: true }, { enabled: false, reuseSession: true, session: { ...session, uid: 'other' } }],
    [{ ...session, authProviderId: 'google.com' }, { useCurrentSession: true }, { enabled: true, reuseSession: true }],
  ]) {
    const f = fixture([response]); await assert.rejects(f.api.disablePatientAuthenticator(owner, credential, 'a'.repeat(64), '012345'));
  }
});

test('sanitized older-backend confirmation errors explain the required update without weakening or retrying verification', async () => {
  const owner = { ...session, authProviderId: 'google.com' };
  const response = { status: 400, body: { ok: false, code: 'PATIENT_AUTHENTICATOR_UNAVAILABLE', error: 'Confirm your current account details and try again.' } };
  for (const action of ['setup', 'disable']) {
    const f = fixture([response]);
    const work = action === 'setup' ? f.api.startPatientAuthenticatorSetup(owner, { useRecentSignIn: true }) : f.api.disablePatientAuthenticator(owner, { useCurrentSession: true }, 'a'.repeat(64), '012345');
    await assert.rejects(work, /backend update/);
    assert.equal(f.calls.length, 1, 'No Google popup, weak fallback, credential retry or second code consumption');
  }
  for (const response of [
    { status: 400, body: { code: 'PATIENT_AUTHENTICATOR_INVALID', error: 'Incorrect or already-used code.' } },
    { status: 401, body: { code: 'PATIENT_AUTHENTICATOR_REQUIRED', error: 'Sign in to Alphastar and complete authenticator verification before changing this setting.' } },
    { status: 429, body: { error: 'Please wait before trying another code.' } },
    { status: 503, body: { error: 'The security service is unavailable.' } },
  ]) {
    const f = fixture([response]);
    await assert.rejects(f.api.disablePatientAuthenticator(owner, { useCurrentSession: true }, 'a'.repeat(64), '012345'), error => error.message === response.body.error && !/backend update/.test(error.message));
    assert.equal(f.calls.length, 1);
  }
});
test('PIN recovery reuses an already MFA-approved session only for the same UID and sends its bearer token', async () => {
  const f = fixture([{ reuseSession: true, email: session.email, localId: session.uid, idToken: 'approved', pinResetToken: 'reset-grant' }]);
  const result = await f.api.verifyPatientPinRecoveryCode({ session, patientUid: session.uid, email: session.email, authProviderId: 'password', challengeToken: 'email-challenge', code: '012345' });
  assert.equal(f.calls[0].headers.Authorization, 'Bearer signed'); assert.equal(result.refreshToken, session.refreshToken); assert.equal(result.pinResetToken, 'reset-grant');
  const wrong = fixture([{ reuseSession: true, email: session.email, localId: 'other', idToken: 'wrong' }]);
  await assert.rejects(wrong.api.verifyPatientPinRecoveryCode({ session, patientUid: session.uid, email: session.email, challengeToken: 'email-challenge', code: '012345' }));
});
test('an older backend gives a clear update message instead of a raw missing-route error', async () => {
  const f = fixture([{ status: 404, body: { error: 'No Alphastar endpoint for POST /api/patient-auth/authenticator/status' } }]);
  await assert.rejects(f.api.loadPatientAuthenticatorStatus(session), /backend update/);
});

test('expired MFA-approved PIN recovery refreshes only the same UID and retains replacement refresh credentials', async () => {
  const f = fixture([
    { status: 401, body: { error: 'Your sign-in expired. Please sign in again.' } },
    { id_token: 'refreshed', refresh_token: 'new-refresh', user_id: session.uid },
    { reuseSession: true, email: session.email, localId: session.uid, idToken: 'refreshed', pinResetToken: 'reset-grant' },
  ]);
  const result = await f.api.verifyPatientPinRecoveryCode({ session, patientUid: session.uid, email: session.email, authProviderId: 'password', challengeToken: 'email-challenge', code: '012345' });
  assert.equal(f.calls[1].body.refresh_token, session.refreshToken); assert.equal(f.calls[2].headers.Authorization, 'Bearer refreshed'); assert.equal(result.refreshToken, 'new-refresh');
  const wrong = fixture([{ status: 401, body: { error: 'Incorrect verification code.' } }]);
  await assert.rejects(wrong.api.verifyPatientPinRecoveryCode({ session, email: session.email, challengeToken: 'email-challenge', code: '000000' }), /Incorrect/);
  assert.equal(wrong.calls.length, 1, 'Wrong email codes are not retried or double-counted');
});

test('pending authenticator credentials are non-enumerable and do not leak through JSON error logs', () => {
  const f = fixture([]); const error = new f.api.PatientAuthenticatorRequired({ ...challenge, authProviderId: 'password' });
  assert.equal(error.challenge.challengeToken, challenge.challengeToken); assert.equal(JSON.stringify(error).includes(challenge.challengeToken), false);
});
