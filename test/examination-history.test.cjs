"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { previousExaminationForms } = require("./helpers/examinations.cjs");
const { submitSmpe, __test: workflow } = require("../backend/src/smpe-routes");
const desktop = require("../../alphastar-desktop/src/js/smpe");
const ref = record => ({ expectedRevision: workflow.revision(record), expectedSubmittedAt: workflow.submittedAt(record) });

for (const type of ["smape", "mape"]) for (const returnedAt of ["2026-06-13T01:00:00Z", "2027-01-13T01:00:00Z"]) {
  test(`${type}: pending saves stay pending and preserve the first completed form after return on ${returnedAt}`, () => {
    const root = { users: { patient: { role: "patient" }, staff: { role: "staff", name: "Synthetic Staff" } } };
    const photo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
    const payload = { patientPhoto: photo, examinationType: type, personalBackground: { firstName: "Synthetic", lastName: "Patient" }, medicalHistory: { allergy: "no" }, medicalHistoryDetails: {}, physicalAssessment: {} };
    const firstAt = Date.parse("2026-01-13T01:00:00Z");
    submitSmpe(root, payload, { uid: "patient" }, { recordKey: "form", medicalRecordId: type.toUpperCase() + "-TEST" }, firstAt);
    workflow.updateSmpe(root, "form", { ...ref(root.medicalRecords.form), physicalAssessment: { weight: "60" } }, { uid: "staff" }, firstAt + 1);
    assert.equal(root.medicalRecords.form.status, "Pending");
    assert.equal(Object.keys(root.medicalRecords).length, 1, "a pending save is not a new application");
    assert.equal(previousExaminationForms(Object.values(root.medicalRecords), "patient", type).length, 0, "pending edit copies are not completed forms");
    assert.throws(() => workflow.approveSmpe(root, "form", { expectedRevision: 1, expectedSubmittedAt: root.medicalRecords.form.submittedAt }, { uid: "staff" }, firstAt + 2), error => error.code === "SMPE_STALE");
    workflow.approveSmpe(root, "form", ref(root.medicalRecords.form), { uid: "staff" }, firstAt + 3);
    const original = structuredClone(root.medicalRecords.form.reviewHistory[0]);
    submitSmpe(root, { ...payload, medicalHistory: { allergy: "yes" } }, { uid: "patient" }, { recordKey: "form", editing: true }, Date.parse(returnedAt));
    workflow.updateSmpe(root, "form", { ...ref(root.medicalRecords.form), physicalAssessment: { weight: "65" } }, { uid: "staff" }, Date.parse(returnedAt) + 1);
    const current = root.medicalRecords.form, before = JSON.stringify(current);
    const mobile = previousExaminationForms([current], "patient", type), staff = desktop.previousForms([current], current);
    assert.equal(mobile.length, 1); assert.equal(staff.length, 1);
    assert.equal(mobile[0].record.physicalAssessment.weight, "60");
    assert.equal(mobile[0].record.medicalHistory.allergy, "no");
    assert.equal(mobile[0].record.patientPhoto, photo);assert.equal(staff[0].record.patientPhoto, photo);
    assert.deepEqual(current.reviewHistory[0], original);
    mobile[0].record.physicalAssessment.weight = "999";
    assert.equal(JSON.stringify(current), before, "opening history never mutates the saved form");
    assert.equal(current.physicalAssessment.weight, "65");
    assert.equal(current.status, "Pending");
  });
}

test("previous forms include older record keys and isolate patient/type, deduplicating legacy object histories", () => {
  const make = (id, date, type = "smape", uid = "patient") => ({ id, userId: uid, recordType: "patient_medical_record", patientSubmitted: true, examinationType: type, revision: 1, status: "Approved", submittedAt: date, personalBackground: { firstName: "Synthetic" } });
  const old = make("older-key", "2025-01-01T00:00:00Z"), current = { ...make("current-key", "2026-01-01T00:00:00Z"), status: "Pending" };
  current.reviewHistory = { first: old, duplicate: old, wrongOwner: make("other", "2024-01-01T00:00:00Z", "smape", "other"), wrongType: make("other-type", "2024-01-01T00:00:00Z", "mape") };
  const records = [old, current, make("other-patient", "2024-01-01T00:00:00Z", "smape", "other"), make("other-type-key", "2024-01-01T00:00:00Z", "mape")];
  const rows = previousExaminationForms(records, "patient", "smape");
  assert.equal(rows.length, 2); assert.ok(rows.every(row => row.record.userId === "patient" && row.record.examinationType === "smape"));
  assert.equal(rows.filter(row => row.key === "current-key").length, 1);
  assert.equal(previousExaminationForms(records, "", "smape").length, 0);
});
