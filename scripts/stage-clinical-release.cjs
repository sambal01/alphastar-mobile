"use strict";
// Explicit release allowlist. Leave unrelated Firestore/booking Rules changes local.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),{execFileSync}=require("node:child_process");
const root=path.resolve(__dirname,".."),git=(args,input)=>execFileSync("git",args,{cwd:root,input,encoding:"utf8",windowsHide:true,maxBuffer:16*1024*1024});
const files=["app.json","backend/src/clinical-records.js","backend/src/smpe-routes.js","backend/src/server.js","backend/src/native-chat-lifecycle.js","backend/src/staff-support-hours.js",
"backend/test/clinical-records.test.js","backend/test/email-copy.test.js","backend/test/patient-audit.test.js","backend/test/smape-mape.test.js","backend/test/smpe-staff-edits.test.js","backend/test/smpe.test.js","backend/test/staff-support-hours.test.js",
"src/App.tsx","src/components/ClinicalHistory.tsx","src/components/StaffChat.tsx","src/lib/clinicalHistory.ts","src/lib/clinicHours.ts","src/lib/examinations.ts","src/lib/patientNavigation.ts",
"test/clinical-history.test.cjs","test/clinic-hours.test.cjs","test/examination-corrections.test.cjs","test/examinations.test.cjs","test/form-tab-label.test.cjs","test/medical-history-layout.test.cjs","test/native-staff-chat.test.cjs",
"docs/clinical-records-workflow.md","docs/release-1.0.80.md","scripts/build-android-release.cjs","scripts/verify-android-release.cjs","scripts/publish-clinical-rules.cjs","scripts/stage-clinical-release.cjs"];
assert.equal(git(["diff","--cached","--name-only"]).trim(),"","Preserve existing staged changes.");
assert.equal(git(["remote","get-url","origin"]).trim(),"https://github.com/sambal01/alphastar-mobile.git");
const config=JSON.parse(fs.readFileSync(path.join(root,"app.json"),"utf8")).expo;assert.equal(config.version,"1.0.80");assert.equal(config.android.versionCode,81);
for(const file of files){const content=fs.readFileSync(path.join(root,file),"utf8");assert.ok(!/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/.test(content),"Credential-like content in "+file);}
const liveWorking=JSON.parse(fs.readFileSync(path.join(root,"database.rules.json"),"utf8"));
const names=["clinicalVisits","clinicalVisitRevisions","clinicalReviewers","patientAdmissions"];
const before=git(["show","HEAD:database.rules.json"]).replace(/\r\n/g,"\n");
const additions=names.map(name=>{const rule=liveWorking.rules[name];assert.equal(rule[".read"],false);assert.equal(rule[".write"],false);return '    '+JSON.stringify(name)+': '+JSON.stringify(rule)+',';}).join("\n");
assert.ok(!names.some(name=>Object.hasOwn(JSON.parse(before).rules,name)),"Private Rules are already committed; inspect the index first.");
assert.ok(before.includes('    ".write": false,'));
const next=before.replace('    ".write": false,','    ".write": false,\n'+additions);JSON.parse(next);
const blob=git(["hash-object","-w","--stdin"],next).trim();git(["update-index","--cacheinfo","100644,"+blob+",database.rules.json"]);
git(["add","--",...files]);
const staged=git(["diff","--cached","--name-only"]).trim().split(/\r?\n/);assert.ok(staged.every(file=>file==="database.rules.json"||files.includes(file)));
git(["diff","--cached","--check"]);console.log(JSON.stringify({staged,unrelatedRulesPreserved:true}));
