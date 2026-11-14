"use strict";
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),ts=require("typescript"),{createRequire}=require("node:module");
const root=path.resolve(__dirname,"../..");
function load(relative,overrides={}){
 const file=path.resolve(root,relative),mod={exports:{}},nativeRequire=createRequire(file);
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText,{
  module:mod,exports:mod.exports,require(name){
   if(Object.hasOwn(overrides,name))return overrides[name];
   if(/\.(jpg|png|pdf)$/.test(name))return {uri:name};
   if(name.startsWith(".")){const target=path.resolve(path.dirname(file),name);for(const ext of [".ts",".tsx"])if(fs.existsSync(target+ext))return load(path.relative(root,target+ext),overrides);}
   return nativeRequire(name);
  }
 });return mod.exports;
}
const examinations=load("src/lib/examinations.ts"),printing=load("src/lib/examinationPrint.ts"),history=load("src/lib/examinationHistory.ts");
module.exports={...examinations,...printing,...history,
 previousFormsComponent(native){return load("src/components/PreviousMedicalForms.tsx",{"react-native":native}).default;},
 preview(native){return load("src/components/ExaminationFormPreview.tsx",{"react-native":native}).default;}};
