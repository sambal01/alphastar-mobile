const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),React=require('react');
const source=fs.readFileSync(path.join(__dirname,'../src/App.tsx'),'utf8'),ast=ts.createSourceFile('App.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let guard;function visit(node){if(ts.isFunctionDeclaration(node)&&node.name?.text==='hasPendingPatientAppointment')guard=node.getText(ast);ts.forEachChild(node,visit);}visit(ast);
const compiled=ts.transpileModule(guard+'\nhasPendingPatientAppointment;', {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const active=vm.runInNewContext(compiled);
test('mobile blocks all active statuses until a terminal outcome and ignores deleted records',()=>{
  for(const status of ['pending','reschedule_requested','approved','confirmed','scheduled','checked_in','in_progress','in_service','serving','unknown'])assert.equal(active([{id:'synthetic',status}]),true,status);
  for(const status of ['completed','cancelled','expired','no_show','rejected','done'])assert.equal(active([{id:'synthetic',status}]),false,status);
  assert.equal(active([{id:'synthetic',status:'pending',deleted:true}]),false);assert.equal(active([{id:'synthetic',status:'approved',deletedAt:'2026-10-25'}]),false);
});
test('reschedule popup has the centered mint card, schedule and clear Back/Send actions without extra prose',()=>{
  const src=fs.readFileSync(path.join(__dirname,'../src/components/RescheduleConfirmation.tsx'),'utf8'),module={exports:{}};
  const mocks={react:React,'react-native':Object.fromEntries(['Modal','Pressable','Text','View'].map(name=>[name,name]).concat([['StyleSheet',{create:value=>value}]])),'../theme/typography':{typography:{section:{},bodySmall:{},buttonSmall:{}}}};
  mocks['../theme/popup']=require('./helpers/popup-theme.cjs');mocks['./PatientPrivacyBoundary']={PatientModal:'Modal'};
  vm.runInNewContext(ts.transpileModule(src,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,{module,exports:module.exports,require:name=>mocks[name]});
  let cancelled=0,confirmed=0;
  const nodes=node=>!node||typeof node!=='object'?[]:[node,...React.Children.toArray(node.props?.children).flatMap(nodes)];
  for(const busy of [false,true]){
    const modal=module.exports.default({visible:true,service:'Synthetic Long Home Service',schedule:'Synthetic date/time',busy,onCancel:()=>cancelled++,onConfirm:()=>confirmed++});
    assert.equal(modal.props.animationType,'fade');assert.equal(modal.props.transparent,true);
    const buttons=nodes(modal).filter(node=>node.type==='Pressable');assert.equal(buttons.length,2);assert.ok(buttons.every(node=>node.props.disabled===busy));
    const text=nodes(modal).filter(node=>node.type==='Text').map(node=>node.props.children);
    assert.deepEqual(text,['Request reschedule?','Synthetic Long Home Service','Synthetic date/time','Back',busy?'Sending...':'Send']);
    modal.props.onRequestClose();assert.equal(cancelled,1);
    const card=nodes(modal).find(node=>node.props?.accessibilityViewIsModal);assert.equal(card.props.style.backgroundColor,'rgba(246,255,252,0.97)');
  }
  assert.equal(confirmed,0);
});
