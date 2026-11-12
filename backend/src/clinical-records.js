"use strict";

// Private clinical work is deliberately separate from patient-readable medical forms.
const { transactionWithLiveSnapshot } = require("./realtime-transaction");
const { catalog } = require("./service-journey");
const ROLES = new Set(["admin", "staff", "doctor"]);
const VITALS = Object.freeze({ height: "Height (cm)", weight: "Weight (kg)", bloodPressure: "Blood pressure (mmHg)", pulseRate: "Pulse (bpm)", respiratoryRate: "Respiratory rate (/min)", temperature: "Temperature (°C)" });
const NOTES = Object.freeze({ concern: "Presenting concern", findings: "Findings / results", assessment: "Clinical assessment", treatment: "Treatment / instructions", followUp: "Follow-up instructions" });
class ClinicalError extends Error {
  constructor(message, status = 400, code = "CLINICAL_INVALID") { super(message); Object.assign(this, { status, code }); }
}
const values = value => Object.values(value || {}).filter(Boolean);
const active = row => Boolean(row && row.active !== false && !row.disabled && !row.deleted && !row.deletedAt && ![row.status, row.accountStatus].some(value => /^(inactive|disabled|suspended|blocked|deleted)$/i.test(String(value || ""))));
function key(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,180}$/.test(value) || ["__proto__", "constructor", "prototype"].includes(value)) throw new ClinicalError("Invalid record reference.");
  return value;
}
function actorFor(root, actor, patient = false) {
  const user = root.users?.[actor?.uid], staff = root.staff?.[actor?.uid];
  const role = String(user?.role || user?.accountRole || staff?.accountRole || staff?.role || "").toLowerCase();
  if (!active(user) || (staff && !active(staff)) || !(patient ? role === "patient" : ROLES.has(role))) throw new ClinicalError("Your account cannot access these records.", 403, "CLINICAL_FORBIDDEN");
  // Only the server-managed staff record (not a self-editable user profile)
  // or a private reviewer designation may confer clinical-release authority.
  const canRelease = !patient && (role === "doctor" || String(staff?.accountType || "").toLowerCase() === "doctor" || root.clinicalReviewers?.[actor.uid]?.active === true);
  return { uid: actor.uid, role, name: String(staff?.name || staff?.fullName || user.fullName || user.name || "Clinic staff").slice(0, 160), canRelease };
}
function validTime(value) { return typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : ""; }
function firstApproval(root, uid) {
  const dates = [root.patientAdmissions?.[uid]?.firstApprovedAt];
  for (const form of values(root.medicalRecords)) {
    if (form.userId !== uid || form.patientSubmitted !== true || form.recordType !== "patient_medical_record" || form.deleted || form.deletedAt) continue;
    dates.push(form.firstApprovedAt);
    for (const version of [form, ...values(form.reviewHistory), ...values(form.revisionHistory)]) {
      if (/^(approved|completed|reviewed)$/i.test(String(version.status || ""))) dates.push(version.reviewedAt);
    }
  }
  return dates.map(validTime).filter(Boolean).sort()[0] || "";
}
function admitApprovedPatient(root, uid, recordKey, now) {
  key(uid); key(recordKey);
  const previous = root.patientAdmissions?.[uid];
  const firstApprovedAt = firstApproval(root, uid) || new Date(now).toISOString();
  const admission = { ...(previous || {}), userId: uid, firstApprovedAt, updatedAt: new Date(now).toISOString(), forms: { ...(previous?.forms || {}), [recordKey]: true } };
  (root.patientAdmissions ||= {})[uid] = admission;
  // Approval links the reviewed demographics to the existing account; it does
  // not create a second user or replace verified email/security fields.
  const personal = root.medicalRecords?.[recordKey]?.personalBackground || {};
  const profile = { ...(root.patientProfiles?.[uid] || {}), userId: uid, updatedAt: admission.updatedAt };
  const fullName = [personal.firstName, personal.middleName, personal.lastName].filter(value => typeof value === "string" && value.trim()).join(" ").trim().slice(0, 160);
  if (fullName) profile.fullName = fullName;
  if (typeof personal.dateOfBirth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(personal.dateOfBirth)) profile.birthDate = personal.dateOfBirth;
  if (typeof personal.sex === "string" && personal.sex.trim()) profile.gender = personal.sex.trim().slice(0, 24);
  if (typeof personal.contactNumber === "string" && personal.contactNumber.trim()) {
    const phone = personal.contactNumber.trim().slice(0, 40);
    Object.assign(profile, { phone, contactNumber: phone, contactPhone: phone, mobileNumber: phone });
  }
  (root.patientProfiles ||= {})[uid] = profile;
  return admission;
}
function identity(root, input) {
  if (Boolean(input?.userId) === Boolean(input?.clinicRecordId)) throw new ClinicalError("Select one patient from Patient Records.");
  if (input.userId) {
    const userId = key(input.userId), user = root.users?.[userId];
    if (!active(user) || String(user.role).toLowerCase() !== "patient") throw new ClinicalError("This patient account is unavailable.", 404);
    const hasLegacyApproval = values(root.medicalRecords).some(row => row.userId === userId && row.patientSubmitted === true && /^(approved|completed|reviewed)$/i.test(String(row.status || "")));
    if (!firstApproval(root, userId) && !hasLegacyApproval) throw new ClinicalError("Approve the patient's SMAPE or MAPE application first.", 409, "CLINICAL_APPROVAL_REQUIRED");
    return { userId };
  }
  const clinicRecordId = key(input.clinicRecordId), profile = root.patientProfiles?.[clinicRecordId];
  if (!profile || profile.recordKind !== "clinic_only" || profile.deleted || profile.deletedAt) throw new ClinicalError("This clinic patient is unavailable.", 404);
  return { clinicRecordId };
}
function serviceCatalog(root) {
  return catalog(root).filter(row => row.status === "active" && row.active !== false && !row.deleted && !row.deletedAt && !/home[ _-]*service/i.test([row.service_id, row.service_name, row.department].join(" ")))
    .map(row => ({ id: row.service_id, name: row.service_name, department: String(row.department || "") })).filter(row => row.name).sort((a,b) => a.name.localeCompare(b.name));
}
function text(raw, limit, label) {
  if (typeof raw !== "string" || raw.length > limit) throw new ClinicalError(label + " must be text with no more than " + limit + " characters.");
  return raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
}
function exactObject(input, allowed) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(field => !allowed.includes(field))) throw new ClinicalError("The record contains an unsupported field.");
}
function clinicalPatch(input) {
  const notes = {}, vitals = {};
  exactObject(input.notes, Object.keys(NOTES)); exactObject(input.vitals, Object.keys(VITALS));
  for (const field of Object.keys(NOTES)) notes[field] = text(input.notes[field] ?? "", 6000, NOTES[field]);
  for (const field of Object.keys(VITALS)) vitals[field] = text(input.vitals[field] ?? "", 120, VITALS[field]);
  for (const field of ["height", "weight", "pulseRate", "respiratoryRate", "temperature"]) {
    if (vitals[field] && (!/^\d+(\.\d+)?$/.test(vitals[field]) || Number(vitals[field]) <= 0 || Number(vitals[field]) > 1000)) throw new ClinicalError("Check the measurement for " + VITALS[field] + ".");
  }
  if (vitals.bloodPressure && !/^\d{1,3}\s*\/\s*\d{1,3}$/.test(vitals.bloodPressure)) throw new ClinicalError("Enter blood pressure as two numbers, for example 120/80.");
  return { notes, vitals };
}
function audit(root, record, actor, action, now) {
  const id = "clinical-" + record.id + "-r" + record.revision;
  (root.auditLogs ||= {})[id] = { id, action, actorId: actor.uid, actorRole: actor.role, targetType: "clinicalVisits", targetId: record.id, timestamp: now, details: { revision: record.revision } };
}
function createVisit(root, input, actor, now) {
  const staff = actorFor(root, actor);
  exactObject(input, ["id", "userId", "clinicRecordId", "serviceId"]);
  const id = key(input.id), patient = identity(root, input), selected = serviceCatalog(root).find(row => row.id === input.serviceId);
  if (!selected) throw new ClinicalError("Choose an active clinic service.");
  const existing = root.clinicalVisits?.[id];
  if (existing) {
    if (existing.userId !== patient.userId || existing.clinicRecordId !== patient.clinicRecordId || existing.serviceId !== selected.id || existing.createdBy !== staff.uid) throw new ClinicalError("This request reference has already been used.", 409, "CLINICAL_CONFLICT");
    return { record: existing, duplicate: true };
  }
  const timestamp = new Date(now).toISOString();
  const record = { id, ...patient, serviceId: selected.id, serviceName: selected.name, department: selected.department, status: "draft", revision: 1, visitAt: timestamp, createdAt: timestamp, createdBy: staff.uid, updatedAt: timestamp, updatedBy: staff.uid, vitals: {}, notes: {} };
  (root.clinicalVisits ||= {})[id] = record;
  audit(root, record, staff, "clinical_visit_created", timestamp);
  return { record, duplicate: false };
}
function updateVisit(root, id, input, actor, now, release = false) {
  id = key(id); const staff = actorFor(root, actor);
  exactObject(input, release ? ["expectedRevision"] : ["expectedRevision", "status", "notes", "vitals"]);
  const record = root.clinicalVisits?.[id];
  if (!record) throw new ClinicalError("This visit is unavailable.", 404);
  if (!Number.isSafeInteger(record.revision) || record.revision < 1 || record.revision >= Number.MAX_SAFE_INTEGER) throw new ClinicalError("This record needs a clinic administrator's review before another revision can be saved.", 409, "CLINICAL_STALE");
  if (release && !staff.canRelease) throw new ClinicalError("A doctor or designated clinical reviewer must release the result.", 403, "CLINICAL_REVIEWER_REQUIRED");
  if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 1) throw new ClinicalError("Open the latest record before saving.");
  // A retried release of the same reviewed version is safe and sends no duplicate notice.
  if (release && record.status === "released" && input.expectedRevision === record.revision - 1) return { record, duplicate: true };
  if (record.status === "released") throw new ClinicalError("Released records are read-only. Create a new visit for a subsequent encounter.", 409, "CLINICAL_RELEASED");
  if (record.revision !== input.expectedRevision) throw new ClinicalError("This record changed. Reopen it before saving.", 409, "CLINICAL_STALE");
  if (release && record.status !== "awaiting_review") throw new ClinicalError("Save and submit the result for clinical review first.", 409);
  if (!release && !["draft", "awaiting_review"].includes(input.status)) throw new ClinicalError("Choose Draft or Ready for review.");
  const patch = release ? {} : clinicalPatch(input);
  if ((release || input.status === "awaiting_review") && !String((patch.notes || record.notes)?.findings || "").trim()) throw new ClinicalError("Enter the findings or results before requesting review.");
  const timestamp = new Date(now).toISOString();
  const next = { ...record, ...patch, revision: record.revision + 1, status: release ? "released" : input.status, updatedAt: timestamp, updatedBy: staff.uid };
  if (release) Object.assign(next, { releasedAt: timestamp, releasedBy: staff.uid, reviewerName: staff.name });
  root.clinicalVisits[id] = next;
  // Audit revisions are private; released content is never overwritten.
  (root.clinicalVisitRevisions ||= {})[id + "_r" + record.revision] = record;
  audit(root, next, staff, release ? "clinical_result_released" : "clinical_visit_updated", timestamp);
  if (release && record.userId) {
    const noticeId = "clinical-release-" + id;
    (root.notifications ||= {})[noticeId] = { id: noticeId, userId: record.userId, title: "Medical record available", message: "The clinic released a medical record. Open Medical Records History to view it.", referenceType: "clinicalVisits", referenceId: id, type: "clinical_result_released", source: "desktop", createdAt: timestamp, updatedAt: timestamp, timestamp, read: false, isRead: false };
  }
  return { record: next, duplicate: false };
}
function releasedHistory(records, uid) {
  return values(records).filter(row => row.userId === uid && !row.clinicRecordId && row.status === "released" && validTime(row.releasedAt)).map(row => ({
    id: row.id, serviceName: row.serviceName, department: row.department, visitAt: row.visitAt, releasedAt: row.releasedAt, reviewerName: row.reviewerName,
    vitals: Object.fromEntries(Object.keys(VITALS).map(field => [field, String(row.vitals?.[field] || "")])),
    notes: Object.fromEntries(Object.keys(NOTES).map(field => [field, String(row.notes?.[field] || "")])),
  })).sort((a,b) => b.visitAt.localeCompare(a.visitAt));
}
async function mutate(database, apply) {
  let result, rejection;
  const transaction = await transactionWithLiveSnapshot(database.ref(), current => {
    result = rejection = undefined;
    const root = JSON.parse(JSON.stringify(current || {}));
    try { result = apply(root); return root; } catch (error) { rejection = error; return undefined; }
  });
  if (rejection) throw rejection;
  if (!transaction.committed || !result) throw new ClinicalError("The record changed. Try again.", 409, "CLINICAL_CONFLICT");
  return result;
}
function registerClinicalRoutes(app, options) {
  const now = options.now || Date.now;
  const wrap = work => async (req, res) => {
    res.set("Cache-Control", "no-store");
    try { res.json({ ok: true, ...await work(req) }); }
    catch (error) { const known = error instanceof ClinicalError; res.status(known ? error.status : 503).json({ ok: false, code: known ? error.code : "CLINICAL_UNAVAILABLE", error: known ? error.message : "Medical records are temporarily unavailable. Please try again." }); }
  };
  const staffAccess = req => { if (!req.staffAccess?.database || !req.staffAccess?.actor?.uid) throw new ClinicalError("Staff sign-in is required.", 401); return req.staffAccess; };
  app.get("/api/staff/clinical-records", wrap(async req => {
    const { database, actor } = staffAccess(req), root = (await database.ref().get()).val() || {};
    const staff = actorFor(root, actor), patient = identity(root, req.query);
    const records = values(root.clinicalVisits).filter(row => patient.userId ? row.userId === patient.userId && !row.clinicRecordId : row.clinicRecordId === patient.clinicRecordId && !row.userId).sort((a,b) => b.visitAt.localeCompare(a.visitAt));
    return { records, services: serviceCatalog(root), canRelease: staff.canRelease };
  }));
  app.post("/api/staff/clinical-records", wrap(async req => { const { database, actor } = staffAccess(req); return mutate(database, root => createVisit(root, req.body, actor, now())); }));
  app.put("/api/staff/clinical-records/:id", wrap(async req => { const { database, actor } = staffAccess(req); return mutate(database, root => updateVisit(root, req.params.id, req.body, actor, now())); }));
  app.post("/api/staff/clinical-records/:id/release", wrap(async req => { const { database, actor } = staffAccess(req); return mutate(database, root => updateVisit(root, req.params.id, req.body, actor, now(), true)); }));
  app.get("/api/patient/clinical-records", wrap(async req => {
    const token = String(req.headers.authorization || "").match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) throw new ClinicalError("Sign in to view your medical records.", 401);
    const firebaseApp = options.getFirebaseApp();
    if (!firebaseApp) throw new ClinicalError("Medical records are temporarily unavailable.", 503);
    const getAuth = options.getAuth || require("firebase-admin/auth").getAuth;
    const getDatabase = options.getDatabase || require("firebase-admin/database").getDatabase;
    let decoded;
    try { decoded = await getAuth(firebaseApp).verifyIdToken(token, true); }
    catch { throw new ClinicalError("Your session expired. Sign in again.", 401); }
    key(decoded.uid);
    if (options.assertAuthenticatorAccess) {
      try { await options.assertAuthenticatorAccess(decoded); }
      catch (error) { if (error.status === 401) throw new ClinicalError("Sign in and complete your account security verification.", 401, "PATIENT_AUTHENTICATOR_REQUIRED"); throw error; }
    }
    const database = getDatabase(firebaseApp), user = (await database.ref("users/" + decoded.uid).get()).val();
    actorFor({ users: { [decoded.uid]: user } }, { uid: decoded.uid }, true);
    const records = (await database.ref("clinicalVisits").orderByChild("userId").equalTo(decoded.uid).get()).val();
    return { records: releasedHistory(records, decoded.uid) };
  }));
}
module.exports = { registerClinicalRoutes, admitApprovedPatient, __test: { actorFor, firstApproval, identity, serviceCatalog, createVisit, updateVisit, releasedHistory, mutate, VITALS, NOTES, ClinicalError } };
