"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {registerClinicalRoutes,__test:c}=require("../src/clinical-records");
const NOW=Date.parse("2026-11-18T01:00:00Z");
const root=()=>({users:{patient:{role:"patient"},other:{role:"patient"},staff:{role:"staff"},doctor:{role:"doctor",name:"Synthetic reviewer"}},patientAdmissions:{patient:{firstApprovedAt:"2026-11-01T00:00:00Z"}},services:{lab:{status:"active",service_name:"Complete Laboratory"}}});
test("legacy missing or invalid visit dates cannot break the entire staff/patient history",async()=>{
 const state=root();state.clinicalVisits={};
 for(const [index,visitAt]of [undefined,null,1234,"not a date","2026-11-18T00:00:00Z"].entries())state.clinicalVisits["legacy"+index]={id:"legacy"+index,userId:"patient",serviceId:"lab",serviceName:"Complete Laboratory",visitAt,status:"released",releasedAt:"2026-11-18T01:00:00Z",revision:3};
 const before=JSON.stringify(state);assert.equal(c.releasedHistory(state.clinicalVisits,"patient").length,5);
 const handlers=new Map();registerClinicalRoutes({get:(p,h)=>handlers.set(p,h),post(){},put(){}},{getFirebaseApp:()=>({})});
 let status=200,body;const res={set(){return res},status(value){status=value;return res},json(value){body=value;}};
 await handlers.get("/api/staff/clinical-records")({query:{userId:"patient"},staffAccess:{database:{ref:()=>({get:async()=>({val:()=>state})})},actor:{uid:"staff"}}},res);
 assert.equal(status,200);assert.equal(body.records.length,5);assert.equal(JSON.stringify(state),before,"Read recovery never rewrites medical dates or records");
});
test("draft and prepared laboratory records stay private; reviewer completion produces one notice and an immutable patient result",()=>{
 const state=root();c.createVisit(state,{id:"lab_visit",userId:"patient",serviceIds:["lab"]},{uid:"staff"},NOW);
 let record=c.updateVisit(state,"lab_visit",{expectedRevision:1,status:"draft",notes:{},vitals:{temperature:"36.5"}},{uid:"staff"},NOW).record;
 assert.equal(c.releasedHistory(state.clinicalVisits,"patient").length,0);assert.equal(state.notifications,undefined);
 record=c.updateVisit(state,"lab_visit",{expectedRevision:record.revision,status:"awaiting_review",notes:{},vitals:record.vitals},{uid:"staff"},NOW).record;
 assert.throws(()=>c.updateVisit(state,record.id,{expectedRevision:record.revision},{uid:"staff"},NOW,true),{code:"CLINICAL_REVIEWER_REQUIRED"});
 assert.equal(c.releasedHistory(state.clinicalVisits,"patient").length,0);
 const reviewedRevision=record.revision;record=c.updateVisit(state,record.id,{expectedRevision:reviewedRevision},{uid:"doctor"},NOW,true).record;
 assert.equal(record.status,"released");assert.equal(c.releasedHistory(state.clinicalVisits,"patient").length,1);assert.equal(c.releasedHistory(state.clinicalVisits,"other").length,0);
 const notice=Object.values(state.notifications);assert.equal(notice.length,1);assert.equal(notice[0].referenceId,record.id);assert.equal(notice[0].userId,"patient");assert.equal(notice[0].type,"clinical_result_released");assert.doesNotMatch(JSON.stringify(notice),/36\.5/);
 assert.equal(c.updateVisit(state,record.id,{expectedRevision:reviewedRevision},{uid:"doctor"},NOW,true).duplicate,true);assert.equal(Object.keys(state.notifications).length,1);
 assert.throws(()=>c.updateVisit(state,record.id,{expectedRevision:record.revision,status:"draft",notes:{},vitals:{}},{uid:"doctor"},NOW),{code:"CLINICAL_RELEASED"});
});
test("missing private Storage reports a specific recoverable error without exposing storage identifiers",async()=>{
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync(require.resolve("../src/clinical-files"),"utf8"),{module,exports:module.exports,Buffer,process:{env:{}},require(name){if(name==="node:crypto")return require(name);if(name==="firebase-admin/storage")return{getStorage:()=>({bucket:()=>({file:()=>({save:async()=>{throw Object.assign(Error("Private bucket detail"),{code:404})},download:async()=>{throw Object.assign(Error("Private bucket detail"),{code:404})}})})})};throw Error(name);}});
 const store=module.exports.firebaseFileStore({options:{projectId:"synthetic"}});
 await assert.rejects(store.put({base64:"c3ludGhldGlj",objectPath:"private",hash:"synthetic"}),error=>error.status===503&&error.code==="CLINICAL_STORAGE_UNAVAILABLE"&&/draft is saved/.test(error.message)&&!/bucket detail/.test(error.message));
 await assert.rejects(store.read({objectPath:"private"}),error=>error.code==="CLINICAL_STORAGE_UNAVAILABLE");
});
