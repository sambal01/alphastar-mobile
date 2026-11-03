"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"../src/server.js"),"utf8");
const start=source.indexOf("function patientMedicalRecordPayload("),end=source.indexOf("\nfunction upsert(",start);
const payload=vm.runInNewContext(source.slice(start,end)+";patientMedicalRecordPayload",{
 require:name=>{assert.equal(name,"./examination-types");return require("../src/examination-types");},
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
