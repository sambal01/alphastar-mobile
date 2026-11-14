import type { MedicalRecord } from "./api";
import { examinationForms, examinationType, type ExaminationType } from "./examinations";
export type ExaminationPrintData = {
  patientPhoto?: string;
  examinationType?: ExaminationType;
  personalBackground: Partial<NonNullable<MedicalRecord["personalBackground"]>>;
  medicalHistory: Record<string,string|undefined>;
  medicalHistoryDetails: Record<string,string|undefined>;
  physicalAssessment: Partial<NonNullable<MedicalRecord["physicalAssessment"]>>;
};
export type ExaminationLayout = {
  form:(typeof examinationForms)[ExaminationType];height:number;
  bands:{source?:number;top:number;height:number;borders?:number[]}[];
  entries:{key:string;value:string;lines:string[];x:number;y:number;width:number;height:number;font:number;kind:string}[];
};
/** Patient remarks use their existing history slot, never the staff-only vital-sign fields. */
export function examinationPrintData(data: ExaminationPrintData): ExaminationPrintData {
  const patientRemarks = examinationType(data) === "smape" ? String(data.medicalHistoryDetails.otherMedicalCondition || "").trim() : "";
  if (!patientRemarks) return data;
  return { ...data, medicalHistoryDetails: { ...data.medicalHistoryDetails, otherMedicalCondition: "" },
    physicalAssessment: { ...data.physicalAssessment, remarks: [...new Set([patientRemarks, String(data.physicalAssessment.remarks || "").trim()].filter(Boolean))].join("\n") } };
}
const renderer = require("../../schemas/examination-export") as {
  layout:(data:ExaminationPrintData,questions:readonly (readonly [string,string])[])=>ExaminationLayout;
  buildHtml:(data:ExaminationPrintData,template:string,questions:readonly (readonly [string,string])[])=>string;
};
export const examinationLayout = renderer.layout;
export function examinationEntries(data:ExaminationPrintData) {
  return renderer.layout(data,[]).entries.filter(entry=>examinationForms[examinationType(data)].personal.some(([key])=>key===entry.key));
}
export function buildExaminationPrintHtml(data:ExaminationPrintData, templateBase64:string, questions:readonly (readonly [string,string])[]) {
  return renderer.buildHtml(data,"data:image/png;base64,"+templateBase64,questions);
}
