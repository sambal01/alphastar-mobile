'use strict';
// Actual native popup components, rendered locally with synthetic text and no external requests.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),RN=require('react-native-web');
const {chromium}=require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
const root=path.resolve(__dirname,'..'),out=path.join(root,'.expo/mobile-dialogs-61-layout');fs.mkdirSync(out,{recursive:true});
function load(relative,mocks={}){const mod={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'src',relative),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),setTimeout,clearTimeout,console});return mod.exports;}
const popup=load('theme/popup.ts'),typography=load('theme/typography.ts'),layout=load('theme/layout.ts');
const Modal=({visible=true,children})=>visible?React.createElement(RN.View,{style:{flex:1}},children):null;
const common={react:React,'react-native':RN,'./PatientPrivacyBoundary':{PatientModal:Modal},'../theme/popup':popup,'../theme/typography':typography,'../theme/layout':layout};
const AlertDialog=load('components/PatientAlertHost.tsx',{...common,'../lib/patientAlerts':{listenForPatientAlerts:()=>()=>{}}}).PatientAlertDialog;
const Reschedule=load('components/RescheduleConfirmation.tsx',common).default;
const Cancel=load('components/CancelAppointmentDialog.tsx',{...common,'../lib/useKeyboardFormScroll':{useKeyboardFormScroll:()=>({scrollRef:React.createRef(),onFocus:()=>{},onBlur:()=>{},keepFocusedVisible:()=>{},onScroll:()=>{}})}}).default;
const fonts=[['poppins','400Regular','Poppins_400Regular'],['poppins','600SemiBold','Poppins_600SemiBold'],['inter','400Regular','Inter_400Regular'],['inter','600SemiBold','Inter_600SemiBold']].map(([family,folder,name])=>`@font-face{font-family:${name};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(root,'node_modules/@expo-google-fonts',family,folder,name+'.ttf')).toString('base64')})}`).join('');
const noop=()=>{},renderers={
  information:()=>React.createElement(AlertDialog,{notice:{title:'Home-service appointment cancelled',message:'Clinic staff cancelled your Check-Up Bata-Matanda home-service appointment. Reason: Synthetic staff availability change. View the appointment in Home Service History.',buttons:[{text:'Close',style:'cancel'},{text:'View history'}]},onDismiss:noop}),
  longError:()=>React.createElement(AlertDialog,{notice:{title:'Unable to complete request',message:'Synthetic connection message. '.repeat(55),buttons:[{text:'OK'}]},onDismiss:noop}),
  reschedule:()=>React.createElement(Reschedule,{visible:true,service:'Check-Up Bata-Matanda Home Service',schedule:'February 12, 2027 · 8:00 AM',busy:false,onCancel:noop,onConfirm:noop}),
  cancellation:()=>React.createElement(Cancel,{onClose:noop,onConfirm:async()=>{}}),
};
let browser;
(async()=>{
 for(const[name,Component]of Object.entries(renderers)){
  RN.AppRegistry.registerComponent('Dialog'+name,()=>Component);const app=RN.AppRegistry.getApplication('Dialog'+name);
  fs.writeFileSync(path.join(out,name+'.html'),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+renderToStaticMarkup(app.getStyleElement())+'<style>'+fonts+'html,body{height:100%;margin:0}body>div{height:100vh}</style>'+renderToStaticMarkup(app.element));
 }
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();
 await page.route('**/*',route=>/^(file|data):/.test(route.request().url())?route.continue():route.abort());
 let count=0;
 for(const[width,height]of[[320,568],[390,844],[768,1024]])for(const name of Object.keys(renderers)){
  await page.setViewportSize({width,height});await page.goto('file:///'+path.join(out,name+'.html').replace(/\\/g,'/'));await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight),true,name+' overall fits '+width);
  const buttons=page.getByRole('button');for(let i=0;i<await buttons.count();i++){
   const b=await buttons.nth(i).boundingBox();assert.ok(b&&b.x>=0&&b.x+b.width<=width+.5&&b.y>=0&&b.y+b.height<=height+.5,name+' action visible '+width);
  }
  await page.screenshot({path:path.join(out,name+'-'+width+'.png')});count++;
 }
 console.log('PASS: '+count+' responsive actual-component popup layouts, including long scrolling errors and always-visible actions. '+out);
})().finally(async()=>{if(browser)await browser.close();}).catch(error=>{console.error(error);process.exitCode=1;});
