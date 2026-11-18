"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const proof = require("./helpers/school-id"), { schoolIdPhoto, examinationPhoto } = require("../src/examination-photo");
const { submitSmpe, __test: forms } = require("../src/smpe-routes");
const now = Date.parse("2026-11-17T04:00:00Z");
const seed = () => ({ users: { patient: { role: "patient" }, other: { role: "patient" }, staff: { role: "staff" }, doctor: { role: "doctor" } } });
const input = (type = "smape", image) => ({ examinationType: type, ...(image !== undefined ? { schoolIdPhoto: image } : {}), personalBackground: { firstName: "Synthetic", lastName: "Patient" }, medicalHistory: {}, medicalHistoryDetails: {}, physicalAssessment: {} });
const send = (root, value) => submitSmpe(root, value, { uid: "patient" }, { recordKey: "student_form", medicalRecordId: "SMAPE-SYNTHETIC" }, now);
test("school ID accepts a bounded, uncropped landscape image; portraits still require a square", () => {
  assert.equal(schoolIdPhoto(proof), proof);
  assert.throws(() => examinationPhoto(proof), { code: "INVALID_PATIENT_PHOTO" });
  for (const image of ["https://example.invalid/id.png", "data:image/svg+xml;base64,AAAA", proof + "A", "data:image/png;base64," + "A".repeat(580000)]) assert.throws(() => schoolIdPhoto(image), { code: "INVALID_SCHOOL_ID_PHOTO" });
  const oversized = Buffer.from(proof.split(",")[1], "base64"); oversized.writeUInt32BE(20000, 16);
  assert.throws(() => schoolIdPhoto("data:image/png;base64," + oversized.toString("base64")), { code: "INVALID_SCHOOL_ID_PHOTO" });
});
test("a new student submission requires proof before any record, notification or audit is written", () => {
  for (const image of [undefined, "", null, "not-an-image"]) { const root = seed(), before = structuredClone(root); assert.throws(() => send(root, input("smape", image)), error => ["SCHOOL_ID_REQUIRED", "INVALID_SCHOOL_ID_PHOTO"].includes(error.code)); assert.deepEqual(root, before); }
});
test("student proof is saved privately with the form and history, never copied to notices or audit details", () => {
  const root = seed(), saved = send(root, input("smape", proof)).record;
  assert.equal(saved.schoolIdPhoto, proof); assert.equal(saved.status, "Pending");
  assert.doesNotMatch(JSON.stringify([root.notifications, root.auditLogs]), /data:image|schoolIdPhoto/);
  const expected = { expectedRevision: 1, expectedSubmittedAt: saved.submittedAt };
  const approved = forms.approveSmpe(root, saved.id, expected, { uid: "staff" }, now + 1000).record;
  assert.equal(approved.reviewHistory[0].schoolIdPhoto, proof);
  const updated = forms.updateSmpe(root, saved.id, { ...expected, physicalAssessment: { height: "165" } }, { uid: "doctor" }, now + 2000).record;
  assert.equal(updated.schoolIdPhoto, proof); assert.equal(updated.revisionHistory[0].schoolIdPhoto, proof);
});
test("non-student submissions need no school ID and never collect an echoed student attachment", () => {
  assert.equal(send(seed(), input("mape")).record.status, "Pending");
  assert.equal(send(seed(), input("mape", proof)).record.schoolIdPhoto, undefined);
});
test("legacy saved student forms without proof can still be reviewed and corrected", () => {
  const root = seed(); const saved = send(root, input("smape", proof)).record; delete root.medicalRecords[saved.id].schoolIdPhoto;
  const expected = { expectedRevision: 1, expectedSubmittedAt: saved.submittedAt };
  assert.equal(forms.approveSmpe(root, saved.id, expected, { uid: "staff" }, now + 1000).record.status, "Approved");
  assert.equal(forms.updateSmpe(root, saved.id, { ...expected, physicalAssessment: { height: "160" } }, { uid: "doctor" }, now + 2000).record.physicalAssessment.height, "160");
});
