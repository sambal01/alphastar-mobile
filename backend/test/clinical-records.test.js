"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { registerClinicalRoutes, __test: clinical } = require("../src/clinical-records");
const { submitSmpe, __test: forms } = require("../src/smpe-routes");
const NOV = Date.parse("2026-11-30T15:59:00Z"), DEC = NOV + 120000;
function root() { return { users: { patient: { role:"patient" }, other: {role:"patient"}, staff: {role:"staff",name:"Synthetic Staff"}, admin: {role:"admin"}, doctor: {role:"staff",accountType:"Doctor"} }, staff: {doctor:{accountType:"Doctor",fullName:"Synthetic Reviewer"}}, services: {check:{status:"active",service_name:"Consultation"},xray:{status:"active",service_name:"Digital X-Ray"},off:{status:"inactive",name:"Inactive"},home:{status:"active",service_name:"Home Service"}} }; }
const payload = { examinationType:"smape",schoolIdPhoto:require("./helpers/school-id"),personalBackground:{firstName:"Synthetic",lastName:"Patient",dateOfBirth:"2000-01-01",sex:"Female",contactNumber:"09170000000"},medicalHistory:{asthma:"no"},physicalAssessment:{} };
function approved() {
  const state = root(); submitSmpe(state,payload,{uid:"patient"},{recordKey:"form_one",medicalRecordId:"SMAPE-TEST"},NOV-1000);
  forms.approveSmpe(state,"form_one",{expectedRevision:1,expectedSubmittedAt:state.medicalRecords.form_one.submittedAt},{uid:"staff"},NOV);
  return state;
}
function visit(state = approved()) { clinical.createVisit(state,{id:"visit_one",userId:"patient",serviceId:"check"},{uid:"staff"},NOV); return state; }
const draft = (revision = 1, status="draft") => ({expectedRevision:revision,status,notes:{concern:"Synthetic concern",findings:"Synthetic result",assessment:"Synthetic assessment",treatment:"Synthetic instructions",followUp:"Return as instructed by the clinic"},vitals:{height:"160",weight:"60",bloodPressure:"120/80",temperature:"36.5"}});
test("submission is Pending; patient cannot enter vital signs or clinical remarks", () => {
  const state=root();
  for(const field of ["height","weight","bloodPressure","temperature","pulseRate","respiratoryRate","remarks"]) assert.throws(()=>submitSmpe(state,{...payload,physicalAssessment:{[field]:"forged"}},{uid:"patient"},{recordKey:"test",medicalRecordId:"SMAPE-TEST"},NOV),error=>error.code==="SMPE_VITALS_LOCKED");
  assert.equal(state.medicalRecords,undefined);
  assert.equal(submitSmpe(state,payload,{uid:"patient"},{recordKey:"test",medicalRecordId:"SMAPE-TEST"},NOV).record.status,"Pending");
});
test("approval links reviewed demographics to one account; SMAPE+MAPE and resubmission keep first approval month", () => {
  const state=approved();
  assert.equal(state.patientAdmissions.patient.firstApprovedAt,new Date(NOV).toISOString());
  assert.equal(state.patientProfiles.patient.fullName,"Synthetic Patient");
  assert.equal(state.patientProfiles.patient.phone,"09170000000");
  submitSmpe(state,{...payload,examinationType:"mape"},{uid:"patient"},{recordKey:"form_two",medicalRecordId:"MAPE-TEST"},DEC);
  forms.approveSmpe(state,"form_two",{expectedRevision:1,expectedSubmittedAt:state.medicalRecords.form_two.submittedAt},{uid:"admin"},DEC);
  submitSmpe(state,payload,{uid:"patient"},{recordKey:"form_one",editing:true},DEC+1000);
  assert.equal(clinical.firstApproval(state,"patient"),new Date(NOV).toISOString());
  assert.equal(Object.keys(state.patientAdmissions).length,1);assert.equal(Object.keys(state.patientProfiles).length,1);
  assert.equal(state.medicalRecords.form_one.reviewHistory[0].status,"Approved");
  assert.equal(state.medicalRecords.form_one.firstApprovedAt,new Date(NOV).toISOString());
});
test("resubmission omitting vitals preserves clinic measurements, even when the app is stale", () => {
  const state=approved();
  forms.updateSmpe(state,"form_one",{expectedRevision:1,expectedSubmittedAt:state.medicalRecords.form_one.submittedAt,physicalAssessment:{height:"161",remarks:"Clinical entry"}},{uid:"doctor"},NOV+1);
  submitSmpe(state,payload,{uid:"patient"},{recordKey:"form_one",editing:true},DEC);
  assert.deepEqual(state.medicalRecords.form_one.physicalAssessment,{height:"161",remarks:"Clinical entry"});
  assert.equal(state.medicalRecords.form_one.status,"Pending");
});
test("pending applications cannot start a clinical service and unconfigured/home services are excluded", () => {
  const state=root(); submitSmpe(state,payload,{uid:"patient"},{recordKey:"test",medicalRecordId:"SMAPE-TEST"},NOV);
  assert.throws(()=>clinical.createVisit(state,{id:"visit",userId:"patient",serviceId:"check"},{uid:"staff"},NOV),error=>error.code==="CLINICAL_APPROVAL_REQUIRED");
  assert.deepEqual(clinical.serviceCatalog(state).map(row=>row.id),["check","xray"]);
  for(const serviceId of ["home","off","missing"]) assert.throws(()=>clinical.createVisit(approved(),{id:"visit",userId:"patient",serviceId},{uid:"staff"},NOV));
});
test("typed clinical visit: draft → review → licensed release → own immutable patient history", () => {
  const state=visit();
  assert.deepEqual(clinical.releasedHistory(state.clinicalVisits,"patient"),[]);
  clinical.updateVisit(state,"visit_one",draft(1,"awaiting_review"),{uid:"staff"},NOV+1);
  assert.deepEqual(clinical.releasedHistory(state.clinicalVisits,"patient"),[]);
  for(const uid of ["patient","staff","admin"]) assert.throws(()=>clinical.updateVisit(state,"visit_one",{expectedRevision:2},{uid},DEC,true),error=>error.status===403);
  const result=clinical.updateVisit(state,"visit_one",{expectedRevision:2},{uid:"doctor"},DEC,true);
  assert.equal(result.record.status,"released");assert.equal(result.record.reviewerName,"Synthetic Reviewer");
  assert.equal(clinical.releasedHistory(state.clinicalVisits,"patient")[0].notes.findings,"Synthetic result");
  assert.deepEqual(clinical.releasedHistory(state.clinicalVisits,"other"),[]);
  const projected=clinical.releasedHistory(state.clinicalVisits,"patient")[0];
  assert.equal(projected.createdBy,undefined);assert.equal(projected.updatedBy,undefined);assert.equal(projected.releasedBy,undefined);
  assert.equal(state.notifications["clinical-release-visit_one"].userId,"patient");
  assert.ok(!JSON.stringify(state.notifications).includes("Synthetic result"));
  const before=structuredClone(state);
  assert.equal(clinical.updateVisit(state,"visit_one",{expectedRevision:2},{uid:"doctor"},DEC,true).duplicate,true);
  assert.deepEqual(state,before);
  assert.throws(()=>clinical.updateVisit(state,"visit_one",draft(3),{uid:"doctor"},DEC),error=>error.code==="CLINICAL_RELEASED");
});
test("release rights cannot be self-assigned through a user profile, request body or token claims", () => {
  const state=visit();
  state.users.staff.accountType="Doctor";state.users.staff.canReviewClinicalResults=true;
  assert.equal(clinical.actorFor(state,{uid:"staff",role:"doctor",canRelease:true}).canRelease,false);
  state.clinicalReviewers={staff:{active:true}};
  assert.equal(clinical.actorFor(state,{uid:"staff"}).canRelease,true);
  state.staff.staff={disabled:true};
  assert.throws(()=>clinical.actorFor(state,{uid:"staff"}),error=>error.status===403);
});
test("strict field validation, canonical ownership, stale saves and release prerequisites", () => {
  const state=visit();
  assert.throws(()=>clinical.createVisit(state,{id:"visit_one",userId:"other",serviceId:"check"},{uid:"staff"},DEC));
  assert.throws(()=>clinical.createVisit(state,{id:"visit",userId:"patient",clinicRecordId:"clinic",serviceId:"check"},{uid:"staff"},DEC));
  assert.throws(()=>clinical.updateVisit(state,"visit_one",{expectedRevision:1},{uid:"doctor"},DEC,true),error=>error.status===409);
  for(const extra of [{userId:"other"},{notes:{unknown:"bad"}},{vitals:{weight:-1}},{vitals:{weight:"-1"}},{vitals:{bloodPressure:"wrong"}},{notes:{findings:"x".repeat(6001)}}]) assert.throws(()=>clinical.updateVisit(state,"visit_one",{...draft(),...extra},{uid:"staff"},DEC));
  clinical.updateVisit(state,"visit_one",draft(),{uid:"staff"},DEC);
  assert.throws(()=>clinical.updateVisit(state,"visit_one",draft(),{uid:"doctor"},DEC),error=>error.code==="CLINICAL_STALE");
  assert.equal(state.clinicalVisitRevisions.visit_one_r1.revision,1);
});
test("clinic-only patients keep a separate canonical identity and are never matched by name", () => {
  const state=root();state.patientProfiles={clinic_one:{recordKind:"clinic_only",fullName:"Synthetic Patient"}};
  clinical.createVisit(state,{id:"clinic_visit",clinicRecordId:"clinic_one",serviceId:"check"},{uid:"admin"},NOV);
  assert.equal(state.clinicalVisits.clinic_visit.userId,undefined);
  assert.deepEqual(clinical.releasedHistory(state.clinicalVisits,"patient"),[]);
});
function httpFixture(state = approved(), options = {}) {
  const handlers=new Map(), reads=[];
  const db={ref(path="") {let equal;return {orderByChild(field){assert.equal(field,"userId");return this;},equalTo(uid){equal=uid;return this;},async get(){reads.push({path,equal});let value=path?path.split("/").reduce((value,field)=>value?.[field],state):state;if(equal)value=Object.fromEntries(Object.entries(value||{}).filter(([,row])=>row.userId===equal));return {val:()=>structuredClone(value??null)};}};}};
  const app=Object.fromEntries(["get","post","put"].map(method=>[method,(path,handler)=>handlers.set(method+" "+path,handler)]));
  registerClinicalRoutes(app,{getFirebaseApp:()=>({}),getDatabase:()=>db,getAuth:()=>({verifyIdToken:async(token,revoked)=>{assert.equal(revoked,true);if(token==="expired")throw Error("private failure");return {uid:token};}}),...options});
  return {reads,db,async request(path,token="patient",req={}){let status=200,body;const res={set(name,value){assert.equal(name,"Cache-Control");assert.equal(value,"no-store");return res;},status(value){status=value;return res;},json(value){body=value;}};await handlers.get("get "+path)({headers:token?{authorization:"Bearer "+token}:{},query:{},...req},res);return {status,body};}};
}
test("patient history authenticates, checks saved roles and MFA, and only queries the signed-in patient", async () => {
  const state=visit();clinical.updateVisit(state,"visit_one",draft(1,"awaiting_review"),{uid:"staff"},NOV);clinical.updateVisit(state,"visit_one",{expectedRevision:2},{uid:"doctor"},DEC,true);
  state.clinicalVisits.other_private={...state.clinicalVisits.visit_one,id:"other_private",userId:"other",notes:{findings:"Do not disclose"}};
  const f=httpFixture(state);
  const response=await f.request("/api/patient/clinical-records","patient",{query:{userId:"other"}});
  assert.equal(response.status,200);assert.equal(response.body.records.length,1);assert.ok(!JSON.stringify(response).includes("Do not disclose"));
  assert.deepEqual(f.reads.at(-1),{path:"clinicalVisits",equal:"patient"});
  for(const [token,status] of [["",401],["expired",401],["staff",403],["missing",403]]) assert.equal((await f.request("/api/patient/clinical-records",token)).status,status);
  assert.equal((await httpFixture(state,{assertAuthenticatorAccess:async()=>{throw Object.assign(Error("private"),{status:401});}}).request("/api/patient/clinical-records")).status,401);
  state.users.patient.disabled=true;assert.equal((await f.request("/api/patient/clinical-records")).status,403);
});
test("staff clinical history requires verified middleware and saved clinic permissions", async () => {
  const f=httpFixture(visit());
  assert.equal((await f.request("/api/staff/clinical-records")).status,401);
  assert.equal((await f.request("/api/staff/clinical-records","staff",{staffAccess:{database:f.db,actor:{uid:"patient"}},query:{userId:"patient"}})).status,403);
  const good=await f.request("/api/staff/clinical-records","staff",{staffAccess:{database:f.db,actor:{uid:"staff"}},query:{userId:"patient"}});
  assert.equal(good.status,200);assert.equal(good.body.records.length,1);assert.equal(good.body.canRelease,false);
});
