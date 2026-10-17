"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { once } = require("node:events");
const { registerPatientAuthenticatorRoutes } = require("../src/patient-authenticator-routes");
const { writePatientAuthenticatorPolicy } = require("../src/patient-authenticator");

async function fixture(t, overrides = {}) {
  const calls = [];
  const account = { uid: "patient", email: "patient@example.test", authProviderId: "password", user: { emailVerified: true } };
  const app = express(); app.use(express.json());
  registerPatientAuthenticatorRoutes(app, {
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
  return { calls, account, async post(action, input = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/patient-auth/authenticator/${action}`, { method: "POST", headers: { Authorization: "Bearer signed-patient", "Content-Type": "application/json" }, body: JSON.stringify(input) });
    return { status: response.status, body: await response.json(), cache: response.headers.get("cache-control") };
  } };
}
test("setup verifies current account and fresh primary credential, but does not issue an app session", async t => {
  const f = await fixture(t); const result = await f.post("setup", { uid: "attacker-selected", currentPassword: "synthetic" });
  assert.equal(result.status, 200); assert.equal(result.cache, "no-store"); assert.equal(result.body.session, undefined);
  assert.deepEqual(f.calls, ["authenticate", "reauthenticate", "setup"]);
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
