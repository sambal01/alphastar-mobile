"use strict";

const STAFF_ROLES = new Set(["admin", "staff", "doctor", "nurse", "receptionist"]);
const { providerEmail, assertSeparateProvider } = require("./patient-provider-identity");
const normalize = (value) => String(value || "").trim().toLowerCase();
const record = (value) => value && typeof value === "object" && !Array.isArray(value);

function hasStaffRole(value) {
  return Boolean(value?.admin === true || value?.staff === true || [value?.role, value?.accountRole, value?.userRole]
    .some((role) => STAFF_ROLES.has(normalize(role))));
}

function hasLoginEmail(value, email) {
  // Contact addresses describe who to contact, not who owns the login.
  return record(value) && [value.email, value.normalizedEmail, value.userEmail]
    .some((address) => normalize(address) === normalize(email));
}

function findStaffAccount(collections, email, uid = "") {
  for (const collection of ["staff", "users"]) {
    for (const [key, value] of Object.entries(collections?.[collection] || {})) {
      if (!record(value) || (collection !== "staff" && !hasStaffRole(value))) continue;
      const ownerUid = String(value.uid || value.userId || key);
      if ((uid && (key === uid || ownerUid === uid)) || hasLoginEmail(value, email)) {
        return { collection, record: value, role: [value.role, value.accountRole, value.userRole]
          .map(normalize).find((role) => STAFF_ROLES.has(role)) || "staff", uid: ownerUid };
      }
    }
  }
  return null;
}

function accessError(message, status, code) {
  return Object.assign(new Error(message), { status, code });
}

function staffAccountError() {
  return accessError(
    "This account has clinic staff access. Use a separate patient account, or ask the clinic to correct its account role.",
    403,
    "PATIENT_STAFF_ACCOUNT",
  );
}

function inactive(value) {
  return Boolean(value?.disabled || value?.deletedAt || value?.active === false ||
    [value?.status, value?.accountStatus].some((status) =>
      ["disabled", "blocked", "inactive", "suspended", "deleted"].includes(normalize(status))));
}

async function verifyPatientSignInAccess({ uid, email, idToken, authProviderId }, options) {
  const unavailable = () => accessError(
    "Patient sign-in is temporarily unavailable. Please try again shortly.",
    503,
    "PATIENT_SIGN_IN_UNAVAILABLE",
  );
  const app = options.getFirebaseApp();
  if (!app || !options.databaseConfigured) throw unavailable();
  const auth = options.getAuth(app);
  let decoded;
  try { decoded = await auth.verifyIdToken(idToken, true); }
  catch (error) {
    if (["auth/id-token-expired", "auth/id-token-revoked", "auth/invalid-id-token", "auth/user-disabled", "auth/user-not-found", "auth/argument-error"].includes(error?.code)) {
      throw accessError("Your sign-in expired. Please sign in again.", 401, "PATIENT_SIGN_IN_EXPIRED");
    }
    throw unavailable();
  }
  if (!uid || decoded.uid !== uid || !normalize(email) ||
      (decoded.email ? normalize(decoded.email) !== normalize(email) : authProviderId !== "google.com")) {
    throw accessError("Your sign-in could not be verified. Please sign in again.", 401, "PATIENT_SIGN_IN_EXPIRED");
  }

  let authUser;
  let collections;
  try {
    const database = options.getDatabase(app);
    const [currentUser, users, staff] = await Promise.all([
      auth.getUser(uid), database.ref("users").get(), database.ref("staff").get(),
    ]);
    authUser = currentUser;
    collections = { users: users.val(), staff: staff.val() };
  } catch { throw unavailable(); }
  const verifiedEmail = (authProviderId ? providerEmail(authUser, authProviderId) : normalize(authUser.email)) ||
    (authProviderId === "google.com" && options.getVerifiedGoogleEmail ? await options.getVerifiedGoogleEmail(uid, authUser) : "");
  if (authUser.uid !== uid || verifiedEmail !== normalize(email)) throw unavailable();
  if (authProviderId) {
    assertSeparateProvider(authUser, authProviderId);
    const tokenProvider = decoded.firebase?.sign_in_provider;
    if (tokenProvider !== authProviderId && tokenProvider !== "custom") {
      throw accessError("Use this account's original sign-in method.", 403, "PATIENT_PROVIDER_MISMATCH");
    }
  }

  const local = options.readStore();
  if (hasStaffRole(decoded) || hasStaffRole(authUser.customClaims) ||
      findStaffAccount(collections, email, uid) || findStaffAccount(local, email, uid)) {
    throw staffAccountError();
  }
  const user = collections.users?.[uid] || null;
  if (authProviderId === "google.com" &&
      [user, local.users?.[uid]].some(value => value && (value.authProviderId || "password") !== "google.com")) {
    throw accessError("This account already owns an email/password patient profile. Contact the clinic to separate it safely.",
      409, "PATIENT_LINKED_ACCOUNT_REQUIRES_MIGRATION");
  }
  if (inactive(authUser) || inactive(user) || inactive(local.users?.[uid])) {
    throw accessError("This patient account is inactive. Please contact the clinic for help.", 403, "PATIENT_INACTIVE");
  }
  if (options.assertAuthenticatorAccess) await options.assertAuthenticatorAccess(decoded);
  return { user, authTime: decoded.auth_time };
}

module.exports = { findStaffAccount, hasStaffRole, staffAccountError, verifyPatientSignInAccess };
