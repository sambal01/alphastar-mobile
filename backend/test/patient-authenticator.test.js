"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createPatientAuthenticator } = require("../src/patient-authenticator");
const OTPAuth = require("otpauth");
const account = { uid: "patientA", email: "patient@example.test", authProviderId: "password" };
const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // RFC 6238 fictional SHA-1 test key.
function fixture(options = {}) {
  const rows = {}, policies = {}, writes = [];
  let time = 59000, failPolicy = 0, abortNext = false, serial = Promise.resolve();
  const prune = value => Array.isArray(value) ? value.map(prune) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, item]) => item != null).map(([key, item]) => [key, prune(item)])) : value;
  const getDatabase = () => ({ ref: path => ({ path, async get() { return { val: () => structuredClone(rows[path] || null) }; } }) });
  const transact = (ref, update) => {
    const task = serial.then(() => {
      const next = update(structuredClone(rows[ref.path] || null));
      if (next === undefined) return { committed: false };
      if (abortNext) { abortNext = false; return { committed: false }; }
      rows[ref.path] = prune(structuredClone(next)); return { committed: true };
    }); serial = task.catch(() => {}); return task;
  };
  const make = extra => createPatientAuthenticator({ getDatabase, transact, enabled: true, encryptionKey: "a".repeat(64), now: () => time,
    generateSecret: () => secret,
    async writePolicy(uid, policy) { writes.push([uid, policy]); if (failPolicy-- > 0) throw new Error("Synthetic policy outage"); policies[uid] = structuredClone(policy); }, ...options, ...extra });
  const service = make();
  const f = { service, rows, policies, writes, make,
    row: (uid = account.uid) => rows[`patientAuthenticator/${uid}`],
    advance(ms = 30000) { time += ms; }, time: () => time, failPolicy() { failPolicy = 1; },
    abortNext() { abortNext = true; },
    code: () => new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret), digits: 6, period: 30 }).generate({ timestamp: time }),
    async enroll(owner = account) { const setup = await service.setup(owner); return service.enable(owner, setup.setupToken, f.code()); },
    async challenge(owner = account) { return service.challenge(owner, { email: owner.email, idToken: "synthetic-first-factor", refreshToken: "synthetic-refresh" }); },
    token(row = f.row()) { return { uid: account.uid, firebase: { sign_in_provider: "custom" }, alphastarMfaRevision: row.revision, alphastarMfaProvider: account.authProviderId }; },
  };
  return f;
}

test("enrollment remains OFF before a correct RFC 6238 code; secrets, setup tokens and recovery codes are encrypted/hashed at rest", async () => {
  const f = fixture(); const setup = await f.service.setup(account);
  assert.equal(f.code(), "287082"); assert.match(setup.uri, /^otpauth:\/\/totp\/Alphastar/);
  assert.equal((await f.service.status(account)).enabled, false);
  assert.ok(!JSON.stringify(f.rows).includes(secret)); assert.ok(!JSON.stringify(f.rows).includes(setup.setupToken));
  await assert.rejects(f.service.enable(account, setup.setupToken, "wrong"), /Incorrect/);
  assert.equal(f.row().failures, 1); assert.equal(f.row().enabled, false);
  const result = await f.service.enable(account, setup.setupToken, "287082");
  assert.equal(result.enabled, true); assert.equal(result.recoveryCodes.length, 8); assert.equal(f.row().enabled, true);
  assert.ok(result.recoveryCodes.every(value => !JSON.stringify(f.rows).includes(value)));
  assert.equal(f.row().pending, undefined); assert.equal(f.policies.patientA.blocked, false);
  assert.equal(f.writes[0][1].blocked, true); assert.equal(f.writes.at(-1)[1].revision, f.row().revision);
});

test("raw first-factor tokens, forged/stale provider proof and transitions are rejected; valid custom-session proof works", async () => {
  const f = fixture(); await f.enroll();
  for (const token of [
    { uid: account.uid, firebase: { sign_in_provider: "password" } },
    { ...f.token(), firebase: { sign_in_provider: "password" } },
    { ...f.token(), alphastarMfaRevision: "forged" },
    { ...f.token(), alphastarMfaProvider: "google.com" },
  ]) await assert.rejects(f.service.assertAccess(token), error => error.code === "PATIENT_AUTHENTICATOR_REQUIRED");
  await f.service.assertAccess(f.token());
  f.row().transition = { hash: "in-progress" };
  await assert.rejects(f.service.assertAccess(f.token()), /Complete authenticator/);
});

test("login challenge withholds Firebase tokens, is encrypted, one-use and rejects a previously accepted time step", async () => {
  const f = fixture(); await f.enroll(); const challenge = await f.challenge();
  assert.equal(challenge.mfaRequired, true); assert.equal(challenge.idToken, undefined);
  assert.ok(!JSON.stringify(f.rows).includes("synthetic-first-factor"));
  await assert.rejects(f.service.verify(challenge.challengeToken, f.code()), /already-used/);
  f.advance(); const verified = await f.service.verify(challenge.challengeToken, f.code());
  assert.equal(verified.uid, account.uid); assert.equal(verified.authProviderId, "password"); assert.equal(verified.idToken, "synthetic-first-factor");
  await assert.rejects(f.service.verify(challenge.challengeToken, f.code()), /expired/);
  const second = await f.challenge(); await assert.rejects(f.service.verify(second.challengeToken, f.code()), /already-used/);
});

test("simultaneous TOTP submissions and recovery codes cannot be consumed twice", async () => {
  const f = fixture(); const enrollment = await f.enroll(); f.advance();
  const a = await f.challenge(), b = await f.challenge();
  const results = await Promise.allSettled([f.service.verify(a.challengeToken, f.code()), f.service.verify(b.challengeToken, f.code())]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  const c = await f.challenge(); const d = await f.challenge(); const recovery = enrollment.recoveryCodes[0];
  const backups = await Promise.allSettled([f.service.verify(c.challengeToken, recovery), f.service.verify(d.challengeToken, recovery)]);
  assert.equal(backups.filter(result => result.status === "fulfilled").length, 1);
  assert.equal((await f.service.status(account)).recoveryCodesRemaining, 7);
});

test("durable account attempts cannot be reset by new login challenges or server restart", async () => {
  const f = fixture(); await f.enroll(); const challenge = await f.challenge();
  for (let i = 0; i < 5; i++) await assert.rejects(f.service.verify(challenge.challengeToken, "invalid"), /Incorrect/);
  assert.equal(f.row().failures, 5);
  const restarted = f.make(); await assert.rejects(restarted.verify(challenge.challengeToken, f.code()), error => error.status === 429);
  await assert.rejects(f.challenge(), error => error.status === 429);
  f.advance(30001); await restarted.verify(challenge.challengeToken, f.code()); assert.equal(f.row().failures, 0);
});

test("five-minute setup and login expiry, UID and provider binding cannot be bypassed", async () => {
  const f = fixture(); const setup = await f.service.setup(account);
  await assert.rejects(f.service.enable({ ...account, uid: "other" }, setup.setupToken, f.code()), /expired/);
  await assert.rejects(f.service.enable({ ...account, authProviderId: "google.com" }, setup.setupToken, f.code()), /expired/);
  f.advance(300001); await assert.rejects(f.service.enable(account, setup.setupToken, f.code()), /expired/);
  await f.enroll(); const challenge = await f.challenge(); f.advance(300001);
  await assert.rejects(f.service.verify(challenge.challengeToken, f.code()), /expired/);
  await assert.rejects(f.service.challenge({ ...account, authProviderId: "google.com" }, {}), /original sign-in/);
});

test("enrollment flag OFF does not disable protection for enrolled accounts; unavailable keys never allow fallback", async () => {
  const f = fixture(); await f.enroll();
  const off = f.make({ enabled: false }); assert.equal((await off.status(account)).available, false);
  await assert.rejects(off.setup(account), error => error.status === 503);
  await assert.rejects(off.assertAccess({ uid: account.uid }), /Complete authenticator/);
  const missing = f.make({ encryptionKey: "" }); await assert.rejects(missing.challenge(account, {}), error => error.status === 503);
  const challenge = await f.challenge(); f.advance();
  const wrong = f.make({ encryptionKey: "b".repeat(64) }); await assert.rejects(wrong.verify(challenge.challengeToken, f.code()), error => error.code === "PATIENT_AUTHENTICATOR_KEY_INVALID");
});

test("interrupted policy transition blocks access and resumes only its already-approved intent after fresh login", async () => {
  const f = fixture(); const setup = await f.service.setup(account); f.failPolicy();
  await assert.rejects(f.service.enable(account, setup.setupToken, f.code()), error => error.code === "PATIENT_AUTHENTICATOR_POLICY_UNAVAILABLE" &&
    error.status === 503 && !error.message.includes("Synthetic policy outage"));
  assert.ok(f.row().transition); await assert.rejects(f.service.assertAccess({ uid: account.uid }), /Complete authenticator/);
  const challenge = await f.challenge(); assert.equal(challenge.mfaRequired, true); assert.equal(f.row().transition, undefined);
  const result = await f.service.enable(account, setup.setupToken, f.code()); assert.equal(result.recoveryCodes.length, 8);
  assert.equal(f.policies.patientA.revision, result.revision);
});

test("disable needs current second factor, changes revision, clears active secret and requires no factor thereafter", async () => {
  const f = fixture(); const result = await f.enroll(); const old = f.token();
  await assert.rejects(f.service.disable(account, "d".repeat(64), "wrong"), /Incorrect/);
  assert.equal(f.row().enabled, true); f.advance();
  const disabled = await f.service.disable(account, "d".repeat(64), f.code());
  assert.equal(disabled.enabled, false); assert.notEqual(disabled.revision, old.alphastarMfaRevision);
  assert.equal(f.row().secret == null, true); assert.equal(f.row().recoveryHashes == null, true);
  assert.equal(await f.challenge(), null); assert.equal(f.policies.patientA.enabled, false);
  assert.equal((await f.service.disable(account, "d".repeat(64), result.recoveryCodes[0])).enabled, false, "same operation is idempotent, not another disable");
});

test("an aborted transaction cannot authenticate a user or consume a proof only in memory", async () => {
  const f = fixture(); await f.enroll(); f.advance(); const challenge = await f.challenge();
  f.abortNext(); await assert.rejects(f.service.verify(challenge.challengeToken, f.code()), error => error.status === 503);
  assert.equal((await f.service.verify(challenge.challengeToken, f.code())).uid, account.uid);
});

test("unenrolled accounts keep legacy access; malformed states and path-injection UIDs fail closed", async () => {
  const f = fixture(); await f.service.assertAccess({ uid: account.uid }); assert.equal(await f.challenge(), null);
  for (const uid of ["../patientA", "patientA/other", "", "a".repeat(129)]) await assert.rejects(f.service.read(uid));
  f.rows["patientAuthenticator/patientA"] = { enabled: false }; await assert.rejects(f.service.read(account.uid), error => error.code === "PATIENT_AUTHENTICATOR_STATE_INVALID");
});
