import { refreshFirebaseSession, type Session } from "./api";
import { bookingRequest } from "./booking";

export type ReleasedMedicalRecord = {
  id: string; serviceName: string; department: string; visitAt: string; releasedAt: string; reviewerName: string;
  vitals: Record<string, string>; notes: Record<string, string>;
};
export const clinicalVitalLabels: Record<string, string> = { height: "Height (cm)", weight: "Weight (kg)", bloodPressure: "Blood pressure (mmHg)", pulseRate: "Pulse (bpm)", respiratoryRate: "Respiratory rate (/min)", temperature: "Temperature (°C)" };
export const clinicalNoteLabels: Record<string, string> = { concern: "Presenting concern", findings: "Findings / results", assessment: "Clinical assessment", treatment: "Treatment / instructions", followUp: "Follow-up instructions" };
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
  if (!Array.isArray(result.records)) throw Error("Medical Records History needs a clinic server update.");
  return result.records;
}
