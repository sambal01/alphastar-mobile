"use strict";

const crypto = require("node:crypto");
const normalize = value => String(value || "").trim().toLowerCase();

function patientProviderId(value = "password") {
  const provider = String(value || "password").trim();
  if (provider !== "password" && provider !== "google.com") {
    throw Object.assign(new Error("Choose email/password or Google sign-in."), { status: 400 });
  }
  return provider;
}

function providerRegistryKey(email, provider = "password") {
  const address = normalize(email);
  const method = patientProviderId(provider);
  // Both methods get separate keys. Legacy email-only entries stay untouched:
  // they may belong to either provider and must not be overwritten.
  return crypto.createHash("sha256").update(`${method}:${address}`).digest("hex");
}

function legacyRegistryKey(email) {
  return crypto.createHash("sha256").update(normalize(email)).digest("hex");
}

function providerCollections(collections, provider) {
  const method = patientProviderId(provider);
  const filtered = { ...collections };
  for (const name of ["users", "patientProfiles", "profiles", "emailRegistry"]) {
    filtered[name] = Object.fromEntries(Object.entries(collections?.[name] || {}).filter(([key, row]) => {
      const uid = String(row?.uid || row?.userId || key);
      const owner = collections?.users?.[uid];
      // Untagged legacy accounts keep their original email/password identity.
      return String(owner?.authProviderId || row?.authProviderId || "password") === method;
    }));
  }
  return filtered;
}

function providerEmail(user, provider) {
  const method = patientProviderId(provider);
  const linked = user?.providerData || user?.providerUserInfo || [];
  const identity = linked.find(value => value.providerId === method);
  return normalize(identity?.email || (method === "password" ? user?.email : ""));
}

function googleProviderUid(user) {
  const provider = (user?.providerData || user?.providerUserInfo || []).find(value => value.providerId === "google.com");
  return String(provider?.uid || provider?.rawId || "");
}

function verifiedGoogleExchangeEmail(result, user) {
  // Only call with Firebase's authenticated signInWithIdp response, never a
  // client-supplied rawUserInfo object or an unverified JWT payload.
  let info;
  try { info = JSON.parse(result?.rawUserInfo || "{}"); } catch { info = {}; }
  const subject = googleProviderUid(user);
  if (result?.providerId !== "google.com" || !subject || String(info.sub || info.id || "") !== subject ||
      !(info.email_verified === true || info.verified_email === true || result.emailVerified === true)) return "";
  return normalize(info.email);
}

function assertSeparateProvider(user, provider) {
  const method = patientProviderId(provider);
  const linked = user?.providerData || user?.providerUserInfo || [];
  if (!linked.some(value => value.providerId === method)) {
    throw Object.assign(new Error("Use this account's original sign-in method."), { status: 403, code: "PATIENT_PROVIDER_MISMATCH" });
  }
  if (method === "google.com" && linked.some(value => value.providerId === "password")) {
    throw Object.assign(new Error("This account already has linked sign-in methods. Contact the clinic to separate it safely; your existing records have not been moved."), {
      status: 409, code: "PATIENT_LINKED_ACCOUNT_REQUIRES_MIGRATION",
    });
  }
}

async function ensureFirebaseProviderSeparation({ app, projectId, fetchConfig = fetch }) {
  const unavailable = () => Object.assign(new Error("Separate Google accounts are not ready yet. Please use your original sign-in method or contact the clinic."), {
    status: 503, code: "PATIENT_PROVIDER_SEPARATION_NOT_READY",
  });
  if (!app?.options?.credential || !projectId) throw unavailable();
  let config;
  try {
    const token = await app.options.credential.getAccessToken();
    const response = await fetchConfig(`https://identitytoolkit.googleapis.com/admin/v2/projects/${encodeURIComponent(projectId)}/config`, {
      headers: { Authorization: `Bearer ${token.access_token}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw unavailable();
    config = await response.json();
  } catch { throw unavailable(); }
  // Check BEFORE exchanging Google credentials: the old setting can link or
  // replace the password identity during accounts:signInWithIdp itself.
  if (config?.signIn?.allowDuplicateEmails !== true) throw unavailable();
}

module.exports = { patientProviderId, providerRegistryKey, legacyRegistryKey, providerCollections, providerEmail,
  googleProviderUid, verifiedGoogleExchangeEmail,
  assertSeparateProvider, ensureFirebaseProviderSeparation };
