'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function fixture(options={}){
 const calls=[],mod={exports:{}};
 const FileSystem={cacheDirectory:'file:///private/cache/',EncodingType:{Base64:'base64'},
  StorageAccessFramework:{async requestDirectoryPermissionsAsync(){calls.push(['permission']);return options.cancel?{granted:false}:{granted:true,directoryUri:'content://chosen'};},
   async createFileAsync(...args){calls.push(['create',...args]);return 'content://chosen/file';}},
  async writeAsStringAsync(...args){calls.push(['write',...args]);if(options.failedWrite)throw Error('Disk full');}};
 const native={async saveToDownloads(base64,filename){calls.push(['download',base64,filename]);if(options.failed)throw Error('Disk full');return options.oldAndroid?null:'content://downloads/123';}};
 const document={body:{appendChild(link){calls.push(['append',link]);}},createElement(){const link={click(){calls.push(['click',link.download]);},remove(){calls.push(['remove-link']);}};return link;}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/medicalPdfDownload.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{
  exports:mod.exports,module:mod,Date,Uint8Array,Blob,atob,document,setTimeout(){},URL:{createObjectURL(){return 'blob:synthetic';},revokeObjectURL(){}},
  require(name){if(name==='react-native')return {Platform:{OS:options.web?'web':'android'}};
   if(name==='expo')return {requireOptionalNativeModule(name){assert.equal(name,'AlphastarPdfExport');return options.missing?null:native;}};
   if(name==='expo-file-system/legacy')return FileSystem;if(name==='expo-sharing')return {async shareAsync(){throw Error('Android must not share PDFs');}};throw Error(name);}
 });return {download:mod.exports.downloadMedicalPdf,clinical:mod.exports.downloadClinicalPdf,calls};
}
test('Android 10+ downloads the PDF directly, with no share, print, folder permission or browser window',async()=>{
 const f=fixture();assert.match(await f.download('JVBERi0xLjc=','smape'),/Saved to Downloads\/AlphaStar/);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],'download');assert.equal(f.calls[0][1],'JVBERi0xLjc=');assert.match(f.calls[0][2],/^Alphastar-SMAPE-\d{13}\.pdf$/);
});
test('failed and missing Android download modules do not fall back to sharing or claim success',async()=>{
 for(const options of [{failed:true},{missing:true}]){const f=fixture(options);await assert.rejects(f.download('JVBERi0xLjc=','mape'),/Disk full|latest AlphaStar/);assert.equal(f.calls.filter(c=>c[0]==='create').length,0);}
});
test('older Android saves the PDF in the selected folder, while cancellation creates no file',async()=>{
 const f=fixture({oldAndroid:true});assert.match(await f.download('JVBERi0xLjc=','mape'),/Saved to your selected folder/);
 assert.equal(f.calls.find(c=>c[0]==='create')[3],'application/pdf');assert.equal(f.calls.find(c=>c[0]==='write')[2],'JVBERi0xLjc=');
 const cancelled=fixture({oldAndroid:true,cancel:true});assert.equal(await cancelled.download('JVBERi0xLjc=','mape'),null);assert.equal(cancelled.calls.filter(c=>c[0]==='write'||c[0]==='create').length,0);
 const failed=fixture({oldAndroid:true,failedWrite:true});await assert.rejects(failed.download('JVBERi0xLjc=','mape'),/Disk full/);
});
test('web Export PDF clicks a named download instead of opening a print/share window',async()=>{
 const f=fixture({web:true});assert.equal(await f.download('JVBERi0xLjc=','mape'),null);assert.match(f.calls.find(c=>c[0]==='click')[1],/^Alphastar-MAPE-\d{13}\.pdf$/);
 assert.equal(f.calls.filter(c=>c[0]==='download').length,0);
});
test('the Android writer publishes only complete PDFs and only cleans its own new failed export',()=>{
 const source=fs.readFileSync('modules/alphastar-pdf-export/android/src/main/java/com/alphastar/pdfexport/AlphastarPdfExportModule.kt','utf8');
 assert.match(source,/MediaStore\.Downloads\.EXTERNAL_CONTENT_URI/);assert.match(source,/Environment\.DIRECTORY_DOWNLOADS \+ "\/AlphaStar"/);
 assert.match(source,/IS_PENDING, 1/);assert.match(source,/output\.use/);assert.match(source,/IS_PENDING, 0/);assert.match(source,/resolver\.delete\(uri, null, null\)/);
 assert.doesNotMatch(source,/ACTION_SEND|startActivity|WRITE_EXTERNAL_STORAGE|READ_EXTERNAL_STORAGE/);
});
test("clinical report PDFs reuse direct Android Downloads with a safe result filename, not a medical-form name",async()=>{
 const f=fixture();assert.match(await f.clinical("JVBERi0xLjc=","Consultation/result.pdf"),/Saved to Downloads/);
 const call=f.calls[0];assert.equal(call[0],"download");assert.match(call[2],/^Alphastar-Result-\d+-Consultation_result\.pdf$/);
 assert.doesNotMatch(call[2],/SMAPE|MAPE|[\\/]/);
 await assert.rejects(f.clinical("not base64","bad.pdf"),/invalid or too large/);
});
