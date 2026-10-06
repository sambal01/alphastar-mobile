"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { patientProviderId, providerRegistryKey, legacyRegistryKey, providerCollections,
  providerEmail, verifiedGoogleExchangeEmail, assertSeparateProvider, ensureFirebaseProviderSeparation } = require("../src/patient-provider-identity");

test("same normalized Gmail has different provider registry keys and preserves legacy entries", () => {
  const email = "patient@gmail.com";
  const password = providerRegistryKey(email, "password");
  const google = providerRegistryKey(email, "google.com");
  assert.notEqual(password, google);
  assert.notEqual(password, legacyRegistryKey(email));
  assert.equal(google, providerRegistryKey(" Patient@Gmail.com ", "google.com"));
  assert.throws(() => patientProviderId("staff"), { status: 400 });
});

test("same email lookups isolate users, profiles and registries without mutating any records", () => {
  const collections = {
    users: { original: { email: "same@gmail.com" }, google: { email: "same@gmail.com", authProviderId: "google.com" } },
    patientProfiles: { original: { userId: "original", fullName: "Original" }, google: { userId: "google", fullName: "New Google" } },
    profiles: { google: { userId: "google", address: "New address" } },
    emailRegistry: { old: { uid: "original" }, googleEntry: { uid: "google" } },
    appointments: { originalVisit: { userId: "original" } },
  };
  const before = JSON.stringify(collections);
  const original = providerCollections(collections, "password");
  const google = providerCollections(collections, "google.com");
  assert.deepEqual(Object.keys(original.users), ["original"]);
  assert.deepEqual(Object.keys(google.patientProfiles), ["google"]);
  assert.deepEqual(Object.keys(original.emailRegistry), ["old"]);
  assert.equal(JSON.stringify(collections), before);
});

test("provider identity comes from Firebase provider data, not an arbitrary contact email", () => {
  const google = { uid: "google", email: "wrong@example.test", providerData: [{ providerId: "google.com", email: "same@gmail.com" }] };
  assert.equal(providerEmail(google, "google.com"), "same@gmail.com");
  assertSeparateProvider(google, "google.com");
  assert.throws(() => assertSeparateProvider(google, "password"), { code: "PATIENT_PROVIDER_MISMATCH" });
});

test("already-linked accounts retain password access but cannot reuse the profile through Google", () => {
  const user = { providerData: [{ providerId: "password" }, { providerId: "google.com" }] };
  assertSeparateProvider(user, "password");
  assert.throws(() => assertSeparateProvider(user, "google.com"), { status: 409, code: "PATIENT_LINKED_ACCOUNT_REQUIRES_MIGRATION" });
});

test("missing Google profile fields require a verified Firebase OAuth email bound to the exact provider subject", () => {
  const user = { providerUserInfo: [{ providerId: "google.com", rawId: "google-subject" }] };
  const result = { providerId: "google.com", rawUserInfo: JSON.stringify({ sub: "google-subject", email: "same@gmail.com", email_verified: true }) };
  assert.equal(verifiedGoogleExchangeEmail(result, user), "same@gmail.com");
  assert.equal(verifiedGoogleExchangeEmail({ ...result, rawUserInfo: JSON.stringify({ sub: "another-subject", email: "same@gmail.com", email_verified: true }) }, user), "");
  assert.equal(verifiedGoogleExchangeEmail({ ...result, rawUserInfo: JSON.stringify({ sub: "google-subject", email: "same@gmail.com", email_verified: false }) }, user), "");
  assert.equal(verifiedGoogleExchangeEmail({ ...result, providerId: "password" }, user), "");
  assert.equal(verifiedGoogleExchangeEmail({ ...result, rawUserInfo: "not-json" }, user), "");
});

test("rollout preflight reads Firebase configuration and fails closed before credential exchange", async () => {
  const calls = [];
  const app = { options: { credential: { getAccessToken: async () => ({ access_token: "test-access" }) } } };
  const check = value => ensureFirebaseProviderSeparation({ app, projectId: "test-project", fetchConfig: async (url, input) => {
    calls.push({ url, input });
    return { ok: true, json: async () => ({ signIn: { allowDuplicateEmails: value } }) };
  } });
  await assert.rejects(check(false), { status: 503, code: "PATIENT_PROVIDER_SEPARATION_NOT_READY" });
  await check(true);
  assert.equal(calls[0].input.method, undefined); // GET only; no remote writes.
  assert.equal(calls[0].input.headers.Authorization, "Bearer test-access");
  await assert.rejects(ensureFirebaseProviderSeparation({ app, projectId: "test-project", fetchConfig: async () => { throw Error("Network error"); } }), { status: 503 });
  await assert.rejects(ensureFirebaseProviderSeparation({ app: null, projectId: "test-project" }), { status: 503 });
});
