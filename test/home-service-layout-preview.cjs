'use strict';
// Responsive web rendering of real native components with synthetic records.
// External requests and real patient storage are never used.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),RN=require('react-native-web');
const {chromium}=require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
const root=path.resolve(__dirname,'..'),out=path.join(root,'.expo/home-service-60-layout');fs.mkdirSync(out,{recursive:true});
const fonts=[['400Regular','Inter_400Regular'],['600SemiBold','Inter_600SemiBold']].map(([folder,name])=>`@font-face{font-family:${name};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(root,'node_modules/@expo-google-fonts/inter',folder,name+'.ttf')).toString('base64')})}`).join('');
function load(relative,mocks={}){
 const module={exports:{}};const source=fs.readFileSync(path.join(root,'src',relative),'utf8');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:name=>Object.hasOwn(mocks,name)?mocks[name]:name.endsWith('.png')?{uri:'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='}:require(name),setTimeout,clearTimeout,Date,console});return module.exports;
}
const theme=load('theme/layout.ts'),typography=load('theme/typography.ts');
const common={react:React,'react-native':{...RN,Modal:({children})=>React.createElement(RN.View,{style:{height:844}},children)},'../theme/layout':theme,'../theme/typography':typography};
const Schedule=load('components/ScheduleHistory.tsx',{...common,'lucide-react-native':{History:()=>null,Search:()=>null},'../lib/cache':{readCache:async()=>null,writeCache:async()=>{}}}).default;
const Confirm=load('components/RescheduleConfirmation.tsx',common).default;
const noop=()=>{};
const schedule=()=>React.createElement(Schedule,{session:{uid:'synthetic'},appointments:[{id:'synthetic',serviceName:'Check-Up Bata-Matanda Home Service',status:'reschedule_requested',scheduledAt:'2027-02-10T23:00:00Z',requestedScheduledAt:'2027-02-12T00:00:00Z',appointmentNumber:'APT-SYNTHETIC-REFERENCE'}],queue:[],busy:false,historyOpen:false,onHistoryOpenChange:noop,onCancel:noop,onReschedule:noop,onBookAppointment:noop});
const confirm=()=>React.createElement(Confirm,{visible:true,service:'Check-Up Bata-Matanda Home Service',schedule:'February 12, 2027 · 8:00 AM',busy:false,onCancel:noop,onConfirm:noop});
let browser;
(async()=>{
 for(const [name,Component]of [['schedule',schedule],['reschedule',confirm]]){
  RN.AppRegistry.registerComponent('Preview'+name,()=>Component);const app=RN.AppRegistry.getApplication('Preview'+name);
  fs.writeFileSync(path.join(out,name+'.html'),'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+renderToStaticMarkup(app.getStyleElement())+'<style>'+fonts+'html,body{margin:0;background:#f0faf6}body>div{padding:12px;box-sizing:border-box}</style>'+renderToStaticMarkup(app.element));
 }
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();
 await page.route('**/*',route=>route.request().url().startsWith('file:')||route.request().url().startsWith('data:')?route.continue():route.abort());
 for(const width of [320,390,768])for(const name of ['schedule','reschedule']){
  await page.setViewportSize({width,height:900});await page.goto('file:///'+path.join(out,name+'.html').replace(/\\/g,'/'));
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,name+' fits '+width);
  if(name==='schedule'){
   const service=page.getByText('Check-Up Bata-Matanda Home Service',{exact:true}),badge=page.getByText('Reschedule Requested',{exact:true});
   const a=await service.boundingBox(),b=await badge.boundingBox();assert.ok(a&&b&&b.y>=a.y+a.height,'Service and requested-status badge do not collide');
   assert.ok((await page.textContent('body')).includes('Wait for clinic staff to approve'));
  }
  await page.screenshot({path:path.join(out,name+'-'+width+'.png'),fullPage:true});
 }
 console.log('PASS: Actual ScheduleHistory and reschedule dialog web layouts fit 320/390/768px with synthetic data; service/status do not overlap. '+out);
})().finally(async()=>{if(browser)await browser.close();}).catch(error=>{console.error(error);process.exitCode=1;});
