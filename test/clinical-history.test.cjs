const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript"),React=require("react"),Renderer=require("react-test-renderer");
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const compile=path=>ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
function fixture(read, attachmentRead=async()=>{throw Error("Synthetic missing file");}, download=async()=>null){
 const module={exports:{}},timers=[],listeners={};
 const labels={clinicalNoteLabels:{findings:"Findings / results",followUp:"Follow-up instructions"},clinicalVitalLabels:{bloodPressure:"Blood pressure (mmHg)"},clinicalRecordKind:record=>Object.values(record.notes||{}).some(Boolean)?"Clinical Notes & Vital Signs":"Vital Signs Record",loadClinicalHistory:read,loadClinicalAttachment:attachmentRead};
 vm.runInNewContext(compile("src/components/ClinicalHistory.tsx"),{module,exports:module.exports,Date,Intl,Map,Error,setInterval:fn=>{timers.push(fn);return timers.length;},clearInterval(){},require(name){if(name==="react")return React;if(name==="react/jsx-runtime")return require(name);if(name==="./LoadingLine")return {__esModule:true,default:"LoadingLine"};if(name==="./AppIcon")return {default:"AppIcon",__esModule:true};if(name.endsWith('.png'))return 'medical-history-illustration';if(name==="react-native")return {Image:"Image",ActivityIndicator:"ActivityIndicator",Pressable:"Pressable",RefreshControl:"RefreshControl",ScrollView:"ScrollView",Text:"Text",View:"View",StyleSheet:{create:value=>value},BackHandler:{addEventListener:(name,fn)=>{listeners[name]=fn;return {remove(){}};}},AppState:{currentState:"active",addEventListener:(name,fn)=>{listeners[name]=fn;return {remove(){}};}}};if(name==="../lib/medicalPdfDownload")return {downloadClinicalPdf:download};if(name==="../lib/clinicalHistory")return labels;if(name==="../theme/layout")return {colors:{text:"#214c44",muted:"#637b74",accent:"#0f8f82"}};if(name==="../theme/typography")return {typography:{}};throw Error(name);}});
 return {Component:module.exports.default,timers,listeners};
}
const flatten=node=>typeof node==="string"?node:(node?.children||[]).map(flatten).join(" ");
const row=(id="result-one",date="2026-11-01T00:00:00Z")=>({id,serviceName:"Synthetic Consultation",visitAt:date,releasedAt:date,reviewerName:"Synthetic Reviewer",notes:{findings:"Synthetic released finding",followUp:"Synthetic follow-up"},vitals:{bloodPressure:"120/80"}});
const button=(tree,label)=>tree.root.findAllByType("Pressable").find(node=>node.props.accessibilityLabel===label||flatten(node)===label);
test("mobile history loads released records grouped by month and opens a read-only result",async()=>{
 let resolve;const pending=new Promise(done=>resolve=done),{Component,listeners}=fixture(()=>pending);let tree,backs=0;
 const props={session:{uid:"synthetic-patient",idToken:"fake"},bottomInset:80,onBack(){backs++;}};
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,props));});
 assert.doesNotMatch(flatten(tree.toJSON()),/Your medical records|No medical records yet|Synthetic released finding/);
 await Renderer.act(async()=>resolve([row(),row("old","2026-10-01T00:00:00Z")]));
 assert.match(flatten(tree.toJSON()),/November 2026/);assert.match(flatten(tree.toJSON()),/October 2026/);
 await Renderer.act(async()=>button(tree,"View Synthetic Consultation record from Nov 1, 2026").props.onPress());
 assert.match(flatten(tree.toJSON()),/Synthetic released finding/);assert.match(flatten(tree.toJSON()),/120\/80/);assert.match(flatten(tree.toJSON()),/Reviewed by:\s+Synthetic Reviewer/);
 assert.equal(tree.root.findAllByType("TextInput").length,0);
 await Renderer.act(async()=>button(tree,"Back to Medical Records").props.onPress());assert.equal(backs,0);assert.doesNotMatch(flatten(tree.toJSON()),/Synthetic released finding/);
 await Renderer.act(async()=>listeners.hardwareBackPress());assert.equal(backs,1);
 await Renderer.act(async()=>tree.unmount());
});
test("multi-service result cards include time, read-only service-linked images and named PDF downloads",async()=>{
 const calls=[],image={id:"image",serviceId:"xray",name:"X-ray result.png",mime:"image/png",size:30,base64:"c3ludGhldGlj"},pdf={id:"pdf",serviceId:"check",name:"Consultation.pdf",mime:"application/pdf",size:30,base64:"JVBERi0xLjc="};
 const record={...row(),serviceName:"Consultation + Digital X-Ray",services:[{id:"check",name:"Consultation"},{id:"xray",name:"Digital X-Ray"}],attachments:[image,pdf]};
 const {Component}=fixture(async()=>[record],async(session,id,fileId)=>{calls.push([session.uid,id,fileId]);return fileId==="image"?image:pdf;},async(base64,name)=>{calls.push(["download",base64,name]);return "Saved to Downloads/AlphaStar.";});
 let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"patient",idToken:"token"},bottomInset:0,onBack(){}}));});
 assert.match(flatten(tree.toJSON()),/8:00 AM/);
 await Renderer.act(async()=>button(tree,"View Consultation + Digital X-Ray record from Nov 1, 2026").props.onPress());
 assert.match(flatten(tree.toJSON()),/Result Files/);assert.match(flatten(tree.toJSON()),/Consultation/);assert.match(flatten(tree.toJSON()),/Digital X-Ray/);
 await Renderer.act(async()=>button(tree,"View image X-ray result.png").props.onPress());
 assert.equal(tree.root.findByProps({accessibilityLabel:"X-ray result.png"}).props.source.uri,"data:image/png;base64,c3ludGhldGlj");
 await Renderer.act(async()=>button(tree,"Close Image").props.onPress());
 await Renderer.act(async()=>button(tree,"Download PDF Consultation.pdf").props.onPress());
 assert.deepEqual(calls[0],["patient","result-one","image"]);assert.deepEqual(calls.at(-1),["download","JVBERi0xLjc=","Consultation.pdf"]);
 assert.match(flatten(tree.toJSON()),/Saved to Downloads/);assert.equal(tree.root.findAllByType("TextInput").length,0);
 await Renderer.act(async()=>tree.unmount());
});

test("a completed laboratory result and its notification lead to a patient-owned read-only mobile record",async()=>{
 const c=require('../backend/src/clinical-records').__test,now=Date.parse('2026-11-18T01:00:00Z');
 const root={users:{patient:{role:'patient'},staff:{role:'staff'},doctor:{role:'doctor',name:'Synthetic doctor'}},patientAdmissions:{patient:{firstApprovedAt:'2026-11-01T00:00:00Z'}},services:{lab:{status:'active',service_name:'Complete Laboratory'}}};
 c.createVisit(root,{id:'complete-lab',userId:'patient',serviceIds:['lab']},{uid:'staff'},now);
 c.updateVisit(root,'complete-lab',{expectedRevision:1,status:'awaiting_review',notes:{},vitals:{bloodPressure:'120/80'}},{uid:'staff'},now);
 assert.equal(c.releasedHistory(root.clinicalVisits,'patient').length,0);
 c.updateVisit(root,'complete-lab',{expectedRevision:2},{uid:'doctor'},now,true);
 assert.equal(Object.values(root.notifications)[0].referenceType,'clinicalVisits');
 const {Component}=fixture(async()=>c.releasedHistory(root.clinicalVisits,'patient'));let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'patient',idToken:'synthetic'},bottomInset:0,onBack(){},onOpenForm(){}}));});
 await Renderer.act(async()=>tree.root.findByProps({testID:'medical-record-card'}).props.onPress());
 assert.match(flatten(tree.toJSON()),/Complete Laboratory/);assert.match(flatten(tree.toJSON()),/120\/80/);assert.match(flatten(tree.toJSON()),/cannot edit/);
 assert.equal(tree.root.findAllByType('TextInput').length,0);assert.equal(c.releasedHistory(root.clinicalVisits,'other').length,0);
 await Renderer.act(async()=>tree.unmount());
});

test("an opening attachment shows busy feedback, prevents duplicate taps, and stays private after an account switch",async()=>{
 let resolve,calls=0;const record={...row(),attachments:[{id:"image",serviceId:"check",name:"Private.png",mime:"image/png",size:20}]};
 const {Component}=fixture(async()=>[record],()=>{calls++;return new Promise(done=>resolve=done);});let tree;
 const props=uid=>({session:{uid,idToken:"token"},bottomInset:0,onBack(){}});
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,props("one")));});
 await Renderer.act(async()=>button(tree,"View Synthetic Consultation record from Nov 1, 2026").props.onPress());
 const open=button(tree,"View image Private.png").props.onPress;
 await Renderer.act(async()=>{open();open();});
 assert.equal(calls,1);assert.equal(button(tree,"View image Private.png").props.accessibilityState.busy,true);
 assert.equal(button(tree,"View image Private.png").findAllByType("ActivityIndicator").length,1);
 await Renderer.act(async()=>tree.update(React.createElement(Component,props("two"))));
 await Renderer.act(async()=>resolve({id:"image",serviceId:"check",name:"Private.png",mime:"image/png",size:20,base64:"cHJpdmF0ZQ=="}));
 assert.equal(tree.root.findAllByProps({accessibilityLabel:"Private.png"}).length,0);
 assert.equal(tree.root.findAllByType("ActivityIndicator").length,0);
 await Renderer.act(async()=>tree.unmount());
});

test("failed history requests can retry without clearing any saved medical record",async()=>{
 let calls=0;const {Component}=fixture(async()=>{if(!calls++)throw Error("Synthetic connection failure");return [row()];});let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"patient",idToken:"fake"},bottomInset:0,onBack(){}}));});
 assert.match(flatten(tree.toJSON()),/Synthetic connection failure/);assert.doesNotMatch(flatten(tree.toJSON()),/Clear|Delete/);
 await Renderer.act(async()=>button(tree,"Retry").props.onPress());assert.match(flatten(tree.toJSON()),/Synthetic Consultation/);assert.equal(calls,2);
 await Renderer.act(async()=>tree.unmount());
});

test("the empty results page opens Medical Form without showing SMAPE or MAPE application cards",async()=>{
 const {Component}=fixture(async()=>[]);let tree,opens=0;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"patient",idToken:"fake"},bottomInset:0,onBack(){},onOpenForm(){opens++;}}));});
 assert.match(flatten(tree.toJSON()),/No medical records yet/);assert.doesNotMatch(flatten(tree.toJSON()),/SMAPE|MAPE|View \/ edit/);
 await Renderer.act(async()=>tree.root.findAllByType("Text").find(node=>node.props.accessibilityLabel==="Open Medical Form").props.onPress());
 assert.equal(opens,1);await Renderer.act(async()=>tree.unmount());
});
test("switching accounts hides old history immediately and ignores late responses for the old account",async()=>{
 const requests={};const {Component}=fixture(session=>new Promise(resolve=>requests[session.uid]=resolve));let tree;
 const props=uid=>({session:{uid,idToken:"fake"},bottomInset:0,onBack(){}});
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,props("one")));});
 await Renderer.act(async()=>tree.update(React.createElement(Component,props("two"))));
 await Renderer.act(async()=>requests.one([{...row(),serviceName:"Private account one"}]));
 assert.doesNotMatch(flatten(tree.toJSON()),/Private account one|Your medical records|No medical records yet/);
 await Renderer.act(async()=>requests.two([{...row(),serviceName:"Account two record"}]));assert.match(flatten(tree.toJSON()),/Account two record/);
 await Renderer.act(async()=>tree.unmount());
});
test("mobile history refreshes on app resume and periodically without creating or modifying visits",async()=>{
 let calls=0;const {Component,timers,listeners}=fixture(async()=>{calls++;return calls===1?[]:[row()];});let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"patient",idToken:"fake"},bottomInset:0,onBack(){}}));});assert.match(flatten(tree.toJSON()),/No medical records yet/);
 await Renderer.act(async()=>listeners.change("active"));assert.match(flatten(tree.toJSON()),/Synthetic Consultation/);
 await Renderer.act(async()=>timers[0]());assert.equal(calls,3);
 await Renderer.act(async()=>tree.unmount());
});
test("history API uses authenticated own-record endpoint and refreshes expired sessions only for the same patient",async()=>{
 const module={exports:{}},calls=[];let attempts=0;
 vm.runInNewContext(compile("src/lib/clinicalHistory.ts"),{module,exports:module.exports,Error,Array,require(name){if(name==="./api")return {refreshFirebaseSession:async session=>({...session,idToken:"renewed"})};if(name==="./booking")return {bookingRequest:async(session,path,body)=>{calls.push({session,path,body});if(!attempts++)throw Object.assign(Error("Expired"),{status:401});return {records:[row()]};}};throw Error(name);}});
 assert.equal((await module.exports.loadClinicalHistory({uid:"patient",idToken:"expired"})).length,1);assert.equal(calls[1].session.idToken,"renewed");assert.equal(calls[1].path,"/patient/clinical-records");assert.equal(calls[1].body,undefined);
});
test("patient result notifications open clinical history, not the SMAPE/MAPE editor",()=>{
 const source=fs.readFileSync("src/App.tsx","utf8"),navigation=fs.readFileSync("src/lib/patientNavigation.ts","utf8");
 assert.match(source,/notification\.referenceType === "clinicalVisits"[\s\S]{0,110}openScreen\("clinicalHistory"\)/);
 assert.match(source,/<MenuRow[^\n]+onPress=\{onOpenMedicalHistory\}[^\n]+Medical Form History/);
 assert.match(navigation,/"clinicalHistory"/);
});
test("vitals-only records have a fitted View action and read-only measurements without a clinical-note editor",async()=>{
 const {Component}=fixture(async()=>[{...row(),serviceName:"ECG",documentationMode:"vitals_only",notes:{}}]);let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"patient",idToken:"fake"},bottomInset:80,onBack(){}}));});
 assert.match(flatten(tree.toJSON()),/Medical Records/);assert.match(flatten(tree.toJSON()),/Vital Signs Record/);
 await Renderer.act(async()=>button(tree,"View ECG record from Nov 1, 2026").props.onPress());
 assert.match(flatten(tree.toJSON()),/120\/80/);assert.match(flatten(tree.toJSON()),/not a diagnostic test report/);
 assert.match(flatten(tree.toJSON()),/Read-only/);assert.equal(tree.root.findAllByProps({testID:"medical-record-notes"}).length,0);
 assert.equal(tree.root.findAllByType("TextInput").length,0);assert.equal(tree.root.findAllByType("Pressable").length,1);
 assert.doesNotMatch(tree.root.findAllByType("Pressable").map(flatten).join(" "),/Edit|Save|Delete|Send/);
 await Renderer.act(async()=>tree.unmount());
});
test("clinical notes remain visible alongside vitals and incoming records appear on refresh",async()=>{
 let calls=0;const {Component,timers}=fixture(async()=>++calls===1?[row()]:[{...row("new"),serviceName:"New clinic visit"},row()]);let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"patient",idToken:"fake"},bottomInset:0,onBack(){}}));});
 await Renderer.act(async()=>button(tree,"View Synthetic Consultation record from Nov 1, 2026").props.onPress());
 assert.equal(tree.root.findAllByProps({testID:"medical-record-notes"}).length,1);assert.match(flatten(tree.toJSON()),/Clinical Notes/);assert.match(flatten(tree.toJSON()),/120\/80/);
 await Renderer.act(async()=>timers[0]());assert.match(flatten(tree.toJSON()),/Synthetic released finding/);
 await Renderer.act(async()=>button(tree,"Back to Medical Records").props.onPress());assert.match(flatten(tree.toJSON()),/New clinic visit/);
 await Renderer.act(async()=>tree.unmount());
});
test("legacy notes and undated records remain readable without crashing or fabricating measurements",async()=>{
 const {Component}=fixture(async()=>[{...row(),visitAt:"invalid",vitals:{},documentationMode:"vitals_only"}]);let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"patient",idToken:"fake"},bottomInset:0,onBack(){}}));});
 assert.match(flatten(tree.toJSON()),/Undated records/);
 await Renderer.act(async()=>button(tree,"View Synthetic Consultation record from Not recorded").props.onPress());
 assert.match(flatten(tree.toJSON()),/Synthetic released finding/);assert.match(flatten(tree.toJSON()),/No vital signs were included/);assert.doesNotMatch(flatten(tree.toJSON()),/120\/80/);
 await Renderer.act(async()=>tree.unmount());
});
test("record-kind labels follow saved content, including notes on older vitals-only records",()=>{
 const module={exports:{}};vm.runInNewContext(compile("src/lib/clinicalHistory.ts"),{module,exports:module.exports,require:()=>({})});
 const kind=module.exports.clinicalRecordKind;
 assert.equal(kind(row()),"Clinical Notes & Vital Signs");assert.equal(kind({...row(),vitals:{}}),"Clinical Notes");
 assert.equal(kind({...row(),notes:{}}),"Vital Signs Record");assert.equal(kind({...row(),documentationMode:"vitals_only"}),"Clinical Notes & Vital Signs");
});

test("folder illustration appears only after a confirmed empty response, never while checking existing records",async()=>{
 const reads=[],{Component}=fixture(()=>new Promise((resolve,reject)=>reads.push({resolve,reject})));let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"patient",idToken:"fake"},bottomInset:80,onBack(){}}));});
 const images=()=>tree.root.findAllByProps({testID:"medical-records-empty-image"});
 assert.equal(images().length,0);assert.equal(tree.root.findAllByProps({testID:"medical-records-loading"}).length,1);
 assert.doesNotMatch(flatten(tree.toJSON()),/No medical records yet|Your visit records and result files will appear/);
 await Renderer.act(async()=>reads[0].resolve([row()]));
 assert.equal(images().length,0);assert.doesNotMatch(flatten(tree.toJSON()),/Records sent by the clinic|Tap View to see/);
 await Renderer.act(async()=>tree.root.findByType("ScrollView").props.refreshControl.props.onRefresh());
 assert.equal(images().length,0);assert.equal(tree.root.findAllByProps({testID:"medical-record-card"}).length,1);
 await Renderer.act(async()=>reads[1].reject(Error("Synthetic offline refresh")));
 assert.equal(images().length,0);assert.match(flatten(tree.toJSON()),/Synthetic Consultation/);
 await Renderer.act(async()=>button(tree,"Retry").props.onPress());
 await Renderer.act(async()=>reads[2].resolve([]));
 assert.equal(images().length,1);assert.match(flatten(tree.toJSON()),/No medical records yet/);
 await Renderer.act(async()=>tree.unmount());
});

test("a failed first request does not claim that the patient has no records",async()=>{
 const {Component}=fixture(async()=>{throw Error("Synthetic unavailable");});let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"patient",idToken:"fake"},bottomInset:80,onBack(){}}));});
 assert.equal(tree.root.findAllByProps({testID:"medical-records-empty-image"}).length,0);
 assert.doesNotMatch(flatten(tree.toJSON()),/No medical records yet|Your visit records and result files will appear/);
 assert.match(flatten(tree.toJSON()),/Synthetic unavailable/);
 await Renderer.act(async()=>tree.unmount());
});

test("record details use one left-hand header chevron and restore workspace tabs on header or Android Back",async()=>{
 const {Component,listeners}=fixture(async()=>[row()]);let tree;
 function Shell(){
  const [detailUid,setDetailUid]=React.useState(null);
  return React.createElement("View",null,React.createElement(Component,{session:{uid:"patient",idToken:"fake"},bottomInset:detailUid==="patient"?12:80,onBack(){},onDetailPatientChange:setDetailUid}),detailUid!=="patient"&&React.createElement("View",{testID:"workspace-tabs"},"Home Records Form Profile"));
 }
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Shell));});
 assert.equal(tree.root.findAllByProps({testID:"workspace-tabs"}).length,1);
 for(const action of ["header","android"]){
  await Renderer.act(async()=>button(tree,"View Synthetic Consultation record from Nov 1, 2026").props.onPress());
  assert.equal(tree.root.findAllByProps({testID:"workspace-tabs"}).length,0);
  const header=tree.root.findByProps({testID:"medical-records-header"}),back=button(tree,"Back to Medical Records");
  assert.equal(header.props.style.flexDirection,"row");assert.equal(header.findByProps({testID:"medical-record-header-back"}),back);
  assert.equal(header.children[0],back);assert.equal(header.children.at(-1).type,"Text");
  assert.equal(back.findByType("AppIcon").props.name,"chevron-left");
  assert.ok(back.props.style({pressed:false})[0].minHeight>=44);assert.equal(back.props.style({pressed:false})[0].width,44);
  assert.equal(flatten(back),"");assert.doesNotMatch(flatten(tree.toJSON()),/\bBack\b/);
  assert.equal(tree.root.findByType("ScrollView").props.contentContainerStyle.at(-1).paddingBottom,36);
  await Renderer.act(async()=>action==="header"?back.props.onPress():listeners.hardwareBackPress());
  assert.equal(tree.root.findAllByProps({testID:"workspace-tabs"}).length,1);
  assert.equal(tree.root.findAllByProps({testID:"medical-record-header-back"}).length,0);
  assert.equal(tree.root.findByType("ScrollView").props.contentContainerStyle.at(-1).paddingBottom,104);
 }
 await Renderer.act(async()=>tree.unmount());
});

test("detail visibility resets on account switch, removed records and unmount",async()=>{
 let rows=[row()];const {Component,timers}=fixture(async()=>rows),visibility=[];let tree;
 const props=uid=>({session:{uid,idToken:"fake"},bottomInset:0,onBack(){},onDetailPatientChange:value=>visibility.push(value)});
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,props("one")));});
 await Renderer.act(async()=>button(tree,"View Synthetic Consultation record from Nov 1, 2026").props.onPress());
 assert.equal(visibility.at(-1),"one");
 await Renderer.act(async()=>tree.update(React.createElement(Component,props("two"))));assert.equal(visibility.at(-1),null);
 await Renderer.act(async()=>button(tree,"View Synthetic Consultation record from Nov 1, 2026").props.onPress());assert.equal(visibility.at(-1),"two");
 rows=[];await Renderer.act(async()=>timers.at(-1)());assert.equal(visibility.at(-1),null);
 await Renderer.act(async()=>tree.unmount());assert.equal(visibility.at(-1),null);
});

test("App hides its real bottom workspace only for this patient's open clinical detail and uses the safe-area inset",()=>{
 const source=fs.readFileSync("src/App.tsx","utf8"),ast=ts.createSourceFile("App.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let expression;
 function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==="clinicalRecordDetailOpen")expression=node.initializer.getText(ast);ts.forEachChild(node,visit);}visit(ast);
 for(const [screen,clinicalRecordDetailUid,session,expected]of [["clinicalHistory","one",{uid:"one"},true],["clinicalHistory","one",{uid:"two"},false],["clinicalHistory",null,{uid:"one"},false],["dashboard","one",{uid:"one"},false]]){
  assert.equal(vm.runInNewContext(expression,{screen,clinicalRecordDetailUid,session}),expected);
 }
 assert.match(source,/!keyboardVisible && !clinicalRecordDetailOpen &&/);
 assert.match(source,/bottomInset=\{clinicalRecordDetailOpen \? insets\.bottom : bottomNavHeight\} onDetailPatientChange=\{setClinicalRecordDetailUid\}/);
});
