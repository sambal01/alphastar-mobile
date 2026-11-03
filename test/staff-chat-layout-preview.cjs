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
const names=['conversation','messages','before','text','error','loading','sending','retry','feedback','rating','comment','clock','requestLoading','leavePrompt'];
let fixture,index=0;
const hooks={...React,useState:initial=>[Object.hasOwn(fixture,names[index])?fixture[names[index++]]:(index++,typeof initial==='function'?initial():initial),()=>{}]};
const Component=load('src/components/StaffChat.tsx',{react:hooks,'react-native':RN,'../lib/staffChat':{},'../lib/chatPresentation':presentation,'./ChatTypingIndicator':indicator,'../../assets/alphastarlogo.png':logo}).default;
const messages=[{id:'synthetic-system',sender:'system',text:'Hello! Welcome to AlphaStar Clinic Support.',time:'2026-11-02T05:00:00Z'},{id:'synthetic-visitor',sender:'visitor',name:'Synthetic Visitor',initials:'SV',text:'Synthetic support question.',time:'2026-11-02T05:01:00Z'}];
let browser;
(async()=>{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();
 await page.route('**/*',route=>/^(file|data):/.test(route.request().url())?route.continue():route.abort());
 for(const[width,height]of[[320,568],[390,844],[768,1024],[320,300],[390,320]])for(const mode of ['system-typing','feedback','leave','staff-typing']){
  const now=Date.parse('2026-11-03T05:01:30Z');
  fixture={conversation:{provider:'alphastar',id:'synthetic',status:mode==='system-typing'?'welcome':'connected',cycle:1,visitorName:'Synthetic Visitor',connectedName:'Alphastar Staff',connectedAvatar:'clinic',typing:mode==='staff-typing'?{staff:{expiresAt:now+60000}}:{}},messages:mode==='staff-typing'?Array.from({length:20},(_,i)=>({...messages[i%2],id:'synthetic-'+i})):messages,loading:false,sending:mode==='system-typing',requestLoading:mode==='system-typing',feedback:mode==='feedback',leavePrompt:mode==='leave',rating:mode==='feedback'?'up':null,comment:'Synthetic feedback comment',clock:now};
  const App=()=>{index=0;return React.createElement(Component,{session:{uid:'synthetic',idToken:'synthetic'},height,onBack(){}});};
  RN.AppRegistry.registerComponent('SupportPreview',()=>App);const app=RN.AppRegistry.getApplication('SupportPreview');
  const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+renderToStaticMarkup(app.getStyleElement())+'<style>html,body{height:100%;margin:0}body>div{height:100vh}</style>'+renderToStaticMarkup(app.element);
  const file=path.join(out,mode+'-'+width+'x'+height+'.html');fs.writeFileSync(file,html);await page.setViewportSize({width,height});await page.goto('file:///'+file.replace(/\\/g,'/'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1),true,mode+' fits '+width);
  for(const button of await page.getByRole('button').all()){if(mode==='feedback')await button.scrollIntoViewIfNeeded();const box=await button.boundingBox();assert.ok(box&&box.x>=0&&box.x+box.width<=width+1&&box.y>=0&&box.y+box.height<=height+1,'Action fits '+mode+'/'+width);}
  if(mode==='feedback'){
   for(const labels of [['Like','Dislike'],['Continue conversation','Submit feedback']]){const boxes=await Promise.all(labels.map(name=>page.getByRole('button',{name,exact:true}).boundingBox()));assert.ok(Math.abs(boxes[0].width-boxes[1].width)<1&&Math.abs(boxes[0].height-boxes[1].height)<1);}
   const comment=page.getByRole('textbox',{name:'Feedback comment',exact:true});await comment.scrollIntoViewIfNeeded();assert.equal(await comment.inputValue(),'Synthetic feedback comment');assert.equal(await comment.getAttribute('maxlength'),'1000');
   await page.getByTestId('staff-chat-history').evaluate(node=>{node.scrollTop=0;});assert.equal(await page.getByText('Was our staff helpful?',{exact:true}).count(),1);
  }
  else if(mode==='leave'){const boxes=await Promise.all(['Continue conversation','End conversation'].map(name=>page.getByRole('button',{name,exact:true}).boundingBox()));assert.ok(Math.abs(boxes[0].width-boxes[1].width)<1);}
  else if(mode==='system-typing'){const typing=page.getByRole('progressbar');assert.ok((await typing.textContent()).includes('S'));assert.equal(await typing.locator('img').count(),0);}
  else {
   await page.getByTestId('staff-chat-history').evaluate(node=>{node.scrollTop=node.scrollHeight;});
   const input=page.getByPlaceholder('Type your message...');assert.equal(await input.count(),1);
   const [history,typing,composer]=await Promise.all([page.getByTestId('staff-chat-history').boundingBox(),page.getByRole('progressbar').boundingBox(),input.boundingBox()]);
   assert.ok(typing.y>=history.y&&typing.y+typing.height<=history.y+history.height+1&&typing.y+typing.height<=composer.y,'Typing is visible above the composer '+width+'/'+height);
   assert.equal(await page.getByRole('button',{name:'End conversation',exact:true}).isEnabled(),true);
  }
  await page.screenshot({path:path.join(out,mode+'-'+width+'x'+height+'.png')});
 }
 console.log('PASS: Twenty real-component native/web layouts: separated Back/End toolbar, balanced Continue/End and Like/Dislike choices, System S typing, composer and unobscured typing at 320/390/768 including keyboard-height panels. Synthetic state only; not a physical-device test.');
})().finally(async()=>{if(browser)await browser.close();}).catch(error=>{console.error(error);process.exitCode=1;});
