'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),ts=require('typescript');
const {PDFDocument}=require('pdf-lib');
const {examinationPrintData}=require('./helpers/examinations.cjs');
const source=fs.readFileSync('src/App.tsx','utf8'),ast=ts.createSourceFile('App.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function find(predicate,node=ast){if(predicate(node))return node;return ts.forEachChild(node,child=>find(predicate,child));}
const transpile=code=>ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const launch=find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='launchSmpePrintPreview').getText(ast);
const questionsNode=find(node=>ts.isVariableDeclaration(node)&&node.name.getText(ast)==='medicalHistoryQuestions');
const questions=vm.runInNewContext(transpile('const '+questionsNode.getText(ast)+'; medicalHistoryQuestions'));
const sample={examinationType:'smape',personalBackground:{firstName:'Synthetic',lastName:'Patient',age:'24',sex:'Female'},medicalHistory:{},medicalHistoryDetails:{},physicalAssessment:{height:'165',bloodPressure:'120 / 80'}};
function fixture(options={}){
 const files=new Map(),calls=[];
 const FileSystem={cacheDirectory:options.noCache?null:'file:///private/cache/',EncodingType:{Base64:'base64'},
  async writeAsStringAsync(uri,base64){files.set(uri,base64);calls.push(['write',uri]);},
  async getInfoAsync(uri){return {exists:!options.empty&&files.has(uri),size:options.empty?0:100,isDirectory:false};},
  async deleteAsync(uri){calls.push(['delete',uri]);files.delete(uri);}};
 const run=vm.runInNewContext(transpile(launch+'; launchSmpePrintPreview'),{Platform:{OS:'android'},Date,Set,FileSystem,examinationPrintData,medicalHistoryQuestions:questions,
  loadSmpeTemplateBase64:async()=> 'synthetic-template',require(name){assert.equal(name,'../schemas/examination-pdf');return {fillExaminationPdf:async(_template,data)=>{calls.push(['data',data]);return 'JVBERi0xLjc=';}};},
  Print:{async printAsync({uri}){assert.ok(files.has(uri));calls.push(['print',uri]);}},
  Sharing:{async isAvailableAsync(){return !options.noSharing;},async shareAsync(uri,settings){assert.ok(files.has(uri));assert.equal(settings.mimeType,'application/pdf');calls.push(['share',uri]);}}});
 return {run,files,calls};
}
test('Android Save/PDF keeps its private file after the share window opens, without invoking direct printing',async()=>{
 const f=fixture();await f.run(sample);assert.equal(f.files.size,1);assert.equal(f.calls.filter(c=>c[0]==='share').length,1);
 assert.equal(f.calls.filter(c=>c[0]==='print'||c[0]==='delete').length,0);
});
test('Android direct-print fallback retains the PDF after printAsync resolves immediately',async()=>{
 const f=fixture({noSharing:true});await f.run(sample);assert.equal(f.files.size,1);assert.equal(f.calls.filter(c=>c[0]==='print').length,1);
 assert.equal(f.calls.filter(c=>c[0]==='delete').length,0);
});
test('missing cache and incomplete PDF files fail safely before any native viewer is launched',async()=>{
 for(const options of [{noCache:true},{empty:true}]){const f=fixture(options);await assert.rejects(f.run(sample),/storage is unavailable|could not be prepared/);assert.equal(f.calls.filter(c=>c[0]==='share'||c[0]==='print').length,0);}
});
test('SMAPE remarks are mapped for export only, without modifying patient data or staff measurements',()=>{
 const data={...sample,medicalHistoryDetails:{otherMedicalCondition:'Patient note'},physicalAssessment:{...sample.physicalAssessment,remarks:'Clinic note'}};
 const before=JSON.stringify(data),prepared=examinationPrintData(data);assert.equal(JSON.stringify(data),before);
 assert.equal(prepared.physicalAssessment.height,'165');assert.equal(prepared.physicalAssessment.remarks,'Patient note\nClinic note');
 assert.equal(data.medicalHistoryDetails.otherMedicalCondition,'Patient note');
 const mape={...data,examinationType:'mape'};assert.equal(examinationPrintData(mape),mape);
});
for(const kind of ['smape','mape'])test(kind+' exports keep canonical fields and question 26 data in the actual clinic PDF',async()=>{
 const data={...sample,examinationType:kind,personalBackground:{...sample.personalBackground,requestedBy:'',lastMenstrualPeriod:'2026-10-20'},
  medicalHistory:Object.fromEntries(questions.map(([key])=>[key,'no'])),medicalHistoryDetails:kind==='smape'?{otherMedicalCondition:'Patient note'}:{}};
 const output=await require('../schemas/examination-pdf').fillExaminationPdf(fs.readFileSync('assets/'+kind.toUpperCase()+'.pdf'),examinationPrintData(data),questions);
 const bytes=Buffer.from(output,'base64'),doc=await PDFDocument.load(bytes),form=doc.getForm();
 assert.equal(form.getTextField('first_name').getText(),'Synthetic');assert.equal(form.getTextField('systolic').getText(),'120');
 assert.equal(form.getTextField(kind==='smape'?'remarks':'last_menstrual_period').getText(),kind==='smape'?'Patient note':'2026-10-20');
 for(let i=1;i<=25;i++)assert.equal(form.getRadioGroup('history_'+String(i).padStart(2,'0')).getSelected(),'No');
 const folder=path.resolve('tmp/pdfs/mobile-export-fix');fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(folder,kind+'.pdf'),bytes);
});
