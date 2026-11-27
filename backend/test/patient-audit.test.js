"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildPatientAudit, createPatientAuditWriter } = require("../src/patient-audit");
const { submitSmpe } = require("../src/smpe-routes");
const { registerPatientAccountPinRoutes } = require("../src/patient-account-pin");
const { registerPatientAuthenticatorRoutes } = require("../src/patient-authenticator-routes");
const schoolIdPhoto = require("./helpers/school-id");
const patient = { uid: "synthetic-patient", email: "patient@example.test", name: "Synthetic Patient", authProviderId: "password", authTime: Math.floor(Date.now() / 1000) };
const now = Date.parse("2026-10-24T08:00:00Z");

test("patient audit events keep only safe metadata and distinguish Google/email registrations", () => {
  const options = { eventKey: "safe-operation", recordId: "synthetic-record", revision: 2, medicalRecordId: "SMPE-SYNTHETIC",
    password: "NEVER-KEEP", pin: "NEVER-KEEP", otp: "NEVER-KEEP", setupToken: "NEVER-KEEP", secret: "NEVER-KEEP",
    details: { medicalHistory: "NEVER-KEEP", credential: "NEVER-KEEP" }, summary: "NEVER-KEEP", actorRole: "admin", source: "desktop" };
  const row = buildPatientAudit(patient, "patient_medical_record_submitted", options, now);
  assert.equal(row.actorRole, "patient"); assert.equal(row.source, "mobile"); assert.equal(row.status, "success");
  assert.equal(row.targetId, "synthetic-record"); assert.equal(row.targetCollection, "medicalRecords");
  assert.equal(row.createdAt, "2026-10-24T08:00:00.000Z");
  assert.deepEqual(row.details, { authProvider: "Email and password", revision: 2, medicalRecordId: "SMPE-SYNTHETIC" });
  assert.doesNotMatch(JSON.stringify(row), /NEVER-KEEP|medicalHistory|setupToken|credential/);
  const email = buildPatientAudit(patient, "patient_account_created", {}, now);
  const google = buildPatientAudit({ ...patient, authProviderId: "google.com" }, "patient_account_created", {}, now);
  assert.notEqual(email.id, google.id); assert.equal(google.details.authProvider, "Google");
  assert.equal(email.id, buildPatientAudit(patient, "patient_account_created", {}, now + 1000).id);
  assert.throws(() => buildPatientAudit(patient, "invented_event"), /Invalid/);
});

test("canonical event IDs preserve the first event on mirror/operation retries", async () => {
  const rows = new Map(), cached = []; let time = now;
  const audit = createPatientAuditWriter({ getDatabase: () => ({ ref: key => ({ key }) }), now: () => time,
    cache: row => cached.push(row), transact: async (ref, update) => {
      const row = update(rows.get(ref.key)); rows.set(ref.key, row);
      return { committed: true, snapshot: { val: () => row } };
    } });
  assert.equal(await audit(patient, "patient_authenticator_enabled", { eventKey: "revision-one" }), true);
  time += 5000;
  await audit(patient, "patient_authenticator_enabled", { eventKey: "revision-one" });
  assert.equal(rows.size, 1); assert.equal(cached[1].createdAt, cached[0].createdAt);
  await audit(patient, "patient_authenticator_enabled", { eventKey: "revision-two" });
  assert.equal(rows.size, 2);
});

test("PIN setup and successful sign-in share one Mobile Logs entry per authenticated session", () => {
  for (const authProviderId of ["password", "google.com"]) {
    const account = { ...patient, authProviderId };
    const afterSetup = buildPatientAudit(account, "patient_login", { verification: "pin_setup" }, now);
    assert.equal(afterSetup.source, "mobile");
    assert.equal(afterSetup.status, "success");
    assert.equal(afterSetup.details.verification, "Account PIN setup");
    assert.equal(afterSetup.details.authProvider, authProviderId === "google.com" ? "Google" : "Email and password");
    for (const verification of ["primary", "two_factor"]) {
      assert.equal(buildPatientAudit(account, "patient_login", { verification }, now).id, afterSetup.id);
    }
    const laterSignIn = { ...account, authTime: account.authTime + 30 };
    assert.notEqual(buildPatientAudit(laterSignIn, "patient_login", {}, now).id, afterSetup.id);
  }
});

test("an audit storage outage cannot falsely report a committed account/security mutation as failed", async () => {
  const cached = [], diagnostics = [];
  const audit = createPatientAuditWriter({ getDatabase: () => { throw new Error("private diagnostic NEVER-KEEP"); },
    cache: row => cached.push(row), onError: data => diagnostics.push(data) });
  assert.equal(await audit(patient, "patient_password_changed"), false);
  assert.equal(cached[0].status, "success");
  assert.deepEqual(diagnostics, [{ action: "patient_password_changed", stage: "audit-storage" }]);
  assert.doesNotMatch(JSON.stringify(diagnostics), /NEVER-KEEP|patient@example/);
});

test("SMPE commit includes one safe audit, and unauthorized edits create no event", () => {
  const root = { users: { [patient.uid]: { role: "patient", fullName: patient.name, email: patient.email } } };
  const payload = { schoolIdPhoto, personalBackground: { firstName: "NEVER-KEEP" }, medicalHistory: { diagnosis: "NEVER-KEEP" }, physicalAssessment: {} };
  const ids = { recordKey: "synthetic-record", medicalRecordId: "SMPE-SYNTHETIC" };
  const first = submitSmpe(root, payload, patient, ids, now);
  assert.equal(root.auditLogs[first.audit.id].details.revision, 1);
  assert.equal(first.audit.action, "patient_medical_record_submitted");
  assert.equal(Object.keys(root.auditLogs).length, 1);
  assert.doesNotMatch(JSON.stringify(root.auditLogs), /NEVER-KEEP|diagnosis|personalBackground|physicalAssessment/);
  const before = JSON.stringify(root);
  assert.throws(() => submitSmpe(root, payload, { uid: "untrusted-patient" }, { ...ids, editing: true }, now));
  assert.equal(JSON.stringify(root), before);
});

test("a stalled audit acknowledgement is bounded and an aborted write is not reported as stored", async () => {
  const cache = [], diagnostics = [];
  const audit = createPatientAuditWriter({ getDatabase: () => ({ ref: () => ({}) }), transact: () => new Promise(() => {}),
    timeoutMs: 15, cache: row => cache.push(row), onError: event => diagnostics.push(event) });
  assert.equal(await audit(patient, "patient_login"), false);
  assert.equal(cache.length, 1); assert.equal(diagnostics[0].stage, "audit-storage");
  const aborted = createPatientAuditWriter({ getDatabase: () => ({ ref: () => ({}) }), transact: async () => ({ committed: false }) });
  assert.equal(await aborted(patient, "patient_login"), false);
});

function routeHarness(register, dependencies) {
  const routes = new Map();
  register({ post: (path, handler) => routes.set(path, handler) }, dependencies);
  return async (path, body = {}) => {
    const response = { statusCode: 200, set() { return this; }, status(code) { this.statusCode = code; return this; }, json(data) { this.body = data; return this; } };
    await routes.get(path)({ body }, response);
    return response;
  };
}

test("PIN routes audit successful mutations/checks and known failures, never status reads or a forged actor", async () => {
  const events = [];
  const pins = { ready() {}, status: async () => ({ configured: true }), create: async () => {}, verify: async () => {},
    reset: async () => {}, change: async () => {}, beginChange: async () => ({ changeToken: "NEVER-KEEP" }) };
  const post = routeHarness(registerPatientAccountPinRoutes, { pins, authenticate: async () => patient,
    audit: async (account, action, options) => events.push({ account, action, options }) });
  for (const action of ["status", "beginChange", "create", "verify", "reset", "change"]) {
    assert.equal((await post("/api/patient-auth/pin/" + action, { uid: "forged", pin: "012345" })).statusCode, 200);
  }
  assert.deepEqual(events.map(row => row.action), ["patient_pin_created", "patient_login", "patient_pin_verified", "patient_pin_reset", "patient_pin_changed"]);
  assert.equal(events[1].options.verification, "pin_setup");
  assert.ok(events.every(row => row.account.uid === patient.uid));
  pins.verify = async () => { throw Object.assign(new Error("Incorrect"), { status: 400, code: "PATIENT_PIN_INCORRECT" }); };
  assert.equal((await post("/api/patient-auth/pin/verify")).statusCode, 400);
  assert.equal(events.at(-1).action, "patient_pin_failed"); assert.equal(events.at(-1).options.reason, "PATIENT_PIN_INCORRECT");
  const denied = routeHarness(registerPatientAccountPinRoutes, { pins, authenticate: async () => { throw Object.assign(new Error("Expired"), { status: 401 }); }, audit: async () => events.push("wrong") });
  assert.equal((await denied("/api/patient-auth/pin/verify")).statusCode, 401); assert.equal(events.length, 6);
});

test("MFA enrollment is logged after commit even when session issuance fails; only completed challenges log sign-in", async () => {
  const events = [];
  let failedIssue = true, failedVerify = false;
  const post = routeHarness(registerPatientAuthenticatorRoutes, {
    authenticate: async () => patient, reauthenticate: async () => ({}), onError() {},
    service: { enable: async () => ({ enabled: true, revision: "safe-revision" }),
      verify: async () => { if (failedVerify) throw Object.assign(new Error("Invalid"), { status: 400 }); return { uid: patient.uid, revision: "safe-revision" }; } },
    verifyFirstFactor: async () => patient,
    issueSession: async () => { if (failedIssue) throw new Error("Synthetic issue failure"); return { uid: patient.uid, idToken: "NEVER-KEEP" }; },
    audit: async (account, action, options) => events.push({ uid: account.uid, action, options }),
  });
  assert.equal((await post("/api/patient-auth/authenticator/enable", { code: "012345", setupToken: "NEVER-KEEP" })).statusCode, 503);
  assert.equal(events[0].action, "patient_authenticator_enabled"); assert.equal(events[0].options.eventKey, "safe-revision");
  assert.equal((await post("/api/patient-auth/authenticator/verify", { code: "012345" })).statusCode, 503);
  assert.equal(events.length, 1);
  failedIssue = false; failedVerify = true;
  assert.equal((await post("/api/patient-auth/authenticator/verify", { code: "012345" })).statusCode, 400);
  assert.equal(events.length, 1);
  failedVerify = false;
  assert.equal((await post("/api/patient-auth/authenticator/verify", { code: "012345", uid: "forged" })).statusCode, 200);
  assert.deepEqual(events[1], { uid: patient.uid, action: "patient_login", options: { verification: "two_factor" } });
  assert.doesNotMatch(JSON.stringify(events), /NEVER-KEEP|012345|forged/);
});

test("sign-out records only the authenticated patient and never claims global session revocation", async () => {
  const fs = require("node:fs"), vm = require("node:vm");
  const source = fs.readFileSync(require.resolve("../src/server"), "utf8");
  const start = source.indexOf('app.post("/api/patient-auth/logout"');
  assert.ok(start >= 0);
  const route = source.slice(start, source.indexOf("\n});", start) + 5);
  const events = []; let handler;
  vm.runInNewContext(route, {
    app: { post: (_, fn) => { handler = fn; } },
    authenticatePatientAccount: async req => {
      if (req.headers.authorization !== "Bearer synthetic-valid") throw Object.assign(new Error("Expired"), { status: 401 });
      return patient;
    },
    auditPatientActivity: async (account, action) => events.push({ uid: account.uid, action }),
    sendError: (res, cause) => res.status(cause.status).json({ ok: false }),
  });
  const response = () => ({ statusCode: 200, set() {}, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } });
  const ok = response();
  await handler({ headers: { authorization: "Bearer synthetic-valid" }, body: { uid: "forged", action: "patient_account_created" } }, ok);
  assert.equal(ok.statusCode, 200); assert.equal(ok.body.ok, true);
  assert.deepEqual(events, [{ uid: patient.uid, action: "patient_logout" }]);
  const denied = response();
  await handler({ headers: {}, body: { uid: patient.uid } }, denied);
  assert.equal(denied.statusCode, 401); assert.equal(events.length, 1);
});
