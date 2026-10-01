const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const dotenv = require("dotenv");
const { cert, initializeApp, deleteApp } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");
const { getAuth } = require("firebase-admin/auth");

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
      ? cert(require(path.resolve(serviceAccountPath)))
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
    id,
    ...(record && typeof record === "object" ? record : {}),
  }));
}

function isPatientUser(user) {
  return String(user?.role || "").trim().toLowerCase() === "patient";
}

async function main() {
  const app = initFirebaseAdmin();
  const db = getDatabase(app);

  const [usersSnapshot, profilesSnapshot, registrySnapshot] = await Promise.all([
    db.ref("users").once("value"),
    db.ref("patientProfiles").once("value"),
    db.ref("emailRegistry").once("value"),
  ]);

  const users = rows(usersSnapshot.val());
  const profiles = rows(profilesSnapshot.val());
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

  const patientList = Array.from(patientUids).sort().map((uid) => {
    const user = usersByUid.get(uid) || {};
    const profile = profiles.find((item) => (item.userId || item.id) === uid) || {};
    return {
      email: user.email || profile.email || "",
      name: user.fullName || user.name || profile.fullName || profile.name || "Patient",
      uid,
    };
  });

  console.log(`Project: ${projectId || "(not configured)"}`);
  console.log(`Realtime Database: ${databaseURL}`);
  console.log(`Patient accounts found: ${patientList.length}`);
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

  await db.ref().update(updates);

  let deletedAuthCount = 0;
  for (const uid of patientUids) {
    try {
      await getAuth(app).deleteUser(uid);
      deletedAuthCount += 1;
    } catch (error) {
      if (error?.code !== "auth/user-not-found") {
        console.warn(`Unable to delete Auth user ${uid}: ${error.message}`);
      }
    }
  }

  console.log("");
  console.log(`Deleted Realtime Database patient entries: ${patientUids.size}`);
  console.log(`Deleted Firebase Auth patient users: ${deletedAuthCount}`);
  console.log("Admin/staff accounts were not deleted.");
  await deleteApp(app);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
