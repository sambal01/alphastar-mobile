"use strict";
// Keep unrelated Firebase rules, reset utilities, credentials and patient data local.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),{execFileSync}=require("node:child_process");
const root=path.resolve(__dirname,".."),git=args=>execFileSync("git",args,{cwd:root,encoding:"utf8",windowsHide:true,maxBuffer:4*1024*1024});
assert.equal(git(["diff","--cached","--name-only"]).trim(),"","Preserve the user's existing index.");
assert.equal(git(["remote","get-url","origin"]).trim(),"https://github.com/sambal01/alphastar-mobile.git");
const config=JSON.parse(fs.readFileSync(path.join(root,"app.json"),"utf8")).expo;
assert.equal(config.version,"1.0.81");assert.equal(config.android.versionCode,82);
const verified=JSON.parse(fs.readFileSync(path.join(root,".expo/apk82-verification.json"),"utf8"));
assert.equal(verified.version,config.version);assert.equal(verified.build,82);assert.equal(verified.signatureVerified,true);assert.equal(verified.certificateMatchesPrevious,true);
const files=["app.json","package.json","package-lock.json","metro.config.js","assets/SMAPE.jpg","assets/MAPE.jpg","assets/SMAPE.pdf","assets/MAPE.pdf","assets/SMAPE-preview.png","assets/MAPE-preview.png",
"schemas/examination-forms.js","schemas/examination-export.js","schemas/examination-pdf.js","scripts/verify-android-release.cjs","scripts/stage-pdf-medical-release.cjs",
"src/App.tsx","src/components/ClinicalHistory.tsx","src/components/ExaminationFormPreview.tsx","src/components/ExaminationKindSelector.tsx","src/components/PreviousMedicalForms.tsx","src/components/StaffChat.tsx",
"src/lib/api.ts","src/lib/chatFeedback.ts","src/lib/examinationHistory.ts","src/lib/examinationPrint.ts","src/lib/examinations.ts","src/lib/patientNavigation.ts",
"test/clinic-hours.test.cjs","test/examinations.test.cjs","test/examination-history.test.cjs","test/helpers/examinations.cjs","test/medical-history-layout.test.cjs","test/native-staff-chat.test.cjs","test/patient-drafts.test.cjs","test/pdf-templates.test.cjs","test/inspect-new-templates.py",
"docs/pdf-medical-info-update.md","docs/release-1.0.81.md"];
for(const name of files.filter(name=>/\.(?:js|cjs|tsx?|json|md|py)$/.test(name))){const content=fs.readFileSync(path.join(root,name),"utf8");assert.ok(!/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/.test(content),"Credential-like content in "+name);}
git(["add","-A","--",...files]);
const staged=git(["diff","--cached","--name-only"]).trim().split(/\r?\n/);assert.ok(staged.every(file=>files.includes(file)));git(["diff","--cached","--check"]);
console.log(JSON.stringify({staged,version:verified.version,build:verified.build,unrelatedLocalChangesPreserved:true},null,2));
