'use strict';
// Offline, synthetic-only visual QA of the actual review heading/card JSX.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const React=require('react'),RN=require('react-native-web'),{renderToStaticMarkup}=require('react-dom/server');
const {chromium}=require('../../alphastar-web/.tmp/chat-browser-tools/node_modules/playwright-core');
const source=fs.readFileSync('src/App.tsx','utf8'),ast=ts.createSourceFile('App.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function find(predicate,node=ast){if(predicate(node))return node;return ts.forEachChild(node,child=>find(predicate,child));}
const evaluate=(code,context={})=>vm.runInNewContext(ts.transpileModule(code,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{React,...context});
const typography={};evaluate(fs.readFileSync('src/theme/typography.ts','utf8'),{exports:typography});
const declaration=find(n=>ts.isVariableDeclaration(n)&&n.name.getText(ast)==='styles');
const keys=['recordSectionHeader','recordSectionCopy','recordSectionTitle','recordReviewSectionHeader','medicalHistoryPrompt','recordReviewPrompt','recordFormCard','recordReviewCard','schoolIdCard','schoolIdReviewCard','recordReviewHeading','schoolIdReviewTitle'];
const base=evaluate('({'+declaration.initializer.arguments[0].properties.filter(n=>keys.includes(n.name.getText(ast))).map(n=>n.getText(ast)).join(',')+'})',{typography:typography.typography});
const heading=find(n=>ts.isJsxElement(n)&&n.openingElement.attributes.getText(ast).includes('styles.recordReviewSectionHeader'));
const card=find(n=>ts.isJsxElement(n)&&n.openingElement.attributes.getText(ast).includes('testID="review-school-id"'));
const output=path.resolve('.expo/review-school-id-layout');fs.mkdirSync(output,{recursive:true});
let browser;
(async()=>{browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();await page.route('**/*',r=>/^(file|data):/.test(r.request().url())?r.continue():r.abort());let checks=0;
for(const width of [320,390,480,768])for(const scale of [1,1.5])for(const portrait of [false,true]){
 const [iw,ih]=portrait?[540,856]:[856,540],uri='data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+iw+'" height="'+ih+'"><rect width="100%" height="100%" fill="#e2f5f0"/><rect x="8" y="8" width="'+(iw-16)+'" height="'+(ih-16)+'" rx="12" fill="none" stroke="#087d70" stroke-width="6"/><text x="30" y="70" fill="#174f47" font-size="30">SYNTHETIC SCHOOL ID</text><text x="30" y="120" fill="#174f47" font-size="22">Layout test only</text></svg>').toString('base64');
 const styles=Object.fromEntries(Object.entries(base).map(([k,v])=>[k,{...v,...(v.fontSize?{fontSize:v.fontSize*scale}:{}),...(v.lineHeight?{lineHeight:v.lineHeight*scale}:{})}]));
 let index=0;const mod={exports:{}},available=width-106;
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/SchoolIdPreview.tsx','utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require(name){if(name==='react-native')return RN;if(name==='react')return {...React,useRef:()=>({current:uri}),useState:()=>[index++%2===0?available:{uri,ratio:iw/ih},()=>{}]};return require(name);}});
 const context={View:RN.View,Text:RN.Text,styles,step:4,SchoolIdPreview:mod.exports.default,schoolProof:uri};
 const Component=()=>React.createElement(RN.View,{style:{backgroundColor:'#c9f7e9',padding:16,minHeight:844}},evaluate('('+heading.getText(ast)+')',context),React.createElement(RN.View,{style:[styles.recordFormCard,styles.recordReviewCard],testID:'review-card'},evaluate('('+card.getText(ast)+')',context)));
 RN.AppRegistry.registerComponent('ReviewSchoolId',()=>Component);const app=RN.AppRegistry.getApplication('ReviewSchoolId');const file=path.join(output,`${width}-${scale}-${portrait?'portrait':'landscape'}.html`);fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+renderToStaticMarkup(app.getStyleElement())+'<style>html,body{margin:0}</style>'+renderToStaticMarkup(app.element));await page.setViewportSize({width,height:844});await page.goto('file:///'+file.replace(/\\/g,'/'));await page.evaluate(()=>document.fonts.ready);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No page overflow');
 const prompt=await page.getByText('Review your medical record before submitting.',{exact:true}).boundingBox(),white=await page.getByTestId('review-card').boundingBox(),frame=await page.getByTestId('school-id-preview-frame').boundingBox();
 assert.ok(Math.abs(white.y-prompt.y-prompt.height-8)<1,'Exactly one compact gap above white card');
 const image=page.getByLabel('School ID for clinic review');const imageBox=await image.boundingBox();
 assert.ok(imageBox.x>=frame.x-.1&&imageBox.x+imageBox.width<=frame.x+frame.width+.1&&imageBox.height<=320.1,'Image fits card');
 assert.ok(Math.abs(imageBox.width/imageBox.height-iw/ih)<.01,'Image aspect ratio preserved');
 await page.screenshot({path:file.replace('.html','.png'),fullPage:true});checks++;
}console.log('PASS '+checks+' actual review-card layouts: compact 8-unit gap; landscape/portrait IDs fit without cropping at four widths and two text sizes.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();});
