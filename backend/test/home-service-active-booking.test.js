"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const {__test:b}=require('../src/scheduling-routes');
const {DAY,startBookingHttpFixture}=require('./helpers/booking-http-fixture.cjs');
const NOW=Date.parse(DAY+'T06:00:00+08:00');
const patient={uid:'p0',role:'patient',isStaff:false},staff={uid:'staff',role:'staff',isStaff:true};
const input=(id,date=DAY,hour='07:00')=>({id,serviceName:'Vaccination Services',scheduledAt:date+'T'+hour+':00+08:00'});
function seed(status){return{services:{vaccination_services:{service_name:'Vaccination Services',status:'active'}},appointments:status?{prior:{...input('prior'),userId:'p0',bookingSource:'mobile',visitType:'home_service',status}}:{},users:{p0:{role:'patient'}}};}
test('one active home-service visit blocks a new ID, different service or next date, including approvals and consultation',()=>{
  for(const status of ['pending','reschedule_requested','approved','confirmed','scheduled','checked_in','in_progress','in_service','in_consultation','serving','on_the_way','unknown']){
    const root=seed(status),before=JSON.stringify(root);
    for(const request of [input('new',DAY,'09:00'),{...input('next-day','2027-02-11'),serviceName:'Anti-Rabies Vaccine'}]){
      assert.throws(()=>b.createBooking(root,request,patient,NOW),{code:'ACTIVE_APPOINTMENT_EXISTS',status:409});
    }
    assert.throws(()=>b.createBooking(root,{...input('staff-created'),userId:'p0',visitType:'home_service'},staff,NOW),{code:'ACTIVE_APPOINTMENT_EXISTS'});
    assert.equal(JSON.stringify(root),before);
  }
});
test('terminal/deleted visits release the patient guard but completed visits still consume their day, not the next',()=>{
  for(const status of ['completed','cancelled','expired','rejected','declined','no_show'])assert.equal(b.createBooking(seed(status),input('next-day','2027-02-11'),patient,NOW).status,'pending');
  for(const marker of [{deleted:true},{deletedAt:'2027-02-09T00:00:00Z'}]){const root=seed('approved');Object.assign(root.appointments.prior,marker);assert.equal(b.createBooking(root,input('new',DAY,'09:00'),patient,NOW).status,'pending');}
  const root=seed();for(let n=0;n<3;n++)b.createBooking(root,input('patient-'+n,DAY,String([7,9,13][n]).padStart(2,'0')+':00'),{...patient,uid:'p'+n},NOW);
  for(const row of Object.values(root.appointments))row.status='completed';
  assert.equal(b.listSlots(root,'Vaccination Services',DAY,NOW,true).dailyRemaining,0);
  assert.equal(b.listSlots(root,'Vaccination Services','2027-02-11',NOW,true).dailyRemaining,3);
  assert.equal(b.createBooking(root,input('next-day','2027-02-11'),patient,NOW).status,'pending');
});
test('home-service multiple-service payloads reject without touching appointments, notices or audit',()=>{
  for(const serviceIds of [[],['one','two'],'one',[null],['']]){const root=seed(),before=JSON.stringify(root);assert.throws(()=>b.createBooking(root,{...input('bad'),serviceIds},patient,NOW),{code:'HOME_SERVICE_SINGLE_SERVICE'});assert.equal(JSON.stringify(root),before);}
});
test('real HTTP transactions permit one concurrent booking per patient and retry the same ID idempotently',async t=>{
  const fixture=await startBookingHttpFixture();t.after(()=>fixture.close());
  const send=body=>fixture.fetch(fixture.base+'/booking/appointments',{method:'POST',headers:{Authorization:'Bearer p0','Content-Type':'application/json'},body:JSON.stringify(body)});
  const replies=await Promise.all([send(input('race-one')),send(input('race-two','2027-02-11'))]);
  assert.deepEqual(replies.map(r=>r.status).sort(),[201,409]);
  const failed=replies.find(r=>r.status===409);assert.equal((await failed.json()).code,'ACTIVE_APPOINTMENT_EXISTS');
  const rows=Object.values(fixture.read().appointments);assert.equal(rows.length,1);
  const retry=await send({...input(rows[0].id),scheduledAt:rows[0].scheduledAt});assert.equal(retry.status,201);assert.equal(Object.keys(fixture.read().appointments).length,1);
});
