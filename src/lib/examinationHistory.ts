import type { MedicalRecord } from "./api";
import { examinationType, type ExaminationType } from "./examinations";

export type PreviousExaminationForm = { key: string; ref: string; record: MedicalRecord };
const completed = (record: MedicalRecord) => /^(approved|completed|reviewed|rejected)$/i.test(String(record.status || ""));
const submitted = (record: MedicalRecord) => record.submittedAt || record.recordedAt || record.createdAt || "";
// Save revisions remain internal concurrency tokens, not new patient applications.
export const examinationSaveRef = (record: MedicalRecord) => `${record.revision || 1}:${submitted(record)}`;
const versions = (value: MedicalRecord["reviewHistory"]) => Array.isArray(value) ? value.filter(Boolean) : Object.values(value || {});

export function previousExaminationForms(records: MedicalRecord[], uid: string, type: ExaminationType): PreviousExaminationForm[] {
  if (!uid) return [];
  const scoped = records.filter(record => record.userId === uid && record.patientSubmitted === true &&
    record.recordType === "patient_medical_record" && examinationType(record) === type &&
    !(record as MedicalRecord & { deleted?: boolean; deletedAt?: string }).deleted &&
    !(record as MedicalRecord & { deletedAt?: string }).deletedAt);
  const latest = [...scoped].sort((a, b) => (Date.parse(submitted(b)) || 0) - (Date.parse(submitted(a)) || 0) ||
    (Date.parse(b.updatedAt || "") || 0) - (Date.parse(a.updatedAt || "") || 0))[0];
  const result: PreviousExaminationForm[] = [];
  for (const parent of scoped) {
    const saved = new Map<string, MedicalRecord>();
    for (const old of [...versions(parent.revisionHistory), ...(completed(parent) ? [parent] : []), ...versions(parent.reviewHistory)]) {
      if (!completed(old) || (old.userId && old.userId !== uid) || (old.examinationType && examinationType(old) !== type)) continue;
      const copy = JSON.parse(JSON.stringify(old)) as MedicalRecord;
      delete copy.reviewHistory;
      delete copy.revisionHistory;
      Object.assign(copy, { id: parent.id, userId: uid, examinationType: type, medicalRecordId: old.medicalRecordId || parent.medicalRecordId });
      saved.set(examinationSaveRef(copy), copy);
    }
    for (const [ref, record] of saved) {
      if (parent.id === latest?.id && ref === examinationSaveRef(latest)) continue;
      result.push({ key: parent.id, ref, record });
    }
  }
  return result.sort((a, b) => (Date.parse(b.record.reviewedAt || submitted(b.record)) || 0) - (Date.parse(a.record.reviewedAt || submitted(a.record)) || 0));
}
