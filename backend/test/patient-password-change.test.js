"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const crypto = require("node:crypto");
const { registerPatientPasswordChangeRoutes } = require("../src/patient-password-change");

const patient = { uid: "patient", email: "patient@example.test", authProviderId: "password" };
const input = { currentPassword: "OldPassword1!", password: "NewPassword1!", confirmPassword: "NewPassword1!" };
const server = fs.readFileSync(require.resolve("../src/server"), "utf8").replace(/\r/g, "");
function declaration(name) {
  const start = server.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return server.slice(start, server.indexOf("\n}\n", start) + 3);
}

// Run the production hashed challenge store and rate-limit helpers without
// starting Express, accessing production Firebase or sending real emails.
function fixture(overrides = {}) {
  let time = Date.parse("2026-10-08T00:00:00Z"), store = {}, account = patient;
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [time])); } static now() { return time; } }
  const context = { Date: Clock, crypto, challengeSecret: "fictional-test-secret", challengeDurationMs: 300000, challengeMaxAttempts: 5,
    otpRequestWindowMs: 3600000, otpRequestsPerHour: 6, resendDelayMs: 30000,
    readStore: () => structuredClone(store), writeStore: value => { store = structuredClone(value); },
  };
  const names = ["id", "normalizeEmail", "challengeHash", "securityKey", "cleanupChallenges", "enforceOtpRateLimit", "invalidateExistingChallenges", "createChallenge", "verifyChallenge", "forgetChallenge", "isStrongPassword", "passwordRulesMessage"];
  vm.runInNewContext(names.map(declaration).join("\n"), context);
  const routes = new Map(), calls = [], emails = [];
  const deps = {
    ...context, now: () => time, resendDelaySeconds: 30, maskEmail: () => "p***@example.test",
    authenticate: async () => account,
    reauthenticate: async (owner, password) => { calls.push(["reauth", owner.uid]); if (password !== input.currentPassword) throw Object.assign(new Error("Current password is incorrect"), { status: 400 }); return { localId: owner.uid, idToken: "fresh" }; },
    sendEmail: async (owner, challenge) => { emails.push({ owner, ...challenge }); },
    updatePassword: async (token, password) => { calls.push(["update", token, password]); return { localId: account.uid, idToken: "new", refreshToken: "new-refresh" }; },
    ...overrides,
  };
  registerPatientPasswordChangeRoutes({ post: (path, handler) => routes.set(path, handler) }, deps);
  return { calls, emails, get store() { return store; }, account(value) { account = value; }, advance(ms) { time += ms; },
    alterChallenge(patch) { Object.assign(store.authChallenges[emails[emails.length - 1].challengeToken], patch); },
    async request(action, body = input) {
      let status = 200, response, headers = {};
      const res = { set(key, value) { headers[key] = value; }, status(value) { status = value; return res; }, json(value) { response = value; return res; } };
      await routes.get(`/api/patient-auth/password-change/otp/${action}`)({ body }, res);
      return { status, response, headers };
    },
    confirmBody(index = emails.length - 1) { return { ...input, challengeToken: emails[index].challengeToken, code: emails[index].code }; },
  };
}

test("password change checks current password twice, sends to the verified patient and changes the same UID only after an OTP", async () => {
  const f = fixture(); const sent = await f.request("send", { ...input, uid: "attacker", email: "attacker@example.test" });
  assert.equal(sent.status, 200); assert.equal(sent.headers["Cache-Control"], "no-store");
  assert.equal(sent.response.expiresIn, 300); assert.equal(sent.response.resendAfterSeconds, 30);
  assert.equal(sent.response.code, undefined); assert.equal(f.emails[0].owner.email, patient.email);
  const saved = f.store.authChallenges[f.emails[0].challengeToken];
  assert.equal(saved.purpose, "patient_password_change_otp:patient"); assert.equal(saved.metadata.uid, patient.uid);
  assert.equal(saved.code, undefined); assert.ok(saved.codeHash); assert.equal(JSON.stringify(saved).includes(input.password), false);
  assert.equal(f.calls.some(call => call[0] === "update"), false);
  const result = await f.request("confirm", f.confirmBody());
  assert.equal(result.status, 200); assert.deepEqual(result.response, { ok: true, localId: "patient", idToken: "new", refreshToken: "new-refresh" });
  assert.deepEqual(f.calls, [["reauth", "patient"], ["reauth", "patient"], ["update", "fresh", input.password]]);
  assert.equal(f.store.authChallenges[f.emails[0].challengeToken], undefined);
});

test("only a confirmed password change writes a safe event for the authenticated UID", async () => {
  const events = [];
  const f = fixture({ audit: async (account, action, options) => events.push({ uid: account.uid, action, options }) });
  await f.request("send");
  assert.equal(events.length, 0);
  assert.equal((await f.request("confirm", { ...f.confirmBody(), code: "000000" })).status, 400);
  assert.equal(events.length, 0);
  assert.equal((await f.request("confirm", f.confirmBody())).status, 200);
  assert.deepEqual(events, [{ uid: patient.uid, action: "patient_password_changed", options: undefined }]);
  assert.doesNotMatch(JSON.stringify(events), /OldPassword|NewPassword|challengeToken|code/);
  await f.request("confirm", f.confirmBody());
  assert.equal(events.length, 1);
});

test("Google, unauthenticated or non-patient requests fail before email or mutation", async () => {
  const google = fixture(); google.account({ ...patient, authProviderId: "google.com" });
  for (const action of ["send", "confirm"]) assert.equal((await google.request(action, input)).status, 403);
  assert.equal(google.emails.length, 0); assert.equal(google.calls.length, 0);
  for (const status of [401, 403]) {
    const denied = fixture({ authenticate: async () => { throw Object.assign(new Error("Access denied"), { status }); } });
    assert.equal((await denied.request("send")).status, status); assert.equal(denied.calls.length, 0);
  }
});

test("password input is validated before reauthentication and email", async () => {
  for (const patch of [{ currentPassword: "" }, { password: "weak", confirmPassword: "weak" }, { confirmPassword: "Different1!" }, { password: input.currentPassword, confirmPassword: input.currentPassword }, { password: "A1!".repeat(50) }, { currentPassword: "a".repeat(129) }]) {
    const f = fixture(); assert.equal((await f.request("send", { ...input, ...patch })).status, 400); assert.equal(f.calls.length, 0); assert.equal(f.emails.length, 0);
  }
});

test("wrong current password and different-UID reauthentication cannot authorize a change", async () => {
  const wrong = fixture(); assert.equal((await wrong.request("send", { ...input, currentPassword: "WrongPassword1!" })).status, 400); assert.equal(wrong.emails.length, 0);
  const other = fixture({ reauthenticate: async () => ({ localId: "other", idToken: "fresh" }) });
  assert.equal((await other.request("send")).response.code, "PATIENT_PASSWORD_CHANGE_ACCOUNT"); assert.equal(other.emails.length, 0);
});

test("wrong OTP and rate-limited attempts never change the password", async () => {
  const f = fixture(); await f.request("send");
  const body = { ...f.confirmBody(), code: "000000" };
  for (let index = 0; index < 5; index++) assert.equal((await f.request("confirm", body)).response.code, "PATIENT_PASSWORD_CHANGE_CODE_INVALID");
  assert.equal((await f.request("confirm", body)).status, 429);
  assert.equal(f.calls.some(call => call[0] === "update"), false); assert.equal((await f.request("confirm", f.confirmBody())).status, 410);
});

test("expired OTPs require a new code and resend invalidates the previous challenge", async () => {
  const f = fixture(); await f.request("send");
  assert.equal((await f.request("send")).status, 429); assert.equal(f.emails.length, 1);
  f.advance(30000); await f.request("send"); assert.equal(f.emails.length, 2);
  assert.equal((await f.request("confirm", f.confirmBody(0))).status, 410);
  f.advance(300000); assert.equal((await f.request("confirm", f.confirmBody(1))).response.code, "PATIENT_PASSWORD_CHANGE_CODE_EXPIRED");
  assert.equal(f.calls.some(call => call[0] === "update"), false);
});

test("the production hourly request limit applies to password-change emails", async () => {
  const f = fixture(); for (let index = 0; index < 6; index++) { assert.equal((await f.request("send")).status, 200); f.advance(30000); }
  assert.equal((await f.request("send")).status, 429); assert.equal(f.emails.length, 6);
});

test("OTP cannot be used by another UID, different email or different challenge purpose", async () => {
  for (const altered of [{ uid: "other" }, { email: "other@example.test" }]) {
    const f = fixture(); await f.request("send"); f.account({ ...patient, ...altered });
    assert.equal((await f.request("confirm", f.confirmBody())).status, 400); assert.equal(f.calls.some(call => call[0] === "update"), false);
  }
  for (const [patch, status] of [[{ purpose: "patient_signup" }, 400], [{ metadata: { uid: "other" } }, 403]]) {
    const f = fixture(); await f.request("send"); f.alterChallenge(patch);
    assert.equal((await f.request("confirm", f.confirmBody())).status, status); assert.equal(f.calls.some(call => call[0] === "update"), false);
  }
});

test("an SMTP failure invalidates its stored code and does not expose internal errors", async () => {
  const f = fixture({ sendEmail: async () => { throw new Error("private SMTP credential details"); } });
  const result = await f.request("send"); assert.equal(result.status, 503); assert.equal(Object.keys(f.store.authChallenges).length, 0);
  assert.doesNotMatch(result.response.error, /private SMTP/); assert.equal(f.calls.some(call => call[0] === "update"), false);
});

test("password reset between send and confirm invalidates the current-password proof", async () => {
  let reset = false;
  const f = fixture({ reauthenticate: async () => { if (reset) throw Object.assign(new Error("Current password changed"), { status: 400 }); return { localId: "patient", idToken: "fresh" }; } });
  await f.request("send"); reset = true; assert.equal((await f.request("confirm", f.confirmBody())).status, 400);
  assert.equal(f.calls.some(call => call[0] === "update"), false);
});

test("concurrent confirmations consume the code synchronously and have only one winner", async () => {
  const f = fixture(); await f.request("send");
  const results = await Promise.all([f.request("confirm", f.confirmBody()), f.request("confirm", f.confirmBody())]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 410]); assert.equal(f.calls.filter(call => call[0] === "update").length, 1);
});

test("invalid OTP types cannot bypass the complete six-digit input requirement", async () => {
  const f = fixture(); await f.request("send");
  for (const code of [123456, [f.emails[0].code], "12345", "abcdef", null]) assert.equal((await f.request("confirm", { ...f.confirmBody(), code })).status, 400);
  assert.equal(f.calls.some(call => call[0] === "update"), false);
});

test("malformed Firebase response or interrupted mutation returns an unconfirmed outcome, never success", async () => {
  for (const updatePassword of [async () => ({ localId: "other", idToken: "new", refreshToken: "new-refresh" }), async () => ({ localId: "patient" }), async () => { throw new TypeError("fetch interrupted"); }]) {
    const f = fixture({ updatePassword }); await f.request("send");
    const result = await f.request("confirm", f.confirmBody()); assert.equal(result.status, 503); assert.equal(result.response.code, "PATIENT_PASSWORD_CHANGE_UNCONFIRMED");
  }
});

test("shared security authentication checks revoked tokens, signed-in provider and patient access without trusting a client UID", async () => {
  const start = server.indexOf("async function authenticatePatientAccount(");
  const source = server.slice(start, server.indexOf("\n}\n", start) + 3);
  const calls = [], decoded = { uid: "patient", auth_time: 123, firebase: { sign_in_provider: "password" } };
  const user = { providerData: [{ providerId: "password", email: patient.email }] };
  const context = { Error, firebaseAdminApp: () => ({}), patientProviderId: value => ["password", "google.com"].includes(value) ? value : "",
    getAuth: () => ({ async verifyIdToken(token, revoked) { calls.push(["verify", token, revoked]); return decoded; }, async getUser(uid) { assert.equal(uid, "patient"); return user; } }),
    providerEmail: () => patient.email, async verifyPatientLogin(value) { calls.push(["patient", value]); },
  };
  vm.runInNewContext(source, context);
  const result = await context.authenticatePatientAccount({ headers: { authorization: "Bearer signed-token" }, body: { uid: "other", email: "attacker@example.test", authProviderId: "password" } });
  assert.equal(result.uid, "patient"); assert.equal(result.email, patient.email); assert.deepEqual(calls[0], ["verify", "signed-token", true]);
  assert.equal(calls[1][1].localId, "patient");
  await assert.rejects(context.authenticatePatientAccount({ headers: {}, body: {} }), cause => cause.status === 401);
  await assert.rejects(context.authenticatePatientAccount({ headers: { authorization: "Bearer signed-token" }, body: { authProviderId: "google.com" } }), cause => cause.status === 403);
  context.verifyPatientLogin = async () => { throw Object.assign(new Error("Not a patient"), { status: 403 }); };
  await assert.rejects(context.authenticatePatientAccount({ headers: { authorization: "Bearer signed-token" }, body: {} }), cause => cause.status === 403);
});
