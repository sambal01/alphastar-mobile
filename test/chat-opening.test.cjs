'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),React=require('react'),Renderer=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const source=fs.readFileSync('src/App.tsx','utf8'),ast=ts.createSourceFile('App.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const wrapper=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='SavedChat');
const presentation=require('./helpers/chat-presentation.cjs');
function fixture(){
 const tasks=new Map();let serial=0,now=0,history={ready:true,value:{messages:[{id:'synthetic',text:'Saved synthetic question'}],welcomeTopicsReady:false},error:'',revision:0,save(){},retry(){}};
 const code=ts.transpileModule(wrapper.getText(ast)+'; SavedChat;',{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022}}).outputText;
 const SavedChat=vm.runInNewContext(code,{React,useState:React.useState,useEffect:React.useEffect,usePatientChatHistory:()=>history,CHAT_INTRO_DELAY_MS:presentation.CHAT_INTRO_DELAY_MS,tawkHeaderHeight:44,
  View:'View',Text:'Text',Pressable:'Pressable',ActivityIndicator:'ActivityIndicator',Chat:'Chat',styles:{},Math,
  setTimeout(fn,delay){const id=++serial;tasks.set(id,{fn,at:now+delay});return id;},clearTimeout(id){tasks.delete(id);}});
 return {SavedChat,tasks,setHistory:next=>{history={...history,...next};},advance:async ms=>{now+=ms;await Renderer.act(async()=>{for(const[id,task]of[...tasks])if(task.at<=now){tasks.delete(id);task.fn();}});}};
}
const props={patientId:'synthetic-patient',chatHeight:400,onBack(){}};
test('saved chat opens with only a spinner for one second, with no Close button or duplicate intro',async()=>{
 const f=fixture();let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(f.SavedChat,props));});
 assert.equal(presentation.CHAT_INTRO_DELAY_MS,1000);assert.equal(tree.root.findAllByType('ActivityIndicator').length,1);assert.equal(tree.root.findAllByType('Pressable').length,0);assert.equal(tree.root.findAllByType('Chat').length,0);
 await f.advance(999);assert.equal(tree.root.findAllByType('Chat').length,0);
 await f.advance(1);const chat=tree.root.findByType('Chat');assert.equal(chat.props.openingComplete,true);assert.equal(chat.props.initialConversation.messages.length,1);assert.equal(tree.root.findAllByType('ActivityIndicator').length,0);
 await Renderer.act(async()=>tree.unmount());assert.equal(f.tasks.size,0);
});
test('slow saved-history reads never reveal an empty chat after the minimum second',async()=>{
 const f=fixture();f.setHistory({ready:false});let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(f.SavedChat,props));});
 await f.advance(1000);assert.equal(tree.root.findAllByType('Chat').length,0);assert.equal(tree.root.findAllByType('Pressable').length,0);
 f.setHistory({ready:true});await Renderer.act(async()=>tree.update(React.createElement(f.SavedChat,props)));assert.equal(tree.root.findAllByType('Chat').length,1);
 await Renderer.act(async()=>tree.unmount());
});
test('a failed history load retains Retry and Close without showing a transcript; patient changes cancel old timers',async()=>{
 const f=fixture();f.setHistory({ready:false,error:'Saved chat could not be opened. Retry.'});let tree;await Renderer.act(async()=>{tree=Renderer.create(React.createElement(f.SavedChat,props));});
 assert.equal(tree.root.findAllByType('ActivityIndicator').length,0);assert.equal(tree.root.findAllByType('Pressable').length,2);assert.equal(tree.root.findAllByType('Chat').length,0);
 f.setHistory({ready:true,error:''});await f.advance(500);await Renderer.act(async()=>tree.update(React.createElement(f.SavedChat,{...props,patientId:'another-patient'})));
 assert.equal(f.tasks.size,1);await f.advance(500);assert.equal(tree.root.findAllByType('Chat').length,0);await f.advance(500);assert.equal(tree.root.findAllByType('Chat').length,1);
 await Renderer.act(async()=>tree.unmount());assert.equal(f.tasks.size,0);
});
