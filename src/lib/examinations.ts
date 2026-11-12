import type { MedicalRecord, PatientMedicalRecordPersonalBackground } from "./api";
export type ExaminationType = "smape" | "mape";
type Layout = {label:string;title:string;image:string;width:number;height:number;personal:[string,number,number,number,number][];history:{top:number;row:number;centers:number[];height:number};remarks:number[];vitals:[string,number,number,number,number][]};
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
  return [...common,...(type === "mape" ? [["companyOccupation","Company / Occupation"],["emergencyContactName","Emergency Contact Name"],["relationship","Relationship to You"],["emergencyContactNumber","Emergency Contact Number"]] : [["school","School"],["guardianName","Guardian's Name"],["relationship","Guardian's Relationship to You"],["guardianContactNumber","Guardian's Contact Number"]]) as [keyof PatientMedicalRecordPersonalBackground,string][]];
}
export const examinationContactFields = new Set<string>(["guardianName","relationship","guardianContactNumber","emergencyContactName","emergencyContactNumber"]);
