const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),React=require('react'),Renderer=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
function component(api){
  const module={exports:{}},timers=[];
  vm.runInNewContext(compile('src/components/StaffChat.tsx'),{exports:module.exports,module,Date,Map,Error,setInterval:fn=>{timers.push(fn);return timers.length;},clearInterval(){},require(name){if(name==='react')return React;if(name==='react/jsx-runtime')return require(name);if(name==='react-native')return {ActivityIndicator:'ActivityIndicator',Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',TextInput:'TextInput',View:'View',StyleSheet:{create:row=>row},AppState:{currentState:'active',addEventListener:()=>({remove(){}})}};if(name==='../lib/staffChat')return api;throw Error(name);}});
  return {Component:module.exports.default,timers};
}
const merge=(a,b)=>[...new Map([...a,...b].map(row=>[row.id,row])).values()];
const text=node=>typeof node==='string'?node:(node?.children||[]).map(text).join('');
test('native staff chat stays inside Alphastar, retains failed drafts, retries one id and displays incoming replies',async()=>{
  let attempt=0;const sent=[],session={uid:'synthetic-a',idToken:'synthetic-token'},chatId='a'.repeat(64);
  const {Component,timers}=component({mergeStaffMessages:merge,staffMessageId:()=> 'b'.repeat(32),openStaffConversation:async()=>({conversation:{id:chatId,provider:'alphastar',messages:[],before:''}}),readStaffConversation:async()=>({conversation:{id:chatId,provider:'alphastar',messages:[{id:'incoming',sender:'staff',text:'Synthetic staff reply',time:'2026-11-02T05:00:00Z'}],before:''}}),sendStaffMessage:async(...args)=>{sent.push(args);if(!attempt++)throw Error('Synthetic disconnect');return {message:{id:'outgoing',sender:'visitor',text:args[2],time:'2026-11-02T04:59:00Z'}};}});
  let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(Component,{session,height:500,onBack(){}}));});
  const send=()=>tree.root.findAllByType('Pressable').find(node=>text(node).includes('Send'));
  assert.equal(send().props.disabled,true);
  await Renderer.act(async()=>tree.root.findByType('TextInput').props.onChangeText('Synthetic question'));
  await Renderer.act(async()=>send().props.onPress());
  assert.equal(tree.root.findByType('TextInput').props.value,'Synthetic question');
  await Renderer.act(async()=>send().props.onPress());
  assert.equal(sent.length,2);assert.equal(sent[0][3],sent[1][3]);assert.equal(tree.root.findByType('TextInput').props.value,'');
  await Renderer.act(async()=>timers[0]());
  assert.match(JSON.stringify(tree.toJSON()),/Synthetic staff reply/);assert.match(JSON.stringify(tree.toJSON()),/Synthetic question/);
  assert.doesNotMatch(JSON.stringify(tree.toJSON()),/tawk|WebView/i);
  await Renderer.act(async()=>tree.unmount());
});
test('mobile entry opens native support rather than generating a Tawk WebView',()=>{
  const source=fs.readFileSync('src/App.tsx','utf8'),ast=ts.createSourceFile('App.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const entry=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='HumanSupport').getText(ast);
  assert.match(entry,/<StaffChat key=\{session.uid\}/);assert.doesNotMatch(entry,/WebView|buildTawkChatHtml|loadTawkPatientIdentity/);
  assert.match(source,/notification.type === "human_chat"[\s\S]{0,150}openHumanSupport\(\)/);
});
