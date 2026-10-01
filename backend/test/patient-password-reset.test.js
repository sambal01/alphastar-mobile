"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const Module = require("node:module");

test("patient password reset supports registered Auth users and uses one-time OTP and reset tokens", async (t) => {
  const email = "patient@example.test";
  const uid = "patient-uid";
  const staffEmail = "staff@example.test";
  const authOnlyEmail = "auth-only-patient@example.test";
  const authOnlyUid = "auth-only-patient-uid";
  const staleMirrorEmail = "stale-mirror@example.test";
  const staleMirrorUid = "actual-auth-patient-uid";
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "alphastar-reset-test-"));
  const dataFile = path.join(tempDir, "store.json");
  fs.writeFileSync(dataFile, JSON.stringify({ users: {
    [uid]: { email, role: "patient", fullName: "Test Patient" },
    "staff-uid": { email: staffEmail, role: "staff", fullName: "Test Staff" },
    "old-patient-uid": { email: staleMirrorEmail, role: "patient", fullName: "Old Name", accountStatus: "inactive" },
  } }));

  const envKeys = ["NODE_ENV", "PORT", "ALPHASTAR_DATA_FILE", "SMTP_USER", "SMTP_PASS", "SMTP_HOST", "AUTH_CODE_RESEND_SECONDS"];
  const priorEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    NODE_ENV: "test",
    PORT: "0",
    ALPHASTAR_DATA_FILE: dataFile,
    SMTP_USER: "sender@example.test",
    SMTP_PASS: "test-password",
    SMTP_HOST: "smtp.example.test",
    AUTH_CODE_RESEND_SECONDS: "60",
  });

  const sentMail = [];
  const updates = [];
  const firebaseApp = {};
  const authUsers = new Map([
    [email, { uid, email, disabled: false, displayName: "Test Patient" }],
    [authOnlyEmail, { uid: authOnlyUid, email: authOnlyEmail, disabled: false, displayName: "Auth Only Patient" }],
    [staleMirrorEmail, { uid: staleMirrorUid, email: staleMirrorEmail, disabled: false, displayName: "Current Auth Name" }],
  ]);
  const auth = {
    getUserByEmail: async (requestedEmail) => {
      const user = authUsers.get(requestedEmail);
      if (!user) throw Object.assign(new Error("No Firebase user found."), { code: "auth/user-not-found" });
      return user;
    },
    updateUser: async (requestedUid, patch) => {
      updates.push({ uid: requestedUid, patch });
      return { uid: requestedUid, ...patch };
    },
  };
  const database = { ref: () => ({
    get: async () => ({ val: () => null }),
    once: async () => ({ val: () => null }),
  }) };

  const originalLoad = Module._load;
  const express = require("express");
  const nodemailer = require("nodemailer");
  const originalListen = express.application.listen;
  const originalCreateTransport = nodemailer.createTransport;
  let server;
  try {
    Module._load = function (request, parent, isMain) {
      if (request === "firebase-admin/app") {
        return { getApps: () => [firebaseApp], getApp: () => firebaseApp, initializeApp: () => firebaseApp };
      }
      if (request === "firebase-admin/auth") return { getAuth: () => auth };
      if (request === "firebase-admin/database") return { getDatabase: () => database };
      return originalLoad.call(this, request, parent, isMain);
    };
    nodemailer.createTransport = () => ({ sendMail: async (message) => { sentMail.push(message); } });
    express.application.listen = function (_port, _host, callback) {
      server = originalListen.call(this, 0, "127.0.0.1", callback);
      return server;
    };
    require("../src/server");
  } finally {
    Module._load = originalLoad;
    express.application.listen = originalListen;
  }

  const restore = async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    nodemailer.createTransport = originalCreateTransport;
    for (const key of envKeys) {
      if (priorEnv[key] === undefined) delete process.env[key];
      else process.env[key] = priorEnv[key];
    }
    fs.unlinkSync(dataFile);
    fs.rmdirSync(tempDir);
  };
  t.after(restore);
  if (!server.listening) await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (step, body) => {
    const response = await fetch(`${base}/api/patient-auth/password-reset/otp/${step}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };

  const unknown = await post("send", { email: "unknown@example.test" });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error, "Your email is not registered. This account does not exist in the Alphastar mobile app.");
  assert.equal(sentMail.length, 0);

  const staff = await post("send", { email: staffEmail });
  assert.equal(staff.status, 404);
  assert.equal(sentMail.length, 0);

  const sent = await post("send", { email });
  assert.equal(sent.status, 200);
  assert.equal(sent.body.ok, true);
  assert.match(sent.body.challengeToken, /^challenge_/);
  assert.ok(sent.body.expiresAt);
  assert.ok(sent.body.resendAfterSeconds >= 1);
  assert.equal(sentMail.length, 1);
  assert.equal(sentMail[0].attachments, undefined);
  assert.match(sentMail[0].html, /Send Verification<\/span><br>Code/);
  assert.match(sentMail[0].html, /white-space:nowrap;">Send Verification<\/span><br>Code/);
  assert.match(sentMail[0].html, /max-width:480px/);
  assert.match(sentMail[0].html, /alphastarlogo\.png/);
  assert.match(sentMail[0].html, /width="100%"[^>]*border:3px solid #3a3a3a/);
  assert.match(sentMail[0].html, /height:2px;background:#0f8f82;margin:28px 0 20px/);
  assert.match(sentMail[0].html, /margin:0 0 20px;color:#dedede;font-size:16px/);
  assert.match(sentMail[0].html, /padding:0 0 12px;color:#bcbcbc;font-size:14px[^>]*>Verification Code/);
  assert.match(sentMail[0].html, /<td align="center" style="padding:0 32px;color:#0f8f82;font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:800;line-height:28px;letter-spacing:1\.5px;">/);
  assert.match(sentMail[0].html, /<td align="center" style="padding:38px 64px 20px;">/);
  assert.match(sentMail[0].html, /#0f8f82/);
  assert.doesNotMatch(sentMail[0].html, /#2f8ee8/);
  assert.match(sentMail[0].html, /width="86" height="86"/);
  // The greeting and instructions are the two body paragraphs; the footer is 14px.
  assert.equal((sentMail[0].html.match(/font-size:16px/g) || []).length, 2);
  assert.doesNotMatch(sentMail[0].html, />ALPHASTAR<\/td>/);
  assert.doesNotMatch(sentMail[0].html, /text-align:justify/);
  assert.match(sentMail[0].html, /border:3px solid #3a3a3a/);
  const code = sentMail[0].text.match(/\b\d{6}\b/)?.[0];
  assert.match(code, /^\d{6}$/);
  assert.ok(!JSON.stringify(sent.body).includes(code));
  const savedChallenge = JSON.parse(fs.readFileSync(dataFile, "utf8")).authChallenges[sent.body.challengeToken];
  assert.ok(savedChallenge.codeHash);
  assert.ok(!JSON.stringify(savedChallenge).includes(code));

  const immediateResend = await post("send", { email });
  assert.equal(immediateResend.status, 429);
  assert.equal(sentMail.length, 1);

  const wrongEmail = await post("verify", { email: "other@example.test", challengeToken: sent.body.challengeToken, code });
  assert.equal(wrongEmail.status, 400);
  const wrongCode = await post("verify", { email, challengeToken: sent.body.challengeToken, code: "000000" === code ? "111111" : "000000" });
  assert.equal(wrongCode.status, 401);
  const verified = await post("verify", { email, challengeToken: sent.body.challengeToken, code });
  assert.equal(verified.status, 200);
  assert.match(verified.body.resetToken, /^registration_/);
  const replayCode = await post("verify", { email, challengeToken: sent.body.challengeToken, code });
  assert.equal(replayCode.status, 410);

  const input = { email, resetToken: verified.body.resetToken, password: "NewPassword1!", confirmPassword: "NewPassword1!" };
  const mismatch = await post("confirm", { ...input, confirmPassword: "DifferentPassword1!" });
  assert.equal(mismatch.status, 400);
  assert.equal(updates.length, 0);
  const confirmed = await post("confirm", input);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.ok, true);
  assert.deepEqual(updates, [{ uid, patch: { password: input.password } }]);
  const replayToken = await post("confirm", input);
  assert.equal(replayToken.status, 401);
  assert.equal(updates.length, 1);

  const authOnlyPatientReset = await post("send", { email: authOnlyEmail });
  assert.equal(authOnlyPatientReset.status, 200);
  assert.equal(sentMail.length, 2);
  assert.equal(sentMail[1].to, authOnlyEmail);
  const authOnlyCode = sentMail[1].text.match(/\b\d{6}\b/)?.[0];
  const authOnlyVerified = await post("verify", {
    email: authOnlyEmail,
    challengeToken: authOnlyPatientReset.body.challengeToken,
    code: authOnlyCode,
  });
  assert.equal(authOnlyVerified.status, 200);
  const authOnlyPassword = await post("confirm", {
    email: authOnlyEmail,
    resetToken: authOnlyVerified.body.resetToken,
    password: "AnotherPassword1!",
    confirmPassword: "AnotherPassword1!",
  });
  assert.equal(authOnlyPassword.status, 200);
  assert.equal(updates[1].uid, authOnlyUid);

  const staleMirrorReset = await post("send", { email: staleMirrorEmail });
  assert.equal(staleMirrorReset.status, 200);
  assert.equal(sentMail[2].to, staleMirrorEmail);
  assert.match(sentMail[2].html, /Current Auth Name!/);
  const staleMirrorCode = sentMail[2].text.match(/\b\d{6}\b/)?.[0];
  const staleMirrorVerified = await post("verify", {
    email: staleMirrorEmail,
    challengeToken: staleMirrorReset.body.challengeToken,
    code: staleMirrorCode,
  });
  assert.equal(staleMirrorVerified.status, 200);
  const staleMirrorPassword = await post("confirm", {
    email: staleMirrorEmail,
    resetToken: staleMirrorVerified.body.resetToken,
    password: "RecoveredPassword1!",
    confirmPassword: "RecoveredPassword1!",
  });
  assert.equal(staleMirrorPassword.status, 200);
  assert.equal(updates[2].uid, staleMirrorUid);
});
