const test=require('node:test'),assert=require('node:assert/strict');
const renderer=require('../schemas/examination-export'),{submitSmpe,__test:workflow}=require('../backend/src/smpe-routes');
for(const type of ['smape','mape']){
 test(type+' form-only exports expand remarks and personal rows without losing answers',()=>{
  const record={examinationType:type,personalBackground:{firstName:'Synthetic patient '.repeat(12),emailAddress:'synthetic@example.test'},medicalHistory:{head:'yes'},medicalHistoryDetails:{head:'Synthetic history detail '.repeat(15)},physicalAssessment:{remarks:'Synthetic remarks '.repeat(20),height:'166',bloodPressure:'120/80'}};
  const original=JSON.stringify(record),layout=renderer.layout(record,[['head','Frequent or severe headache']]),html=renderer.buildHtml({...record,medicalRecordId:'SMPE-PRIVATE',staffRemarks:'Private review note'},'data:image/jpeg;base64,/9j/2Q==',[['head','Frequent or severe headache']]);
  assert.equal(JSON.stringify(record),original);assert.ok(layout.height>1024);assert.ok(layout.bands.some(b=>b.borders));
  for(const entry of layout.entries){assert.ok(entry.y+entry.height<=layout.height);assert.ok(entry.x+entry.width<=765);assert.ok(entry.lines.join(' ').replace(/\s+/g,' ').includes(entry.value.replace(/\s+/g,' '))||entry.key==='remarks');}
  for(const extra of ['Confidential','SMPE-PRIVATE','Private review note','See notes','Notes &amp; Continuation','Page 1 of','Record ID:'])assert.ok(!html.includes(extra),extra);
  assert.equal((html.match(/<main /g)||[]).length,1);assert.ok(html.includes(record.physicalAssessment.remarks.trim()));
 });
 test(type+' staff history corrections are versioned, notify only the owner, and patients cannot change saved vitals',()=>{
  const root={users:{owner:{role:'patient'},other:{role:'patient'},staff:{role:'staff',name:'Synthetic Staff'},doctor:{role:'doctor'}}},now=Date.parse('2026-11-04T02:00:00Z');
  const payload={examinationType:type,personalBackground:{firstName:'Synthetic'},medicalHistory:{},medicalHistoryDetails:{},physicalAssessment:{height:'165',weight:'60'}};
  submitSmpe(root,{...payload,physicalAssessment:{}},{uid:'owner'},{recordKey:'record',medicalRecordId:type.toUpperCase()+'-SYNTHETIC'},now);
  root.medicalRecords.record.physicalAssessment={...payload.physicalAssessment};
  const input={expectedRevision:1,expectedSubmittedAt:root.medicalRecords.record.submittedAt};workflow.approveSmpe(root,'record',input,{uid:'staff'},now+1);
  const original=structuredClone(root.medicalRecords.record);
  const doctorCopy=structuredClone(root);
  assert.equal(workflow.updateSmpe(doctorCopy,'record',{...input,physicalAssessment:{height:'166'}},{uid:'doctor'},now+2).record.physicalAssessment.height,'166');
  const result=workflow.updateSmpe(root,'record',{...input,physicalAssessment:{height:'166'}},{uid:'staff'},now+2);
  assert.equal(result.record.status,'Approved');assert.equal(result.record.revision,2);assert.equal(result.record.reviewedBy,'staff');assert.equal(result.notification.userId,'owner');assert.equal(result.notification.examinationType,type);
  assert.deepEqual(result.record.reviewHistory[0],original.reviewHistory[0]);assert.equal(result.record.reviewHistory[1].physicalAssessment.height,'166');
  assert.throws(()=>workflow.updateSmpe(root,'record',{...input,physicalAssessment:{height:'167'}},{uid:'staff'},now+3),e=>e.code==='SMPE_STALE');
  assert.throws(()=>submitSmpe(root,payload,{uid:'owner'},{recordKey:'record',editing:true},now+3),e=>e.code==='SMPE_VITALS_LOCKED');
  assert.throws(()=>submitSmpe(root,{...payload,physicalAssessment:result.record.physicalAssessment},{uid:'other'},{recordKey:'record',editing:true},now+3),e=>e.code==='MEDICAL_RECORD_FORBIDDEN');
  assert.throws(()=>submitSmpe(root,{...payload,physicalAssessment:{...result.record.physicalAssessment,remarks:'Updated patient remarks'}},{uid:'owner'},{recordKey:'record',editing:true},now+3),e=>e.code==='SMPE_VITALS_LOCKED');
  const next=submitSmpe(root,{...payload,physicalAssessment:{}},{uid:'owner'},{recordKey:'record',editing:true},now+3);
  assert.equal(next.record.physicalAssessment.height,'166');assert.equal(next.record.status,'Pending');assert.equal(next.record.reviewHistory.length,2);
 });
}
test('legacy medical reference labels change without changing database keys',()=>{
 assert.equal(renderer.displayReference('SMPE-MVT16TA0-172151'),'SMAPE-MVT16TA0-172151');assert.equal(renderer.displayReference('MAPE-SYNTHETIC'),'MAPE-SYNTHETIC');
});
