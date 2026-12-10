const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),React=require('react');
const {act,create}=require('react-test-renderer');globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
function load(file,mocks={}){const mod={exports:{}};vm.runInNewContext(compile(fs.readFileSync(file,'utf8')),{module:mod,exports:mod.exports,require:name=>mocks[name]||require(name)});return mod.exports;}
const alerts=load('src/lib/patientAlerts.ts'),theme=require('./helpers/popup-theme.cjs');
let dimensions={width:390,fontScale:1};
const Dialog=load('src/components/PatientAlertHost.tsx',{'react':React,'react-native':{View:'View',Text:'Text',Pressable:'Button',ScrollView:'Scroll',useWindowDimensions:()=>dimensions},'./PatientPrivacyBoundary':{PatientModal:({visible,children,...props})=>visible?React.createElement('Modal',props,children):null},'../lib/patientAlerts':alerts,'../theme/popup':theme}).default;
async function fixture(){let tree;await act(()=>{tree=create(React.createElement(Dialog,{scope:'synthetic-a'}));});return{get tree(){return tree;},async show(buttons){await act(()=>alerts.Alert.alert('Synthetic notice','Synthetic message',buttons));},async close(){await act(()=>tree.unmount());}};}
test('all app alerts use a privacy-covered logout-style card, safe Back, and exactly one callback per tap',async()=>{
 const f=await fixture(),calls=[];await f.show([{text:'No',style:'cancel',onPress:()=>calls.push('no')},{text:'Yes',onPress:()=>calls.push('yes')}]);
 const modal=f.tree.root.findByType('Modal');assert.equal(modal.props.transparent,true);assert.equal(modal.props.animationType,'fade');assert.equal(f.tree.root.findByProps({accessibilityViewIsModal:true}).props.style,theme.popup.card);
 const buttons=f.tree.root.findAllByType('Button');assert.equal(buttons[0].props.style({pressed:false})[1].backgroundColor,'#ffffff');assert.equal(buttons[1].props.style({pressed:false})[1].backgroundColor,'#18b6a8');
 await act(()=>{buttons[1].props.onPress();buttons[1].props.onPress();});assert.deepEqual(calls,['yes']);assert.equal(f.tree.toJSON(),null);
 await f.show([{text:'Keep',style:'cancel',onPress:()=>calls.push('keep')},{text:'Remove',style:'destructive',onPress:()=>calls.push('remove')}]);await act(()=>f.tree.root.findByType('Modal').props.onRequestClose());assert.deepEqual(calls,['yes','keep']);await f.close();
});
test('account changes and host disposal discard previous prompts; long errors scroll and default OK works',async()=>{
 const f=await fixture();await f.show();assert.equal(f.tree.root.findAllByType('Button').length,1);assert.equal(f.tree.root.findAllByType('Scroll').length,1);
 await act(()=>f.tree.update(React.createElement(Dialog,{scope:'synthetic-b'})));assert.equal(f.tree.toJSON(),null);
 await f.show();await act(()=>f.tree.root.findByType('Modal').props.onRequestClose());assert.equal(f.tree.toJSON(),null);await f.close();
 alerts.Alert.alert('Old callback','No listener');const next=await fixture();assert.equal(next.tree.toJSON(),null);await next.close();
});
test('title-only alerts have no empty explanatory text, while errors and patient updates retain their message',async()=>{
 const f=await fixture();await act(()=>alerts.Alert.alert('Changes saved'));
 assert.deepEqual(f.tree.root.findAllByType('Text').map(node=>node.props.children),['Changes saved','OK']);
 await act(()=>f.tree.root.findByType('Button').props.onPress());
 await f.show();assert.ok(f.tree.root.findAllByType('Text').some(node=>node.props.children==='Synthetic message'));
 await f.close();
});
test('app-owned dialogs share the logout theme and reschedule never bypasses the privacy boundary',()=>{
 const app=fs.readFileSync('src/App.tsx','utf8');assert.doesNotMatch(app,/\n\s+Alert,\n/);assert.match(app,/import \{ Alert \} from "\.\/lib\/patientAlerts"/);assert.equal((app.match(/<PatientAlertHost /g)||[]).length,4);
 for(const file of ['src/components/CancelAppointmentDialog.tsx','src/components/RescheduleConfirmation.tsx','src/components/PatientPinScreen.tsx']){const source=fs.readFileSync(file,'utf8');assert.match(source,/theme\/popup/);assert.match(source,/PatientModal as Modal/);}
 for(const style of ['resetSuccessBackdrop','resetSuccessCard','recordChoiceModal','recordDateModalBackdrop','profileLocationBackdrop','profileLocationModal'])assert.match(app,new RegExp(style+': \\{\\s*\\.\\.\\.popup\\.'));
});

test('staff appointment comments keep their full text in the shared scrollable popup and Close dismisses it',async()=>{
 const f=await fixture(),message='Our team is delayed.\n'+('Please keep your phone available. '.repeat(15)).slice(0,465);
 await act(()=>alerts.Alert.alert('Appointment update',message,[{text:'Close',style:'cancel'}]));
 assert.equal(f.tree.root.findAllByType('Scroll').length,1);
 assert.ok(f.tree.root.findAllByType('Text').some(node=>node.props.children===message));
 const button=f.tree.root.findByType('Button');assert.equal(button.findByType('Text').props.children,'Close');
 await act(()=>button.props.onPress());assert.equal(f.tree.toJSON(),null);await f.close();
});

test('draft buttons fit narrow phones and larger fonts without changing Keep editing or Save draft and leave',async()=>{
 const flatten=value=>Array.isArray(value)?Object.assign({},...value.filter(Boolean)):value;
 for(const [width,fontScale] of [[320,1],[360,1],[390,1],[768,1],[390,1.5]]){
  dimensions={width,fontScale};const f=await fixture(),calls=[];
  await act(()=>alerts.Alert.alert('Save draft before leaving?',undefined,[{text:'Keep editing',style:'cancel',onPress:()=>calls.push('keep')},{text:'Save draft and leave',onPress:()=>calls.push('save')}]));
  const buttons=f.tree.root.findAllByType('Button'),stacked=width<380||fontScale>1.25;
  assert.equal(flatten(buttons[0].parent.props.style).flexDirection,stacked?'column':'row');
  for(const button of buttons){
   const style=flatten(button.props.style({pressed:false})),text=button.findByType('Text');
   assert.equal(style.minWidth,0);assert.equal(style.height,'auto');assert.equal(style.minHeight,52);
   assert.equal(text.props.numberOfLines,stacked?undefined:2);assert.equal(flatten(text.props.style).maxWidth,'100%');
   if(stacked){assert.equal(style.width,'100%');assert.equal(style.flex,0);}
  }
  assert.deepEqual(buttons.map(button=>button.findByType('Text').props.children),['Keep editing','Save draft and leave']);
  assert.equal(f.tree.root.findAllByType('Text').length,3,'No comment text has been added');
  await act(()=>buttons[0].props.onPress());assert.deepEqual(calls,['keep']);await f.close();
 }
 dimensions={width:390,fontScale:1};
});
