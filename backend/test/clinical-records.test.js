"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { registerClinicalRoutes, __test: clinical } = require("../src/clinical-records");
const { submitSmpe, __test: forms } = require("../src/smpe-routes");
const NOV = Date.parse("2026-11-30T15:59:00Z"), DEC = NOV + 120000;
function root() { return { users: { patient: { role:"patient" }, other: {role:"patient"}, staff: {role:"staff",name:"Synthetic Staff"}, admin: {role:"admin"}, doctor: {role:"staff",accountType:"Doctor"} }, staff: {doctor:{accountType:"Doctor",fullName:"Synthetic Reviewer"}}, services: {check:{status:"active",service_name:"Consultation"},xray:{status:"active",service_name:"Digital X-Ray"},off:{status:"inactive",name:"Inactive"},home:{status:"active",service_name:"Home Service"}} }; }
const payload = { examinationType:"smape",schoolIdPhoto: require("./helpers/school-id"), personalBackground:{firstName:"Synthetic",lastName:"Patient",dateOfBirth:"2000-01-01",sex:"Female",contactNumber:"09170000000"},medicalHistory:{asthma:"no"},physicalAssessment:{} };
function approved() {
  const state = root(); submitSmpe(state,payload,{uid:"patient"},{recordKey:"form_one",medicalRecordId:"SMAPE-TEST"},NOV-1000);
  forms.approveSmpe(state,"form_one",{expectedRevision:1,expectedSubmittedAt:state.medicalRecords.form_one.submittedAt},{uid:"staff"},NOV);
  return state;
}
function visit(state = approved()) { clinical.createVisit(state,{id:"visit_one",userId:"patient",serviceId:"check"},{uid:"staff"},NOV); return state; }
const draft = (revision = 1, status="draft") => ({expectedRevision:revision,status,notes:{concern:"Synthetic concern",findings:"Synthetic result",assessment:"Synthetic assessment",treatment:"Synthetic instructions",followUp:"Return as instructed by the clinic"},vitals:{height:"160",weight:"60",bloodPressure:"120/80",temperature:"36.5"}});
for (const type of ['smape', 'mape']) test(type + ' old untouched empty visit drafts display saved form vitals without changing either saved record', () => {
  const state = visit(), saved = state.medicalRecords.form_one;
  Object.assign(saved, { examinationType: type, physicalAssessment: { height: '165', weight: '63', bloodPressure: '110/70' }, updatedAt: new Date(NOV + 1).toISOString() });
  const before = structuredClone(state), shown = clinical.visitForEditor(state, state.clinicalVisits.visit_one, { userId: 'patient' }, NOV + 2);
  assert.deepEqual(shown.vitals, saved.physicalAssessment); assert.equal(shown.vitalsSource.recordKey, 'form_one'); assert.deepEqual(state, before);
  for (const patch of [{ revision: 2 }, { status: 'awaiting_review' }, { status: 'released' }, { vitals: { weight: '70' } }, { vitalsSource: { recordKey: 'earlier' } }, { notes: { findings: 'Saved finding' } }]) {
    const record = { ...state.clinicalVisits.visit_one, ...patch }; assert.equal(clinical.visitForEditor(state, record, { userId: 'patient' }, NOV + 2), record);
  }
  assert.deepEqual(clinical.visitForEditor(state, state.clinicalVisits.visit_one, { userId: 'other' }, NOV + 2).vitals, {});
});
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
test("new visits copy only the same patient's latest approved form measurements and retain their source", () => {
  const state=approved();
  forms.updateSmpe(state,"form_one",{expectedRevision:1,expectedSubmittedAt:state.medicalRecords.form_one.submittedAt,physicalAssessment:{height:"161",weight:"62.5",bloodPressure:"110/80",pulseRate:"75",respiratoryRate:"18",temperature:"36.7",remarks:"Never copy remarks"}},{uid:"doctor"},NOV+1);
  const saved=structuredClone(state.medicalRecords), record=clinical.createVisit(state,{id:"prefill",userId:"patient",serviceId:"check"},{uid:"staff"},NOV+2).record;
  assert.deepEqual(record.vitals,{height:"161",weight:"62.5",bloodPressure:"110/80",pulseRate:"75",respiratoryRate:"18",temperature:"36.7"});
  assert.deepEqual(record.notes,{});
  assert.deepEqual(record.vitalsSource,{recordKey:"form_one",recordId:"SMAPE-TEST",examinationType:"smape",revision:2,recordedAt:new Date(NOV+1).toISOString()});
  assert.deepEqual(state.medicalRecords,saved);
  state.medicalRecords.form_one.physicalAssessment.weight="70";
  assert.equal(clinical.createVisit(state,{id:"prefill",userId:"patient",serviceId:"check"},{uid:"staff"},DEC).record.vitals.weight,"62.5","Retries never refresh or overwrite an existing visit");
  assert.throws(()=>clinical.createVisit(state,{id:"forged",userId:"patient",serviceId:"check",vitals:{weight:"900"}},{uid:"staff"},DEC));
});
for (const examinationType of ["smape","mape"]) test(examinationType+" copies all six saved measurements into a new visit without ever writing back", () => {
  const state=approved(), form=state.medicalRecords.form_one;
  const measurements={height:"161",weight:"62.5",bloodPressure:"110/80",pulseRate:"75",respiratoryRate:"18",temperature:"36.7"};
  Object.assign(form,{examinationType,medicalRecordId:examinationType.toUpperCase()+"-ORIGINAL",lastEditedAt:new Date(NOV+1).toISOString(),physicalAssessment:{...measurements,remarks:"Original clinic remarks"}});
  const originals=structuredClone(state.medicalRecords);
  const created=clinical.createVisit(state,{id:"copy_"+examinationType,userId:"patient",serviceId:"check"},{uid:"staff"},NOV+2).record;
  assert.deepEqual(created.vitals,measurements);assert.equal(created.vitalsSource.examinationType,examinationType);
  assert.equal(created.vitalsSource.recordId,examinationType.toUpperCase()+"-ORIGINAL");
  clinical.updateVisit(state,created.id,{expectedRevision:1,status:"awaiting_review",notes:{},vitals:{...measurements,weight:"70"}},{uid:"staff"},DEC);
  clinical.updateVisit(state,created.id,{expectedRevision:2},{uid:"doctor"},DEC+1,true);
  assert.deepEqual(state.medicalRecords,originals,"Visit edits and release must preserve the form and all of its histories");
  assert.equal(clinical.releasedHistory(state.clinicalVisits,"patient")[0].vitals.weight,"70");
  assert.equal(state.medicalRecords.form_one.physicalAssessment.weight,"62.5");
});
test("non-MAPE/SMAPE records and unsupported historical versions cannot supply visit measurements", () => {
  const state=approved(), form=state.medicalRecords.form_one;
  Object.assign(form,{physicalAssessment:{weight:"60"},lastEditedAt:new Date(NOV).toISOString()});
  state.medicalRecords.non_examination={...structuredClone(form),examinationType:"unrelated",lastEditedAt:new Date(DEC).toISOString(),physicalAssessment:{weight:"999"}};
  form.revisionHistory=[{...structuredClone(form),examinationType:"unrelated",lastEditedAt:new Date(DEC+1).toISOString(),physicalAssessment:{weight:"888"}}];
  const visit=clinical.createVisit(state,{id:"examinations_only",userId:"patient",serviceId:"check"},{uid:"staff"},DEC+2).record;
  assert.deepEqual(visit.vitals,{weight:"60"});assert.equal(visit.vitalsSource.examinationType,"smape");
});

test("prefill ignores other patients, deleted/pending/rejected/future forms and invalid legacy measurements", () => {
  const state=approved(), source={...state.medicalRecords.form_one,reviewHistory:[],revisionHistory:[],updatedAt:new Date(NOV).toISOString(),physicalAssessment:{height:"160",weight:"60",bloodPressure:"120/80"}};
  state.medicalRecords={older:source,latest:{...source,medicalRecordId:"MAPE-LATEST",examinationType:"mape",reviewedAt:new Date(DEC).toISOString(),updatedAt:new Date(DEC).toISOString(),revision:4,physicalAssessment:{height:" 162 ",weight:"-2",bloodPressure:"wrong",temperature:"36.8",pulseRate:75,respiratoryRate:"",remarks:"Do not copy"}},
    other:{...source,userId:"other",updatedAt:new Date(DEC+1).toISOString(),physicalAssessment:{height:"999"}},
    pending:{...source,status:"Pending",updatedAt:new Date(DEC+1).toISOString()},
    rejected:{...source,status:"Rejected",updatedAt:new Date(DEC+1).toISOString()},
    deleted:{...source,deleted:true,updatedAt:new Date(DEC+1).toISOString()},
    future:{...source,lastEditedAt:new Date(DEC+1000).toISOString(),physicalAssessment:{height:"999"}}};
  const record=clinical.createVisit(state,{id:"safe_prefill",userId:"patient",serviceId:"check"},{uid:"staff"},DEC+2).record;
  assert.deepEqual(record.vitals,{height:"162",temperature:"36.8"},"Do not combine an old form's weight with a new form's cleared/invalid values");
  assert.equal(record.vitalsSource.recordId,"MAPE-LATEST");
});
test("empty latest measurements stay empty; prior approved snapshots are available without copying pending edits", () => {
  const state=approved(), record=state.medicalRecords.form_one;
  record.physicalAssessment={weight:"60"};
  record.reviewHistory=[];record.revisionHistory=[];
  const completed=structuredClone(record);
  Object.assign(record,{status:"Pending",physicalAssessment:{weight:"999"},reviewedAt:undefined,reviewHistory:[completed]});
  const first=clinical.createVisit(state,{id:"snapshot_prefill",userId:"patient",serviceId:"check"},{uid:"staff"},DEC).record;
  assert.deepEqual(first.vitals,{weight:"60"});
  Object.assign(record,{...completed,revision:2,updatedAt:new Date(DEC).toISOString(),physicalAssessment:{}});
  const cleared=clinical.createVisit(state,{id:"cleared_prefill",userId:"patient",serviceId:"check"},{uid:"staff"},DEC+1).record;
  assert.deepEqual(cleared.vitals,{});assert.equal(cleared.vitalsSource,undefined);
  state.patientProfiles.clinic_one={recordKind:"clinic_only"};
  const clinicOnly=clinical.createVisit(state,{id:"clinic_prefill",clinicRecordId:"clinic_one",serviceId:"check"},{uid:"admin"},DEC).record;
  assert.deepEqual(clinicOnly.vitals,{});assert.equal(clinicOnly.vitalsSource,undefined);
});
test("all five clinical notes are optional for draft, review and licensed release without weakening permissions", () => {
  const state=visit();
  const empty={expectedRevision:1,status:"awaiting_review",notes:{},vitals:{bloodPressure:"120/80"}};
  const reviewed=clinical.updateVisit(state,"visit_one",empty,{uid:"staff"},DEC).record;
  assert.ok(Object.values(reviewed.notes).every(value=>value===""));
  assert.throws(()=>clinical.updateVisit(state,"visit_one",{expectedRevision:2},{uid:"staff"},DEC,true),error=>error.status===403);
  assert.equal(clinical.updateVisit(state,"visit_one",{expectedRevision:2},{uid:"doctor"},DEC,true).record.status,"released");
  assert.ok(Object.values(clinical.releasedHistory(state.clinicalVisits,"patient")[0].notes).every(value=>value===""));
});

test("service documentation defaults to vitals for known lab/imaging services and notes for clinical work", () => {
  for (const name of ["Complete Laboratory","Digital X-Ray","ECG","2D Echo","Drug Test","Ultrasound with Transvaginal","Blood Chemistry Promo Package (8 Tests)"]) assert.equal(clinical.documentationMode({serviceName:name}),"vitals_only",name);
  for (const name of ["Check-Up Bata-Matanda","Consultation","Pap Smear","Circumcision (Tuli)","Vaccination Services","Anti-Rabies Vaccine","Anti-Tetanus Toxoid","School Package","Buntis Package","Employment Package","Custom consultation"]) assert.equal(clinical.documentationMode({serviceName:name}),"clinical_notes",name);
  assert.equal(clinical.serviceCatalog(root()).find(service=>service.id==="xray").documentationMode,"vitals_only");
  assert.equal(clinical.documentationMode({serviceName:"ECG",notes:{findings:"Existing clinical entry"}}),"clinical_notes","Old notes must never disappear");
});
test("vitals-only visits enforce their server-selected mode, retain it across catalog changes, and release read-only measurements", () => {
  const state=approved(), created=clinical.createVisit(state,{id:"vital_visit",userId:"patient",serviceId:"xray"},{uid:"staff"},NOV).record;
  assert.equal(created.documentationMode,"vitals_only");
  state.services.xray.service_name="Renamed consultation";
  const before=structuredClone(state);
  assert.throws(()=>clinical.updateVisit(state,"vital_visit",{...draft(),notes:{findings:"Forged hidden note"}},{uid:"staff"},DEC),error=>error.code==="CLINICAL_NOTES_NOT_ALLOWED");
  assert.deepEqual(state,before);
  assert.throws(()=>clinical.createVisit(state,{id:"forged_mode",userId:"patient",serviceId:"check",documentationMode:"vitals_only"},{uid:"staff"},DEC));
  clinical.updateVisit(state,"vital_visit",{expectedRevision:1,status:"awaiting_review",notes:{},vitals:{bloodPressure:"120/80",temperature:"36.5"}},{uid:"staff"},DEC);
  assert.throws(()=>clinical.updateVisit(state,"vital_visit",{expectedRevision:2},{uid:"staff"},DEC,true),error=>error.status===403);
  clinical.updateVisit(state,"vital_visit",{expectedRevision:2},{uid:"doctor"},DEC,true);
  const sent=clinical.releasedHistory(state.clinicalVisits,"patient")[0];
  assert.equal(sent.documentationMode,"vitals_only");assert.equal(sent.vitals.bloodPressure,"120/80");assert.ok(Object.values(sent.notes).every(value=>value===""));
  assert.ok(state.notifications["clinical-release-vital_visit"].message.includes("Open Medical Records"));
  assert.throws(()=>clinical.updateVisit(state,"vital_visit",{expectedRevision:3,status:"draft",notes:{},vitals:{}},{uid:"patient"},DEC),error=>error.status===403);
  assert.throws(()=>clinical.updateVisit(state,"vital_visit",{expectedRevision:3,status:"draft",notes:{},vitals:{}},{uid:"doctor"},DEC),error=>error.code==="CLINICAL_RELEASED");
});
test("blank records cannot be sent and saved legacy notes remain accessible and editable before release", () => {
  const state=visit();
  clinical.updateVisit(state,"visit_one",{expectedRevision:1,status:"awaiting_review",notes:{},vitals:{}},{uid:"staff"},DEC);
  const before=structuredClone(state);
  assert.throws(()=>clinical.updateVisit(state,"visit_one",{expectedRevision:2},{uid:"doctor"},DEC,true),error=>error.code==="CLINICAL_EMPTY_RECORD");
  assert.deepEqual(state,before);assert.equal(state.notifications?.["clinical-release-visit_one"],undefined);
  state.clinicalVisits.visit_one.serviceName="ECG";delete state.clinicalVisits.visit_one.documentationMode;
  state.clinicalVisits.visit_one.notes={findings:"Saved legacy finding"};
  const saved=clinical.updateVisit(state,"visit_one",{...draft(2,"awaiting_review"),notes:{findings:"Saved legacy finding"}},{uid:"staff"},DEC).record;
  assert.equal(saved.documentationMode,"clinical_notes");assert.equal(saved.notes.findings,"Saved legacy finding");
});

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
test('staff history API prefills a previously blank untouched draft from the saved approved form without a database write', async () => {
  const state = visit(); state.medicalRecords.form_one.physicalAssessment = { weight: '64', bloodPressure: '120/80' };
  state.medicalRecords.form_one.updatedAt = new Date(NOV + 1).toISOString();
  const before = structuredClone(state), f = httpFixture(state, { now: () => NOV + 2 });
  const result = await f.request('/api/staff/clinical-records', 'staff', { staffAccess: { database: f.db, actor: { uid: 'staff' } }, query: { userId: 'patient' } });
  assert.equal(result.status, 200); assert.deepEqual(result.body.records[0].vitals, { weight: '64', bloodPressure: '120/80' });
  assert.equal(result.body.records[0].vitalsSource.recordKey, 'form_one'); assert.deepEqual(state, before);
});
