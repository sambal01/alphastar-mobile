"use strict";
// Merge only private clinical paths/indexes into the live RTDB Rules.
// This never reads/writes patient rows, Firestore, reviewer designations or accounts.
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict"), crypto = require("node:crypto");
const project = "alpha-star-clinic-mobile", root = path.resolve(__dirname,".."), cli = "C:/Users/Fredilito Sambal/AppData/Roaming/npm/node_modules/firebase-tools/lib/";
const definitions = {clinicalVisits:{".read":false,".write":false,".indexOn":["userId","visitAt"]},clinicalVisitRevisions:{".read":false,".write":false},clinicalReviewers:{".read":false,".write":false},patientAdmissions:{".read":false,".write":false}};
const sha = value => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
const normalize = raw => typeof raw === "string" ? JSON.parse(raw) : raw;
(async()=>{
  require(cli+"logger.js").logger.silent=true;
  const auth=require(cli+"auth.js"), account=auth.getProjectDefaultAccount(root);
  if(!account)throw Error("FIREBASE_LOGIN_REQUIRED");
  const options={project,nonInteractive:true};auth.setActiveAccount(options,account);await require(cli+"requireAuth.js").requireAuth(options,true);
  const {Client}=require(cli+"apiv2.js"),db=new Client({urlPrefix:"https://alpha-star-clinic-mobile-default-rtdb.firebaseio.com",apiVersion:"",auth:true});
  const request=()=>({timeout:20000,skipLog:{reqBody:true,resBody:true},headers:{"x-goog-user-project":project}});
  const before=normalize((await db.get("/.settings/rules.json",request())).body);
  assert.equal(before.rules[".read"],false);assert.equal(before.rules[".write"],false);
  const next=structuredClone(before);
  for(const [name,definition]of Object.entries(definitions)){
    const existing=next.rules[name];
    if(existing)assert.deepEqual(existing,definition,"An existing clinical rule differs; review it first: "+name);
    next.rules[name]=definition;
  }
  const changed=Object.keys(definitions).filter(name=>!Object.hasOwn(before.rules,name));
  const evidence=path.join(root,".expo","clinical-rules-81");fs.mkdirSync(evidence,{recursive:true});
  const beforeFile=path.join(evidence,"before.json");
  if(!fs.existsSync(beforeFile))fs.writeFileSync(beforeFile,JSON.stringify(before,null,2),{flag:"wx"});
  const report={project,database:"alpha-star-clinic-mobile-default-rtdb",beforeSha256:sha(before),afterSha256:sha(next),changedPaths:changed,patientDataAccessed:false,firestoreChanged:false,reviewerPermissionsChanged:false};
  if(!process.argv.includes("--publish")){console.log(JSON.stringify({...report,dryRun:true}));return;}
  const check=normalize((await db.get("/.settings/rules.json",request())).body);
  assert.equal(sha(check),sha(before),"Live Rules changed during preflight; stop.");
  if(changed.length)await db.put("/.settings/rules.json",next,request());
  const installed=normalize((await db.get("/.settings/rules.json",request())).body);assert.deepEqual(installed,next);
  const receipt={...report,published:true,verified:true,checkedAt:new Date().toISOString()};
  fs.writeFileSync(path.join(evidence,"verification.json"),JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
})().catch(error=>{console.error(JSON.stringify({ok:false,code:"CLINICAL_RULES_STOPPED",status:error.status||error.context?.response?.statusCode,detail:error.code==="ERR_ASSERTION"?error.message:/^[A-Z_]+$/.test(error.message)?error.message:"Check Firebase authentication or service access."}));process.exitCode=1;});
