const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const dotenv = require("dotenv");
const { cert, initializeApp, deleteApp } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");
const { getAuth } = require("firebase-admin/auth");
const { findStaffAccount, hasStaffRole } = require("../src/patient-auth-access");

dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env"), override: false });

const confirm = process.argv.includes("--confirm");
const includeClinicRecords = process.argv.includes("--include-clinic-records");
const databaseURL =
  process.env.FIREBASE_DATABASE_URL ||
  process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL ||
  "";
const projectId =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ||
  "";
const localStorePath = path.resolve(__dirname, "..", process.env.ALPHASTAR_DATA_FILE || "./data/local-store.json");

function normalizeEmail(email = "") {
  return String(email || "").trim().toLowerCase();
}

function emailRegistryKey(email = "") {
  return crypto.createHash("sha256").update(normalizeEmail(email)).digest("hex");
}

function initFirebaseAdmin() {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "";
  const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || "";
  const credential = serviceAccountJson
    ? cert(JSON.parse(serviceAccountJson))
    : serviceAccountPath
      ? cert(JSON.parse(fs.readFileSync(
          fs.existsSync(path.resolve(serviceAccountPath))
            ? path.resolve(serviceAccountPath)
            : path.resolve(__dirname, "..", serviceAccountPath), "utf8")))
      : null;

  if (!credential) {
    throw new Error(
      "Firebase Admin credentials are missing. Add FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS to backend/.env.",
    );
  }

  if (!databaseURL) {
    throw new Error("FIREBASE_DATABASE_URL is missing in backend/.env.");
  }

  return initializeApp({
    credential,
    databaseURL,
    projectId: projectId || undefined,
  });
}

function rows(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value).map(([id, record]) => ({
    ...(record && typeof record === "object" ? record : {}),
    id,
  }));
}

function isPatientUser(user) {
  return String(user?.role || "").trim().toLowerCase() === "patient";
}

async function main() {
  const app = initFirebaseAdmin();
  const db = getDatabase(app);

  const [usersSnapshot, profilesSnapshot, registrySnapshot, staffSnapshot] = await Promise.all([
    db.ref("users").once("value"),
    db.ref("patientProfiles").once("value"),
    db.ref("emailRegistry").once("value"),
    db.ref("staff").once("value"),
  ]);

  const localStore = fs.existsSync(localStorePath) ? JSON.parse(fs.readFileSync(localStorePath, "utf8")) : {};
  const remoteCollections = { users: usersSnapshot.val(), staff: staffSnapshot.val() };
  const users = rows({ ...localStore.users, ...usersSnapshot.val() });
  const profiles = rows({ ...localStore.patientProfiles, ...profilesSnapshot.val() });
  const registry = rows(registrySnapshot.val());
  const usersByUid = new Map(users.map((user) => [user.id, user]));
  const patientUids = new Set();

  for (const user of users) {
    if (isPatientUser(user)) patientUids.add(user.id);
  }

  for (const profile of profiles) {
    const uid = profile.userId || profile.id;
    const matchingUser = usersByUid.get(uid);
    if (uid && (!matchingUser || isPatientUser(matchingUser))) {
      patientUids.add(uid);
    }
  }

  const authRecords = {};
  let protectedCount = 0;
  for (const uid of patientUids) {
    let authUser;
    try { authUser = await getAuth(app).getUser(uid); }
    catch (error) { if (error.code !== "auth/user-not-found") throw error; }
    const email = authUser?.email || usersByUid.get(uid)?.email || profiles.find(p => (p.userId || p.id) === uid)?.email || "";
    if (hasStaffRole(authUser?.customClaims) || findStaffAccount(remoteCollections, email, uid) || findStaffAccount(localStore, email, uid)) {
      patientUids.delete(uid);
      protectedCount += 1;
    } else if (authUser) {
      authRecords[uid] = { uid, email: authUser.email, displayName: authUser.displayName || "", providerData: authUser.providerData };
    }
  }

  const patientList = Array.from(patientUids).sort().map((uid) => {
    const user = usersByUid.get(uid) || {};
    const profile = profiles.find((item) => (item.userId || item.id) === uid) || {};
    return {
      email: authRecords[uid]?.email || user.email || profile.email || "",
      name: user.fullName || user.name || profile.fullName || profile.name || "Patient",
      uid,
    };
  });

  console.log(`Project: ${projectId || "(not configured)"}`);
  console.log(`Realtime Database: ${databaseURL}`);
  console.log(`Patient accounts found: ${patientList.length}`);
  console.log(`Staff-linked candidates protected: ${protectedCount}`);
  for (const patient of patientList.slice(0, 50)) {
    console.log(`- ${patient.uid} | ${patient.email || "no-email"} | ${patient.name}`);
  }
  if (patientList.length > 50) {
    console.log(`...and ${patientList.length - 50} more`);
  }

  if (!confirm) {
    console.log("");
    console.log("Dry run only. No data was deleted.");
    console.log("Run again with --confirm to delete patient accounts.");
    console.log("Add --include-clinic-records only if you also want linked patient appointments, queue entries, records, notifications, and payments removed.");
    await deleteApp(app);
    return;
  }

  const updates = {};
  for (const uid of patientUids) {
    updates[`users/${uid}`] = null;
    updates[`patientProfiles/${uid}`] = null;
  }

  for (const item of registry) {
    if (patientUids.has(item.uid)) {
      updates[`emailRegistry/${item.id}`] = null;
    }
  }

  for (const patient of patientList) {
    if (patient.email) {
      updates[`emailRegistry/${emailRegistryKey(patient.email)}`] = null;
    }
  }

  if (includeClinicRecords) {
    const linkedCollections = [
      "appointments",
      "queueEntries",
      "medicalRecords",
      "notifications",
      "payments",
    ];

    for (const collection of linkedCollections) {
      const snapshot = await db.ref(collection).once("value");
      for (const item of rows(snapshot.val())) {
        const linkedUid = String(item.userId || item.patientId || item.uid || "");
        if (patientUids.has(linkedUid)) updates[`${collection}/${item.id}`] = null;
      }
    }
  }

  const remoteBefore = {};
  for (const collection of new Set(Object.keys(updates).map(key => key.split("/")[0]))) {
    const snapshot = await db.ref(collection).once("value");
    const values = snapshot.val() || {};
    for (const key of Object.keys(updates).filter(key => key.startsWith(`${collection}/`))) {
      remoteBefore[key] = values[key.slice(collection.length + 1)] ?? null;
    }
  }
  const backupPath = path.resolve(__dirname, "../data", `patient-account-backup-${Date.now()}.json`);
  fs.mkdirSync(path.dirname(backupPath), { recursive: true });
  fs.writeFileSync(backupPath, JSON.stringify({ projectId, databaseURL, remoteBefore, localStorePath, localBefore: localStore, authRecords }, null, 2));
  console.log(`Account/profile backup saved: ${backupPath}`);

  let deletedAuthCount = 0;
  for (const uid of patientUids) {
    try {
      await getAuth(app).deleteUser(uid);
      deletedAuthCount += 1;
    } catch (error) {
      if (error?.code !== "auth/user-not-found") {
        throw new Error(`Unable to delete Auth user ${uid}; stopping cleanup: ${error.message}`);
      }
    }
  }

  await db.ref().update(updates);
  if (fs.existsSync(localStorePath)) {
    const current = JSON.parse(fs.readFileSync(localStorePath, "utf8"));
    const emails = new Set(patientList.map(patient => normalizeEmail(patient.email)).filter(Boolean));
    const emailKeys = new Set([...emails].map(emailRegistryKey));
    for (const collection of ["users", "patientProfiles", "profiles", "emailRegistry", "authChallenges", "registrationTokens", "passwordResetLinks"]) {
      for (const [key, row] of Object.entries(current[collection] || {})) {
        if (findStaffAccount(current, row?.email || "", row?.uid || row?.userId || key)) continue;
        if (patientUids.has(key) || patientUids.has(row?.uid) || patientUids.has(row?.userId) || emails.has(normalizeEmail(row?.email)) || (collection === "emailRegistry" && emailKeys.has(key))) {
          delete current[collection][key];
        }
      }
    }
    fs.writeFileSync(localStorePath, JSON.stringify(current, null, 2));
  }

  console.log("");
  console.log(`Deleted Realtime Database patient entries: ${patientUids.size}`);
  console.log(`Deleted Firebase Auth patient users: ${deletedAuthCount}`);
  console.log("Admin/staff accounts were not deleted.");
  console.log("Local backend registrations were cleared. Any separately hosted backend cache must also be checked.");
  await deleteApp(app);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
