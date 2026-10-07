"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createPatientAccountMirror, mergePatientAccountRecord } = require("../src/patient-account-mirror");

const uid = "patient-one";
const seed = {
  id: uid, userId: uid, role: "patient", email: "patient@example.test", normalizedEmail: "patient@example.test",
  fullName: "Old signup name", phone: "09123456789", patientNumber: "NEW-NUMBER",
  createdAt: "new-created-at", updatedAt: "login-timestamp", lastLoginAt: "new-login",
};
const saved = {
  id: uid, userId: uid, fullName: "Saved Patient Name", phone: "09987654321",
  patientNumber: "KEEP-123", createdAt: "original-created-at", updatedAt: "saved-profile-timestamp",
  houseNumber: "15", street: "Mabini Street", village: "Saved Village", landmark: "Near clinic",
  barangay: "San Jose", barangayCode: "0405808010", city: "Rodriguez", cityCode: "0405808000",
  province: "Rizal", provinceCode: "0405800000", zipCode: "1860", address: "Saved complete address",
  birthDate: "1990-01-02", gender: "Female", bloodType: "O+", allergies: "Saved allergies", conditions: "Saved conditions",
  profilePhotoUrl: "https://photos.example.test/patient-one.jpg", profilePhotoPath: "patients/patient-one/photo.jpg",
  futureProfileField: { saved: true },
};

function adminRuntime(current = saved, config = {}) {
  let remote = structuredClone(current);
  const paths = [];
  const mirror = createPatientAccountMirror({
    urlFor: path => `https://database.example.test/${path}.json`,
    getFirebaseApp: () => ({}),
    getDatabase: () => ({ ref: path => {
      paths.push(path);
      return { transaction: async update => {
        if (config.failure) throw Error("Database unavailable");
        // Firebase may initially call the updater with an uncached null. On
        // retry, the current server value, not that initial seed, must win.
        if (config.initialNull) update(null);
        if (config.concurrentEdit) remote = { ...remote, ...config.concurrentEdit };
        remote = update(structuredClone(remote));
        return { committed: config.committed !== false };
      } };
    } }),
    fetch: () => { throw Error("Unexpected REST write"); },
  });
  return { mirror, paths, remote: () => remote };
}

test("normal sign-in preserves every saved profile field instead of replacing it with the signup cache", async () => {
  const r = adminRuntime();
  assert.equal(await r.mirror(`patientProfiles/${uid}`, seed, "token"), true);
  for (const [field, value] of Object.entries(saved)) assert.deepEqual(r.remote()[field], value, field);
  assert.deepEqual(r.paths, [`patientProfiles/${uid}`]);
});

test("cleared backend signup cache and a transaction retry cannot erase a concurrent patient save", async () => {
  const r = adminRuntime(saved, { initialNull: true, concurrentEdit: { address: "Newly saved address", village: "New village" } });
  await r.mirror(`patientProfiles/${uid}`, { id: uid, userId: uid, email: seed.email, fullName: "", patientNumber: "REGENERATED" }, "token");
  assert.equal(r.remote().fullName, saved.fullName);
  assert.equal(r.remote().address, "Newly saved address");
  assert.equal(r.remote().village, "New village");
  assert.equal(r.remote().patientNumber, saved.patientNumber);
  assert.equal(r.remote().profilePhotoUrl, saved.profilePhotoUrl);
});

test("sign-in preserves clinic-managed account flags and privilege fields", async () => {
  const r = adminRuntime({ role: "patient", accountStatus: "suspended", disabled: true, active: false,
    accountRole: "existing-role", emailVerified: false, createdAt: "original", lastLoginAt: "old-login" });
  await r.mirror(`users/${uid}`, { ...seed, accountStatus: "active", emailVerified: true }, "token");
  assert.equal(r.remote().accountStatus, "suspended"); assert.equal(r.remote().disabled, true);
  assert.equal(r.remote().active, false); assert.equal(r.remote().accountRole, "existing-role");
  assert.equal(r.remote().emailVerified, false); assert.equal(r.remote().createdAt, "original");
  assert.equal(r.remote().lastLoginAt, seed.lastLoginAt);
});

test("repair fills missing identity fields without bringing back removed photos, old address or medical information", () => {
  const result = mergePatientAccountRecord({ fullName: "", profilePhotoUrl: "", conditions: "" }, {
    ...seed, address: "Old removed address", profilePhotoUrl: "Old removed photo", allergies: "Old medical field",
  });
  assert.equal(result.userId, uid); assert.equal(result.fullName, "");
  assert.equal(result.profilePhotoUrl, ""); assert.equal(result.conditions, "");
  assert.equal(result.address, undefined); assert.equal(result.allergies, undefined);
});

test("sign-in does not add stale contact aliases over a saved or deliberately cleared phone number", () => {
  const oldContact = {
    ...seed, contactNumber: seed.phone, contactPhone: seed.phone,
    mobileNumber: seed.phone, phoneDigits: seed.phone,
  };
  for (const phone of ["09987654321", ""]) {
    const result = mergePatientAccountRecord({ phone }, oldContact);
    assert.equal(result.phone, phone);
    for (const field of ["contactNumber", "contactPhone", "mobileNumber", "phoneDigits"]) {
      assert.equal(Object.hasOwn(result, field), false, field);
    }
  }
});

test("a missing registration row receives identity fields, never passwords, OTPs or raw PINs", async () => {
  const r = adminRuntime(null);
  await r.mirror(`users/${uid}`, { ...seed, password: "test-secret", pin: "123456", otp: "654321", idToken: "private-token" }, "token");
  assert.equal(r.remote().fullName, seed.fullName); assert.equal(r.remote().role, "patient");
  for (const field of ["password", "pin", "otp", "idToken"]) assert.equal(Object.hasOwn(r.remote(), field), false);
});

test("explicit Google profile completion edits only its submitted name and phone", async () => {
  const r = adminRuntime();
  await r.mirror(`patientProfiles/${uid}`, seed, "token", ["fullName", "phone"]);
  assert.equal(r.remote().fullName, seed.fullName); assert.equal(r.remote().phone, seed.phone);
  for (const field of ["address", "allergies", "profilePhotoUrl", "patientNumber", "futureProfileField"]) {
    assert.deepEqual(r.remote()[field], saved[field]);
  }
});

test("mirror refuses cross-account, root and clinical collection writes", async () => {
  const r = adminRuntime();
  for (const path of ["users/other-patient", "patientProfiles/other-patient", "users", "medicalRecords/patient-one", "users/patient-one/role"]) {
    await assert.rejects(r.mirror(path, seed, "token"), { code: "PATIENT_ACCOUNT_SYNC_UNAVAILABLE" });
  }
  assert.deepEqual(r.paths, []);
});

test("invalid cloud data, database errors and aborted transactions fail without claiming a save", async () => {
  for (const current of ["corrupt", [], 123]) await assert.rejects(adminRuntime(current).mirror(`users/${uid}`, seed, "token"));
  await assert.rejects(adminRuntime(saved, { failure: true }).mirror(`users/${uid}`, seed, "token"));
  await assert.rejects(adminRuntime(saved, { committed: false }).mirror(`users/${uid}`, seed, "token"));
});

function restRuntime(handler) {
  const requests = [];
  const mirror = createPatientAccountMirror({
    urlFor: (path, token) => `https://database.example.test/${path}.json?auth=${token}`,
    getFirebaseApp: () => null,
    fetch: async (url, input) => { requests.push({ url, input }); return handler(input, requests.length); },
  });
  return { mirror, requests };
}

test("REST mirror retries a conflicting save with the latest Firebase data and a new ETag", async () => {
  let remote = structuredClone(saved);
  let revision = 1;
  const r = restRuntime(async input => {
    if (input.method !== "PUT") {
      assert.equal(input.headers["X-Firebase-ETag"], "true");
      return Response.json(remote, { headers: { ETag: `"${revision}"` } });
    }
    const next = JSON.parse(input.body);
    assert.equal(input.headers["if-match"], `"${revision}"`);
    if (revision === 1) {
      remote.address = "Concurrent saved address"; remote.profilePhotoUrl = "https://photos.example.test/new.jpg";
      revision++; return Response.json(remote, { status: 412 });
    }
    remote = next; return Response.json(remote);
  });
  await r.mirror(`patientProfiles/${uid}`, seed, "token");
  assert.equal(r.requests.length, 4);
  assert.equal(remote.address, "Concurrent saved address");
  assert.equal(remote.profilePhotoUrl, "https://photos.example.test/new.jpg");
  assert.equal(remote.fullName, saved.fullName);
});

test("REST mirror never writes after a failed read, invalid JSON or missing ETag", async () => {
  for (const response of [Response.json({}, { status: 503 }), Response.json(saved),
    new Response("invalid-json", { headers: { ETag: '"1"' } })]) {
    const r = restRuntime(async () => response);
    await assert.rejects(r.mirror(`patientProfiles/${uid}`, seed, "token"));
    assert.equal(r.requests.length, 1);
    assert.equal(r.requests[0].input.method, undefined);
  }
});

test("REST mirror refuses failed writes and stops after bounded concurrent conflicts", async () => {
  for (const status of [403, 503, 412]) {
    const r = restRuntime(async input => input.method === "PUT"
      ? Response.json({}, { status }) : Response.json(saved, { headers: { ETag: '"1"' } }));
    await assert.rejects(r.mirror(`patientProfiles/${uid}`, seed, "token"), { code: "PATIENT_ACCOUNT_SYNC_UNAVAILABLE" });
    assert.equal(r.requests.length, status === 412 ? 10 : 2);
  }
});
