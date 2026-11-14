"use strict";
// Fill the clinic's actual AcroForm, not a screenshot of a different form.
const { PDFDocument, PDFRef, PDFDict, PDFArray, StandardFonts, rgb } = require("pdf-lib");
const fields = {
  last_name: "lastName", first_name: "firstName", middle_name: "middleName", age_sex: "ageSex",
  birth_date: "dateOfBirth", birth_place: "placeOfBirth", civil_status: "civilStatus", religion: "religion",
  contact_number: "contactNumber", email_address: "emailAddress", school: "school", guardian_name: "guardianName",
  relationship: "relationship", guardian_phone: "guardianContactNumber", present_address: "presentAddress", requested_by: "requestedBy",
  last_menstrual_period: "lastMenstrualPeriod", height: "height", weight: "weight", systolic: "systolic", diastolic: "diastolic",
  pulse_rate: "pulseRate", respiratory_rate: "respiratoryRate", temperature: "temperature", remarks: "remarks",
};
const photoPattern = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/;
function validPhoto(value) {
  if (!value) return true;
  return typeof value === "string" && value.length <= 180000 && photoPattern.test(value);
}
function valuesFor(data, questions) {
  const p = data.personalBackground || {}, v = data.physicalAssessment || {};
  const bp = String(v.bloodPressure || "").trim().match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  const details = questions.flatMap(([key, label], i) => String(data.medicalHistoryDetails?.[key] || "").trim() ? [[`${i + 1}. ${label}`, String(data.medicalHistoryDetails[key]).trim()]] : []);
  if (data.medicalHistoryDetails?.otherMedicalCondition) details.push(["Additional medical history", data.medicalHistoryDetails.otherMedicalCondition]);
  return { values: { ...p, ...v, ageSex: [p.age, p.sex].filter(Boolean).join(" / "), systolic: bp?.[1] || "", diastolic: bp?.[2] || "" }, details };
}
async function fillExaminationPdf(template, data, questions) {
  if (!validPhoto(data.patientPhoto)) throw new Error("Choose a smaller JPEG or PNG patient photo.");
  const doc = await PDFDocument.load(template);
  // Incrementally saved source PDFs can retain multiple generations of the
  // same object number. Renumber every indirect object before pdf-lib writes
  // a fresh xref, retaining the complete field tree and widget relationships.
  const objects = doc.context.enumerateIndirectObjects();
  if (objects.some(([ref]) => ref.generationNumber !== 0)) {
    const refs = new Map(objects.map(([ref, object]) => [ref.toString(), doc.context.register(object)]));
    for (const [ref] of objects) doc.context.delete(ref);
    const seen = new Set();
    const rewrite = object => {
      if (object instanceof PDFRef) return refs.get(object.toString()) || object;
      if (!object || seen.has(object)) return object;
      seen.add(object);
      if (object instanceof PDFDict) for (const [key, value] of object.entries()) object.set(key, rewrite(value));
      else if (object instanceof PDFArray) for (let i=0;i<object.size();i++) object.set(i, rewrite(object.get(i)));
      else if (object.dict instanceof PDFDict) rewrite(object.dict);
      return object;
    };
    for (const [,object] of objects) rewrite(object);
    for (const key of Object.keys(doc.context.trailerInfo)) doc.context.trailerInfo[key] = rewrite(doc.context.trailerInfo[key]);
  }
  const form = doc.getForm(), font = await doc.embedFont(StandardFonts.Helvetica);
  const { values, details } = valuesFor(data, questions), continuation = [...details];
  const fitLines = (value, width, size) => {
    const result = [];
    for (const paragraph of String(value).split(/\r?\n/)) {
      let line = "";
      for (const character of paragraph) {
        if (line && font.widthOfTextAtSize(line + character, size) > width) { result.push(line); line = ""; }
        line += character;
      }
      result.push(line);
    }
    return result;
  };
  for (const field of form.getFields()) {
    const name = field.getName();
    if (name.startsWith("history_")) {
      const key = questions[Number(name.slice(8)) - 1]?.[0], answer = String(data.medicalHistory?.[key] || "").toLowerCase();
      if (answer === "yes" || answer === "no") field.select(answer === "yes" ? "Yes" : "No");
      continue;
    }
    const key = fields[name];
    if (!key) throw new Error("The clinic PDF has an unmapped field: " + name);
    const value = String(values[key] || "").trim(), rect = field.acroField.getWidgets()[0].getRectangle();
    let size = 10;
    while (size > 7 && (font.widthOfTextAtSize(value.replace(/\r?\n/g, " "), size) > rect.width - 4 || size * 1.2 > rect.height - 2)) size -= .25;
    const multiline = /\r?\n/.test(value) || font.widthOfTextAtSize(value.replace(/\r?\n/g, " "), size) > rect.width - 4;
    if (multiline) field.enableMultiline();
    field.removeMaxLength(); field.setText(value); field.setFontSize(size);
    if (fitLines(value, rect.width - 4, size).length * size * 1.2 > rect.height - 2) continuation.push([key.replace(/([a-z])([A-Z])/g, "$1 $2"), value]);
    field.updateAppearances(font);
  }
  // Preserve notes with no printed box (MAPE) and overflow without silently
  // truncating answers. The original first page and its fields stay intact.
  if (data.examinationType === "mape" && values.remarks) continuation.push(["Remarks", values.remarks]);
  if (values.bloodPressure && !/^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/.test(values.bloodPressure)) continuation.push(["Blood Pressure", values.bloodPressure]);
  if (data.patientPhoto) {
    const image = data.patientPhoto.startsWith("data:image/png") ? await doc.embedPng(data.patientPhoto) : await doc.embedJpg(data.patientPhoto);
    if (image.width !== image.height || image.width > 600) throw new Error("The patient photo must be a square image up to 600 pixels.");
    doc.getPages()[0].drawImage(image, { x: 496.2756, y: doc.getPages()[0].getHeight() - 230, width: 70, height: 70 });
  }
  let page, y;
  for (const [label, value] of continuation) {
    for (const line of fitLines(label + ": " + value, 523, 10)) {
      if (!page || y < 38) { page = doc.addPage([595.2756, 841.8898]); y = 802; }
      page.drawText(line, { x: 36, y, size: 10, font, color: rgb(.08, .16, .14) }); y -= 14;
    }
    y -= 8;
  }
  form.updateFieldAppearances(font);
  // The supplied templates contain non-zero object generations. Classic
  // xrefs preserve those references across Acrobat, Android and pypdf.
  return doc.saveAsBase64({ useObjectStreams: false });
}
module.exports = { fillExaminationPdf, fields, validPhoto, valuesFor };
