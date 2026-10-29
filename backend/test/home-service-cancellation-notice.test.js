"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {__test:booking}=require("../src/scheduling-routes");
const now=Date.parse("2027-02-01T00:00:00Z"),staff={uid:"synthetic-staff",isStaff:true,role:"staff"};
function seed(){return {appointments:{canonical:{id:"display-reference",recordKey:"canonical",userId:"synthetic-patient",bookingSource:"mobile",visitType:"home_service",serviceName:"Anti-Rabies Vaccine",status:"approved",scheduledAt:"2027-02-10T00:00:00Z"}},notifications:{unrelated:{id:"unrelated",userId:"another-patient",isRead:true}},queueEntries:{},appointmentServices:{}};}
test("staff home cancellation saves one private canonical notification, timestamp and reason atomically; retries keep read state",()=>{
  const root=seed(),prior=structuredClone(root.notifications.unrelated);
  booking.updateBooking(root,"canonical",{status:"cancelled",reason:"Synthetic availability change"},staff,now,"decision");
  const notices=Object.values(root.notifications).filter(row=>row.type==="appointment_cancelled");assert.equal(notices.length,1);
  const notice=notices[0];assert.equal(notice.referenceId,"canonical");assert.equal(notice.userId,"synthetic-patient");assert.equal(notice.isRead,false);assert.match(notice.title,/cancelled/);assert.match(notice.message,/Synthetic availability change/);assert.match(notice.message,/Home Service History/);
  assert.equal(root.appointments.canonical.status,"cancelled");assert.equal(root.appointments.canonical.cancelledAt,new Date(now).toISOString());assert.equal(root.appointments.canonical.cancellationReason,"Synthetic availability change");assert.equal(Object.keys(root.queueEntries).length,0);
  notice.isRead=true;notice.readAt=new Date(now+1).toISOString();const before=structuredClone(notice);
  booking.updateBooking(root,"canonical",{status:"cancelled",reason:"Synthetic availability change"},staff,now+100,"decision");
  assert.deepEqual(root.notifications[notice.id],before);assert.deepEqual(root.notifications.unrelated,prior);assert.equal(root.appointments.canonical.cancelledAt,new Date(now).toISOString());
});
test("rejected owners cannot notify anyone; patient self-cancellation creates only a staff-facing alert",()=>{
  const root=seed();assert.throws(()=>booking.updateBooking(root,"canonical",{}, {uid:"another-patient",isStaff:false},now,"cancel"));assert.equal(Object.keys(root.notifications).length,1);
  booking.updateBooking(root,"canonical",{reason:"Patient changed plan"},{uid:"synthetic-patient",isStaff:false},now,"cancel");
  const notices=Object.values(root.notifications).filter(row=>row.type==="appointment_cancelled");
  assert.equal(notices.length,1);assert.equal(notices[0].userId,"desktop-staff");assert.equal(notices[0].referenceId,"canonical");
  assert.match(notices[0].title,/Patient cancelled/);assert.ok(!notices.some(row=>row.userId==="synthetic-patient"));
});
