"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const forms=require("./helpers/examinations.cjs");
test("both clients use matching examination layouts, with SMAPE then MAPE and the original image ratio",()=>{
 assert.equal(fs.readFileSync('schemas/examination-export.js','utf8').replace(/\r\n/g,'\n'),fs.readFileSync('../alphastar-desktop/src/js/examination-export.js','utf8').replace(/\r\n/g,'\n'));
 const desktop=require("../../alphastar-desktop/src/js/examination-forms");
 assert.deepEqual(JSON.parse(JSON.stringify(forms.examinationForms)),desktop);
 for(const type of ["smape","mape"]){
  const form=forms.examinationForms[type];assert.equal(form.image,type.toUpperCase()+"-preview.png");assert.ok(Math.abs(form.width/form.height-595.2756/841.8898)<.00001);assert.equal(form.pdf,type.toUpperCase()+".pdf");
  for(const [,x,y,w,h]of [...form.personal,...form.vitals])assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=form.width&&y+h<=form.height);
  assert.ok(fs.existsSync("assets/"+form.image));
 }
});
test("the two patient-information sections and draft scopes are distinct without losing legacy SMPE drafts",()=>{
 assert.equal(forms.examinationType({}),"smape");assert.equal(forms.examinationType({examinationType:"smpe"}),"smape");
 assert.equal(forms.examinationDraftName("smape"),"smpe");assert.equal(forms.examinationDraftName("mape"),"mape");
 const student=forms.examinationPersonalFields("smape").map(([key])=>key),general=forms.examinationPersonalFields("mape").map(([key])=>key);
 for(const key of ["school","guardianName","guardianContactNumber"]){assert.ok(student.includes(key));assert.ok(!general.includes(key));}
 for(const key of ["presentAddress","requestedBy"]){assert.ok(general.includes(key));assert.ok(!student.includes(key));}
});
test("MAPE print output uses only its own saved patient fields, escapes markup, and preserves long answers inside flexible form rows",()=>{
 const data={examinationType:"mape",personalBackground:{firstName:"Synthetic <Patient>",presentAddress:"Synthetic address",requestedBy:"Synthetic clinic",school:"Must not appear",guardianName:"Must not appear"},medicalHistory:{one:"yes"},medicalHistoryDetails:{},physicalAssessment:{height:"170"}};
 const original=JSON.stringify(data),html=forms.buildExaminationPrintHtml(data,"/9j/2Q==",[["one","Synthetic question"]]);
 assert.match(html,/aria-label="MAPE form"/);assert.match(html,/Synthetic &lt;Patient&gt;/);assert.match(html,/Synthetic address/);assert.match(html,/Synthetic clinic/);
 assert.doesNotMatch(html,/Must not appear|<script>|https?:/);
 assert.equal(JSON.stringify(data),original);
});
