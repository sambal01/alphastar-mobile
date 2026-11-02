'use strict';
// Render the real native components/styles with synthetic state for layout-only QA.
// Effects and API calls do not run. Interaction/lifecycle behavior has separate tests.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const React=require('react'),RN=require('react-native-web'),{renderToStaticMarkup}=require('react-dom/server');
const {chromium}=require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
const root=path.resolve(__dirname,'..'),out=path.join(root,'.expo/staff-chat-layout');fs.mkdirSync(out,{recursive:true});
function load(file,mocks){const mod={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),setTimeout,clearTimeout,setInterval,clearInterval,Date,Map});return mod.exports;}
const presentation=load('src/lib/chatPresentation.ts',{}),typography=load('src/theme/typography.ts',{});
const logo={uri:'data:image/png;base64,'+fs.readFileSync(path.join(root,'assets/alphastarlogo.png')).toString('base64')};
const indicator=load('src/components/ChatTypingIndicator.tsx',{'react-native':RN,'../theme/typography':typography}).default;
const names=['conversation','messages','before','text','error','loading','sending','retry','feedback','rating','comment','clock','requestLoading'];
let fixture,index=0;
const hooks={...React,useState:initial=>[Object.hasOwn(fixture,names[index])?fixture[names[index++]]:(index++,typeof initial==='function'?initial():initial),()=>{}]};
const Component=load('src/components/StaffChat.tsx',{react:hooks,'react-native':RN,'../lib/staffChat':{},'../lib/chatPresentation':presentation,'./ChatTypingIndicator':indicator,'../../assets/alphastarlogo.png':logo}).default;
const messages=[{id:'synthetic-system',sender:'system',text:'Hello! Welcome to AlphaStar Clinic Support.',time:'2026-11-02T05:00:00Z'},{id:'synthetic-visitor',sender:'visitor',name:'Synthetic Visitor',initials:'SV',text:'Synthetic support question.',time:'2026-11-02T05:01:00Z'}];
let browser;
(async()=>{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();
 await page.route('**/*',route=>/^(file|data):/.test(route.request().url())?route.continue():route.abort());
 for(const[width,height]of[[320,568],[390,844],[768,1024]])for(const mode of ['system-typing','feedback']){
  fixture={conversation:{provider:'alphastar',id:'synthetic',status:mode==='feedback'?'connected':'welcome',cycle:1,visitorName:'Synthetic Visitor'},messages,loading:false,sending:mode==='system-typing',requestLoading:mode==='system-typing',feedback:mode==='feedback',rating:'up',comment:'Synthetic helpful support',clock:Date.parse('2026-11-02T05:01:30Z')};
  const App=()=>{index=0;return React.createElement(Component,{session:{uid:'synthetic',idToken:'synthetic'},height,onBack(){}});};
  RN.AppRegistry.registerComponent('SupportPreview',()=>App);const app=RN.AppRegistry.getApplication('SupportPreview');
  const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+renderToStaticMarkup(app.getStyleElement())+'<style>html,body{height:100%;margin:0}body>div{height:100vh}</style>'+renderToStaticMarkup(app.element);
  const file=path.join(out,mode+'-'+width+'.html');fs.writeFileSync(file,html);await page.setViewportSize({width,height});await page.goto('file:///'+file.replace(/\\/g,'/'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1),true,mode+' fits '+width);
  for(const button of await page.getByRole('button').all()){const box=await button.boundingBox();assert.ok(box&&box.x>=0&&box.x+box.width<=width+1&&box.y>=0&&box.y+box.height<=height+1,'Action fits '+mode+'/'+width);}
  if(mode==='feedback'){const boxes=await Promise.all(['Helpful','Not helpful'].map(name=>page.getByRole('button',{name,exact:true}).boundingBox()));assert.ok(Math.abs(boxes[0].width-boxes[1].width)<1);}
  else {const typing=page.getByRole('progressbar');assert.ok((await typing.textContent()).includes('S'));assert.equal(await typing.locator('img').count(),0);}
  await page.screenshot({path:path.join(out,mode+'-'+width+'.png')});
 }
 console.log('PASS: Six real-component native/web layout previews: System S typing, support name, feedback cards and balanced actions at 320/390/768. Synthetic state only; not a physical-device test.');
})().finally(async()=>{if(browser)await browser.close();}).catch(error=>{console.error(error);process.exitCode=1;});
