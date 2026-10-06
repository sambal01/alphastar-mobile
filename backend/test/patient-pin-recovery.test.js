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
    "FIREBASE_API_KEY", "FIREBASE_DATABASE_URL", "AUTH_CODE_RESEND_SECONDS"];
  const priorEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    NODE_ENV: "test", PORT: "0", ALPHASTAR_DATA_FILE: dataFile,
    SMTP_USER: "sender@example.test", SMTP_PASS: "test-password", SMTP_HOST: "smtp.example.test",
    FIREBASE_API_KEY: "test-api-key", FIREBASE_DATABASE_URL: "https://test-project-default-rtdb.firebaseio.com",
    AUTH_CODE_RESEND_SECONDS: "60",
  });

  const sentMail = [];
  const firebaseApp = {};
  const authUser = { uid, email, disabled: false, displayName: "Test Patient", providerData: [{ providerId: "password" }] };
  const auth = {
    getUserByEmail: async requested => {
      if (requested !== email) throw Object.assign(new Error("No Firebase user found."), { code: "auth/user-not-found" });
      return authUser;
    },
    getUser: async requested => requested === uid ? authUser : null,
    createCustomToken: async requested => `custom-token-${requested}`,
    verifyIdToken: async token => ({ uid, email, token }),
  };
  const database = { ref: pathName => ({
    get: async () => ({ val: () => pathName === "users" ? { [uid]: { email, role: "patient" } } : {} }),
    once: async () => ({ val: () => pathName === "users" ? { [uid]: { email, role: "patient" } } : {} }),
    set: async () => undefined,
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
        return new Response(JSON.stringify({ email, idToken: "patient-id-token", refreshToken: "patient-refresh", localId: uid }), { status: 200 });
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
  const post = async (step, body) => {
    const response = await fetch(`${base}/api/patient-auth/pin-reset/otp/${step}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };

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
  assert.deepEqual(verified.body, {
    email, idToken: "patient-id-token", localId: uid, ok: true, refreshToken: "patient-refresh",
  });
  const replay = await post("verify", { email, challengeToken: sent.body.challengeToken, code });
  assert.equal(replay.status, 410);
});
