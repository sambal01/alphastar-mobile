'use strict';
// Offline visual QA of actual controls, with a fixed-position stand-in for the native Modal portal.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm'),ts=require('typescript');
const React=require('react'),RN=require('react-native-web'),{renderToStaticMarkup}=require('react-dom/server');
const {controls,styles}=require('./helpers/medical-form-controls.cjs');
const {chromium}=require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
const output=path.resolve('.expo/medical-form-controls');fs.mkdirSync(output,{recursive:true});
let viewport=390;
class Progress{constructor(value){this.value=value;}interpolate({outputRange}){return outputRange[this.value?1:0];}}
const resolveStyle=value=>value instanceof Progress?value.value:Array.isArray(value)?value.map(resolveStyle):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,resolveStyle(item)])):value;
const native={...RN,useWindowDimensions:()=>({width:viewport,height:844,fontScale:1}),Keyboard:{dismiss(){},addListener:()=>({remove(){}})},
 Modal:props=>props.visible?React.createElement(RN.View,{testID:'native-modal',style:{position:'fixed',inset:0,height:844,width:'100%',zIndex:100}},props.children):null,
 Animated:{Value:Progress,Text:RN.Text,View:props=>React.createElement(RN.View,{...props,style:resolveStyle(props.style)}),timing:()=>({start(){},stop(){}})}};
const base=controls(native);
const selectors=[
 {id:'patient',label:'Patient type',value:'smape',placeholder:'Select student or non-student',options:[{value:'smape',label:'Student'},{value:'mape',label:'Non-student'}]},
 {id:'sex',label:'Sex',value:'Female',placeholder:'Sex',options:['Male','Female','Intersex','Prefer not to say'].map(value=>({value,label:value}))},
 {id:'civil',label:'Civil Status',value:'Single',placeholder:'Civil Status',options:['Single','Married','Engaged','In a relationship','Separated','Divorced','Widowed','Prefer not to say'].map(value=>({value,label:value}))},
 {id:'relation',label:'Relation to You',value:'Sibling',placeholder:'Relation to You',options:['Mother','Father','Grandparent','Sibling','Aunt / Uncle','Legal Guardian','Other'].map(value=>({value,label:value}))},
];
const typography={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/theme/typography.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:typography});
const png='data:image/png;base64,'+fs.readFileSync('assets/medical history.png').toString('base64');
const moduleClinical={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/ClinicalHistory.tsx','utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
 module:moduleClinical,exports:moduleClinical.exports,Intl,Date,Map,require(name){
  if(name==='react')return {...React,useState:value=>React.useState(value?.uid?{...value,loading:false}:value)};
  if(name==='react/jsx-runtime')return require(name);if(name==='react-native')return RN;
  if(name==='../theme/typography')return typography;
  if(name==='../lib/clinicalHistory')return {clinicalNoteLabels:{},clinicalVitalLabels:{},loadClinicalHistory:async()=>[]};
  if(name.endsWith('.png'))return {uri:png};throw Error(name);
 }});
const fonts=[['inter','400Regular','Inter_400Regular'],['inter','600SemiBold','Inter_600SemiBold'],['poppins','600SemiBold','Poppins_600SemiBold']].map(([family,folder,name])=>`@font-face{font-family:${name};src:url(data:font/ttf;base64,${fs.readFileSync(path.join('node_modules/@expo-google-fonts',family,folder,name+'.ttf')).toString('base64')})}`).join('');
function html(component){RN.AppRegistry.registerComponent('FormUiPreview',()=>component);const app=RN.AppRegistry.getApplication('FormUiPreview');const body=renderToStaticMarkup(app.element);return '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+renderToStaticMarkup(app.getStyleElement())+'<style>'+fonts+'html,body{margin:0}</style>'+body+'<script>document.querySelectorAll(\'[data-testid="native-modal"]\').forEach(modal=>document.body.appendChild(modal));</script>';}
function pageContent(openId,anchor){
 const openReact={...React,useState:value=>React.useState(value===null?anchor:value===false?true:value)};
 const openNative={...native,Animated:{...native.Animated,Value:class extends Progress{constructor(){super(1);}}}};
 const openSelect=controls(openNative,openReact).ConnectedSelect;
 return ()=>React.createElement(RN.View,{style:{backgroundColor:'#c9f7e9',padding:16,gap:14}},
  React.createElement(RN.Text,{style:{color:'#0f766e',fontSize:20,lineHeight:28}},'PATIENT INFORMATION'),
  ...selectors.map(row=>React.createElement(row.id===openId?openSelect:base.ConnectedSelect,{key:row.id,testID:row.id,label:row.id==='patient'?undefined:row.label,
    accessibilityLabel:row.label,value:row.value,placeholder:row.placeholder,options:row.options,fieldStyle:row.id==='patient'?undefined:{minHeight:76},onChange(){}})),
  React.createElement(base.FloatingPatientInput,{label:'Age',accessibilityLabel:'Age',value:'9966',error:'Enter an age from 1 to 120.',containerStyle:styles.recordPersonalGridItem,onChangeText(){}}),
  React.createElement(base.FloatingPatientInput,{label:'Place of Birth',accessibilityLabel:'Place of Birth',value:'',error:'This field is required.',containerStyle:styles.recordPersonalGridItem,onChangeText(){}}),
  React.createElement(RN.Pressable,{accessibilityRole:'button',style:styles.recordLandingNext},React.createElement(RN.Text,{style:styles.recordLandingNextText},'Next')));
}
let browser;
(async()=>{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();
 await page.route('**/*',route=>/^(file|data):/.test(route.request().url())?route.continue():route.abort());
 for(const width of [320,360,390,480,768]){
  viewport=width;await page.setViewportSize({width,height:844});
  const file=path.join(output,'controls-'+width+'.html');fs.writeFileSync(file,html(pageContent(null,null)));
  await page.goto('file:///'+file.replace(/\\/g,'/'));await page.evaluate(()=>document.fonts.ready);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const age=await page.getByRole('textbox',{name:'Age',exact:true}).boundingBox();
  for(const name of ['Age','Place of Birth']){
   const field=page.getByRole('textbox',{name,exact:true});const bounds=await field.evaluate(input=>{
    const error=input.parentElement.nextElementSibling,box=input.getBoundingClientRect(),e=error.getBoundingClientRect(),label=input.previousElementSibling.getBoundingClientRect();
    return {bottom:box.bottom,errorTop:e.top,parentBackground:getComputedStyle(input.parentElement.parentElement).backgroundColor,labelTop:label.top,top:box.top};
   });
   assert.ok(bounds.errorTop>=bounds.bottom,'Validation text remains below the input');assert.equal(bounds.parentBackground,'rgba(0, 0, 0, 0)','No white validation strip outside the border');assert.ok(bounds.labelTop>=bounds.top+5);
  }
  await page.screenshot({path:path.join(output,'validation-'+width+'.png'),fullPage:true});
  for(const row of selectors){
   await page.goto('file:///'+file.replace(/\\/g,'/'));const anchor=await page.getByTestId(row.id+'-box').boundingBox();
   const openFile=path.join(output,row.id+'-'+width+'.html');fs.writeFileSync(openFile,html(pageContent(row.id,anchor)));
   await page.goto('file:///'+openFile.replace(/\\/g,'/'));await page.evaluate(()=>document.fonts.ready);
   const still=await page.getByTestId(row.id+'-box').boundingBox(),popup=await page.getByTestId(row.id+'-popup').boundingBox();
   assert.deepEqual(still,anchor,'Opening '+row.id+' keeps the original box stationary');
   assert.ok(Math.abs(popup.x-anchor.x)<1&&Math.abs(popup.width-anchor.width)<1,'Menu stays connected');
   assert.deepEqual(await page.getByRole('textbox',{name:'Age',exact:true}).boundingBox(),age,'Opening the selector does not move fields below it');
   assert.ok(popup.y>=0&&popup.y+popup.height<=844,'Options fit the viewport');
   const option=page.getByRole('button',{name:row.options.at(-1).label,exact:true});
   assert.equal(await option.count(),1);assert.ok(await option.isVisible(),'Options are visible above the form');
   const topOption=page.getByRole('button',{name:row.options[0].label,exact:true});
   assert.ok(await topOption.evaluate(element=>{const rect=element.getBoundingClientRect();return element.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));}),'Options are not covered by form fields');
   await page.screenshot({path:path.join(output,row.id+'-'+width+'.png'),fullPage:true});
  }
  const clinicalFile=path.join(output,'records-'+width+'.html');
  fs.writeFileSync(clinicalFile,html(()=>React.createElement(moduleClinical.exports.default,{session:{uid:'synthetic'},bottomInset:80,onBack(){},onOpenForm(){}})));
  await page.goto('file:///'+clinicalFile.replace(/\\/g,'/'));await page.evaluate(()=>document.fonts.ready);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.getByText('No medical results yet',{exact:true}).count(),1);
  assert.equal(await page.getByText('SMAPE',{exact:true}).count(),0);assert.equal(await page.getByRole('link',{name:'Open Medical Form'}).count(),1);
  await page.screenshot({path:path.join(output,'records-'+width+'.png'),fullPage:true});
 }
 console.log('PASS: 20 anchored selector layouts, 10 invalid-field layouts and 5 Medical Records empty states. No field movement, horizontal overflow or white validation strips. '+output);
})().finally(async()=>{if(browser)await browser.close();}).catch(error=>{console.error(error);process.exitCode=1;});
