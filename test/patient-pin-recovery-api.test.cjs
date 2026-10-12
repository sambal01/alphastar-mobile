const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const compiled = ts.transpileModule(fs.readFileSync('src/lib/api.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function runtime(response) {
  const mod = { exports: {} };
  const requests = [];
  vm.runInNewContext(compiled, {
    module: mod, exports: mod.exports, Error, AbortController, setTimeout, clearTimeout,
    require: name => name === './firebase' ? {
      firebaseConfig: {}, alphastarApiBaseUrl: 'https://clinic.example.test/api',
      alphastarApiBaseUrlCandidates: ['https://clinic.example.test/api'],
    } : {},
    fetch: async (url, options) => {
      requests.push({ url, body: JSON.parse(options.body), headers: options.headers });
      return { ok: response.status === 200, status: response.status, json: async () => response.body };
    },
  });
  return { api: mod.exports, requests };
}

test('PIN recovery calls the deployed send route with a normalized patient email', async () => {
  const f = runtime({ status: 200, body: { challengeToken: 'challenge', maskedEmail: 'p***@example.test' } });
  const result = await f.api.requestPatientPinRecoveryCode(' Patient@Example.test ');
  assert.equal(result.challengeToken, 'challenge');
  assert.equal(f.requests[0].url, 'https://clinic.example.test/api/patient-auth/pin-reset/otp/send');
  assert.equal(f.requests[0].body.email, 'patient@example.test');
});

test('an older backend cannot expose its raw missing-route message during PIN recovery', async () => {
  for (const step of ['send', 'verify']) {
    const f = runtime({ status: 404, body: { message: `No Alphastar endpoint for POST /api/patient-auth/pin-reset/otp/${step}` } });
    const request = step === 'send' ? f.api.requestPatientPinRecoveryCode('patient@example.test')
      : f.api.verifyPatientPinRecoveryCode({ email: 'patient@example.test', code: '123456', challengeToken: 'challenge' });
    await assert.rejects(request, error => {
      assert.equal(error.code, 'PIN_RECOVERY_UNAVAILABLE');
      assert.doesNotMatch(error.message, /endpoint|POST|\/api\//);
      assert.match(error.message, /temporarily unavailable/);
      return true;
    });
  }
});

test('a patient-account error stays distinct from a missing backend route', async () => {
  const f = runtime({ status: 404, body: { error: 'This email is not registered to a patient account.' } });
  await assert.rejects(f.api.requestPatientPinRecoveryCode('patient@example.test'), /not registered/);
});

test('Google PIN recovery carries its provider and expected UID through both requests', async () => {
  const sent = runtime({ status: 200, body: { challengeToken: 'challenge' } });
  await sent.api.requestPatientPinRecoveryCode(' Patient@Gmail.com ', 'google.com', 'google-patient');
  assert.equal(sent.requests[0].body.authProviderId, 'google.com');
  assert.equal(sent.requests[0].body.patientUid, 'google-patient');
  const verified = runtime({ status: 200, body: { email: 'patient@gmail.com', localId: 'google-patient', idToken: 'token', refreshToken: 'refresh' } });
  const session = await verified.api.verifyPatientPinRecoveryCode({ email: 'patient@gmail.com', challengeToken: 'challenge', code: '123456', authProviderId: 'google.com', patientUid: 'google-patient' });
  assert.equal(session.authProviderId, 'google.com');
  assert.equal(session.uid, 'google-patient');
  assert.equal(verified.requests[0].body.patientUid, 'google-patient');
});

test('a same-email recovery response for a different UID cannot open the other profile', async () => {
  const f = runtime({ status: 200, body: { email: 'patient@gmail.com', localId: 'password-patient', idToken: 'token', refreshToken: 'refresh' } });
  await assert.rejects(f.api.verifyPatientPinRecoveryCode({ email: 'patient@gmail.com', code: '123456', challengeToken: 'challenge', authProviderId: 'google.com', patientUid: 'google-patient' }), /different patient account/);
});

test('email recovery returns an account reset grant without persisting it', async () => {
  const f = runtime({ status: 200, body: { email: 'patient@gmail.com', localId: 'patient', idToken: 'token', refreshToken: 'refresh', pinResetToken: 'one-use-reset-grant' } });
  const result = await f.api.verifyPatientPinRecoveryCode({ email: 'patient@gmail.com', code: '123456', challengeToken: 'challenge', patientUid: 'patient' });
  assert.equal(result.pinResetToken, 'one-use-reset-grant');
});

test('account PIN calls are authenticated and carry provider, but no client-selected owner', async () => {
  const f = runtime({ status: 200, body: { ok: true, configured: true } });
  const session = { uid: 'google-patient', email: 'same@gmail.com', idToken: 'id-token', refreshToken: 'refresh', authProviderId: 'google.com' };
  await f.api.loadPatientAccountPinStatus(session);
  await f.api.verifyPatientAccountPin(session, '012345');
  await f.api.createPatientAccountPin(session, '012345');
  await f.api.resetPatientAccountPin(session, '654321', 'reset-grant');
  assert.equal(f.requests[0].url, 'https://clinic.example.test/api/patient-auth/pin/status');
  for (const request of f.requests) {
    assert.equal(request.headers.Authorization, 'Bearer id-token');
    assert.equal(request.body.authProviderId, 'google.com');
    assert.equal('uid' in request.body, false);
  }
  assert.equal(f.requests[3].body.resetToken, 'reset-grant');
});
