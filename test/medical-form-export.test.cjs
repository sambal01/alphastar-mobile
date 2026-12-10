'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),ts=require('typescript');
const {PDFDocument}=require('pdf-lib');
const {examinationPrintData}=require('./helpers/examinations.cjs');
const source=fs.readFileSync('src/App.tsx','utf8'),ast=ts.createSourceFile('App.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function find(predicate,node=ast){if(predicate(node))return node;return ts.forEachChild(node,child=>find(predicate,child));}
const transpile=code=>ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const launch=find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='exportSmpePdf').getText(ast);
const questionsNode=find(node=>ts.isVariableDeclaration(node)&&node.name.getText(ast)==='medicalHistoryQuestions');
const questions=vm.runInNewContext(transpile('const '+questionsNode.getText(ast)+'; medicalHistoryQuestions'));
const sample={examinationType:'smape',personalBackground:{firstName:'Synthetic',lastName:'Patient',age:'24',sex:'Female'},medicalHistory:{},medicalHistoryDetails:{},physicalAssessment:{height:'165',bloodPressure:'120 / 80'}};
function fixture(options={}){
 const calls=[];
 const run=vm.runInNewContext(transpile(launch+'; exportSmpePdf'),{examinationPrintData,medicalHistoryQuestions:questions,
  loadSmpeTemplateBase64:async()=> 'synthetic-template',require(name){assert.equal(name,'../schemas/examination-pdf');return {fillExaminationPdf:async(_template,data)=>{if(options.failed)throw Error('Invalid PDF');calls.push(['data',data]);return 'JVBERi0xLjc=';}};},
  downloadMedicalPdf:async(base64,type)=>{calls.push(['download',base64,type]);return 'Saved in Downloads';}});
 return {run,calls};
}

test('Export PDF passes the complete saved form and photo to PDF generation, then downloads the result',async()=>{
 const f=fixture(),data={...sample,patientPhoto:'data:image/png;base64,synthetic'};
 assert.equal(await f.run(data),'Saved in Downloads');assert.equal(f.calls[0][1].patientPhoto,data.patientPhoto);
 assert.deepEqual(f.calls[1],['download','JVBERi0xLjc=','smape']);
});

test('MAPE exports download the MAPE template output, not the SMAPE form',async()=>{
 const f=fixture();await f.run({...sample,examinationType:'mape'});assert.equal(f.calls[1][2],'mape');
});

test('failed PDF generation never downloads a partial or invalid form',async()=>{
 const f=fixture({failed:true});await assert.rejects(f.run(sample),/Invalid PDF/);assert.equal(f.calls.length,0);
});
test('SMAPE remarks are mapped for export only, without modifying patient data or staff measurements',()=>{
 const data={...sample,medicalHistoryDetails:{otherMedicalCondition:'Patient note'},physicalAssessment:{...sample.physicalAssessment,remarks:'Clinic note'}};
 const before=JSON.stringify(data),prepared=examinationPrintData(data);assert.equal(JSON.stringify(data),before);
 assert.equal(prepared.physicalAssessment.height,'165');assert.equal(prepared.physicalAssessment.remarks,'Patient note\nClinic note');
 assert.equal(data.medicalHistoryDetails.otherMedicalCondition,'Patient note');
 const mape={...data,examinationType:'mape'};assert.equal(examinationPrintData(mape),mape);
});
for(const kind of ['smape','mape'])test(kind+' exports keep canonical fields and question 26 data in the actual clinic PDF',async()=>{
 const photo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAFElEQVR4nGNIIREwjGoY1TB8NQAAffUsELVIY1AAAAAASUVORK5CYII=';
 const data={...sample,patientPhoto:photo,examinationType:kind,personalBackground:{...sample.personalBackground,requestedBy:'',lastMenstrualPeriod:'2026-10-20'},
  medicalHistory:Object.fromEntries(questions.map(([key])=>[key,'no'])),medicalHistoryDetails:kind==='smape'?{otherMedicalCondition:'Patient note'}:{}};
 const output=await require('../schemas/examination-pdf').fillExaminationPdf(fs.readFileSync('assets/'+kind.toUpperCase()+'.pdf'),examinationPrintData(data),questions);
 const bytes=Buffer.from(output,'base64'),doc=await PDFDocument.load(bytes),form=doc.getForm();
 assert.equal(form.getTextField('first_name').getText(),'Synthetic');assert.equal(form.getTextField('systolic').getText(),'120');
 assert.equal(form.getTextField(kind==='smape'?'remarks':'last_menstrual_period').getText(),kind==='smape'?'Patient note':'2026-10-20');
 for(let i=1;i<=25;i++)assert.equal(form.getRadioGroup('history_'+String(i).padStart(2,'0')).getSelected(),'No');
 const folder=path.resolve('tmp/pdfs/mobile-export-fix');fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(folder,kind+'.pdf'),bytes);
});
