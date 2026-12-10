import type { MedicalRecord, PatientMedicalRecordPersonalBackground } from "./api";
export type ExaminationType = "smape" | "mape";
type Layout = {label:string;title:string;image:string;pdf:string;photo:number[];width:number;height:number;personal:[string,number,number,number,number][];history:{top:number;row:number;centers:number[];height:number};remarks:number[];vitals:[string,number,number,number,number][]};
export const examinationForms = require("../../schemas/examination-forms") as Record<ExaminationType,Layout>;
export function examinationType(record?: Pick<MedicalRecord,"examinationType"> | null): ExaminationType { return record?.examinationType === "mape" ? "mape" : "smape"; }
export const examinationReference = (value:unknown):string => String(value??"").replace(/^SMPE-/i,"SMAPE-");
export const examinationDraftName = (type:ExaminationType) => type === "mape" ? "mape" as const : "smpe" as const;
export function examinationApplicationStatus(record?: {status?: string} | null): string {
  const status = String(record?.status || "Pending").trim();
  if (/^(pending|pending review)$/i.test(status)) return "Pending";
  if (/^(approved|completed|reviewed)$/i.test(status)) return "Approved";
  return status;
}
const common: [keyof PatientMedicalRecordPersonalBackground,string][] = [
  ["lastName","Last Name"],["firstName","First Name"],["middleName","Middle Name"],["sex","Sex"],["age","Age"],["dateOfBirth","Date of Birth (YYYY-MM-DD)"],["placeOfBirth","Place of Birth"],["civilStatus","Civil Status"],["religion","Religion"],["emailAddress","Email Address"],["contactNumber","Contact Number"]
];
export function examinationPersonalFields(type:ExaminationType): [keyof PatientMedicalRecordPersonalBackground,string][] {
  if (type === "mape") return [["lastName","Last Name"],["firstName","First Name"],["middleName","Middle Name"],["presentAddress","Present Address"],["age","Age"],["sex","Sex"],["civilStatus","Civil Status"],["contactNumber","Contact Number"],["requestedBy","Requested By"]];
  return [...common, ["school","School"],["guardianName","Guardian's Name"],["relationship","Guardian's Relationship to You"],["guardianContactNumber","Guardian's Contact Number"]];
}
export const examinationContactFields = new Set<string>(["guardianName","relationship","guardianContactNumber","emergencyContactName","emergencyContactNumber"]);
// Render stored proof as an image only, never as a remote URL or active markup.
export function schoolIdImage(value: unknown): string {
  return typeof value === "string" && value.length <= 580000 && /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : "";
}
