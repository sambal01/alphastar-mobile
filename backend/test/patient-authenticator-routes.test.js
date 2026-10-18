"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { once } = require("node:events");
const { registerPatientAuthenticatorRoutes } = require("../src/patient-authenticator-routes");
const { writePatientAuthenticatorPolicy } = require("../src/patient-authenticator");

async function fixture(t, overrides = {}) {
  const calls = [], diagnostics = [];
  const account = { uid: "patient", email: "patient@example.test", authProviderId: "password", user: { emailVerified: true } };
  const app = express(); app.use(express.json());
  registerPatientAuthenticatorRoutes(app, {
    onError: details => diagnostics.push(details),
    authenticate: async req => { calls.push("authenticate"); assert.equal(req.headers.authorization, "Bearer signed-patient"); return account; },
    reauthenticate: async owner => { assert.equal(owner, account); calls.push("reauthenticate"); return { idToken: "fresh", refreshToken: "fresh-refresh" }; },
    service: {
      status: async () => ({ enabled: false, available: true, recoveryCodesRemaining: 0 }),
      setup: async () => { calls.push("setup"); return { secret: "test-only", setupToken: "setup" }; },
      enable: async (_, token, code) => { calls.push(["enable", token, code]); return { enabled: true, revision: "revision", recoveryCodes: ["synthetic"] }; },
      disable: async (_, token, code) => { calls.push(["disable", token, code]); return { enabled: false }; },
      verify: async (token, code) => { calls.push(["verify", token, code]); return { uid: "patient", revision: "revision" }; },
    },
    verifyFirstFactor: async () => { calls.push("revocation-and-role-check"); return account; },
    issueSession: async () => { calls.push("issue-session"); return { uid: "patient", idToken: "mfa-approved", refreshToken: "mfa-refresh" }; }, ...overrides,
  });
  const server = app.listen(0, "127.0.0.1"); await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  return { calls, account, diagnostics, async post(action, input = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/patient-auth/authenticator/${action}`, { method: "POST", headers: { Authorization: "Bearer signed-patient", "Content-Type": "application/json" }, body: JSON.stringify(input) });
    return { status: response.status, body: await response.json(), cache: response.headers.get("cache-control") };
  } };
}
test("setup verifies current account and fresh primary credential, but does not issue an app session", async t => {
  const f = await fixture(t); const result = await f.post("setup", { uid: "attacker-selected", currentPassword: "synthetic" });
  assert.equal(result.status, 200); assert.equal(result.cache, "no-store"); assert.equal(result.body.session, undefined);
  assert.deepEqual(f.calls, ["authenticate", "reauthenticate", "setup"]);
});

test("a recent server-verified Google session can generate a QR without another Google credential", async t => {
  const f = await fixture(t, { now: () => 1_000_000 });
  Object.assign(f.account, { authProviderId: "google.com", decoded: { uid: "patient", auth_time: 700, firebase: { sign_in_provider: "google.com" } } });
  const result = await f.post("setup", { useRecentSignIn: true, auth_time: 0, uid: "attacker" });
  assert.equal(result.status, 200); assert.equal(result.cache, "no-store"); assert.equal(result.body.session, undefined);
  assert.deepEqual(f.calls, ["authenticate", "setup"]);
});

test("recent setup cannot trust client times, refreshed iat, custom/password tokens, wrong UIDs or old/future auth_time", async t => {
  const f = await fixture(t, { now: () => 1_000_000 });
  f.account.authProviderId = "google.com";
  for (const decoded of [
    {}, { uid: "patient", auth_time: 699, iat: 1000, firebase: { sign_in_provider: "google.com" } },
    { uid: "patient", auth_time: 1001, firebase: { sign_in_provider: "google.com" } },
    { uid: "patient", auth_time: "1000", firebase: { sign_in_provider: "google.com" } },
    { uid: "patient", auth_time: 1000, firebase: { sign_in_provider: "custom" } },
    { uid: "patient", auth_time: 1000, firebase: { sign_in_provider: "password" } },
    { uid: "other", auth_time: 1000, firebase: { sign_in_provider: "google.com" } },
  ]) {
    f.account.decoded = decoded;
    const result = await f.post("setup", { useRecentSignIn: true, auth_time: 1000, authTime: 1000, iat: 1000 });
    assert.equal(result.status, 428); assert.equal(result.body.code, "PATIENT_AUTHENTICATOR_RECENT_LOGIN_REQUIRED");
  }
  assert.equal(f.calls.includes("setup"), false); assert.equal(f.calls.includes("reauthenticate"), false);
});

test("setup freshness does not waive authentication failures or existing disable confirmation", async t => {
  const denied = await fixture(t, { authenticate: async () => { throw Object.assign(new Error("Sign-in revoked"), { status: 401 }); } });
  assert.equal((await denied.post("setup", { useRecentSignIn: true })).status, 401); assert.equal(denied.calls.length, 0);
  const f = await fixture(t, { now: () => 1_000_000 });
  Object.assign(f.account, { authProviderId: "google.com", decoded: { uid: "patient", auth_time: 1000, firebase: { sign_in_provider: "google.com" } } });
  await f.post("disable", { useRecentSignIn: true, operationToken: "operation", code: "012345" });
  assert.ok(f.calls.includes("reauthenticate"));
});

test("storage and token-issuance failures have safe retry instructions and bounded secret-free diagnostics", async t => {
  const privateMessage = "Do not expose patient@example.test, token-private or setup-key-private";
  const f = await fixture(t, { service: { async setup() { throw Object.assign(new Error(privateMessage), { code: 7 }); } } });
  const result = await f.post("setup", { currentPassword: "password-private" });
  assert.equal(result.status, 503); assert.match(result.body.error, /generate your QR code/);
  assert.deepEqual(f.diagnostics, [{ action: "setup", stage: "setup-storage", reason: "permission-denied", errorClass: "Error" }]);
  assert.doesNotMatch(JSON.stringify({ result, diagnostics: f.diagnostics }), /patient@example|token-private|setup-key-private|password-private/);
  const issued = await fixture(t, { issueSession: async () => { throw new Error(privateMessage); } });
  const failed = await issued.post("enable", { setupToken: "setup", code: "012345" });
  assert.equal(failed.status, 503); assert.match(failed.body.error, /tap Verify again/);
  assert.equal(issued.diagnostics[0].stage, "session-issue");
});
test("wrong primary credentials and unverified email cannot enroll", async t => {
  const f = await fixture(t, { reauthenticate: async () => { throw Object.assign(new Error("Incorrect password"), { status: 400 }); } });
  assert.equal((await f.post("setup")).status, 400); assert.deepEqual(f.calls, ["authenticate"]);
  f.account.user.emailVerified = false;
  assert.equal((await f.post("setup")).body.code, "PATIENT_AUTHENTICATOR_EMAIL_UNVERIFIED");
});
test("login verifies challenge, revocation and patient role before issuing proof; a failure cannot issue a session", async t => {
  const f = await fixture(t); assert.equal((await f.post("verify", { challengeToken: "opaque", code: "012345" })).body.session.idToken, "mfa-approved");
  assert.deepEqual(f.calls, [["verify", "opaque", "012345"], "revocation-and-role-check", "issue-session"]);
  const denied = await fixture(t, { verifyFirstFactor: async () => { throw Object.assign(new Error("Account inactive"), { status: 403 }); } });
  assert.equal((await denied.post("verify", { challengeToken: "opaque", code: "012345" })).status, 403);
  assert.equal(denied.calls.includes("issue-session"), false);
});
test("disable requires fresh primary confirmation and second factor, never returns MFA-approved proof", async t => {
  const f = await fixture(t); const result = await f.post("disable", { operationToken: "operation", code: "012345" });
  assert.equal(result.body.enabled, false); assert.equal(result.body.session.uid, "patient"); assert.equal(result.body.session.idToken, "fresh");
  assert.deepEqual(f.calls, ["authenticate", "reauthenticate", ["disable", "operation", "012345"]]);
});
test("Google current-session disable delegates both proofs to the atomic service and never signs in to Google or issues tokens", async t => {
  const f = await fixture(t, { service: { async disable(account, token, code, options) {
    assert.equal(account.authProviderId, "google.com"); assert.deepEqual(options, { useCurrentSession: true });
    f.calls.push(["disable", token, code]); return { enabled: false, revision: "disabled-revision" };
  } } });
  f.account.authProviderId = "google.com";
  const result = await f.post("disable", { useCurrentSession: true, operationToken: "operation", code: "012345", uid: "other" });
  assert.equal(result.status, 200); assert.equal(result.cache, "no-store");
  assert.equal(result.body.enabled, false); assert.equal(result.body.reuseSession, true); assert.equal(result.body.session, undefined);
  assert.deepEqual(f.calls, ["authenticate", ["disable", "operation", "012345"]]);
});
test("Google session disable does not waive authentication or failed code/policy checks", async t => {
  const revoked = await fixture(t, { authenticate: async () => { throw Object.assign(new Error("Sign-in revoked"), { status: 401 }); } });
  assert.equal((await revoked.post("disable", { useCurrentSession: true, code: "012345" })).status, 401);
  for (const status of [400, 401, 429, 503]) {
    const f = await fixture(t, { service: { async disable() { throw Object.assign(new Error("Verification unavailable"), { status, code: "PATIENT_AUTHENTICATOR_REQUIRED" }); } } });
    const result = await f.post("disable", { useCurrentSession: true, code: "012345" });
    assert.equal(result.status, status); assert.equal(result.body.reuseSession, undefined); assert.equal(result.body.session, undefined);
    assert.deepEqual(f.calls, ["authenticate"]);
  }
});
test("unexpected backend exceptions are sanitized", async t => {
  const f = await fixture(t, { reauthenticate: async () => { throw new Error("Do not expose secret path or key"); } });
  const result = await f.post("setup"); assert.equal(result.status, 503); assert.doesNotMatch(JSON.stringify(result), /secret path/);
});

test("oversized or missing second-factor fields are rejected before account/database work", async t => {
  const f = await fixture(t);
  for (const code of [undefined, {}, "a".repeat(36)]) assert.equal((await f.post("verify", { challengeToken: "opaque", code })).status, 400);
  assert.equal(f.calls.length, 0);
});
test("Firestore policy generation cannot regress or re-block a completed transition", async () => {
  let saved, serial = Promise.resolve();
  const firestore = { doc: path => path, runTransaction: work => {
    const result = serial.then(() => work({ get: async () => ({ data: () => saved }), set(_, value) { saved = { ...value }; } }));
    serial = result.catch(() => {}); return result;
  } };
  const write = policy => writePatientAuthenticatorPolicy(firestore, "patient", policy);
  await write({ generation: 1, revision: "first", blocked: true }); await write({ generation: 1, revision: "first", blocked: false });
  assert.equal(await write({ generation: 1, revision: "first", blocked: true }), false); assert.equal(saved.blocked, false);
  await write({ generation: 2, revision: "second", blocked: false });
  assert.equal(await write({ generation: 1, revision: "first", blocked: false }), false); assert.equal(saved.revision, "second");
});
