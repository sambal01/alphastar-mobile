"use strict";

// Firebase owns patient data. The backend's local signup/login cache is not a
// backup and must never replace profile edits made by patients or clinic staff.
const ACCOUNT_FIELDS = Object.freeze([
  "id", "userId", "email", "normalizedEmail", "authProviderId", "role",
  "accountStatus", "emailVerified", "createdAt", "updatedAt", "patientNumber",
  "fullName", "contactNumber", "contactPhone", "mobileNumber", "phone", "phoneDigits",
  "lastLoginAt", "welcomeEmailRequestedAt",
]);
const CONTACT_FIELDS = new Set([
  "contactNumber", "contactPhone", "mobileNumber", "phone", "phoneDigits",
]);
const PROFILE_INPUT_FIELDS = new Set(["fullName", ...CONTACT_FIELDS]);

function persistenceError(message = "Your account information could not be saved. Please try again.") {
  return Object.assign(new Error(message), { status: 503, code: "PATIENT_ACCOUNT_SYNC_UNAVAILABLE" });
}

function mergePatientAccountRecord(current, seed, editableFields = []) {
  if (current !== null && current !== undefined &&
      (typeof current !== "object" || Array.isArray(current))) throw persistenceError();
  const next = { ...(current || {}) };
  const hasSavedContact = [...CONTACT_FIELDS].some(field => Object.hasOwn(next, field));
  for (const field of ACCOUNT_FIELDS) {
    // Legacy profiles may save just one phone alias. Never add an older alias
    // that the app could then prefer over the patient's saved contact number.
    if (hasSavedContact && CONTACT_FIELDS.has(field)) continue;
    if (!Object.hasOwn(next, field) && seed[field] !== undefined && seed[field] !== null) {
      next[field] = seed[field];
    }
  }
  // Sign-in metadata is separate from the saved profile's updatedAt timestamp.
  if (seed.lastLoginAt) next.lastLoginAt = seed.lastLoginAt;
  // Only explicit Google profile completion may edit these existing fields.
  // Ordinary sign-in, signup retries and PIN recovery only fill missing keys.
  for (const field of editableFields) {
    if (!PROFILE_INPUT_FIELDS.has(field)) throw persistenceError();
    if (seed[field] !== undefined && seed[field] !== null) next[field] = seed[field];
  }
  return next;
}

function createPatientAccountMirror(options) {
  return async function mirrorPatientAccount(pathName, seed, idToken = "", editableFields = []) {
    const match = /^(users|patientProfiles)\/([^.#$\[\]/]+)$/.exec(pathName);
    if (!match || !seed || typeof seed !== "object" || Array.isArray(seed)) throw persistenceError();
    const uid = match[2];
    if ([seed.id, seed.userId].some(value => value && String(value) !== uid)) throw persistenceError();
    const merge = current => mergePatientAccountRecord(current, seed, editableFields);
    const url = options.urlFor(pathName, idToken);
    if (!url) return false;

    const firebaseApp = options.getFirebaseApp();
    if (firebaseApp) {
      // Re-read on conflicts, so concurrent mobile saves cannot be erased by
      // a sign-in that started with an older view of the patient profile.
      const result = await options.getDatabase(firebaseApp).ref(pathName).transaction(merge);
      if (!result.committed) throw persistenceError();
      return true;
    }
    if (!idToken) return false;

    // The REST fallback uses Firebase's conditional writes, never a blind PUT.
    // Refuse missing ETags or failed reads rather than guessing a blank profile.
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await options.fetch(url, {
        headers: { "X-Firebase-ETag": "true" }, signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw persistenceError();
      const etag = response.headers.get("etag");
      if (!etag) throw persistenceError();
      const next = merge(await response.json());
      const write = await options.fetch(url, {
        method: "PUT", body: JSON.stringify(next),
        headers: { "Content-Type": "application/json", "if-match": etag },
        signal: AbortSignal.timeout(15000),
      });
      if (write.status === 412) continue;
      if (!write.ok) throw persistenceError();
      return true;
    }
    throw persistenceError();
  };
}

module.exports = { createPatientAccountMirror, mergePatientAccountRecord };
