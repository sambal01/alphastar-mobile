const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript"),React=require("react"),Renderer=require("react-test-renderer");
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const compile=path=>ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
function fixture(read){
 const module={exports:{}},timers=[],listeners={};
 const labels={clinicalNoteLabels:{findings:"Findings / results",followUp:"Follow-up instructions"},clinicalVitalLabels:{bloodPressure:"Blood pressure (mmHg)"},loadClinicalHistory:read};
 vm.runInNewContext(compile("src/components/ClinicalHistory.tsx"),{module,exports:module.exports,Date,Intl,Map,Error,setInterval:fn=>{timers.push(fn);return timers.length;},clearInterval(){},require(name){if(name==="react")return React;if(name==="react/jsx-runtime")return require(name);if(name.endsWith('.png'))return 'medical-history-illustration';if(name==="react-native")return {Image:"Image",ActivityIndicator:"ActivityIndicator",Pressable:"Pressable",RefreshControl:"RefreshControl",ScrollView:"ScrollView",Text:"Text",View:"View",StyleSheet:{create:value=>value},BackHandler:{addEventListener:(name,fn)=>{listeners[name]=fn;return {remove(){}};}},AppState:{currentState:"active",addEventListener:(name,fn)=>{listeners[name]=fn;return {remove(){}};}}};if(name==="../lib/clinicalHistory")return labels;if(name==="../theme/typography")return {typography:{}};throw Error(name);}});
 return {Component:module.exports.default,timers,listeners};
}
const flatten=node=>typeof node==="string"?node:(node?.children||[]).map(flatten).join(" ");
const row=(id="result-one",date="2026-11-01T00:00:00Z")=>({id,serviceName:"Synthetic Consultation",visitAt:date,releasedAt:date,reviewerName:"Synthetic Reviewer",notes:{findings:"Synthetic released finding",followUp:"Synthetic follow-up"},vitals:{bloodPressure:"120/80"}});
const button=(tree,label)=>tree.root.findAllByType("Pressable").find(node=>node.props.accessibilityLabel===label||flatten(node)===label);
test("mobile history loads released records grouped by month and opens a read-only result",async()=>{
 let resolve;const pending=new Promise(done=>resolve=done),{Component}=fixture(()=>pending);let tree,backs=0;
 const props={session:{uid:"synthetic-patient",idToken:"fake"},bottomInset:80,onBack(){backs++;}};
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,props));});
 assert.match(flatten(tree.toJSON()),/Loading medical records/);assert.doesNotMatch(flatten(tree.toJSON()),/Synthetic released finding/);
 await Renderer.act(async()=>resolve([row(),row("old","2026-10-01T00:00:00Z")]));
 assert.match(flatten(tree.toJSON()),/November 2026/);assert.match(flatten(tree.toJSON()),/October 2026/);
 await Renderer.act(async()=>button(tree,"View Synthetic Consultation result from Nov 1, 2026").props.onPress());
 assert.match(flatten(tree.toJSON()),/Synthetic released finding/);assert.match(flatten(tree.toJSON()),/120\/80/);assert.match(flatten(tree.toJSON()),/Reviewed by:\s+Synthetic Reviewer/);
 assert.equal(tree.root.findAllByType("TextInput").length,0);
 await Renderer.act(async()=>button(tree,"Back").props.onPress());assert.equal(backs,0);assert.doesNotMatch(flatten(tree.toJSON()),/Synthetic released finding/);
 await Renderer.act(async()=>button(tree,"Back").props.onPress());assert.equal(backs,1);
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
 assert.match(flatten(tree.toJSON()),/No medical results yet/);assert.doesNotMatch(flatten(tree.toJSON()),/SMAPE|MAPE|View \/ edit/);
 await Renderer.act(async()=>tree.root.findAllByType("Text").find(node=>node.props.accessibilityLabel==="Open Medical Form").props.onPress());
 assert.equal(opens,1);await Renderer.act(async()=>tree.unmount());
});
test("switching accounts hides old history immediately and ignores late responses for the old account",async()=>{
 const requests={};const {Component}=fixture(session=>new Promise(resolve=>requests[session.uid]=resolve));let tree;
 const props=uid=>({session:{uid,idToken:"fake"},bottomInset:0,onBack(){}});
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,props("one")));});
 await Renderer.act(async()=>tree.update(React.createElement(Component,props("two"))));
 await Renderer.act(async()=>requests.one([{...row(),serviceName:"Private account one"}]));
 assert.doesNotMatch(flatten(tree.toJSON()),/Private account one/);assert.match(flatten(tree.toJSON()),/Loading/);
 await Renderer.act(async()=>requests.two([{...row(),serviceName:"Account two record"}]));assert.match(flatten(tree.toJSON()),/Account two record/);
 await Renderer.act(async()=>tree.unmount());
});
test("mobile history refreshes on app resume and periodically without creating or modifying visits",async()=>{
 let calls=0;const {Component,timers,listeners}=fixture(async()=>{calls++;return calls===1?[]:[row()];});let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"patient",idToken:"fake"},bottomInset:0,onBack(){}}));});assert.match(flatten(tree.toJSON()),/No medical results yet/);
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
 assert.match(source,/<MenuRow[^\n]+onPress=\{onOpenMedicalHistory\}[^\n]+Medical Forms History/);
 assert.match(navigation,/"clinicalHistory"/);
});
