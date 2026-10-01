"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { findStaffAccount, verifyPatientSignInAccess } = require("../src/patient-auth-access");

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

// Execute the actual route handlers with a synthetic identity and database.
// No server startup, environment files, network, mail, or real account writes.
async function requestRoute(route, config = {}) {
  const f = fixture(config);
  const writes = [];
  let handler;
  const session = { email: identity.email, localId: identity.uid, idToken: identity.idToken,
    refreshToken: "test-refresh-token", emailVerified: true, providerId: "google.com" };
  const start = serverSource.indexOf(`app.post("${route}"`);
  const end = serverSource.indexOf('\napp.post("', start + 1);
  assert.ok(start >= 0 && end > start);
  const context = {
    app: { post: (_, value) => { handler = value; } },
    requestBody: (req) => req.body,
    normalizeEmail: (value) => String(value || "").trim().toLowerCase(),
    isValidEmail: (value) => value.includes("@"),
    sanitizePlainText: (value) => String(value || "").trim(),
    firebaseSignInWithGoogleIdToken: async () => session,
    firebaseSignInWithPassword: async () => session,
    createOrRecoverPatientAuthSession: async () => ({ ...session, createdAuthUser: false }),
    firebaseGoogleUserFromIdToken: async () => session,
    verifyPatientLogin: (result) => f.verify({ uid: result.localId, email: result.email, idToken: result.idToken }),
    registeredDatabaseAccount: async () => f.collections.users?.[identity.uid]?.role === "patient"
      ? { uid: identity.uid, record: f.collections.users[identity.uid] } : null,
    realtimeGet: async () => null,
    readStore: () => f.local,
    claimDatabaseEmailRegistry: async () => { writes.push("remote-registry"); },
    claimLocalEmailRegistry: () => { writes.push("local-registry"); },
    saveLocalPatientAccount: (value) => { writes.push("local-patient"); return { user: { ...value, role: "patient" }, profile: value }; },
    realtimeSet: async (name) => { writes.push(name); },
    cleanupChallenges: () => {}, assertLoginAllowed: () => {}, clearLoginFailures: () => {},
    consumeRegistrationToken: () => {}, isStrongPassword: () => true,
    databaseEmailOwner: async () => null, firebaseAdminApp: () => null,
    sendMail: async () => {}, patientWelcomeEmailHtml: () => "Test welcome",
    isFirebaseEmailExists: () => false,
    googleAuthError: (error) => error,
    isFirebaseInvalidCredentials: () => false,
    sendError: (res, error) => res.status(error.status || 500).json({ error: error.message, code: error.code }),
    console,
  };
  vm.runInNewContext(serverSource.slice(start, end), context);
  const response = { statusCode: 200, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } };
  await handler({ headers: { authorization: `Bearer ${identity.idToken}` }, body: {
    googleIdToken: "test-google-token", email: identity.email, password: "test-password", audience: "patient",
    fullName: patient.fullName, phone: patient.phone,
  } }, response);
  return { response, writes };
}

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

test("new Google patient is prompted for a profile without premature account writes", async () => {
  const { response, writes } = await requestRoute(routes[0], { collections: {} });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.requiresProfile, true);
  assert.deepEqual(writes, []);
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
