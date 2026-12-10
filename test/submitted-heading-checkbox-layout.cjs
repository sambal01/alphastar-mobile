'use strict';
// Offline visual checks only: actual source styles/markup, synthetic services.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const React=require('react'),RN=require('react-native-web'),{renderToStaticMarkup}=require('react-dom/server');
const {chromium}=require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
function find(ast,predicate){function visit(node){if(predicate(node))return node;return ts.forEachChild(node,visit);}return visit(ast);}
function evaluate(code,context={}){return vm.runInNewContext(ts.transpileModule(code,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{React,...context});}
const output=path.resolve('.expo/submitted-heading-checkbox');fs.mkdirSync(output,{recursive:true});
const desktop=path.resolve('../alphastar-desktop'),desktopSource=fs.readFileSync(path.join(desktop,'src/js/clinical-workspace.js'),'utf8');
const desktopAst=ts.createSourceFile('workspace.js',desktopSource,ts.ScriptTarget.Latest,true);
const choices=find(desktopAst,n=>ts.isFunctionDeclaration(n)&&n.name?.text==='serviceChoices');
const escape=find(desktopAst,n=>ts.isVariableDeclaration(n)&&n.name?.getText(desktopAst)==='esc');
const markup=evaluate('const '+escape.getText(desktopAst)+';'+choices.getText(desktopAst)+';serviceChoices([{id:"check",name:"Check-Up"},{id:"ecg",name:"ECG"}])');
const app=fs.readFileSync('src/App.tsx','utf8'),ast=ts.createSourceFile('App.tsx',app,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const title=find(ast,n=>ts.isJsxElement(n)&&n.children.some(c=>ts.isJsxText(c)&&c.text==='Medical form already submitted'));
const styleNode=find(ast,n=>ts.isVariableDeclaration(n)&&n.name?.getText(ast)==='styles');
const typography={};evaluate(fs.readFileSync('src/theme/typography.ts','utf8'),{exports:typography});
const selected=['recordStartContent','recordSubmittedLanding','recordSubmittedLandingTitle','medicalHistoryEmptyTitle'];
const styles=evaluate('({'+styleNode.initializer.arguments[0].properties.filter(n=>selected.includes(n.name?.getText(ast))).map(n=>n.getText(ast)).join(',')+'})',{typography:typography.typography,colors:{text:'#173f3c'}});
const font=fs.readFileSync('node_modules/@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf').toString('base64');
let browser;
(async()=>{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage();await page.route('**/*',route=>/^(data|file):/.test(route.request().url())?route.continue():route.abort());
 let desktopChecks=0,mobileChecks=0;
 for(const width of [390,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:600});await page.setContent('<!doctype html><html data-theme="'+theme+'"><style>'+fs.readFileSync(path.join(desktop,'src/styles.css'),'utf8')+'</style><body><section class="clinical-record-modal clinical-service-modal" style="margin:24px auto;padding:16px;max-width:calc(100vw - 32px)"><h2>Select Services</h2>'+markup+'</section></body></html>');
  const inputs=page.getByRole('checkbox');
  for(let i=0;i<2;i++){
   await inputs.nth(i).click();assert.equal(await inputs.nth(i).isChecked(),true);
   const state=await inputs.nth(i).evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return{width:r.width,height:r.height,shadow:s.boxShadow,outline:s.outlineStyle};});
   assert.deepEqual(state,{width:18,height:18,shadow:'none',outline:'none'},'Pointer selection has no outer focus box');
  }
  assert.equal(await inputs.nth(0).isChecked(),true,'Multiple selection remains intact');
  await page.screenshot({path:path.join(output,'checkbox-'+width+'-'+theme+'.png')});
  await page.mouse.click(1,1);await page.keyboard.press('Tab');assert.equal(await inputs.nth(0).evaluate(el=>el===document.activeElement),true);
  const focus=await inputs.nth(0).evaluate(el=>{const s=getComputedStyle(el);return[s.boxShadow,s.outlineStyle,s.outlineWidth,s.outlineOffset];});
  assert.deepEqual(focus,['none','solid','2px','-2px'],'Keyboard focus stays inside the checkbox');
  await page.keyboard.press('Space');assert.equal(await inputs.nth(0).isChecked(),false);assert.equal(await inputs.nth(1).isChecked(),true);
  desktopChecks++;
 }
 for(const width of [316,320,360,390,480,768])for(const scale of [1,1.15,1.3,2]){
  const scaled=Object.fromEntries(Object.entries(styles).map(([key,value])=>[key,{...value,...(value.fontSize?{fontSize:value.fontSize*scale}:{}),...(value.lineHeight?{lineHeight:value.lineHeight*scale}:{})}]));
  const Component=()=>React.createElement(RN.View,{style:scaled.recordStartContent},React.createElement(RN.View,{style:scaled.recordSubmittedLanding},evaluate('('+title.getText(ast)+')',{Text:RN.Text,styles:scaled,formFontScale:scale})));
  RN.AppRegistry.registerComponent('SubmittedHeading',()=>Component);const rendered=RN.AppRegistry.getApplication('SubmittedHeading');
  await page.setViewportSize({width,height:600});await page.setContent('<!doctype html><style>'+renderToStaticMarkup(rendered.getStyleElement()).replace(/^<style[^>]*>|<\/style>$/g,'')+'</style><style>@font-face{font-family:Inter_600SemiBold;src:url(data:font/ttf;base64,'+font+')}html,body{margin:0;background:#c9f7e9}</style>'+renderToStaticMarkup(rendered.element));
  await page.evaluate(()=>document.fonts.load('18px Inter_600SemiBold'));
  const result=await page.getByRole('heading').evaluate((el,scale)=>{
   const style=getComputedStyle(el),fontSize=parseFloat(style.fontSize),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font=fontSize+'px Inter_600SemiBold';
   // RN Web does not implement native adjustsFontSizeToFit. Emulate that
   // behavior with the bundled font, and independently verify its 0.8 bound.
   const natural=ctx.measureText(el.textContent).width,fitted=scale<=1.15?Math.floor(Math.min(fontSize,fontSize*(el.clientWidth-1)/natural)*100)/100:fontSize;
   if(scale<=1.15)el.style.fontSize=fitted+'px';
   const range=document.createRange();range.selectNodeContents(el);const lines=[...range.getClientRects()];
   return{available:el.clientWidth,natural,fontSize,fitted,minimumFits:scale>1.15||fitted>=fontSize*.8,lines:lines.length,noOverflow:document.documentElement.scrollWidth<=innerWidth&&el.scrollWidth<=el.clientWidth+1,text:el.textContent};
  },scale);
  assert.equal(result.minimumFits,true,'Full title fits above its minimum size: '+JSON.stringify({width,scale,...result}));assert.equal(result.noOverflow,true);
  assert.equal(result.text,'Medical form already submitted');if(scale<=1.15)assert.equal(result.lines,1,JSON.stringify({width,scale,...result}));
  if(width===320||width===390)await page.screenshot({path:path.join(output,'heading-'+width+'-'+scale+'.png')});
  mobileChecks++;
 }
 console.log('PASS '+desktopChecks+' checkbox layouts (pointer, keyboard, light/dark, multi-selection); '+mobileChecks+' heading/font layouts. Synthetic only, external network blocked.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();});
