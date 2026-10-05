const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function compile(filename) {
  return ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/lib', filename), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

const phoneModule = { exports: {} };
vm.runInNewContext(compile('registrationPhone.ts'), {
  module: phoneModule, exports: phoneModule.exports,
});
const { registrationPhoneError } = phoneModule.exports;
const apiCode = compile('api.ts');
const session = {
  uid: 'test-patient', email: 'patient@example.test',
  idToken: 'test-id-token', refreshToken: 'test-refresh-token',
};
const invalidPhones = [
  '', '   ', '0912345678', '091234567890', '08123456789', 'abcdefghijk',
  '09123a56789', '09123 456789', '09123-456789', '+639123456789', '０９１２３４５６７８９',
];

function runtime() {
  const requests = [];
  const module = { exports: {} };
  vm.runInNewContext(apiCode, {
    module, exports: module.exports, Error, AbortController, URLSearchParams,
    setTimeout, clearTimeout,
    require(name) {
      if (name === './registrationPhone') return phoneModule.exports;
      if (name === './firebase') return {
        alphastarApiBaseUrl: 'https://clinic.example.test/api',
        alphastarApiBaseUrlCandidates: ['https://clinic.example.test/api'],
        firebaseConfig: {
          databaseURL: 'https://database.example.test', projectId: 'test-project',
        },
      };
      if (['./booking', './cache', './patientSync'].includes(name)) return {};
      throw new Error(`Unexpected API dependency: ${name}`);
    },
    async fetch(url, options = {}) {
      requests.push({ url, body: options.body ? JSON.parse(options.body) : null });
      const body = url.endsWith('/patient-auth/signup-code/start')
        ? { challengeToken: 'test-challenge' }
        : url.endsWith('/patient-auth/signup')
          ? { ...session, localId: session.uid, emailVerified: true }
          : {};
      return { ok: true, json: async () => body };
    },
  });
  return { api: module.exports, requests };
}

test('registration requires exactly 11 local mobile digits starting with 09', () => {
  assert.equal(registrationPhoneError(''), 'Phone number is required.');
  assert.equal(registrationPhoneError('  '), 'Phone number is required.');
  assert.equal(registrationPhoneError('0912345678'),
    'Enter an 11-digit mobile number starting with 09 (e.g. 09123456789).');
  for (const phone of invalidPhones) {
    assert.ok(registrationPhoneError(phone), `Must reject ${JSON.stringify(phone)}`);
  }
  for (const phone of ['09123456789', '09987654321', ' 09123456789 ']) {
    assert.equal(registrationPhoneError(phone), '', `Must accept ${JSON.stringify(phone)}`);
  }
});

const signupFlows = [
  {
    name: 'requesting the email signup OTP',
    path: '/patient-auth/signup-code/start',
    invoke: (api, phone) => api.requestPatientSignupCode({
      email: session.email, fullName: 'Test Patient', phone,
    }),
  },
  {
    name: 'creating the email/password account',
    path: '/patient-auth/signup',
    invoke: (api, phone) => api.signUp(
      'Test Patient', session.email, 'Strong-password1!', phone, 'test-registration-token',
    ),
  },
  {
    name: 'completing the Google patient account',
    path: '/patient-auth/google/complete',
    invoke: (api, phone) => api.completeGooglePatientProfile(session, {
      fullName: 'Test Patient', phone,
    }),
  },
];

for (const flow of signupFlows) {
  test(`${flow.name} rejects invalid phone numbers before any network request`, async () => {
    const { api, requests } = runtime();
    for (const phone of invalidPhones) {
      await assert.rejects(flow.invoke(api, phone), { message: registrationPhoneError(phone) });
    }
    assert.equal(requests.length, 0, 'Invalid details must not send an OTP or create/update an account');
  });

  test(`${flow.name} sends the complete valid phone number with outer whitespace trimmed`, async () => {
    const { api, requests } = runtime();
    await flow.invoke(api, ' 09123456789 ');
    const request = requests.find(item => item.url.endsWith(flow.path));
    assert.ok(request, 'A valid phone must be allowed to proceed');
    assert.equal(request.body.phone, '09123456789');
  });
}
