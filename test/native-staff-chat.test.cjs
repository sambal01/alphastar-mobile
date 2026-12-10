const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),React=require('react'),Renderer=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
function component(api){
  const module={exports:{}},timers=[],delays=[];
  const listeners={},typing=[],keyboard={dismissals:0};api={sendStaffTyping:async(...args)=>{typing.push(args);},...api};
  vm.runInNewContext(compile('src/components/StaffChat.tsx'),{exports:module.exports,module,Date,Map,Error,setTimeout:(fn,ms)=>{if(ms===1000){delays.push(fn);return -delays.length;}return setTimeout(fn,ms);},clearTimeout:id=>{if(typeof id==='number'&&id<0)delays[-id-1]=null;else clearTimeout(id);},setInterval:fn=>{timers.push(fn);return timers.length;},clearInterval(){},require(name){if(name==='react')return React;if(name==='react/jsx-runtime')return require(name);if(name==='react-native')return {ActivityIndicator:'ActivityIndicator',Image:'Image',Keyboard:{dismiss(){keyboard.dismissals++;}},Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',TextInput:'TextInput',View:'View',StyleSheet:{create:row=>row},AppState:{currentState:'active',addEventListener:(event,fn)=>{listeners[event]=fn;return {remove(){}};}}};if(name==='./LoadingLine')return {__esModule:true,default:'LoadingLine'};if(name==='./ChatTypingIndicator')return ({label,logoSource,avatarInitials})=>React.createElement('View',{accessibilityLabel:label},avatarInitials?React.createElement('Text',null,avatarInitials):React.createElement('Image',{source:logoSource}),React.createElement('Text',null,label));if(name==='../lib/staffChat')return api;if(name==='../lib/clinicHours')return {isClinicOpen:()=>api.supportOpen!==false,STAFF_SUPPORT_HOURS:'Staff Support is available daily from 7:00 AM to 5:00 PM (Philippine time).'};if(name==='../../assets/alphastarlogo.png')return 1;if(name==='../lib/chatPresentation'){const helper={exports:{}};vm.runInNewContext(compile('src/lib/chatPresentation.ts'),{exports:helper.exports,module:helper});return helper.exports;}throw Error(name);}});
  return {Component:module.exports.default,timers,listeners,typing,keyboard,reveal:()=>Renderer.act(async()=>{for(const fn of delays.splice(0))fn?.();})};
}
const merge=(a,b)=>[...new Map([...a,...b].map(row=>[row.id,row])).values()];
const text=node=>typeof node==='string'?node:(node?.children||[]).map(text).join('');

const chat = (id = "a".repeat(64), status = "connected", messages = [], cycle = 1) => ({id,provider:"alphastar",status,cycle,visitorName:"Synthetic Patient",updatedAt:"2026-11-02T05:0"+cycle+":00Z",messages,before:""});
const press = (tree,label) => tree.root.findAllByType("Pressable").find(node=>node.props.accessibilityLabel===label||text(node)===label);

test('ending appends system feedback inside the existing transcript, with no separate modal or page',async()=>{
 const row=chat(undefined,'connected',[{id:'patient',sender:'visitor',text:'Synthetic original question',time:'2026-11-14T02:00:00Z'},{id:'staff',sender:'staff',name:'Sample Staff',text:'Synthetic original reply',time:'2026-11-14T02:01:00Z'}]);
 const {Component,reveal}=component({mergeStaffMessages:merge,openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row})});
 let tree;await Renderer.act(()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'token'},height:500,onBack(){}}));});await reveal();
 const history=tree.root.findByProps({testID:'staff-chat-history'});
 await Renderer.act(()=>press(tree,'End conversation').props.onPress());await reveal();
 assert.equal(tree.root.findByProps({testID:'staff-chat-history'}),history);
 assert.match(text(history),/Synthetic original question/);assert.match(text(history),/Synthetic original reply/);
 assert.match(text(history),/Did this help/);assert.match(text(history),/Alphastar Support \(System Message\)/);
 assert.equal(history.findAllByType('TextInput').length,1);assert.equal(tree.root.findAllByType('Modal').length,0);
 await Renderer.act(()=>tree.unmount());
});

test('saved system notices hide the time-zone caption without rewriting staff, patient, or stored messages', async () => {
  for (const caption of ['Philippine time', 'oras sa Pilipinas']) {
    const original = `Staff Support is available daily from 7:00 AM to 5:00 PM (${caption}).`;
    const row = chat(undefined, 'connected', ['system', 'staff', 'visitor'].map((sender, index) => ({ id: 'legacy-' + index, sender, name: 'Synthetic', text: original, time: '2026-11-10T01:00:00Z' })));
    const { Component, reveal } = component({ mergeStaffMessages: merge, openStaffConversation: async () => ({ conversation: row }), readStaffConversation: async () => ({ conversation: row }) });
    let tree;
    await Renderer.act(async () => { tree = Renderer.create(React.createElement(Component, { session: { uid: 'synthetic', idToken: 'fake' }, height: 500, onBack() {} })); });
    await reveal();
    const messages = tree.root.findAllByType('Text').filter(node => node.props.selectable).map(text);
    assert.deepEqual(messages, ['Staff Support is available daily from 7:00 AM to 5:00 PM.', original, original]);
    assert.equal(row.messages[0].text, original);
    await Renderer.act(async () => tree.unmount());
  }
});

test('after hours preserves readable messages, disables connections and sending, and still allows ending', async()=>{
  for(const status of ['welcome','connected','ended']) {
    const row=chat(undefined,status,[{id:'saved',sender:'staff',name:'Saved Staff',text:'Saved conversation',time:'2026-11-10T01:00:00Z'}]);
    let ends=0,requests=0;
    const {Component,reveal}=component({supportOpen:false,mergeStaffMessages:merge,staffMessageId:()=> 'a'.repeat(32),openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row}),requestStaffConnection:async()=>{requests++;},endStaffConversation:async()=>{ends++;row.status='ended';return {conversation:row};}});
    let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'fake'},height:500,onBack(){},onEnded(){}}));});await reveal();
    assert.match(text(tree.toJSON()),/Saved conversation/);assert.match(text(tree.toJSON()),/7:00 AM to 5:00 PM/);assert.doesNotMatch(text(tree.toJSON()),/Philippine time|oras sa Pilipinas/i);assert.equal(press(tree,'Send'),undefined);
    if(status==='welcome')assert.equal(press(tree,'Yes, connect me to support').props.disabled,true);
    if(status==='ended')assert.equal(press(tree,'Continue conversation').props.disabled,true);
    if(status==='connected'){await Renderer.act(async()=>press(tree,'End conversation').props.onPress());await reveal();await Renderer.act(async()=>press(tree,'End conversation').props.onPress());await reveal();assert.equal(ends,1);}
    assert.equal(requests,0);await Renderer.act(async()=>tree.unmount());
  }
});
test("saved mobile chat retries one message id, keeps authors, and never ends on close or unmount", async()=>{
 let attempts=0,ends=0;const sent=[],session={uid:"synthetic-a",idToken:"synthetic-token"},row=chat();
 const {Component,timers,reveal}=component({mergeStaffMessages:merge,staffMessageId:()=>"b".repeat(32),openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row}),endStaffConversation:async()=>{ends++;},sendStaffMessage:async(...args)=>{sent.push(args);if(!attempts++)throw Error("Synthetic disconnect");const message={id:"outgoing",sender:"visitor",name:"Synthetic Patient",text:args[2],time:"2026-11-02T04:59:00Z"};row.messages.push(message);return {message};}});
 let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session,height:500,onBack(){}}));});
 await reveal();
 assert.equal(press(tree,"Send").props.disabled,true);
 await Renderer.act(async()=>tree.root.findByType("TextInput").props.onChangeText("Synthetic question"));
 await Renderer.act(async()=>press(tree,"Send").props.onPress());
 assert.equal(tree.root.findByType("TextInput").props.value,"Synthetic question");
 await Renderer.act(async()=>press(tree,"Send").props.onPress());
 assert.equal(sent.length,2);assert.equal(sent[0][3],sent[1][3]);assert.equal(sent[0][4],1);
 assert.equal(tree.root.findByType("TextInput").props.value,"");
 row.messages.push({id:"incoming",sender:"staff",name:"Synthetic",staffRole:"staff",text:"Synthetic reply",time:"2026-11-02T05:00:00Z"},{id:"system",sender:"system",name:"System",text:"Synthetic system message",time:"2026-11-02T04:58:00Z"});
 await Renderer.act(async()=>timers[0]());
 assert.match(JSON.stringify(tree.toJSON()),/Synthetic · Staff/);assert.ok(tree.root.findAllByType("Text").some(node=>text(node)==="Alphastar Support (System Message)"));
 assert.ok(tree.root.findAllByType("Text").some(node=>text(node)==="S"));
 assert.equal(press(tree,"End conversation").parent.parent,press(tree,"Back to Staff Support").parent.parent);
 assert.doesNotMatch(JSON.stringify(tree.toJSON()),/tawk|WebView/i);
 await Renderer.act(async()=>press(tree,"Back to Staff Support").props.onPress());
 await Renderer.act(async()=>tree.unmount());assert.equal(ends,0);
});

test("mobile welcome requests support, feedback ends read-only and continuation starts a new cycle",async()=>{
 let row=chat(undefined,"welcome",[{id:"welcome",sender:"system",name:"System",text:"Welcome to AlphaStar Clinic Support.",time:"2026-11-02T05:00:00Z"}]),requestCount=0,ended,menus=0;
 const api={mergeStaffMessages:merge,staffMessageId:()=>"c".repeat(32),openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row}),
 requestStaffConnection:async(_session,id,cycle)=>{requestCount++;assert.equal(id,row.id);assert.equal(cycle,row.cycle);row={...row,status:"waiting",cycle:requestCount,updatedAt:"2026-11-02T05:0"+requestCount+":00Z"};return {conversation:row};},
 endStaffConversation:async(...args)=>{ended=args;row={...row,status:"ended",updatedAt:"2026-11-02T05:01:01Z"};return {conversation:row};}};
 const {Component,reveal,keyboard}=component(api),props={session:{uid:"synthetic",idToken:"synthetic-token"},height:500,onBack(){},onEnded(){menus++;}};
 let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,props));});
 assert.equal(tree.root.findAllByType("ScrollView").length,1,'The fresh transcript appears immediately when its response resolves');await reveal();
 assert.equal(tree.root.findAllByType("TextInput").length,0);
 await Renderer.act(async()=>press(tree,"Yes, connect me to support").props.onPress());
 assert.ok(tree.root.findAllByType("Text").some(node=>text(node)==="Alphastar Support is typing…"));
 assert.ok(tree.root.findAllByType("Text").some(node=>text(node)==="S"));await reveal();
 assert.equal(tree.root.findAllByType("TextInput").length,1);
 await Renderer.act(async()=>press(tree,"End conversation").props.onPress());await reveal();
 assert.equal(keyboard.dismissals,1);
 assert.equal(ended,undefined);assert.match(JSON.stringify(tree.toJSON()),/Did this help\?/);
 assert.equal(tree.root.findByProps({accessibilityLabel:"Feedback comment"}).props.maxLength,1000);
 assert.equal(tree.root.findByProps({accessibilityLabel:"Message for clinic staff"}).props.editable,false);
 assert.equal(press(tree,"End conversation").props.disabled,false);
 await Renderer.act(async()=>tree.root.findByProps({accessibilityLabel:"Feedback comment"}).props.onChangeText("  Synthetic helpful support  "));
 await Renderer.act(async()=>press(tree,"Like").props.onPress());
 assert.ok(ended,"A rating tap submits immediately without a second confirmation");
 assert.equal(ended[3],"up");assert.equal(ended[4],"Synthetic helpful support");assert.equal(menus,1);
 assert.equal(tree.root.findAllByType("TextInput").length,0);
 await Renderer.act(async()=>tree.unmount());
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,props));});
 await reveal();
 assert.ok(press(tree,"Continue conversation"));
 await Renderer.act(async()=>press(tree,"Continue conversation").props.onPress());await reveal();
 await reveal();
 assert.equal(requestCount,2);assert.equal(row.cycle,2);assert.ok(press(tree,"End conversation"));
 await Renderer.act(async()=>tree.unmount());
});

test('Back, close and device-back return to Staff Support without ending; feedback and Continue use system typing', async()=>{
 const row=chat(),requestBackRef={current:null};let ends=0,backs=0;
 const {Component,reveal}=component({mergeStaffMessages:merge,staffMessageId:()=> '7'.repeat(32),openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row}),endStaffConversation:async()=>{ends++;}});
 let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'token'},height:500,onBack(){backs++;},requestBackRef}));});await reveal();
 await Renderer.act(async()=>tree.root.findByType('TextInput').props.onChangeText('Keep this unsent draft'));
 for(const leave of [()=>press(tree,'Back to Staff Support').props.onPress(),()=>press(tree,'Close staff chat').props.onPress(),()=>requestBackRef.current()]){
  const previous=backs;await Renderer.act(async()=>leave());assert.equal(ends,0);assert.equal(backs,previous+1);
  assert.equal(tree.root.findByProps({accessibilityLabel:'Message for clinic staff'}).props.value,'Keep this unsent draft');
 }
 const toolbar=tree.root.findByProps({testID:'staff-chat-toolbar'});assert.equal(toolbar.props.style.borderBottomWidth,1);assert.equal(toolbar.findAllByType('Pressable').length,2);
 const composer=tree.root.findByProps({accessibilityLabel:'Message for clinic staff'}),end=press(tree,'End conversation').props.onPress;
 await Renderer.act(()=>end());
 assert.match(text(tree.toJSON()),/Alphastar Support is typing/);assert.doesNotMatch(text(tree.toJSON()),/Did this help/);
 assert.equal(tree.root.findByProps({accessibilityLabel:'Message for clinic staff'}),composer);assert.equal(composer.props.editable,false);
 await reveal();assert.ok(press(tree,'Like'));assert.ok(press(tree,'Dislike'));assert.equal(ends,0);
 const resume=press(tree,'Continue conversation').props.onPress;await Renderer.act(()=>resume());
 assert.match(text(tree.toJSON()),/Alphastar Support is typing/);assert.equal(composer.props.value,'Keep this unsent draft');
 await reveal();assert.equal(composer.props.editable,true);assert.equal(ends,0);
 await Renderer.act(async()=>tree.unmount());assert.equal(requestBackRef.current,null);
});

test('Dislike saves once, failed feedback stays retryable, and returning to the menu waits for a confirmed end',async()=>{
 const row=chat(),calls=[];let menus=0,fail=true,finish;
 const {Component,reveal}=component({mergeStaffMessages:merge,openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row}),endStaffConversation:async(...args)=>{calls.push(args);if(fail)throw Error('Synthetic outage');return new Promise(resolve=>{finish=()=>resolve({conversation:{...row,status:'ended'}});});}});
 let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'token'},height:500,onBack(){},onEnded(){menus++;}}));});await reveal();
 await Renderer.act(async()=>press(tree,'End conversation').props.onPress());await reveal();
 await Renderer.act(async()=>tree.root.findByProps({accessibilityLabel:'Feedback comment'}).props.onChangeText('Synthetic issue feedback'));
 await Renderer.act(async()=>press(tree,'Dislike').props.onPress());assert.equal(calls.length,1);
 assert.equal(menus,0);assert.ok(press(tree,'Dislike'));assert.match(JSON.stringify(tree.toJSON()),/Unable to save/);
 assert.equal(tree.root.findByProps({accessibilityLabel:'Feedback comment'}).props.value,'Synthetic issue feedback');
 fail=false;await Renderer.act(async()=>{const vote=press(tree,'Dislike');vote.props.onPress();vote.props.onPress();});
 assert.equal(calls.length,2);assert.equal(calls[1][3],'down');assert.equal(calls[1][4],'Synthetic issue feedback');assert.equal(press(tree,'Like').props.disabled,true);assert.equal(press(tree,'Dislike').props.disabled,true);assert.equal(tree.root.findByProps({accessibilityLabel:'Feedback comment'}).props.editable,false);assert.equal(menus,0);
 await Renderer.act(async()=>finish());assert.equal(menus,1);assert.equal(tree.root.findAllByType('TextInput').length,0);await Renderer.act(async()=>tree.unmount());
});

test('feedback comment is optional, Continue preserves it without sending, and one Like tap returns to the menu',async()=>{
 const row=chat(),calls=[];let menus=0;
 const {Component,reveal,timers}=component({mergeStaffMessages:merge,openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row}),endStaffConversation:async(...args)=>{calls.push(args);return {conversation:{...row,status:'ended'}};}});
 let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'token'},height:500,onBack(){},onEnded(){menus++;}}));});await reveal();
 await Renderer.act(async()=>press(tree,'End conversation').props.onPress());await reveal();
 assert.equal(tree.root.findByProps({accessibilityLabel:'Feedback comment'}).props.maxLength,1000);
 await Renderer.act(async()=>tree.root.findByProps({accessibilityLabel:'Feedback comment'}).props.onChangeText('Keep this feedback draft'));
 await Renderer.act(async()=>timers[0]());assert.equal(tree.root.findByProps({accessibilityLabel:'Feedback comment'}).props.value,'Keep this feedback draft');assert.equal(calls.length,0);
 await Renderer.act(async()=>press(tree,'Continue conversation').props.onPress());await reveal();assert.equal(calls.length,0);assert.equal(tree.root.findByType('TextInput').props.accessibilityLabel,'Message for clinic staff');
 await Renderer.act(async()=>press(tree,'End conversation').props.onPress());await reveal();assert.equal(tree.root.findByProps({accessibilityLabel:'Feedback comment'}).props.value,'Keep this feedback draft');
 await Renderer.act(async()=>tree.root.findByProps({accessibilityLabel:'Feedback comment'}).props.onChangeText(''));await Renderer.act(async()=>press(tree,'Like').props.onPress());
 assert.equal(calls.length,1);assert.equal(calls[0][4],'');assert.equal(menus,1);await Renderer.act(async()=>tree.unmount());
});

test("initial and retry loading never display a saved transcript behind the spinner",async()=>{
 let resolve;const result=new Promise(yes=>{resolve=yes;}),{Component,reveal}=component({mergeStaffMessages:merge,openStaffConversation:()=>result});
 let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:"synthetic",idToken:"token"},height:500,onBack(){}}));});
 assert.equal(tree.root.findAllByType("LoadingLine").length,1);assert.equal(tree.root.findAllByType("ScrollView").length,0);
 await Renderer.act(async()=>resolve({conversation:chat(undefined,"ended")}));
 assert.equal(tree.root.findAllByType("ScrollView").length,1,'A ready response is not held behind an artificial opening delay');await reveal();
 assert.equal(tree.root.findAllByType("LoadingLine").length,0);assert.ok(press(tree,"Continue conversation"));
 await Renderer.act(async()=>tree.unmount());
});
test('mobile entry opens native support rather than generating a Tawk WebView',()=>{
  const source=fs.readFileSync('src/App.tsx','utf8'),ast=ts.createSourceFile('App.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const entry=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='HumanSupport').getText(ast);
  assert.match(entry,/<StaffChat key=\{session.uid\}/);assert.doesNotMatch(entry,/WebView|buildTawkChatHtml|loadTawkPatientIdentity/);
  assert.match(source,/notification.type === "human_chat"[\s\S]{0,150}openHumanSupport\(\)/);
});

test('mobile initials, first names and relative timestamps keep staff typing temporary and drafts private',async()=>{
 const row=chat(undefined,'connected',[{id:'mine',sender:'visitor',name:'Fredilito Sambal',initials:'FS',avatar:'initials',text:'Synthetic message',time:new Date().toISOString()},{id:'staff',sender:'staff',name:'Alphastar Staff',avatar:'clinic',text:'Synthetic reply',time:new Date(Date.now()-61000).toISOString()}]);
 Object.assign(row,{visitorName:'Fredilito Sambal',connectedName:'Alphastar Staff',connectedAvatar:'clinic',typing:{staff:{expiresAt:Date.now()+8000}}});
 const {Component,timers,listeners,typing,reveal}=component({mergeStaffMessages:merge,staffMessageId:()=> 'd'.repeat(32),openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row})});
 let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'token'},height:500,onBack(){}}));});
 await reveal();
 const texts=()=>tree.root.findAllByType('Text').map(text);
 assert.ok(texts().includes('FS'));assert.ok(texts().includes('Fredilito'));assert.ok(!texts().includes('Fredilito Sambal'));assert.ok(texts().includes('Just now'));assert.ok(texts().includes('1 minute ago'));assert.ok(texts().includes('Alphastar Staff is typing…'));assert.ok(tree.root.findAllByType('Image').length>=1);
 await Renderer.act(async()=>{const field=tree.root.findByType('TextInput');field.props.onChangeText('Private unsent draft');field.props.onChangeText('Private unsent draft again');});
 assert.equal(typing.length,1);assert.equal(typing[0][2].isTyping,true);assert.doesNotMatch(JSON.stringify(typing),/Private unsent/);
 await Renderer.act(async()=>listeners.change('background'));assert.equal(typing.at(-1)[2].isTyping,false);
 row.typing={};await Renderer.act(async()=>timers[0]());assert.ok(!texts().includes('Alphastar Staff is typing…'));
 await Renderer.act(async()=>tree.root.findByType('TextInput').props.onChangeText('Another draft'));
 await Renderer.act(async()=>tree.unmount());assert.equal(typing.at(-1)[2].isTyping,false);assert.ok(typing.at(-1)[2].sequence>typing[0][2].sequence);
});

test('mobile draft typing renews beyond the server lease and stops immediately when the field is cleared',async()=>{
 const row=chat(),{Component,timers,typing,reveal}=component({mergeStaffMessages:merge,staffMessageId:()=> 'e'.repeat(32),openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row})});
 let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'token'},height:500,onBack(){}}));});await reveal();
 await Renderer.act(async()=>tree.root.findByType('TextInput').props.onChangeText('Private draft remains'));
 for(let i=0;i<4;i++){await new Promise(resolve=>setTimeout(resolve,2100));await Renderer.act(async()=>timers[0]());}
 assert.ok(typing.length>=5);assert.ok(typing.every(row=>row[2].isTyping===true));assert.doesNotMatch(JSON.stringify(typing),/Private draft/);
 await Renderer.act(async()=>tree.root.findByType('TextInput').props.onChangeText(''));
 assert.equal(typing.at(-1)[2].isTyping,false);const count=typing.length;await Renderer.act(async()=>timers[0]());assert.equal(typing.length,count);
 await Renderer.act(async()=>tree.unmount());
});

test('human typing stays inside the message scroller and does not pull a patient reading earlier messages to the bottom', async()=>{
 const row=chat(); Object.assign(row,{connectedName:'Fredilito Sambal',connectedAvatar:'initials',typing:{staff:{expiresAt:Date.now()+60000}}});
 const {Component,reveal}=component({mergeStaffMessages:merge,staffMessageId:()=> 'f'.repeat(32),openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row})});
 const moves=[]; let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'token'},height:500,onBack(){}}),{createNodeMock:element=>element.type==='ScrollView'?{scrollToEnd:options=>moves.push(options)}:null});}); await reveal();
 const history=tree.root.findByType('ScrollView');
 const indicator=tree.root.findAllByType('View').find(node=>node.props.accessibilityLabel==='Fredilito is typing…');
 assert.ok(indicator); let parent=indicator; while(parent && parent!==history)parent=parent.parent; assert.equal(parent,history);
 assert.ok(history.findAllByType('Text').some(node=>text(node)==='FS'),'Missing saved initials fall back to the connected full name');
 await Renderer.act(async()=>history.props.onScroll({nativeEvent:{contentOffset:{y:100},contentSize:{height:2000},layoutMeasurement:{height:400}}}));
 history.props.onContentSizeChange(300,2100); assert.equal(moves.length,0,'Typing must not drag a reader down');
 await Renderer.act(async()=>history.props.onScroll({nativeEvent:{contentOffset:{y:1700},contentSize:{height:2100},layoutMeasurement:{height:400}}}));
 history.props.onContentSizeChange(300,2150); assert.equal(moves.length,1,'A reader already at the bottom still follows new content');
 assert.equal(moves[0].animated,true);
 const source=fs.readFileSync('src/components/StaffChat.tsx','utf8'); assert.match(source,/circleAvatar avatarSize=\{30\}/);
 assert.match(source,/typingRow: \{[^}]*backgroundColor: "transparent"/);
 await Renderer.act(async()=>tree.unmount());
});

test('patients can end with no feedback or a comment without a rating, then return to the main menu', async()=>{
 for(const comment of ['', '  Synthetic comment without a rating  ']){
  const row=chat(),calls=[];let ended=0;
  const {Component,reveal}=component({mergeStaffMessages:merge,openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row}),endStaffConversation:async(...args)=>{calls.push(args);return{conversation:{...row,status:'ended'}};}});
  let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'token'},height:500,onBack(){},onEnded(){ended++;}}));});await reveal();
  await Renderer.act(async()=>press(tree,'End conversation').props.onPress());await reveal();
  assert.equal(press(tree,'End conversation').props.disabled,false);assert.match(JSON.stringify(tree.toJSON()),/Feedback is optional/);
  if(comment)await Renderer.act(async()=>tree.root.findByProps({accessibilityLabel:'Feedback comment'}).props.onChangeText(comment));
  await Renderer.act(async()=>press(tree,comment?'Submit feedback':'End conversation').props.onPress());
  assert.equal(calls.length,1);assert.equal(calls[0][3],null);assert.equal(calls[0][4],comment.trim());assert.equal(ended,1);
  await Renderer.act(async()=>tree.unmount());
 }
});

test('a blank end remains available and is not blocked or duplicated',async()=>{
 const row=chat(),calls=[];let finish;
 const {Component,reveal}=component({mergeStaffMessages:merge,openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row}),endStaffConversation:async(...args)=>{calls.push(args);return new Promise(resolve=>{finish=()=>resolve({conversation:{...row,status:'ended'}});});}});
 let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'token'},height:500,onBack(){}}));});await reveal();
 await Renderer.act(async()=>press(tree,'End conversation').props.onPress());await reveal();
 assert.equal(press(tree,'Like').props.accessibilityState.selected,false);
 await Renderer.act(async()=>{const button=press(tree,'End conversation');button.props.onPress();button.props.onPress();});
 assert.equal(calls.length,1);assert.equal(calls[0][3],null);assert.equal(press(tree,'Close staff chat').props.disabled,false);assert.equal(press(tree,'Back to Staff Support').props.disabled,false);
 await Renderer.act(async()=>finish());await Renderer.act(async()=>tree.unmount());
});

test('failed or pending feedback never traps Back, Close, or device Back and never fabricates a successful end',async()=>{
 for(const kind of ['failed','pending'])for(const exit of ['Close staff chat','Back to Staff Support','device']){
  const row=chat(),requestBackRef={current:null};let backs=0,ends=0,finish;
  const {Component,reveal}=component({mergeStaffMessages:merge,openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row}),endStaffConversation:async()=>{if(kind==='failed')throw Error('Synthetic offline');return new Promise(resolve=>{finish=()=>resolve({conversation:{...row,status:'ended'}});});}});
  let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'token'},height:500,onBack(){backs++;},onEnded(){ends++;},requestBackRef}));});await reveal();
  await Renderer.act(async()=>press(tree,'End conversation').props.onPress());await reveal();
  await Renderer.act(async()=>{void press(tree,'End conversation').props.onPress();});
  if(kind==='failed')assert.match(JSON.stringify(tree.toJSON()),/Unable to end/);
  await Renderer.act(async()=>exit==='device'?requestBackRef.current():press(tree,exit).props.onPress());assert.equal(backs,1);assert.equal(ends,0);
  await Renderer.act(async()=>tree.unmount());if(finish)await Renderer.act(async()=>finish());assert.equal(ends,0);
 }
});

test('Back cancels a pending feedback response without ending or showing stale feedback after unmount',async()=>{
 const row=chat(),requestBackRef={current:null};let backs=0,ends=0;
 const {Component,reveal}=component({mergeStaffMessages:merge,openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row}),endStaffConversation:async()=>{ends++;}});
 let tree;await Renderer.act(()=>{tree=Renderer.create(React.createElement(Component,{session:{uid:'synthetic',idToken:'fake'},height:500,onBack(){backs++;},requestBackRef}));});await reveal();
 const end=press(tree,'End conversation').props.onPress;await Renderer.act(()=>end());assert.match(text(tree.toJSON()),/Alphastar Support is typing/);
 await Renderer.act(()=>requestBackRef.current());assert.equal(backs,1);assert.equal(ends,0);
 await Renderer.act(()=>tree.unmount());await reveal();assert.equal(ends,0);assert.equal(requestBackRef.current,null);
});

test('staff composer has visible placeholder and follows focus, typing, keyboard resize and multiline growth',async()=>{
 const row=chat();Object.assign(row,{connectedName:'Alphastar Staff',typing:{staff:{expiresAt:Date.now()+60000}}});
 const {Component,reveal}=component({mergeStaffMessages:merge,staffMessageId:()=> '9'.repeat(32),openStaffConversation:async()=>({conversation:row}),readStaffConversation:async()=>({conversation:row})});
 const props={session:{uid:'synthetic',idToken:'token'},height:500,onBack(){}},moves=[];let tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,props),{createNodeMock:element=>element.type==='ScrollView'?{scrollToEnd:options=>moves.push(options)}:null});});await reveal();
 const history=()=>tree.root.findByType('ScrollView'),field=()=>tree.root.findByType('TextInput');
 assert.equal(field().props.placeholder,'Type your message...');assert.equal(field().props.placeholderTextColor,'#7f9c98');
 const readEarlier=async()=>{await Renderer.act(async()=>{history().props.onScrollBeginDrag();history().props.onScroll({nativeEvent:{contentOffset:{y:100},contentSize:{height:2000},layoutMeasurement:{height:400}}});});};
 await readEarlier();await Renderer.act(async()=>field().props.onFocus());assert.equal(moves.at(-1).animated,true);
 const beforeResize=moves.length;await Renderer.act(async()=>{tree.update(React.createElement(Component,{...props,height:280}));history().props.onLayout();});assert.ok(moves.length>beforeResize);assert.equal(moves.at(-1).animated,false);
 await readEarlier();const beforeTyping=moves.length;await Renderer.act(async()=>field().props.onChangeText('My question'));assert.ok(moves.length>beforeTyping);
 const beforeGrowth=moves.length;await Renderer.act(async()=>field().props.onContentSizeChange({nativeEvent:{contentSize:{height:100}}}));assert.ok(moves.length>beforeGrowth);
 assert.equal(history().props.style.minHeight,0);assert.equal(field().parent.props.style.flexShrink,0);
 await readEarlier();const stopped=moves.length;history().props.onContentSizeChange(300,2100);assert.equal(moves.length,stopped,'A deliberate scroll up still allows reading old messages');
 await Renderer.act(async()=>tree.unmount());
});
