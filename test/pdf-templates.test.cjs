"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {PDFDocument}=require("pdf-lib"),{fillExaminationPdf,fields}=require("../schemas/examination-pdf");
const desktop=require("../../alphastar-desktop/src/js/smpe");
const {createSmpePdf}=require("../../alphastar-desktop/smpe-pdf");
const {examinationPhoto}=require("../backend/src/examination-photo");
const out=path.resolve("tmp/pdfs/new-templates");
const photo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAFElEQVR4nGNIIREwjGoY1TB8NQAAffUsELVIY1AAAAAASUVORK5CYII=";
const personal={lastName:"Patient",firstName:"Synthetic",middleName:"Sample",age:"24",sex:"Female",dateOfBirth:"2002-03-04",placeOfBirth:"Rodriguez",civilStatus:"Single",religion:"Sample",contactNumber:"09171234567",emailAddress:"synthetic@example.invalid",school:"Sample School",guardianName:"Sample Guardian",relationship:"Parent",guardianContactNumber:"09171234568",presentAddress:"Sample Street, Rodriguez",requestedBy:"Sample Clinic",lastMenstrualPeriod:"2026-10-20"};
for(const kind of ["smape","mape"])test(`${kind}: exact clinic PDF fields, all 25 answers, photo and both client exports`,async()=>{
 assert.equal(fs.readFileSync("schemas/examination-pdf.js","utf8").replace(/\r\n/g,"\n"),fs.readFileSync("../alphastar-desktop/src/js/examination-pdf.js","utf8").replace(/\r\n/g,"\n"));
 const template=fs.readFileSync(`assets/${kind.toUpperCase()}.pdf`);
 assert.deepEqual(template,fs.readFileSync(`../alphastar-desktop/src/assets/${kind.toUpperCase()}.pdf`));
 const data={id:"synthetic",userId:"synthetic-patient",examinationType:kind,patientSubmitted:true,recordType:"patient_medical_record",patientPhoto:photo,personalBackground:personal,medicalHistory:Object.fromEntries(desktop.historyFields.map(([key],i)=>[key,i%2?"no":"yes"])),medicalHistoryDetails:{},physicalAssessment:{height:"166",weight:"60",bloodPressure:"120 / 80",pulseRate:"72",respiratoryRate:"18",temperature:kind==="smape"?"36.5":"",remarks:kind==="smape"?"Sample assessment":""}};
 const outputs={mobile:Buffer.from(await fillExaminationPdf(template,data,desktop.historyFields),"base64"),desktop:await createSmpePdf(class{constructor(){throw Error("No renderer needed");}},{record:data})};
 fs.mkdirSync(out,{recursive:true});
 for(const [platform,bytes] of Object.entries(outputs)){
  const doc=await PDFDocument.load(bytes),form=doc.getForm();
  assert.equal(doc.getPageCount(),1);assert.ok(Math.abs(doc.getPages()[0].getWidth()-595.2756)<.01);
  assert.equal(form.getTextField("first_name").getText(),"Synthetic");
  assert.equal(form.getTextField("systolic").getText(),"120");assert.equal(form.getTextField("diastolic").getText(),"80");
  if(kind==="mape"){assert.equal(form.getTextField("present_address").getText(),personal.presentAddress);assert.equal(form.getTextField("last_menstrual_period").getText(),personal.lastMenstrualPeriod);}
  for(let i=1;i<=25;i++)assert.equal(form.getRadioGroup("history_"+String(i).padStart(2,"0")).getSelected(),i%2?"Yes":"No");
  for(const field of form.getFields())if(!field.getName().startsWith("history_"))assert.ok(fields[field.getName()],field.getName());
  fs.writeFileSync(path.join(out,`${platform}-${kind}.pdf`),bytes);
 }
});
test("long answers and optional notes are preserved, never shortened silently",async()=>{
 const data={examinationType:"mape",personalBackground:{presentAddress:"Sample long address ".repeat(40)},medicalHistory:{},medicalHistoryDetails:{tuberculosis:"Sample history detail ".repeat(100)},physicalAssessment:{remarks:"Sample clinic remark"}};
 const bytes=await fillExaminationPdf(fs.readFileSync("assets/MAPE.pdf"),data,desktop.historyFields),doc=await PDFDocument.load(bytes);
 assert.ok(doc.getPageCount()>1);assert.equal(doc.getForm().getTextField("present_address").getText(),data.personalBackground.presentAddress.trim());
});
test("only bounded image attachments are accepted; old clients preserve existing photo",()=>{
 assert.equal(examinationPhoto(undefined),undefined);assert.equal(examinationPhoto(""),"");assert.equal(examinationPhoto(photo),photo);
 for(const bad of ["https://example.invalid/photo.jpg","data:image/svg+xml;base64,AAAA","data:image/png;base64,AAAA",photo.repeat(10000)])assert.throws(()=>examinationPhoto(bad));
});
