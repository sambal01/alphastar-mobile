"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"../src/server.js"),"utf8");
const start=source.indexOf("function patientMedicalRecordPayload("),end=source.indexOf("\nfunction upsert(",start);
const payload=vm.runInNewContext(source.slice(start,end)+";patientMedicalRecordPayload",{
 require:name=>{assert.ok(["./examination-types","./examination-photo"].includes(name));return require("../src/"+name.slice(2));},
 sanitizePlainText:(value,max)=>String(value).trim().slice(0,max),
});
test("patient MAPE input accepts its own fields but cannot carry school, guardian, ownership or review changes",()=>{
 const clean=payload({examinationType:"mape",personalBackground:{firstName:"Synthetic",companyOccupation:"Synthetic Company",emergencyContactName:"Synthetic Contact",emergencyContactNumber:"09123456789",school:"Not MAPE",guardianName:"Not MAPE"},status:"Approved",userId:"other",reviewedBy:"fake"});
 assert.equal(clean.examinationType,"mape");assert.equal(clean.personalBackground.companyOccupation,"Synthetic Company");
 assert.equal(clean.personalBackground.emergencyContactName,"Synthetic Contact");assert.equal(clean.personalBackground.school,undefined);
 assert.equal(clean.personalBackground.guardianName,undefined);assert.equal(clean.userId,undefined);assert.equal(clean.status,undefined);assert.equal(clean.reviewedBy,undefined);
});
test("legacy patient input remains SMAPE and unsupported examination types fail before a record is created",()=>{
 const clean=payload({personalBackground:{school:"Synthetic School",guardianName:"Synthetic Guardian",companyOccupation:"Not SMAPE"}});
 assert.equal(clean.examinationType,"smape");assert.equal(clean.personalBackground.school,"Synthetic School");assert.equal(clean.personalBackground.companyOccupation,undefined);
 assert.throws(()=>payload({examinationType:"unknown"}),error=>error.code==="INVALID_EXAMINATION_TYPE");
 assert.match(source,/medicalRecordTypes: \["smape", "mape"\]/);
});
test("student payload retains its validated school proof without accepting ownership fields; non-student payloads omit it",()=>{
 const proof=require('./helpers/school-id');
 const clean=payload({examinationType:'smape',schoolIdPhoto:proof,userId:'other',status:'Approved'});
 assert.equal(clean.schoolIdPhoto,proof);assert.equal(clean.userId,undefined);assert.equal(clean.status,undefined);
 assert.equal(payload({examinationType:'mape',schoolIdPhoto:proof}).schoolIdPhoto,undefined);
 assert.throws(()=>payload({examinationType:'smape',schoolIdPhoto:'https://example.invalid/id.jpg'}),error=>error.code==='INVALID_SCHOOL_ID_PHOTO');
 assert.match(source,/medicalFormAttachments: \["patient-photo", "school-id"\]/);
});
