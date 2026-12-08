"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { findStaffAccount, verifyPatientSignInAccess } = require("../src/patient-auth-access");
const { registrationPhoneError } = require("../src/registration-phone");

const identity = { uid: "patient-uid", email: "patient@example.test", idToken: "verified-test-token" };
const patient = { email: identity.email, role: "patient", fullName: "Test Patient", phone: "09123456789" };

function fixture(config = {}) {
  const collections = config.collections || { users: { [identity.uid]: { ...patient } }, staff: {} };
  const local = config.local || {};
  const reads = [];
  const auth = {
    verifyIdToken: async (token, checkRevoked) => {
      assert.equal(token, identity.idToken);
      assert.equal(checkRevoked, true);
      if (config.tokenFailure) throw config.tokenFailure;
      return { uid: identity.uid, email: identity.email, ...config.tokenClaims };
    },
    getUser: async (uid) => {
      assert.equal(uid, identity.uid);
      if (config.authFailure) throw new Error("Auth unavailable");
      return { uid, email: identity.email, ...config.authUser };
    },
  };
  const options = {
    databaseConfigured: config.databaseConfigured ?? true,
    getFirebaseApp: () => config.noAdmin ? null : {},
    getAuth: () => auth,
    getDatabase: () => ({ ref: (name) => ({ get: async () => {
      reads.push(name);
      if (config.databaseFailure) throw new Error("Database unavailable");
      return { val: () => collections[name] ?? null };
    } }) }),
    readStore: () => local,
  };
  return { collections, local, reads, verify: (value = identity) => verifyPatientSignInAccess(value, options) };
}

test("new and existing patients pass verified UID checks", async () => {
  const fresh = fixture({ collections: {} });
  assert.equal((await fresh.verify()).user, null);
  const existing = fixture();
  assert.equal((await existing.verify()).user, existing.collections.users[identity.uid]);
  assert.deepEqual(existing.reads.sort(), ["staff", "users"]);
});

test("contact and patient addresses do not identify a staff login", async () => {
  for (const field of ["contactEmail", "patientEmail"]) {
    const staff = { email: "staff@example.test", [field]: identity.email, role: "staff" };
    const f = fixture({
      collections: { users: { [identity.uid]: patient, employee: staff }, staff: { employee: staff } },
      local: { users: { employee: staff }, staff: { employee: staff } },
    });
    assert.equal(findStaffAccount(f.collections, identity.email), null);
    await f.verify();
  }
});

test("every supported staff role and conflicting privileged role field remain blocked", async () => {
  for (const role of ["admin", "staff", "doctor", "nurse", "receptionist"]) {
    for (const field of ["role", "accountRole", "userRole"]) {
      const user = { ...patient, [field]: ` ${role.toUpperCase()} ` };
      await assert.rejects(fixture({ collections: { users: { [identity.uid]: user } } }).verify(),
        { status: 403, code: "PATIENT_STAFF_ACCOUNT" });
    }
  }
});

test("UID staff membership blocks staff even without an email or role", async () => {
  for (const staff of [{ [identity.uid]: {} }, { legacy: { userId: identity.uid } }, { legacy: { uid: identity.uid } }]) {
    await assert.rejects(fixture({ collections: { users: { [identity.uid]: patient }, staff } }).verify(),
      { status: 403, code: "PATIENT_STAFF_ACCOUNT" });
  }
});

test("signed and current Auth privilege claims block mobile patient login", async () => {
  for (const claims of [{ admin: true }, { staff: true }, { role: "admin" }, { role: "patient", accountRole: "staff" }]) {
    await assert.rejects(fixture({ tokenClaims: claims }).verify(), { status: 403, code: "PATIENT_STAFF_ACCOUNT" });
    await assert.rejects(fixture({ authUser: { customClaims: claims } }).verify(), { status: 403, code: "PATIENT_STAFF_ACCOUNT" });
  }
});

test("ambiguous canonical email ownership and local staff evidence remain blocked", async () => {
  for (const field of ["email", "normalizedEmail", "userEmail"]) {
    for (const source of ["remote", "local"]) {
      const staff = { [field]: ` ${identity.email.toUpperCase()} `, role: "staff" };
      const config = source === "local" ? { local: { users: { oldUid: staff } } }
        : { collections: { users: { [identity.uid]: patient, otherUid: staff } } };
      await assert.rejects(fixture(config).verify(), { status: 403, code: "PATIENT_STAFF_ACCOUNT" });
    }
  }
  await assert.rejects(fixture({ local: { staff: { [identity.uid]: {} } } }).verify(), { status: 403 });
});

test("inactive patients and mismatched identities are denied", async () => {
  for (const state of [{ disabled: true }, { active: false }, { deletedAt: "2026-01-01" }, { status: "suspended" }]) {
    await assert.rejects(fixture({ collections: { users: { [identity.uid]: { ...patient, ...state } } } }).verify(),
      { status: 403, code: "PATIENT_INACTIVE" });
  }
  await assert.rejects(fixture({ authUser: { disabled: true } }).verify(), { status: 403 });
  await assert.rejects(fixture({ tokenClaims: { uid: "somebody-else" } }).verify(), { status: 401 });
  await assert.rejects(fixture({ tokenClaims: { email: "another@example.test" } }).verify(), { status: 401 });
});

test("verification failures never fall back to a patient classification", async () => {
  for (const config of [{ noAdmin: true }, { databaseConfigured: false }, { databaseFailure: true },
    { authFailure: true }, { tokenFailure: new Error("Network failure") }]) {
    await assert.rejects(fixture(config).verify(), { status: 503, code: "PATIENT_SIGN_IN_UNAVAILABLE" });
  }
  await assert.rejects(fixture({ tokenFailure: Object.assign(new Error("Revoked"), { code: "auth/id-token-revoked" }) }).verify(),
    { status: 401, code: "PATIENT_SIGN_IN_EXPIRED" });
});

const serverSource = fs.readFileSync(path.join(__dirname, "../src/server.js"), "utf8");
const routes = ["/api/patient-auth/google/sign-in", "/api/patient-auth/google/complete", "/api/auth/login"];

async function lookupCachedPatient(config = {}) {
  const localStore = config.localStore || { users: { "old-patient": { ...patient } } };
  const remote = config.remote || {};
  const reads = [];
  let authReads = 0;
  const confirmedOrphanUids = [];
  const context = {
    separatePatientProviders: false,
    normalizeEmail: (value) => String(value || "").trim().toLowerCase(),
    emailRegistryKey: () => "patient-email-hash",
    staffRoles: new Set(["admin", "staff", "doctor", "nurse", "receptionist"]),
    findStaffAccount,
    readStore: () => localStore,
    writeStore: () => {},
    firebaseAdminApp: () => config.noAdmin ? null : {},
    firebaseDatabaseUrl: config.noDatabase ? "" : "https://database.example.test",
    getAuth: () => ({
      getUserByEmail: async () => {
        authReads += 1;
        if (config.authError) throw config.authError;
        if (config.authUser) return config.authUser;
        throw Object.assign(new Error("No user record"), { code: "auth/user-not-found" });
      },
      getUser: async (uid) => {
        if (config.uidLookupError) throw config.uidLookupError;
        if (config.activeOldUid === uid) return { uid };
        throw Object.assign(new Error("No user record"), { code: "auth/user-not-found" });
      },
    }),
    isFirebaseEmailNotFound: (error) => error?.code === "auth/user-not-found",
    getDatabase: () => ({ ref: (name) => ({ get: async () => {
      reads.push(name);
      if (config.databaseError === name) throw new Error("Database unavailable");
      return { val: () => remote[name] ?? null };
    } }) }),
    adminDatabaseAccount: async () => { throw new Error("Unexpected fallback account lookup"); },
  };
  const accountHelpersStart = serverSource.indexOf("function recordHasEmail(");
  const accountHelpersEnd = serverSource.indexOf("\nfunction realtimeUrl(", accountHelpersStart);
  const lookupStart = serverSource.indexOf("async function registeredDatabaseAccount(");
  const lookupEnd = serverSource.indexOf("\nfunction verifyPatientLogin(", lookupStart);
  assert.ok(accountHelpersStart >= 0 && accountHelpersEnd > accountHelpersStart);
  assert.ok(lookupStart >= 0 && lookupEnd > lookupStart);
  vm.runInNewContext(serverSource.slice(accountHelpersStart, accountHelpersEnd), context);
  vm.runInNewContext(serverSource.slice(lookupStart, lookupEnd), context);
  const account = await context.registeredDatabaseAccount(identity.email, "patient", {
    includePatientRegistry: config.includePatientRegistry ?? false,
    confirmStaleLocalPatient: true,
    currentPatientUid: config.currentPatientUid,
    confirmedOrphanUids,
  });
  return {
    account, reads, authReads, confirmedOrphanUids, localStore,
    removeConfirmed: () => context.removeConfirmedOrphanLocalPatients(identity.email, confirmedOrphanUids),
  };
}

async function checkMissingAuthEmail(signInError, config = {}) {
  const context = {
    firebaseAdminApp: () => config.noAdmin ? null : {},
    getAuth: () => ({ getUserByEmail: async () => {
      if (config.lookupError) throw config.lookupError;
      return { uid: identity.uid };
    } }),
    normalizeEmail: (value) => String(value || "").trim().toLowerCase(),
    isFirebaseEmailNotFound: (error) => error?.message === "EMAIL_NOT_FOUND" || error?.code === "auth/user-not-found",
  };
  const start = serverSource.indexOf("async function patientAuthEmailMissing(");
  const end = serverSource.indexOf("\nfunction passwordResetEmailNotRegisteredError(", start);
  assert.ok(start >= 0 && end > start);
  vm.runInNewContext(serverSource.slice(start, end), context);
  return context.patientAuthEmailMissing(identity.email, signInError);
}

test("generic Firebase credential failures reveal missing email only after a successful Admin absence check", async () => {
  const generic = new Error("INVALID_LOGIN_CREDENTIALS");
  assert.equal(await checkMissingAuthEmail(generic), false);
  assert.equal(await checkMissingAuthEmail(generic, {
    lookupError: Object.assign(new Error("No user"), { code: "auth/user-not-found" }),
  }), true);
  assert.equal(await checkMissingAuthEmail(generic, { noAdmin: true }), false);
  assert.equal(await checkMissingAuthEmail(generic, { lookupError: new Error("Admin unavailable") }), false);
  assert.equal(await checkMissingAuthEmail(new Error("EMAIL_NOT_FOUND"), { noAdmin: true }), true);
});

test("stale local patient signup can continue only after Auth and the remote registration are absent", async () => {
  const stale = await lookupCachedPatient();
  assert.equal(stale.account, null);
  assert.equal(stale.authReads, 1);
  assert.deepEqual(stale.confirmedOrphanUids, ["old-patient"]);
  assert.deepEqual(stale.reads.sort(), ["emailRegistry", "patientProfiles", "profiles", "staff", "users"]);
  const registryOnly = await lookupCachedPatient({
    includePatientRegistry: true,
    localStore: { emailRegistry: { "patient-email-hash": { uid: "old-patient" } } },
  });
  assert.equal(registryOnly.account, null);

  const authExists = await lookupCachedPatient({ authUser: { uid: "old-patient" } });
  assert.equal(authExists.account.uid, "old-patient");
  assert.deepEqual(authExists.reads, []);

  for (const remote of [
    { users: { "remote-patient": { ...patient } } },
    { patientProfiles: { "remote-patient": { ...patient } } },
    { emailRegistry: { "patient-email-hash": { uid: "remote-patient" } } },
  ]) {
    const found = await lookupCachedPatient({ remote });
    assert.equal(found.account.uid, "remote-patient");
    assert.deepEqual(found.confirmedOrphanUids, []);
  }
});

test("new Google UID can replace only a confirmed orphan local patient UID", async () => {
  const current = await lookupCachedPatient({
    authUser: { uid: identity.uid }, currentPatientUid: identity.uid,
    localStore: {
      users: { "old-patient": { ...patient } },
      patientProfiles: { "old-patient": { ...patient } },
      emailRegistry: { "patient-email-hash": { uid: "old-patient" } },
      appointments: { "old-patient": { patientId: "old-patient", status: "pending" } },
    },
  });
  assert.equal(current.account, null);
  assert.deepEqual(current.confirmedOrphanUids, ["old-patient"]);
  current.removeConfirmed();
  assert.equal(current.localStore.users["old-patient"], undefined);
  assert.equal(current.localStore.patientProfiles["old-patient"], undefined);
  assert.equal(current.localStore.emailRegistry["patient-email-hash"], undefined);
  assert.equal(current.localStore.appointments["old-patient"].status, "pending");

  const activeOldUid = await lookupCachedPatient({
    authUser: { uid: identity.uid }, currentPatientUid: identity.uid, activeOldUid: "old-patient",
  });
  assert.equal(activeOldUid.account.uid, "old-patient");
  assert.deepEqual(activeOldUid.confirmedOrphanUids, []);

  const remoteOwner = await lookupCachedPatient({
    authUser: { uid: identity.uid }, currentPatientUid: identity.uid,
    remote: { users: { "remote-patient": { ...patient } } },
  });
  assert.equal(remoteOwner.account.uid, "remote-patient");
  assert.deepEqual(remoteOwner.confirmedOrphanUids, []);
});

test("stale local patient signup preserves staff and fails closed when Firebase cannot confirm absence", async () => {
  const remoteStaff = await lookupCachedPatient({ remote: { staff: { employee: { email: identity.email, role: "staff" } } } });
  assert.notEqual(remoteStaff.account, null);
  const localStaff = await lookupCachedPatient({ localStore: {
    users: { "old-patient": { ...patient } }, staff: { employee: { email: identity.email, role: "staff" } },
  } });
  assert.notEqual(localStaff.account, null);
  assert.equal(localStaff.authReads, 0);

  for (const config of [
    { noAdmin: true }, { noDatabase: true },
    { authError: Object.assign(new Error("Auth unavailable"), { code: "auth/internal-error" }) },
    { databaseError: "users" },
  ]) {
    if (config.noAdmin || config.noDatabase) {
      assert.notEqual((await lookupCachedPatient(config)).account, null);
    } else {
      await assert.rejects(lookupCachedPatient(config), { status: 503, code: "PATIENT_SIGNUP_ACCOUNT_CHECK_UNAVAILABLE" });
    }
  }
});

// Execute the actual route handlers with a synthetic identity and database.
// No server startup, environment files, network, mail, or real account writes.
async function requestRoute(route, config = {}) {
  const f = fixture(config);
  const writes = [];
  const effects = [];
  let handler;
  const session = { email: identity.email, localId: identity.uid, idToken: identity.idToken,
    refreshToken: "test-refresh-token", emailVerified: true, providerId: "google.com" };
  const start = serverSource.indexOf(`app.post("${route}"`);
  const end = serverSource.indexOf('\napp.post("', start + 1);
  assert.ok(start >= 0 && end > start);
  const context = {
    app: { post: (_, value) => { handler = value; } },
    auditPatientActivity: async (account, action, options) => { effects.push({ audit: action, account, options }); },
    separatePatientProviders: false,
    requestBody: (req) => req.body,
    patientAuthenticator: { challenge: async () => config.mfaRequired ? { mfaRequired: true, challengeToken: "synthetic-challenge", expiresIn: 300 } : null },
    normalizeEmail: (value) => String(value || "").trim().toLowerCase(),
    isValidEmail: (value) => value.includes("@"),
    sanitizePlainText: (value) => String(value || "").trim(),
    isStaffRole: (role) => ["admin", "staff", "doctor", "nurse", "receptionist"].includes(role),
    registrationPhoneError,
    firebaseSignInWithGoogleIdToken: async () => session,
    firebaseSignInWithPassword: async () => {
      if (config.passwordLoginError) throw config.passwordLoginError;
      return session;
    },
    createOrRecoverPatientAuthSession: async () => ({ ...session, createdAuthUser: false }),
    firebaseGoogleUserFromIdToken: async () => { effects.push("google-verify"); return session; },
    verifyPatientLogin: (result) => f.verify({ uid: result.localId, email: result.email, idToken: result.idToken }),
    registeredDatabaseAccount: async (_email, _audience, options) => {
      effects.push(options?.confirmStaleLocalPatient ? "confirmed-stale-check" : "account-read");
      if (config.staleSignupAccount && options?.confirmStaleLocalPatient && !options.currentPatientUid) {
        options.confirmedOrphanUids?.push("old-patient");
        return null;
      }
      if (config.staleGoogleAccount && options?.currentPatientUid) {
        effects.push("google-owner-check");
        if (config.confirmGoogleOrphan) {
          options.confirmedOrphanUids.push("old-patient");
          return null;
        }
        return { uid: "old-patient", record: { ...patient } };
      }
      return f.collections.users?.[identity.uid]?.role === "patient"
        ? { uid: identity.uid, record: f.collections.users[identity.uid] } : null;
    },
    realtimeGet: async () => null,
    readStore: () => f.local,
    writeStore: (value) => { Object.assign(f.local, value); },
    claimDatabaseEmailRegistry: async () => { writes.push("remote-registry"); },
    claimLocalEmailRegistry: () => { writes.push("local-registry"); },
    removeConfirmedOrphanLocalPatients: (_email, uids) => {
      if (uids.length) effects.push("orphan-cleanup");
    },
    saveLocalPatientAccount: (value) => {
      writes.push("local-patient");
      const user = { ...f.local.users?.[value.uid], ...value, role: "patient" };
      f.local.users ||= {};
      f.local.users[value.uid] = user;
      return { user, profile: value };
    },
    mirrorPatientAccount: async (name) => {
      writes.push(name);
      if (config.realtimeSetFailure === name) {
        throw Object.assign(new Error("Firebase write unavailable"), { status: 503 });
      }
      return true;
    },
    cleanupChallenges: () => {}, assertLoginAllowed: () => {}, clearLoginFailures: () => {},
    recordLoginFailure: () => { effects.push("login-failure"); return Boolean(config.lockLogin); },
    consumeRegistrationToken: () => { effects.push("registration-token"); }, isStrongPassword: () => true,
    databaseEmailOwner: async () => null, firebaseAdminApp: () => config.authProviders ? {} : null,
    separatePatientProviders: Boolean(config.separatePatientProviders),
    getAuth: () => ({ getUserByEmail: async () => {
      effects.push("auth-provider-lookup");
      return { providerData: config.authProviders.map(providerId => ({ providerId })) };
    } }),
    verifyChallenge: ({ email }) => {
      effects.push("verify-otp");
      if (config.invalidOtp) throw Object.assign(new Error("Incorrect code"), { status: 401 });
      return { email };
    },
    createRegistrationToken: () => {
      effects.push("registration-grant");
      return { token: "test-registration-token" };
    },
    sendMail: async () => { effects.push("mail"); if (config.mailFailure) throw new Error("Test delivery failure"); }, patientWelcomeEmailHtml: () => "Test welcome",
    emailReady: () => { effects.push("email-ready"); return true; },
    createChallenge: () => {
      effects.push("otp-challenge");
      return { code: "123456", challengeToken: "test-challenge", expiresAt: "2026-10-04T12:05:00Z" };
    },
    securityCodeEmailHtml: () => "Test OTP", challengeDurationLabel: "5 minutes",
    maskEmail: () => "p***@example.test", emailSender: () => "sender@example.test", resendDelaySeconds: 60,
    isFirebaseEmailExists: () => false,
    googleAuthError: (error) => error,
    isFirebaseInvalidCredentials: (error) =>
      ["EMAIL_NOT_FOUND", "INVALID_PASSWORD", "INVALID_LOGIN_CREDENTIALS"].includes(error?.message),
    isFirebaseEmailNotFound: (error) => error?.message === "EMAIL_NOT_FOUND",
    patientAuthEmailMissing: async (_email, error) =>
      error?.message === "EMAIL_NOT_FOUND" || Boolean(config.adminEmailMissing),
    sendError: (res, error) => res.status(error.status || 500).json({ error: error.message, code: error.code, ok: false }),
    console,
  };
  const duplicateStart = serverSource.indexOf("function duplicateEmailError(");
  const duplicateEnd = serverSource.indexOf("\nfunction existingPatientAccountRecoveryError(", duplicateStart);
  vm.runInNewContext(serverSource.slice(duplicateStart, duplicateEnd), context);
  vm.runInNewContext(serverSource.slice(start, end), context);
  const response = { statusCode: 200, set() { return this; }, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } };
  await handler({ headers: { authorization: `Bearer ${identity.idToken}` }, body: {
    googleIdToken: "test-google-token", email: identity.email, password: "test-password", audience: "patient",
    fullName: patient.fullName, phone: patient.phone,
    ...config.body,
  } }, response);
  return { response, writes, effects, audits: effects.filter(value => value?.audit) };
}

test("patient email/Google registration and sign-in log the correct verified account without credentials", async () => {
  const email = await requestRoute("/api/patient-auth/signup", { collections: {} });
  assert.equal(email.response.statusCode, 201);
  assert.deepEqual(email.audits.map(row => row.audit), ["patient_account_created"]);
  assert.equal(email.audits[0].account.authProviderId, "password");
  const google = await requestRoute("/api/patient-auth/google/complete");
  assert.deepEqual(google.audits.map(row => row.audit), ["patient_account_created"]);
  assert.equal(google.audits[0].account.authProviderId, "google.com");
  for (const route of ["/api/auth/login", "/api/patient-auth/google/sign-in"]) {
    const signedIn = await requestRoute(route);
    assert.deepEqual(signedIn.audits.map(row => row.audit), ["patient_login"]);
    assert.equal(signedIn.audits[0].account.uid, identity.uid);
    assert.equal(signedIn.audits[0].options.verification, "primary");
    const pending = await requestRoute(route, { mfaRequired: true });
    assert.equal(pending.response.body.mfaRequired, true); assert.equal(pending.audits.length, 0);
  }
  const incomplete = await requestRoute("/api/patient-auth/google/sign-in", { collections: {} });
  assert.equal(incomplete.response.body.requiresProfile, true); assert.equal(incomplete.audits.length, 0);
  const failed = await requestRoute("/api/auth/login", { realtimeSetFailure: "users/patient-uid" });
  assert.equal(failed.audits.length, 0);
  assert.doesNotMatch(JSON.stringify([...email.audits, ...google.audits]), /idToken|refreshToken|test-password|test-google-token|registrationToken/);
});

test('Google completion sends a welcome email once and does not fail an account on mail failure', async () => {
  const first = await requestRoute('/api/patient-auth/google/complete');
  assert.equal(first.response.statusCode, 200);
  assert.equal(first.effects.filter(e => e === 'mail').length, 1);
  const alreadySent = await requestRoute('/api/patient-auth/google/complete', {
    collections: { users: { [identity.uid]: { ...patient, welcomeEmailRequestedAt: '2026-10-01T00:00:00Z' } } },
  });
  assert.equal(alreadySent.response.statusCode, 200);
  assert.equal(alreadySent.effects.includes('mail'), false);
  const unavailable = await requestRoute('/api/patient-auth/google/complete', { mailFailure: true });
  assert.equal(unavailable.response.statusCode, 200);
});

for (const route of ["/api/patient-auth/signup-code/start", "/api/patient-auth/signup", "/api/patient-auth/google/complete"]) {
  test(`${route} rejects missing or invalid phone numbers before OTP, token consumption, or account work`, async () => {
    for (const phone of [undefined, null, "", "  ", "0912345678", "091234567890", "08123456789",
      "+639123456789", "0912 345 6789", "0912-345-6789", "0912345678a", "０９１２３４５６７８９",
      "<09123456789>", 9123456789, ["09123456789"]]) {
      const { response, writes, effects } = await requestRoute(route, { collections: {}, body: { phone } });
      assert.equal(response.statusCode, 400, `Unexpected status for ${JSON.stringify(phone)}`);
      assert.equal(response.body.ok, false);
      assert.equal(response.body.error, phone == null || (typeof phone === "string" && !phone.trim())
        ? "Phone number is required."
        : "Enter an 11-digit mobile number starting with 09 (e.g. 09123456789).");
      assert.deepEqual(writes, []);
      assert.deepEqual(effects, []);
    }
  });

  test(`${route} accepts an 11-digit local mobile number`, async () => {
    const { response, writes, effects } = await requestRoute(route, {
      collections: {}, body: { phone: " 09123456789 " },
    });
    assert.equal(response.statusCode, route === "/api/patient-auth/signup" ? 201 : 200);
    assert.equal(response.body.ok, true);
    if (route.endsWith("signup-code/start")) {
      assert.ok(effects.includes("otp-challenge"));
      assert.ok(effects.includes("mail"));
    } else {
      assert.ok(writes.includes("local-patient"));
    }
    if (route.endsWith("google/complete")) assert.equal(response.body.phone, "09123456789");
  });
}

for (const route of ["/api/patient-auth/signup-code/start", "/api/patient-auth/signup"]) {
  test(`${route} checks stale local registrations before continuing`, async () => {
    const { response, effects } = await requestRoute(route, { collections: {} });
    assert.ok([200, 201].includes(response.statusCode));
    assert.ok(effects.includes("confirmed-stale-check"));
  });
}

test("successful email signup removes only confirmed orphan patient cache rows", async () => {
  const { response, effects } = await requestRoute("/api/patient-auth/signup", {
    staleSignupAccount: true, collections: {},
  });
  assert.equal(response.statusCode, 201);
  assert.ok(effects.includes("orphan-cleanup"));
});

test("verified OTP redirects a Google-only identity before PIN setup in shared-account mode", async () => {
  const route = "/api/patient-auth/signup-code/verify";
  const googleOnly = { authProviders: ["google.com"] };
  const invalid = await requestRoute(route, { ...googleOnly, invalidOtp: true });
  assert.equal(invalid.response.statusCode, 401);
  assert.deepEqual(invalid.effects, ["verify-otp"]);

  const valid = await requestRoute(route, googleOnly);
  assert.equal(valid.response.statusCode, 409);
  assert.equal(valid.response.body.code, "PATIENT_SIGNUP_USE_GOOGLE");
  assert.match(valid.response.body.error, /Continue with Google/);
  assert.deepEqual(valid.effects, ["verify-otp", "auth-provider-lookup"]);
  assert.deepEqual(valid.writes, []);

  for (const config of [{ authProviders: ["password"] }, { ...googleOnly, separatePatientProviders: true }]) {
    const allowed = await requestRoute(route, config);
    assert.equal(allowed.response.statusCode, 200);
    assert.equal(allowed.response.body.registrationToken, "test-registration-token");
  }
});

test("an account created during signup still blocks duplicate creation after PIN confirmation", async () => {
  const result = await requestRoute("/api/patient-auth/signup");
  assert.equal(result.response.statusCode, 409);
  assert.equal(result.response.body.code, "PATIENT_EMAIL_ALREADY_REGISTERED");
  assert.deepEqual(result.writes, ["local-registry"]);
  assert.equal(result.audits.length, 0);
});

test("missing patient Auth account gives signup guidance while wrong password and rate limit stay distinct", async () => {
  const missing = await requestRoute("/api/auth/login", {
    passwordLoginError: new Error("EMAIL_NOT_FOUND"),
  });
  assert.equal(missing.response.statusCode, 401);
  assert.match(missing.response.body.error, /create a new account/i);
  assert.equal(missing.effects.filter((effect) => effect === "login-failure").length, 1);

  const protectedMissing = await requestRoute("/api/auth/login", {
    passwordLoginError: new Error("INVALID_LOGIN_CREDENTIALS"), adminEmailMissing: true,
  });
  assert.equal(protectedMissing.response.statusCode, 401);
  assert.match(protectedMissing.response.body.error, /create a new account/i);

  const wrongPassword = await requestRoute("/api/auth/login", {
    passwordLoginError: new Error("INVALID_PASSWORD"),
  });
  assert.equal(wrongPassword.response.statusCode, 401);
  assert.equal(wrongPassword.response.body.error, "Invalid credentials");
  const uncertain = await requestRoute("/api/auth/login", {
    passwordLoginError: new Error("INVALID_LOGIN_CREDENTIALS"),
  });
  assert.equal(uncertain.response.body.error, "Invalid credentials");

  const locked = await requestRoute("/api/auth/login", {
    passwordLoginError: new Error("EMAIL_NOT_FOUND"), lockLogin: true,
  });
  assert.equal(locked.response.statusCode, 429);
  assert.match(locked.response.body.error, /15 minutes/);

  const staff = await requestRoute("/api/auth/login", {
    passwordLoginError: new Error("EMAIL_NOT_FOUND"), body: { audience: "staff" },
  });
  assert.equal(staff.response.statusCode, 401);
  assert.equal(staff.response.body.error, "Invalid credentials");
});

test("patient account status does not report a confirmed orphan cache entry as registered", async () => {
  const missing = await requestRoute("/api/auth/account-status", { collections: {}, body: { audience: "patient" } });
  assert.equal(missing.response.statusCode, 404);
  assert.equal(missing.response.body.exists, false);
  assert.ok(missing.effects.includes("confirmed-stale-check"));

  const active = await requestRoute("/api/auth/account-status", { body: { audience: "patient" } });
  assert.equal(active.response.statusCode, 200);
  assert.equal(active.response.body.exists, true);
});

test("existing Google patients can still sign in with their previously accepted phone format", async () => {
  const { response, writes } = await requestRoute("/api/patient-auth/google/sign-in", {
    collections: { users: { [identity.uid]: { ...patient, phone: "+639123456789" } } },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.requiresProfile, false);
  assert.ok(writes.includes("local-patient"));
});

test("both primary login routes withhold sessions and account writes until an enabled authenticator challenge is completed", async () => {
  for (const route of ["/api/auth/login", "/api/patient-auth/google/sign-in"]) {
    const { response, writes } = await requestRoute(route, { mfaRequired: true });
    assert.equal(response.statusCode, 200); assert.equal(response.body.mfaRequired, true);
    assert.equal(response.body.idToken, undefined); assert.equal(response.body.refreshToken, undefined); assert.deepEqual(writes, []);
  }
});

test("signup recovery cannot convert an existing remote-only staff account to patient", async () => {
  for (const config of [
    { collections: { users: { [identity.uid]: { ...patient, role: "staff" } } } },
    { collections: { staff: { [identity.uid]: { role: "staff" } } } },
    { collections: {}, authUser: { customClaims: { staff: true } } },
  ]) {
    const { response, writes } = await requestRoute("/api/patient-auth/signup", config);
    assert.equal(response.statusCode, 403);
    assert.deepEqual(writes, []);
    assert.equal(response.body.idToken, undefined);
  }
});

test("new signup verifies patient access before saving its profile", async () => {
  const { response, writes } = await requestRoute("/api/patient-auth/signup", { collections: {} });
  assert.equal(response.statusCode, 201);
  assert.ok(writes.includes("local-patient"));
  const failed = await requestRoute("/api/patient-auth/signup", { collections: {}, databaseFailure: true });
  assert.equal(failed.response.statusCode, 503);
  assert.deepEqual(failed.writes, []);
});

test("password patient login repairs the canonical Firebase patient row before returning a session", async () => {
  const { response, writes } = await requestRoute("/api/auth/login", { collections: {} });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.ok, true);
  assert.equal(writes.includes("users/patient-uid"), true);
  assert.equal(writes.includes("local-patient"), true);
});

test("password patient login does not return a session when the canonical patient row cannot be repaired", async () => {
  const { response, writes } = await requestRoute("/api/auth/login", {
    collections: {}, realtimeSetFailure: "users/patient-uid",
  });
  assert.equal(response.statusCode, 503);
  assert.equal(response.body.ok, false);
  assert.equal(response.body.idToken, undefined);
  assert.equal(writes.includes("users/patient-uid"), true);
});

test("new Google patient is prompted for a profile without premature account writes", async () => {
  const { response, writes } = await requestRoute(routes[0], { collections: {} });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.requiresProfile, true);
  assert.deepEqual(writes, []);
});

test("both Google routes accept a new Auth UID after confirming the old local UID is orphaned", async () => {
  for (const route of ["/api/patient-auth/google/sign-in", "/api/patient-auth/google/complete"]) {
    const { response, effects } = await requestRoute(route, {
      staleGoogleAccount: true, confirmGoogleOrphan: true,
      collections: {},
    });
    assert.equal(response.statusCode, 200);
    assert.ok(effects.includes("google-owner-check"));
    if (route.endsWith("/complete")) {
      assert.ok(effects.includes("orphan-cleanup"));
    } else {
      assert.equal(response.body.requiresProfile, true);
      assert.equal(effects.includes("orphan-cleanup"), false);
    }
  }

  const ready = await requestRoute("/api/patient-auth/google/sign-in", {
    staleGoogleAccount: true, confirmGoogleOrphan: true,
    collections: { users: { [identity.uid]: { ...patient } } },
  });
  assert.equal(ready.response.statusCode, 200);
  assert.equal(ready.response.body.requiresProfile, false);
  assert.ok(ready.effects.includes("orphan-cleanup"));
});

test("Google routes preserve an active or conflicting old UID", async () => {
  for (const route of ["/api/patient-auth/google/sign-in", "/api/patient-auth/google/complete"]) {
    const { response, effects } = await requestRoute(route, { staleGoogleAccount: true });
    assert.equal(response.statusCode, 409);
    assert.equal(effects.includes("orphan-cleanup"), false);
  }
});

for (const route of routes) {
  test(`${route} accepts a patient whose email appears only as a staff contact`, async () => {
    const staff = { email: "employee@example.test", contactEmail: identity.email, patientEmail: identity.email, role: "staff" };
    const { response, writes } = await requestRoute(route, {
      collections: { users: { [identity.uid]: patient, employee: staff }, staff: { employee: staff } },
      local: { staff: { employee: staff } },
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.ok, true);
    assert.ok(writes.includes("local-patient"));
  });

  test(`${route} rejects staff and unavailable role checks before any patient writes`, async () => {
    for (const config of [
      { collections: { users: { [identity.uid]: { ...patient, role: "staff" } } } },
      { authUser: { customClaims: { admin: true } } },
      { collections: { users: { [identity.uid]: patient }, staff: { [identity.uid]: {} } } },
      { databaseFailure: true },
    ]) {
      const { response, writes } = await requestRoute(route, config);
      assert.equal(response.statusCode, config.databaseFailure ? 503 : 403);
      assert.deepEqual(writes, []);
      assert.equal(response.body.idToken, undefined);
    }
  });
}
