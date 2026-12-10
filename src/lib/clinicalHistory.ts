import { refreshFirebaseSession, type Session } from "./api";
import { bookingRequest } from "./booking";

export type ReleasedMedicalRecord = Readonly<{
  id: string; serviceName: string; department: string; visitAt: string; releasedAt: string; reviewerName: string;
  documentationMode?: "clinical_notes" | "vitals_only";
  vitals: Readonly<Record<string, string>>; notes: Readonly<Record<string, string>>;
  services?: ReadonlyArray<{ id: string; name: string; department?: string }>;
  attachments?: ReadonlyArray<ClinicalAttachment>;
}>;
export type ClinicalAttachment = Readonly<{ id: string; serviceId: string; name: string; mime: "application/pdf" | "image/jpeg" | "image/png"; size: number; uploadedAt?: string }>;
export const clinicalVitalLabels: Record<string, string> = { height: "Height (cm)", weight: "Weight (kg)", bloodPressure: "Blood pressure (mmHg)", pulseRate: "Pulse (bpm)", respiratoryRate: "Respiratory rate (/min)", temperature: "Temperature (°C)" };
export const clinicalNoteLabels: Record<string, string> = { concern: "Presenting concern", findings: "Findings / results", assessment: "Clinical assessment", treatment: "Treatment / instructions", followUp: "Follow-up instructions" };
export function clinicalRecordKind(record: ReleasedMedicalRecord): string {
  const notes = Object.keys(clinicalNoteLabels).some(key => record.notes?.[key]?.trim());
  const vitals = Object.keys(clinicalVitalLabels).some(key => record.vitals?.[key]?.trim());
  const kind = notes ? vitals ? "Clinical Notes & Vital Signs" : "Clinical Notes" : vitals ? "Vital Signs Record" : "Medical Record";
  return record.attachments?.length ? (notes || vitals ? kind + " · Result Files" : "Result Files") : kind;
}
export async function loadClinicalAttachment(session: Session, recordId: string, fileId: string): Promise<ClinicalAttachment & { base64: string }> {
  const path = "/patient/clinical-records/" + encodeURIComponent(recordId) + "/attachments/" + encodeURIComponent(fileId);
  let result: { attachment: ClinicalAttachment & { base64: string } };
  try { result = await bookingRequest(session, path); }
  catch (error) {
    if ((error as { code?: string }).code === "BOOKING_BACKEND_UNAVAILABLE") throw Error("The result file is temporarily unavailable. Check your connection and retry.");
    if ((error as { status?: number }).status !== 401) throw error;
    const renewed = await refreshFirebaseSession(session);
    if (renewed.uid !== session.uid) throw Error("Sign in again with your original account.");
    result = await bookingRequest(renewed, path);
  }
  const file = result.attachment;
  if (!file || file.id !== fileId || !["application/pdf", "image/jpeg", "image/png"].includes(file.mime) ||
      typeof file.base64 !== "string" || file.base64.length > 2800000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(file.base64) ||
      !Number.isSafeInteger(file.size) || file.size < 1 || file.size > 2097152) throw Error("The clinic did not return a valid result file.");
  return file;
}
export async function loadClinicalHistory(session: Session): Promise<ReleasedMedicalRecord[]> {
  let result: { records: ReleasedMedicalRecord[] };
  try { result = await bookingRequest(session, "/patient/clinical-records"); }
  catch (error) {
    if ((error as { status?: number })?.status === 401) {
      const renewed = await refreshFirebaseSession(session);
      if (renewed.uid !== session.uid) throw Error("Sign in again with your original account.");
      result = await bookingRequest(renewed, "/patient/clinical-records");
    } else if ((error as { code?: string })?.code === "BOOKING_BACKEND_UNAVAILABLE") {
      throw Error("Medical records could not be loaded. Please check your connection and retry.");
    } else throw error;
  }
  if (!Array.isArray(result.records)) throw Error("Medical Records needs a clinic server update.");
  return result.records;
}
