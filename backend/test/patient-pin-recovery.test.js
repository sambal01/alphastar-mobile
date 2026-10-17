"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const Module = require("node:module");

test("patient PIN recovery emails an OTP and returns a patient session only after one valid use", async (t) => {
  const email = "patient@example.test";
  const uid = "patient-uid";
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "alphastar-pin-recovery-"));
  const dataFile = path.join(tempDir, "store.json");
  fs.writeFileSync(dataFile, JSON.stringify({ users: {
    [uid]: { email, role: "patient", fullName: "Test Patient" },
    "staff-uid": { email: "staff@example.test", role: "staff" },
  } }));

  const envKeys = ["NODE_ENV", "PORT", "ALPHASTAR_DATA_FILE", "SMTP_USER", "SMTP_PASS", "SMTP_HOST",
    "FIREBASE_API_KEY", "FIREBASE_DATABASE_URL", "AUTH_CODE_RESEND_SECONDS", "PATIENT_ACCOUNT_PIN_ENABLED", "PATIENT_PIN_PEPPER"];
  const priorEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    NODE_ENV: "test", PORT: "0", ALPHASTAR_DATA_FILE: dataFile,
    SMTP_USER: "sender@example.test", SMTP_PASS: "test-password", SMTP_HOST: "smtp.example.test",
    FIREBASE_API_KEY: "test-api-key", FIREBASE_DATABASE_URL: "https://test-project-default-rtdb.firebaseio.com",
    AUTH_CODE_RESEND_SECONDS: "60",
    PATIENT_ACCOUNT_PIN_ENABLED: "true", PATIENT_PIN_PEPPER: "a".repeat(64),
  });

  const sentMail = [];
  const firebaseApp = {};
  const authUser = { uid, email, disabled: false, displayName: "Test Patient", providerData: [{ providerId: "password" }] };
  let authTime = Math.floor(Date.now() / 1000);
  let customExchangeCase = "normal";
  const auth = {
    getUserByEmail: async requested => {
      if (requested !== email) throw Object.assign(new Error("No Firebase user found."), { code: "auth/user-not-found" });
      return authUser;
    },
    getUser: async requested => requested === uid ? authUser : null,
    createCustomToken: async requested => `custom-token-${requested}`,
    verifyIdToken: async token => {
      if (token === "mfa-approved-patient") return { uid, email, auth_time: authTime, firebase: { sign_in_provider: "custom" }, alphastarMfaRevision: "a".repeat(64), alphastarMfaProvider: "password" };
      if (token === "other-patient-id-token") return { uid: "other-patient", email, firebase: { sign_in_provider: "custom" } };
      if (token !== "patient-id-token") throw Object.assign(new Error("Expired"), { code: "auth/id-token-revoked" });
      return { uid, email, auth_time: authTime, firebase: { sign_in_provider: "custom" } };
    },
  };
  const remote = { users: { [uid]: { email, role: "patient" } }, staff: {} };
  const valueAt = pathName => pathName.split("/").reduce((row, key) => row?.[key], remote) || null;
  const setAt = (pathName, value) => {
    const keys = pathName.split("/"); let parent = remote;
    for (const key of keys.slice(0, -1)) parent = parent[key] ||= {};
    parent[keys.at(-1)] = structuredClone(value);
  };
  const database = { ref: pathName => ({
    get: async () => ({ val: () => structuredClone(valueAt(pathName)) }),
    once: async () => ({ val: () => structuredClone(valueAt(pathName)) }),
    on: (_event, callback) => callback(), off: () => {},
    set: async value => setAt(pathName, value),
    transaction: async update => {
      const next = update(structuredClone(valueAt(pathName)));
      if (next === undefined) return { committed: false };
      setAt(pathName, next); return { committed: true };
    },
  }) };

  const originalLoad = Module._load;
  const express = require("express");
  const nodemailer = require("nodemailer");
  const originalListen = express.application.listen;
  const originalCreateTransport = nodemailer.createTransport;
  const originalFetch = global.fetch;
  let server;
  try {
    Module._load = function (request, parent, isMain) {
      if (request === "firebase-admin/app") return { getApps: () => [firebaseApp], getApp: () => firebaseApp, initializeApp: () => firebaseApp };
      if (request === "firebase-admin/auth") return { getAuth: () => auth };
      if (request === "firebase-admin/database") return { getDatabase: () => database };
      return originalLoad.call(this, request, parent, isMain);
    };
    nodemailer.createTransport = () => ({ sendMail: async message => { sentMail.push(message); } });
    global.fetch = async (url, options = {}) => {
      if (String(url).startsWith("http://127.0.0.1:")) return originalFetch(url, options);
      if (String(url).includes("accounts:signInWithCustomToken")) {
        const input = JSON.parse(options.body);
        assert.equal(input.token, `custom-token-${uid}`);
        // Firebase's real custom-token response omits both localId and email.
        const tokens = { idToken: "patient-id-token", refreshToken: "patient-refresh", expiresIn: "3600", isNewUser: false };
        if (customExchangeCase === "wrong-uid") tokens.idToken = "other-patient-id-token";
        if (customExchangeCase === "revoked") tokens.idToken = "revoked-token";
        if (customExchangeCase === "missing-refresh") delete tokens.refreshToken;
        if (customExchangeCase === "mismatched-local-id") tokens.localId = "other-patient";
        return new Response(JSON.stringify(tokens), { status: 200 });
      }
      if (String(url).includes("firebaseio.com")) return new Response("{}", { status: 200 });
      throw new Error(`Unexpected outbound request: ${url}`);
    };
    express.application.listen = function (_port, _host, callback) {
      server = originalListen.call(this, 0, "127.0.0.1", callback);
      return server;
    };
    require("../src/server");
  } finally {
    Module._load = originalLoad;
    express.application.listen = originalListen;
  }

  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    nodemailer.createTransport = originalCreateTransport;
    global.fetch = originalFetch;
    for (const key of envKeys) {
      if (priorEnv[key] === undefined) delete process.env[key];
      else process.env[key] = priorEnv[key];
    }
    fs.unlinkSync(dataFile);
    fs.rmdirSync(tempDir);
  });
  if (!server.listening) await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (step, body, token) => {
    const response = await fetch(`${base}/api/patient-auth/pin-reset/otp/${step}`, {
      method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const pinPost = async (action, body = {}, token = "patient-id-token") => {
    const response = await fetch(`${base}/api/patient-auth/pin/${action}`, {
      method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ authProviderId: "password", ...body }),
    });
    return { status: response.status, body: await response.json() };
  };

  assert.equal((await pinPost("status", {}, "")).status, 401);
  assert.equal((await pinPost("status", {}, "revoked-token")).status, 401);
  assert.equal((await pinPost("status", { authProviderId: "google.com" })).status, 403);
  assert.deepEqual((await pinPost("status")).body, { ok: true, configured: false });
  // Request-supplied UID/email cannot choose a different owner.
  assert.equal((await pinPost("create", { pin: "012345", uid: "other-uid", email: "other@example.test" })).status, 200);
  assert.equal((await pinPost("create", { pin: "654321" })).status, 409);
  assert.deepEqual((await pinPost("status")).body, { ok: true, configured: true });
  assert.equal((await pinPost("verify", { pin: "012345" })).status, 200);
  assert.equal((await pinPost("verify", { pin: "111111" })).status, 400);
  assert.equal((await pinPost("reset", { pin: "654321" })).status, 403);
  authTime = Math.floor(Date.now() / 1000) - 301;
  assert.equal((await pinPost("create", { pin: "654321" })).body.code, "PATIENT_PIN_FRESH_LOGIN_REQUIRED");
  authTime = Math.floor(Date.now() / 1000);
  remote.users[uid].active = false;
  assert.equal((await pinPost("verify", { pin: "012345" })).status, 403);
  delete remote.users[uid].active;
  remote.users[uid].role = "staff";
  assert.equal((await pinPost("status")).status, 403);
  remote.users[uid].role = "patient";

  const staff = await post("send", { email: "staff@example.test" });
  assert.equal(staff.status, 404);
  assert.equal(sentMail.length, 0);

  const sent = await post("send", { email });
  assert.equal(sent.status, 200);
  assert.equal(sent.body.maskedEmail, "p***@example.test");
  assert.equal(sentMail.length, 1);
  assert.match(sentMail[0].subject, /PIN recovery code/);
  const code = sentMail[0].text.match(/\b\d{6}\b/)?.[0];
  assert.match(code, /^\d{6}$/);

  const wrong = await post("verify", { email, challengeToken: sent.body.challengeToken, code: "000000" === code ? "111111" : "000000" });
  assert.equal(wrong.status, 401);
  const verified = await post("verify", { email, challengeToken: sent.body.challengeToken, code });
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
  const { pinResetToken, ...recoverySession } = verified.body;
  assert.match(pinResetToken, /^[a-f0-9]{64}$/);
  assert.deepEqual(recoverySession, {
    email, idToken: "patient-id-token", localId: uid, ok: true, refreshToken: "patient-refresh",
  });
  const replay = await post("verify", { email, challengeToken: sent.body.challengeToken, code });
  assert.equal(replay.status, 410);
  assert.equal((await pinPost("reset", { pin: "654321", resetToken: pinResetToken })).status, 200);
  assert.equal((await pinPost("reset", { pin: "999999", resetToken: pinResetToken })).status, 403);
  assert.equal((await pinPost("verify", { pin: "012345" })).status, 400);
  assert.equal((await pinPost("verify", { pin: "654321" })).status, 200);
  assert.equal(Object.keys(remote.patientAccountPins).length, 1);
  assert.equal(JSON.stringify(remote.patientAccountPins).includes(pinResetToken), false);
  assert.equal(JSON.stringify(remote.patientAccountPins).includes("654321"), false);

  // Omitting localId must not weaken identity validation or issue a reset
  // grant for a mismatched/revoked token or incomplete exchange response.
  const pinsBeforeFailures = JSON.stringify(remote.patientAccountPins);
  for (const failure of ["wrong-uid", "revoked", "missing-refresh", "mismatched-local-id"]) {
    customExchangeCase = failure;
    // Clear only the test fixture's send cooldown to exercise each failure.
    const fixtureStore = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    fixtureStore.authChallengeRequests = {};
    fs.writeFileSync(dataFile, JSON.stringify(fixtureStore));
    const retry = await post("send", { email });
    assert.equal(retry.status, 200);
    const retryCode = sentMail.at(-1).text.match(/\b\d{6}\b/)[0];
    const rejected = await post("verify", { email, challengeToken: retry.body.challengeToken, code: retryCode });
    assert.equal(rejected.status, 401, failure);
    assert.equal(rejected.body.pinResetToken, undefined, failure);
    assert.equal(rejected.body.idToken, undefined, failure);
    assert.equal(JSON.stringify(remote.patientAccountPins), pinsBeforeFailures, failure);
  }

  remote.patientAuthenticator = { [uid]: { version: 1, enabled: true, revision: "a".repeat(64), provider: "password", secret: "encrypted-test-placeholder", failures: 0, blockedUntil: 0 } };
  for (const approved of [false, true]) {
    const fixtureStore = JSON.parse(fs.readFileSync(dataFile, "utf8")); fixtureStore.authChallengeRequests = {}; fs.writeFileSync(dataFile, JSON.stringify(fixtureStore));
    const retry = await post("send", { email });
    const retryCode = sentMail.at(-1).text.match(/\b\d{6}\b/)[0];
    const result = await post("verify", { email, authProviderId: "password", challengeToken: retry.body.challengeToken, code: retryCode }, approved ? "mfa-approved-patient" : undefined);
    if (!approved) { assert.equal(result.status, 401); assert.equal(result.body.pinResetToken, undefined); }
    else {
      assert.equal(result.status, 200, JSON.stringify(result.body)); assert.equal(result.body.reuseSession, true);
      assert.equal(result.body.idToken, "mfa-approved-patient"); assert.equal(result.body.refreshToken, undefined); assert.match(result.body.pinResetToken, /^[a-f0-9]{64}$/);
    }
  }
});
