"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");
const { once } = require("node:events");
const { providerRegistryKey, legacyRegistryKey } = require("../src/patient-provider-identity");

test("separated patient providers isolate same-email registration, login and recovery through real HTTP routes", async t => {
  const email = "shared@gmail.com";
  const reverseEmail = "reverse@gmail.com";
  const originalUid = "original-password";
  const googleUid = "separate-google";
  const reverseGoogleUid = "reverse-google";
  const password = "TestPassword1!";
  const original = { email, role: "patient", fullName: "Original Patient", phone: "09123456789" };
  const remote = {
    users: { [originalUid]: { ...original } },
    patientProfiles: { [originalUid]: { ...original, userId: originalUid, address: "Original address", patientNumber: "KEEP-123" } },
    appointments: { visit: { userId: originalUid, privateDetail: "original only" } },
    medicalRecords: { record: { userId: originalUid, privateDetail: "original only" } },
    emailRegistry: { [legacyRegistryKey(email)]: { uid: originalUid } },
  };
  const untouchedRecords = JSON.stringify({ appointments: remote.appointments, medicalRecords: remote.medicalRecords });
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "alphastar-provider-separation-"));
  const dataFile = path.join(tempDir, "store.json");
  fs.writeFileSync(dataFile, JSON.stringify(remote));
  const env = {
    NODE_ENV: "test", PORT: "0", ALPHASTAR_DATA_FILE: dataFile,
    PATIENT_SEPARATE_AUTH_PROVIDERS: "true", EMAIL_PROVIDER: "smtp",
    SMTP_USER: "sender@example.test", SMTP_PASS: "test-password", SMTP_HOST: "smtp.example.test",
    FIREBASE_API_KEY: "test-key", FIREBASE_PROJECT_ID: "test-project",
    FIREBASE_DATABASE_URL: "https://test-project-default-rtdb.firebaseio.com", AUTH_CODE_RESEND_SECONDS: "1",
  };
  const prior = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  const sent = [];
  const updates = [];
  const identities = new Map([
    [originalUid, { uid: originalUid, email, providerData: [{ providerId: "password", email }], password }],
    [googleUid, { uid: googleUid, providerData: [{ providerId: "google.com", email }] }],
    [reverseGoogleUid, { uid: reverseGoogleUid, providerData: [{ providerId: "google.com", uid: "reverse-google-subject" }] }],
  ]);
  const claims = new Map();
  const credentials = (uid, provider) => {
    const user = identities.get(uid);
    const idToken = `test-${uid}-${provider}`;
    claims.set(idToken, { uid, ...(user.email ? { email: user.email } : {}), firebase: { sign_in_provider: provider } });
    return { localId: uid, idToken, refreshToken: `refresh-${uid}`, ...(user.email ? { email: user.email } : {}) };
  };
  const missing = () => Object.assign(new Error("Not found"), { code: "auth/user-not-found" });
  const auth = {
    getUser: async uid => { if (!identities.has(uid)) throw missing(); return identities.get(uid); },
    getUserByEmail: async requested => {
      const user = [...identities.values()].find(value => value.email === requested);
      if (!user) throw missing();
      return user;
    },
    verifyIdToken: async token => { if (!claims.has(token)) throw missing(); return claims.get(token); },
    createCustomToken: async uid => `custom-${uid}`,
    updateUser: async (uid, patch) => { updates.push({ uid, patch }); Object.assign(identities.get(uid), patch); },
  };
  const valueAt = name => name.split("/").reduce((value, key) => value?.[key], remote);
  const setAt = (name, value) => {
    const keys = name.split("/");
    let parent = remote;
    for (const key of keys.slice(0, -1)) parent = parent[key] ||= {};
    parent[keys.at(-1)] = structuredClone(value);
  };
  const database = { ref: name => ({
    get: async () => ({ val: () => structuredClone(valueAt(name) || null) }),
    once: async () => ({ val: () => structuredClone(valueAt(name) || null) }),
    set: async value => setAt(name, value),
    transaction: async updater => {
      const value = updater(structuredClone(valueAt(name) || null));
      if (value === undefined) return { committed: false };
      setAt(name, value);
      return { committed: true };
    },
  }) };
  const app = { options: { credential: { getAccessToken: async () => ({ access_token: "test-access" }) } } };
  const express = require("express");
  const nodemailer = require("nodemailer");
  const originalLoad = Module._load;
  const originalListen = express.application.listen;
  const originalTransport = nodemailer.createTransport;
  const originalFetch = global.fetch;
  let allowDuplicateEmails = false;
  let googleExchanges = 0;
  let server;
  try {
    Module._load = function (request, parent, isMain) {
      if (request === "firebase-admin/app") return { getApps: () => [app], getApp: () => app };
      if (request === "firebase-admin/auth") return { getAuth: () => auth };
      if (request === "firebase-admin/database") return { getDatabase: () => database };
      return originalLoad.call(this, request, parent, isMain);
    };
    nodemailer.createTransport = () => ({ sendMail: async message => { sent.push(message); } });
    global.fetch = async (url, input = {}) => {
      if (String(url).startsWith("http://127.0.0.1:")) return originalFetch(url, input);
      if (String(url).includes("/admin/v2/projects/")) {
        assert.equal(input.headers.Authorization, "Bearer test-access");
        return Response.json({ signIn: { allowDuplicateEmails } });
      }
      const body = input.body ? JSON.parse(input.body) : {};
      if (String(url).includes("accounts:signInWithIdp")) {
        googleExchanges++;
        const uid = new URLSearchParams(body.postBody).get("id_token");
        return Response.json({ ...credentials(uid, "google.com"), providerId: "google.com", emailVerified: true,
          ...(uid === reverseGoogleUid ? { rawUserInfo: JSON.stringify({ sub: "reverse-google-subject", email: reverseEmail, email_verified: true }) } : {}) });
      }
      if (String(url).includes("accounts:lookup")) {
        const uid = claims.get(body.idToken)?.uid;
        const user = identities.get(uid);
        return Response.json({ users: [{ localId: uid, ...(user.email ? { email: user.email } : {}),
          providerUserInfo: user.providerData }] });
      }
      if (String(url).includes("accounts:signInWithPassword")) {
        const user = [...identities.values()].find(value => value.email === body.email && value.password === body.password);
        return user ? Response.json(credentials(user.uid, "password")) : Response.json({ error: { message: "INVALID_LOGIN_CREDENTIALS" } }, { status: 400 });
      }
      if (String(url).includes("accounts:signUp")) {
        if (body.email === "legacy-google@gmail.com") {
          return Response.json({ error: { message: "EMAIL_EXISTS" } }, { status: 400 });
        }
        const uid = "reverse-password";
        identities.set(uid, { uid, email: body.email, password: body.password, providerData: [{ providerId: "password", email: body.email }] });
        return Response.json(credentials(uid, "password"));
      }
      if (String(url).includes("accounts:signInWithCustomToken")) {
        const { localId, email, ...tokens } = credentials(body.token.slice("custom-".length), "custom");
        return Response.json(tokens);
      }
      if (String(url).includes("firebaseio.com")) {
        const name = new URL(String(url)).pathname.slice(1).replace(/\.json$/, "");
        return Response.json(valueAt(name) || null);
      }
      throw Error(`Unexpected outbound request: ${url}`);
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
    nodemailer.createTransport = originalTransport;
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(prior)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    fs.unlinkSync(dataFile);
    fs.rmdirSync(tempDir);
  });
  if (!server.listening) await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const post = async (route, body, token) => {
    const response = await originalFetch(`${base}${route}`, { method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  const codeFromMail = () => sent.at(-1).text.match(/\b\d{6}\b/)[0];

  await t.test("old Firebase linking configuration blocks Google before any credential exchange", async () => {
    const response = await post("/patient-auth/google/sign-in", { googleIdToken: googleUid });
    assert.equal(response.status, 503);
    assert.equal(response.body.code, "PATIENT_PROVIDER_SEPARATION_NOT_READY");
    assert.equal(googleExchanges, 0);
  });
  allowDuplicateEmails = true;
  await t.test("same Gmail Google registration starts blank while original profile stays intact", async () => {
    const login = await post("/patient-auth/google/sign-in", { googleIdToken: googleUid });
    assert.equal(login.status, 200, JSON.stringify(login.body));
    assert.equal(login.body.localId, googleUid);
    assert.equal(login.body.requiresProfile, true);
    assert.equal(login.body.fullName, "");
    assert.equal(remote.users[googleUid], undefined);
    const complete = await post("/patient-auth/google/complete", { fullName: "Google Patient", phone: "09987654321" }, login.body.idToken);
    assert.equal(complete.status, 200, JSON.stringify(complete.body));
    assert.equal(remote.users[originalUid].fullName, "Original Patient");
    assert.equal(remote.patientProfiles[originalUid].patientNumber, "KEEP-123");
    assert.equal(remote.patientProfiles[originalUid].address, "Original address");
    assert.equal(remote.users[googleUid].fullName, "Google Patient");
    assert.equal(remote.patientProfiles[googleUid].address, undefined);
    assert.equal(remote.emailRegistry[legacyRegistryKey(email)].uid, originalUid);
    assert.equal(remote.emailRegistry[providerRegistryKey(email, "google.com")].uid, googleUid);
  });
  await t.test("each sign-in method returns its own UID with distinct profile data", async () => {
    // Simulate successful mobile profile saves while the backend still has
    // the original signup details. These edits must survive sign-in/recovery.
    Object.assign(remote.patientProfiles[originalUid], {
      fullName: "Edited Password Patient", address: "Saved password address", village: "Saved Village",
      birthDate: "1990-01-02", gender: "Female", allergies: "Saved allergies", zipCode: "1860",
      profilePhotoUrl: "https://photos.example.test/password.jpg", profilePhotoPath: "patients/password/photo.jpg",
    });
    Object.assign(remote.patientProfiles[googleUid], {
      address: "Saved Google address", village: "Google Village", zipCode: "1870",
      profilePhotoUrl: "https://photos.example.test/google.jpg", conditions: "Saved Google conditions",
    });
    // A Render restart/redeploy can discard its local files. Only Firebase is
    // the durable account data source; empty local mirrors must not reset it.
    const local = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    local.patientProfiles = {};
    fs.writeFileSync(dataFile, JSON.stringify(local));
    const originalLogin = await post("/auth/login", { email, password, audience: "patient" });
    const googleLogin = await post("/patient-auth/google/sign-in", { googleIdToken: googleUid });
    assert.equal(originalLogin.status, 200, JSON.stringify(originalLogin.body));
    assert.equal(originalLogin.body.localId, originalUid);
    assert.equal(googleLogin.status, 200, JSON.stringify(googleLogin.body));
    assert.equal(googleLogin.body.localId, googleUid);
    assert.equal(googleLogin.body.fullName, "Google Patient");
    assert.equal(googleLogin.body.requiresProfile, false);
    assert.equal(remote.patientProfiles[originalUid].fullName, "Edited Password Patient");
    assert.equal(remote.patientProfiles[originalUid].address, "Saved password address");
    assert.equal(remote.patientProfiles[originalUid].allergies, "Saved allergies");
    assert.equal(remote.patientProfiles[originalUid].profilePhotoUrl, "https://photos.example.test/password.jpg");
    assert.equal(remote.patientProfiles[originalUid].patientNumber, "KEEP-123");
    assert.equal(remote.patientProfiles[googleUid].address, "Saved Google address");
    assert.equal(remote.patientProfiles[googleUid].conditions, "Saved Google conditions");
    assert.equal(remote.patientProfiles[googleUid].profilePhotoUrl, "https://photos.example.test/google.jpg");
    assert.equal(JSON.stringify({ appointments: remote.appointments, medicalRecords: remote.medicalRecords }), untouchedRecords);
  });
  await t.test("same-email PIN recovery challenges cannot cross providers or UIDs", async () => {
    const pass = await post("/patient-auth/pin-reset/otp/send", { email, authProviderId: "password", patientUid: originalUid });
    const passwordCode = codeFromMail();
    assert.equal(pass.status, 200, JSON.stringify(pass.body));
    const google = await post("/patient-auth/pin-reset/otp/send", { email, authProviderId: "google.com", patientUid: googleUid });
    const googleCode = codeFromMail();
    assert.equal(google.status, 200, JSON.stringify(google.body));
    const cross = await post("/patient-auth/pin-reset/otp/verify", { email, authProviderId: "google.com", patientUid: googleUid, challengeToken: pass.body.challengeToken, code: passwordCode });
    assert.notEqual(cross.status, 200);
    const recoveredPassword = await post("/patient-auth/pin-reset/otp/verify", { email, authProviderId: "password", patientUid: originalUid, challengeToken: pass.body.challengeToken, code: passwordCode });
    assert.equal(recoveredPassword.status, 200, JSON.stringify(recoveredPassword.body));
    assert.equal(recoveredPassword.body.localId, originalUid);
    const recoveredGoogle = await post("/patient-auth/pin-reset/otp/verify", { email, authProviderId: "google.com", patientUid: googleUid, challengeToken: google.body.challengeToken, code: googleCode });
    assert.equal(recoveredGoogle.status, 200, JSON.stringify(recoveredGoogle.body));
    assert.equal(recoveredGoogle.body.localId, googleUid);
    assert.equal(recoveredGoogle.body.authProviderId, "google.com");
    assert.equal(remote.patientProfiles[originalUid].fullName, "Edited Password Patient");
    assert.equal(remote.patientProfiles[originalUid].address, "Saved password address");
    assert.equal(remote.patientProfiles[originalUid].allergies, "Saved allergies");
    assert.equal(remote.patientProfiles[originalUid].profilePhotoUrl, "https://photos.example.test/password.jpg");
    assert.equal(remote.patientProfiles[googleUid].address, "Saved Google address");
    assert.equal(remote.patientProfiles[googleUid].profilePhotoUrl, "https://photos.example.test/google.jpg");
    assert.equal(JSON.stringify({ appointments: remote.appointments, medicalRecords: remote.medicalRecords }), untouchedRecords);
    const wrongUid = await post("/patient-auth/pin-reset/otp/send", { email, authProviderId: "password", patientUid: googleUid });
    assert.equal(wrongUid.status, 409);
    const oldApk = await post("/patient-auth/pin-reset/otp/send", { email });
    assert.equal(oldApk.status, 409);
    assert.equal(oldApk.body.code, "PATIENT_PIN_RECOVERY_APP_UPDATE_REQUIRED");
  });
  await t.test("Google-first then password registration creates another UID without touching Google details", async () => {
    const google = await post("/patient-auth/google/sign-in", { googleIdToken: reverseGoogleUid });
    const complete = await post("/patient-auth/google/complete", { fullName: "Google First", phone: "09123456789" }, google.body.idToken);
    assert.equal(complete.status, 200, JSON.stringify(complete.body));
    const noPassword = await post("/patient-auth/password-reset/otp/send", { email: reverseEmail });
    assert.equal(noPassword.status, 404);
    const started = await post("/patient-auth/signup-code/start", { email: reverseEmail, fullName: "Password Second", phone: "09123456789" });
    assert.equal(started.status, 200, JSON.stringify(started.body));
    const verified = await post("/patient-auth/signup-code/verify", { email: reverseEmail, challengeToken: started.body.challengeToken, code: codeFromMail() });
    assert.equal(verified.status, 200);
    const signup = await post("/patient-auth/signup", { email: reverseEmail, fullName: "Password Second", phone: "09123456789", password, registrationToken: verified.body.registrationToken });
    assert.equal(signup.status, 201, JSON.stringify(signup.body));
    assert.equal(signup.body.localId, "reverse-password");
    assert.equal(remote.users[reverseGoogleUid].fullName, "Google First");
    assert.equal(remote.emailRegistry[providerRegistryKey(reverseEmail, "password")].uid, "reverse-password");
    const duplicate = await post("/patient-auth/signup-code/start", { email: reverseEmail, fullName: "Duplicate", phone: "09123456789" });
    assert.equal(duplicate.status, 409);
  });
  await t.test("password recovery updates only the password UID, not its same-email Google identity", async () => {
    const started = await post("/patient-auth/password-reset/otp/send", { email });
    assert.equal(started.status, 200, JSON.stringify(started.body));
    const verified = await post("/patient-auth/password-reset/otp/verify", { email, challengeToken: started.body.challengeToken, code: codeFromMail() });
    assert.equal(verified.status, 200);
    const changed = await post("/patient-auth/password-reset/otp/confirm", { email, resetToken: verified.body.resetToken, password: "NewPassword1!", confirmPassword: "NewPassword1!" });
    assert.equal(changed.status, 200, JSON.stringify(changed.body));
    assert.ok(updates.some(value => value.uid === originalUid && value.patch.password === "NewPassword1!"));
    assert.equal(updates.some(value => value.uid === googleUid), false);
    assert.equal(identities.get(googleUid).password, undefined);
  });
  await t.test("a legacy Google primary-email collision asks for review rather than adding a password to its UID", async () => {
    const legacyEmail = "legacy-google@gmail.com";
    const legacyUid = "legacy-google";
    identities.set(legacyUid, { uid: legacyUid, email: legacyEmail, providerData: [{ providerId: "google.com", email: legacyEmail }] });
    remote.users[legacyUid] = { email: legacyEmail, role: "patient", authProviderId: "google.com", fullName: "Keep Google Profile" };
    const before = JSON.stringify(remote.users[legacyUid]);
    const started = await post("/patient-auth/signup-code/start", { email: legacyEmail, fullName: "Separate Password Profile", phone: "09123456789" });
    assert.equal(started.status, 200, JSON.stringify(started.body));
    const verified = await post("/patient-auth/signup-code/verify", { email: legacyEmail, challengeToken: started.body.challengeToken, code: codeFromMail() });
    const signup = await post("/patient-auth/signup", { email: legacyEmail, fullName: "Separate Password Profile", phone: "09123456789", password, registrationToken: verified.body.registrationToken });
    assert.equal(signup.status, 409, JSON.stringify(signup.body));
    assert.equal(signup.body.code, "PATIENT_LINKED_ACCOUNT_REQUIRES_MIGRATION");
    assert.equal(identities.get(legacyUid).password, undefined);
    assert.equal(JSON.stringify(remote.users[legacyUid]), before);
  });
  await t.test("already-linked identities cannot enter or overwrite the password profile through Google", async () => {
    identities.get(originalUid).providerData.push({ providerId: "google.com", email });
    const blocked = await post("/patient-auth/google/sign-in", { googleIdToken: originalUid });
    assert.equal(blocked.status, 409, JSON.stringify(blocked.body));
    assert.equal(blocked.body.code, "PATIENT_LINKED_ACCOUNT_REQUIRES_MIGRATION");
    const login = await post("/auth/login", { email, password: "NewPassword1!", audience: "patient" });
    assert.equal(login.status, 200, JSON.stringify(login.body));
    assert.equal(login.body.localId, originalUid);
    assert.equal(remote.users[originalUid].authProviderId, "password");
    assert.equal(JSON.stringify({ appointments: remote.appointments, medicalRecords: remote.medicalRecords }), untouchedRecords);
  });
});
