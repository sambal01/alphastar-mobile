"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { registerBookingRoutes, __test: booking } = require("../src/scheduling-routes");

const DAY = "2026-09-09";
const NOW = Date.parse(`${DAY}T06:00:00+08:00`);
const SERVICE = "Complete Laboratory";
const patient = { uid: "patient_a", email: "patient-a@example.invalid", isStaff: false, role: "patient" };
const admin = { uid: "admin_a", email: "admin@example.invalid", isStaff: true, role: "admin" };

test("successful booking creates one private unread notification; retries preserve read state", () => {
  const root = seed();
  const appointment = booking.createBooking(root, input(), patient, NOW);
  const notifications = Object.values(root.notifications);
  assert.equal(notifications.length, 1);
  const notification = notifications[0];
  assert.equal(notification.userId, patient.uid);
  assert.equal(notification.referenceId, appointment.id);
  assert.equal(notification.isRead, false);
  assert.match(notification.message, /pending clinic approval/);
  assert.match(notification.message, /My schedule on Home/);
  notification.isRead = true;
  booking.createBooking(root, input(), patient, NOW + 1000);
  assert.equal(Object.keys(root.notifications).length, 1);
  assert.equal(root.notifications[notification.id].isRead, true);
});

test("an in-progress appointment blocks another home visit until completed", () => {
  const root = seed();
  save(root, booking.defaultSlots(DAY));
  const inProgress = booking.createBooking(root, input(), patient, NOW);
  inProgress.status = "in_progress";
  inProgress.appointmentStatus = "in_progress";

  assert.throws(() => booking.createBooking(root, input("appointment_2", "08:00"), patient, NOW), {code:"ACTIVE_APPOINTMENT_EXISTS"});
  assert.equal(Object.keys(root.appointments).length,1);
});

test("a patient cannot create another booking while one is pending clinic review", () => {
  const root = seed();
  booking.createBooking(root, input(), patient, NOW);

  assert.throws(
    () => booking.createBooking(root, input("appointment_2", "08:00"), patient, NOW),
    { code: "ACTIVE_APPOINTMENT_EXISTS" },
  );
  assert.equal(Object.keys(root.appointments).length, 1);
});

test("rejected bookings do not create a success notification", () => {
  const root = seed();
  save(root, oneSlot(1, { closed: true }));
  assert.throws(() => booking.createBooking(root, input(), patient, NOW), { code: "SLOT_UNAVAILABLE" });
  assert.equal(Object.keys(root.notifications || {}).length, 0);
});

test("a staff-created appointment notifies the selected patient, not the staff member", () => {
  const root = seed();
  booking.createBooking(root, { ...input(), userId: patient.uid }, admin, NOW);
  assert.equal(Object.values(root.notifications)[0].userId, patient.uid);
});

test("staff approval saves an editable destination and notifies the patient", () => {
  const root = seed();
  const appointment = booking.createBooking(root, input(), patient, NOW);
  Object.assign(appointment, { bookingSource: "desktop", booking_source: "desktop", source: "desktop", visitType: "clinic" });
  booking.updateBooking(root, appointment.id, {
    status: "approved", destinationFloor: "3rd Floor", destinationRoom: "X-Ray Room",
  }, admin, NOW + 1000, "decision");
  assert.equal(appointment.destinationFloor, "3rd Floor");
  assert.equal(appointment.destinationRoom, "X-Ray Room");
  const notification = root.notifications[`appointment_destination_${appointment.id}`];
  assert.equal(notification.userId, patient.uid);
  assert.equal(notification.title, "Appointment approved");
  assert.match(notification.message, /3rd Floor – X-Ray Room/);
  assert.match(notification.message, /when your queue number is called/);
});

test("staff cannot approve a pending appointment without an allowed floor and room", () => {
  const root = seed();
  const appointment = booking.createBooking(root, input(), patient, NOW);
  Object.assign(appointment, { bookingSource: "desktop", booking_source: "desktop", source: "desktop", visitType: "clinic" });
  assert.throws(() => booking.updateBooking(root, appointment.id, { status: "approved" }, admin, NOW + 1000, "decision"), /destination floor and enter the destination room/);
  assert.throws(() => booking.destinationForAppointment(root, appointment, { destinationFloor: "4th Floor", destinationRoom: "Room 401" }), /1st Floor, 2nd Floor, or 3rd Floor/);
  assert.equal(appointment.destinationFloor, undefined);
});

test("home-service approval needs no clinic destination and never creates a queue", () => {
  const root = seed();
  const appointment = booking.createBooking(root, input(), patient, NOW);
  assert.equal(appointment.visitType, "home_service");
  booking.updateBooking(root, appointment.id, { status: "approved" }, admin, NOW + 1000, "decision");
  assert.equal(appointment.status, "approved");
  assert.equal(appointment.destinationFloor, "");
  assert.equal(appointment.destinationRoom, "");
  assert.equal(Object.keys(root.queueEntries || {}).length, 0);
  const notice = root.notifications[`appointment_destination_${appointment.id}`];
  assert.match(notice.message, /home-service.*approved/);
  assert.doesNotMatch(notice.message, /when your queue number is called|Destination:/);
  booking.updateBooking(root, appointment.id, { status: "in_progress" }, admin, NOW + 2000, "decision");
  booking.updateBooking(root, appointment.id, { status: "completed" }, admin, NOW + 3000, "decision");
  assert.equal(Object.keys(root.queueEntries || {}).length, 0);
  assert.equal(appointment.completedAt, new Date(NOW + 3000).toISOString());
});

function seed() {
  return {
    users: {
      patient_a: { fullName: "Registered Patient", role: "patient", email: "patient-a@example.invalid" },
      patient_b: { fullName: "Another Patient", role: "patient", email: "patient-b@example.invalid" },
      admin_a: { role: "admin", fullName: "Clinic Admin" },
    },
    patientProfiles: { patient_a: { fullName: "Saved Profile Name" } },
    appointments: {},
  };
}

function input(id = "appointment_1", time = "07:00", serviceName = SERVICE) {
  return { id, serviceName, scheduledAt: `${DAY}T${time}:00+08:00`, patientName: "Spoofed Name", email: "other@example.invalid", notes: "Clinic visit" };
}

function oneSlot(capacity = 2, extra = {}) {
  return [{ startTime: "07:00", endTime: "08:00", capacity, isBreak: false, closed: false, ...extra }];
}

function save(root, slots, revision = 0, serviceName = SERVICE) {
  return booking.saveSchedule(root, { serviceName, date: DAY, slots, revision }, admin, NOW);
}

test("service schedules remain isolated, using a stable normalized service key", () => {
  const root = seed();
  save(root, oneSlot(1));
  booking.createBooking(root, input(), patient, NOW);
  const lab = booking.listSlots(root, SERVICE, DAY, NOW);
  const ecg = booking.listSlots(root, "ECG", DAY, NOW);
  assert.equal(lab.slots[0].remaining, 0);
  assert.equal(lab.slots[0].status, "full");
  assert.equal(ecg.slots[0].remaining, 2);
  assert.equal(booking.serviceKey(" Complete  Laboratory "), booking.serviceKey("complete laboratory"));
});

test("Philippine opening and START time boundaries mark past slots unavailable", () => {
  const root = seed();
  const before = booking.listSlots(root, SERVICE, DAY, Date.parse(`${DAY}T06:59:59+08:00`));
  const atStart = booking.listSlots(root, SERVICE, DAY, Date.parse(`${DAY}T07:00:00+08:00`));
  assert.equal(before.slots[0].status, "available");
  assert.equal(atStart.slots[0].status, "unavailable");
  assert.throws(() => booking.createBooking(root, input(), patient, Date.parse(`${DAY}T07:00:00+08:00`)), { code: "SLOT_EXPIRED" });
  assert.equal(booking.defaultSlots("2026-09-13").at(-1).endTime, "16:00");
  assert.equal(booking.defaultSlots(DAY).at(-1).endTime, "17:00");
});

test("breaks remain identifiable for patients to hide and cannot accept bookings", () => {
  const root = seed();
  const lunch = booking.listSlots(root, SERVICE, DAY, NOW).slots.find((slot) => slot.startTime === "12:00");
  assert.equal(lunch.isBreak, true);
  assert.equal(lunch.status, "unavailable");
  assert.throws(() => booking.createBooking(root, input("lunch", "12:00"), patient, NOW), { code: "SLOT_UNAVAILABLE" });
  save(root, oneSlot(2, { closed: true }));
  assert.throws(() => booking.createBooking(root, input(), patient, NOW), { code: "SLOT_UNAVAILABLE" });
});

test("saved profile and verified owner override request-supplied patient identity", () => {
  const root = seed();
  const appointment = booking.createBooking(root, { ...input(), userId: "patient_b" }, patient, NOW);
  assert.equal(appointment.userId, patient.uid);
  assert.equal(appointment.patientName, "Saved Profile Name");
  assert.equal(appointment.email, patient.email);
});

test("idempotent retry succeeds after capacity fills without creating a second reservation", () => {
  const root = seed();
  save(root, oneSlot(1));
  const first = booking.createBooking(root, input(), patient, NOW);
  const retry = booking.createBooking(root, input(), patient, NOW);
  assert.deepEqual(retry, first);
  assert.equal(Object.keys(root.appointments).length, 1);
  assert.equal(booking.listSlots(root, SERVICE, DAY, NOW).slots[0].bookedCount, 1);
  assert.throws(() => booking.createBooking(root, input("appointment_2"), {...patient,uid:"patient_b"}, NOW), { code: "SLOT_FULL" });
});

test("patient cancellation verifies owner and releases exactly one reservation", () => {
  const root = seed();
  save(root, oneSlot(1));
  booking.createBooking(root, input(), patient, NOW);
  assert.throws(() => booking.updateBooking(root, "appointment_1", { reason: "Not mine" }, { ...patient, uid: "patient_b" }, NOW, "cancel"), { code: "BOOKING_FORBIDDEN" });
  booking.updateBooking(root, "appointment_1", { reason: "Changed plan" }, patient, NOW, "cancel");
  assert.equal(booking.listSlots(root, SERVICE, DAY, NOW).slots[0].remaining, 1);
  booking.updateBooking(root, "appointment_1", { reason: "Retry" }, patient, NOW, "cancel");
  assert.equal(booking.listSlots(root, SERVICE, DAY, NOW).slots[0].remaining, 1);
});

test("legacy RTDB appointments count once; cancellation frees capacity; other services do not count", () => {
  const root = seed();
  root.appointments.legacy = { id: "legacy", userId: "legacy_patient", reason: SERVICE, scheduledAt: `${DAY}T07:00:00+08:00`, status: "confirmed" };
  root.appointments.other = { ...root.appointments.legacy, id: "other", reason: "ECG" };
  save(root, oneSlot(2));
  booking.createBooking(root, input(), patient, NOW);
  assert.equal(booking.listSlots(root, SERVICE, DAY, NOW).slots[0].bookedCount, 2);
  root.appointments.legacy.status = "cancelled";
  assert.equal(booking.listSlots(root, SERVICE, DAY, NOW).slots[0].bookedCount, 1);
});

test("admin changes use optimistic revision, reject overlap and capacity below booked count", () => {
  const root = seed();
  assert.equal(save(root, oneSlot(2)).revision, 1);
  booking.createBooking(root, { ...input(), userId: patient.uid }, admin, NOW);
  booking.createBooking(root, { ...input("appointment_2"), userId: "patient_b" }, admin, NOW);
  assert.throws(() => save(root, oneSlot(3), 0), { code: "SCHEDULE_CONFLICT" });
  assert.throws(() => save(root, oneSlot(1), 1), { code: "SLOT_HAS_BOOKINGS" });
  assert.throws(() => save(root, oneSlot(2, { isBreak: true }), 1), { code: "SLOT_HAS_BOOKINGS" });
  assert.throws(() => booking.validateSlots([...oneSlot(2), { ...oneSlot(2)[0], startTime: "07:30", endTime: "08:30" }]), /overlap/);
  assert.equal(save(root, oneSlot(3), 1).slots[0].remaining, 1);
});

test("removing booked intervals preserves them as closed; removing empty ones works", () => {
  const root = seed();
  save(root, oneSlot(2));
  booking.createBooking(root, input(), patient, NOW);
  const retained = save(root, [], 1);
  assert.equal(retained.slots.length, 1);
  assert.equal(retained.slots[0].closed, true);
  assert.equal(retained.slots[0].bookedCount, 1);
  booking.updateBooking(root, "appointment_1", {}, patient, NOW, "cancel");
  const empty = save(root, [], 2);
  assert.deepEqual(empty.slots, []);
});

test("admin rescheduling enforces target capacity and atomically moves availability", () => {
  const root = seed();
  // This test exercises an explicitly configured older hourly schedule.
  save(root, booking.defaultSlots(DAY));
  booking.createBooking(root, { ...input(), userId: patient.uid }, admin, NOW);
  booking.createBooking(root, { ...input("appointment_2", "08:00"), userId: "patient_b" }, admin, NOW);
  booking.createBooking(root, { ...input("appointment_3", "08:00"), userId: "patient_c" }, admin, NOW);
  assert.throws(() => booking.updateBooking(root, "appointment_1", { scheduledAt: `${DAY}T08:00:00+08:00` }, admin, NOW, "schedule"), { code: "SLOT_FULL" });
  booking.updateBooking(root, "appointment_1", { scheduledAt: `${DAY}T09:00:00+08:00`, destinationFloor: "2nd Floor", destinationRoom: "Room 101" }, admin, NOW, "schedule");
  const slots = booking.listSlots(root, SERVICE, DAY, NOW).slots;
  assert.equal(slots.find((slot) => slot.startTime === "07:00").bookedCount, 0);
  assert.equal(slots.find((slot) => slot.startTime === "09:00").bookedCount, 1);
});

// Request-level fixture: no Firebase SDK, credentials, sockets, network, or clinic data.
// The fake database serializes transactions just as the RTDB commit contract requires.
function requestFixture(initial = seed(), legacy = {}, coldCache = null) {
  let state = structuredClone(initial);
  let pending = Promise.resolve();
  const listeners = new Set();
  const snapshot = (value) => ({ val: () => structuredClone(value) });
  const database = {
    ref(path = "") {
      return {
        get: async () => snapshot(path ? path.split("/").reduce((value, key) => value?.[key], state) ?? null : state),
        on(event, callback) {
          assert.equal(path, "");
          assert.equal(event, "value");
          listeners.add(callback);
          queueMicrotask(() => { if (listeners.has(callback)) callback(snapshot(state)); });
        },
        off(event, callback) {
          assert.equal(event, "value");
          listeners.delete(callback);
        },
        transaction(update) {
          const run = pending.then(() => {
            // get() does not retain a root cache in the real Firebase SDK.
            // Aborting this first callback prevents its server-data retry.
            let next = update(structuredClone(listeners.size ? state : coldCache));
            if (next !== undefined && !listeners.size) next = update(structuredClone(state));
            if (next === undefined) return { committed: false, snapshot: snapshot(state) };
            state = structuredClone(next);
            return { committed: true, snapshot: snapshot(state) };
          });
          pending = run.then(() => undefined, () => undefined);
          return run;
        },
      };
    },
  };
  const routes = new Map();
  const app = Object.fromEntries(["get", "post", "patch"].map((method) => [method, (path, handler) => routes.set(`${method} ${path}`, handler)]));
  const bookingRoutes = registerBookingRoutes(app, {
    getFirebaseApp: () => ({}), getDatabase: () => database,
    loadLegacyAppointments: async () => structuredClone(legacy),
    getAuth: () => ({ verifyIdToken: async (token) => {
      if (!state.users[token]) throw new Error("invalid token");
      return { uid: token, email: state.users[token].email || "", role: state.users[token].role };
    } }),
    now: () => NOW,
  });
  return {
    read: () => structuredClone(state),
    listenerCount: () => listeners.size,
    processDueAppointments: () => bookingRoutes.processDueAppointments(),
    async request(method, path, body = {}, token = patient.uid, extras = {}) {
      const req = { body, params: {}, query: {}, headers: token ? { authorization: `Bearer ${token}` } : {}, ...extras };
      const response = { status: 200, body: undefined };
      const res = { set: () => res, status: (status) => { response.status = status; return res; }, json: (value) => { response.body = value; return res; } };
      const handler = routes.get(`${method} ${path}`);
      assert.ok(handler, `${method} ${path} is registered`);
      await handler(req, res);
      return response;
    },
  };
}

test("patient cancellation commits one staff alert with its appointment and rejects foreign owners", async () => {
  const root = seed();
  const appointment = booking.createBooking(root, input(), patient, NOW);
  const fixture = requestFixture(root);
  const request = (token = patient.uid) => fixture.request("post", "/api/booking/appointments/:appointmentId/cancel",
    { reason: "Patient changed plans" }, token, { params: { appointmentId: appointment.appointmentNumber } });
  const denied = await request("patient_b");
  assert.equal(denied.status, 403);
  assert.deepEqual(fixture.read(), root);
  const results = await Promise.all([request(), request()]);
  assert.ok(results.every(result => result.status === 200));
  const saved = fixture.read();
  const notices = Object.values(saved.notifications).filter(notice => notice.type === "appointment_cancelled" && notice.userId === "desktop-staff");
  assert.equal(notices.length, 1);
  assert.equal(notices[0].referenceId, appointment.id);
  assert.equal(notices[0].isRead, false);
  assert.match(notices[0].message, /Saved Profile Name/);
  assert.match(notices[0].message, /Patient changed plans/);
  assert.equal(saved.appointments[appointment.id].status, "cancelled");
  assert.equal(saved.appointments[appointment.id].cancelledAt, notices[0].createdAt);
  assert.equal(Object.keys(saved.queueEntries || {}).length, 0);
});

test("cancel and complete succeed with an initially empty or partial transaction cache", async () => {
  for (const coldCache of [null, { users: { admin_a: { role: "admin" } } }]) {
    for (const action of [
      { method: "post", path: "/api/booking/appointments/:appointmentId/cancel", status: "cancelled", token: patient.uid },
      { method: "patch", path: "/api/staff/appointments/:appointmentId/decision", status: "cancelled", token: admin.uid },
      { method: "patch", path: "/api/staff/appointments/:appointmentId/decision", status: "completed", token: admin.uid },
    ]) {
      const root = seed();
      const appointment = booking.createBooking(root, input(), patient, NOW);
      const fixture = requestFixture(root, {}, coldCache);
      const response = await fixture.request(action.method, action.path, { status: action.status }, action.token, {
        params: { appointmentId: appointment.appointmentNumber },
      });
      assert.equal(response.status, 200, JSON.stringify(response.body));
      assert.equal(fixture.read().appointments[appointment.id].status, action.status);
      assert.equal(Object.keys(fixture.read().appointments).length, 1);
      assert.equal(fixture.listenerCount(), 0, "finished requests must release the root listener");
    }
  }
});

test("a genuinely missing appointment is rejected without writes or leaked listeners", async () => {
  const fixture = requestFixture();
  const before = fixture.read();
  const response = await fixture.request("patch", "/api/staff/appointments/:appointmentId/decision", { status: "completed" }, admin.uid, {
    params: { appointmentId: "missing_appointment" },
  });
  assert.equal(response.status, 404);
  assert.equal(response.body.code, "APPOINTMENT_NOT_FOUND");
  assert.deepEqual(fixture.read(), before);
  assert.equal(fixture.listenerCount(), 0);
});

test("concurrent last-seat requests produce one success and one conflict", async () => {
  const root = seed();
  save(root, oneSlot(1));
  const fixture = requestFixture(root);
  const results = await Promise.all([
    fixture.request("post", "/api/booking/appointments", input("first")),
    fixture.request("post", "/api/booking/appointments", input("second"), "patient_b"),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.equal(results.find((result) => result.status === 409).body.code, "SLOT_FULL");
  assert.equal(Object.keys(fixture.read().appointments).length, 1);
});

test("concurrent identical retries keep one appointment and return matching success", async () => {
  const root = seed();
  save(root, oneSlot(1));
  const fixture = requestFixture(root);
  const results = await Promise.all([
    fixture.request("post", "/api/booking/appointments", input()),
    fixture.request("post", "/api/booking/appointments", input()),
  ]);
  assert.deepEqual(results.map((result) => result.status), [201, 201]);
  assert.equal(Object.keys(fixture.read().appointments).length, 1);
});

test("request auth blocks anonymous access and patient schedule edits without database changes", async () => {
  const fixture = requestFixture();
  const before = fixture.read();
  const anonymous = await fixture.request("get", "/api/booking/slots", {}, "", { query: { service: SERVICE, date: DAY } });
  assert.equal(anonymous.status, 401);
  const denied = await fixture.request("post", "/api/booking/schedule", { serviceName: SERVICE, date: DAY, revision: 0, slots: oneSlot(4) });
  assert.equal(denied.status, 403);
  assert.deepEqual(fixture.read(), before);
  const allowed = await fixture.request("post", "/api/booking/schedule", { serviceName: SERVICE, date: DAY, revision: 0, slots: oneSlot(4) }, "admin_a");
  assert.equal(allowed.status, 200);
  assert.equal(allowed.body.revision, 1);
});

test("request availability exposes only aggregate counts, never patient identities", async () => {
  const root = seed();
  booking.createBooking(root, input(), patient, NOW);
  const fixture = requestFixture(root);
  const response = await fixture.request("get", "/api/booking/slots", {}, patient.uid, { query: { service: SERVICE, date: DAY } });
  assert.equal(response.status, 200);
  assert.equal(response.body.slots[0].bookedCount, 1);
  assert.equal(JSON.stringify(response.body).includes("Saved Profile Name"), false);
  assert.equal(JSON.stringify(response.body).includes(patient.email), false);
  assert.equal(JSON.stringify(response.body).includes("patient_a"), false);
});

test("staff create uses the same capacity enforcement as patient booking", async () => {
  const root = seed();
  save(root, oneSlot(1));
  booking.createBooking(root, input(), patient, NOW);
  const fixture = requestFixture(root);
  const response = await fixture.request("post", "/api/staff/appointments", { ...input("staff_new"), userId: "patient_b" }, "admin_a");
  assert.equal(response.status, 409);
  assert.equal(response.body.code, "SLOT_FULL");
});

test("legacy Firestore-only bookings count and import on a confirmed write without replacing RTDB", async () => {
  const root = seed();
  save(root, booking.defaultSlots(DAY));
  const legacy = {
    legacy_only: { id: "legacy_only", source: "mobile", userId: "legacy_patient", patientName: "Legacy Patient", serviceName: SERVICE, scheduledAt: `${DAY}T07:00:00+08:00`, status: "confirmed" },
    stale_copy: { id: "stale_copy", userId: patient.uid, serviceName: SERVICE, scheduledAt: `${DAY}T07:00:00+08:00`, status: "confirmed" },
  };
  root.appointments.stale_copy = { ...legacy.stale_copy, status: "cancelled" };
  const fixture = requestFixture(root, legacy);
  const read = await fixture.request("get", "/api/booking/slots", {}, patient.uid, { query: { service: SERVICE, date: DAY } });
  assert.equal(read.body.slots[0].bookedCount, 1);
  assert.equal(fixture.read().appointments.legacy_only, undefined, "Availability reads do not migrate data");
  const created = await fixture.request("post", "/api/booking/appointments", input("appointment_1", "09:00"));
  assert.equal(created.status, 201);
  assert.equal(fixture.read().appointments.legacy_only.id, "legacy_only");
  assert.equal(fixture.read().appointments.stale_copy.status, "cancelled");
  const full = await fixture.request("post", "/api/booking/appointments", input("too_many"), "patient_b");
  assert.equal(full.status, 409);
  assert.equal(full.body.code, "SLOT_FULL");
});

test("clinic booking retains ordered services while home bookings permit just one service",()=>{
  const root=seed();
  root.services={lab:{service_name:SERVICE,name:SERVICE,status:"active",floor:"2nd Floor",room:"Lab"},ecg:{service_name:"ECG",name:"ECG",status:"active",floor:"2nd Floor",room:"ECG Room"}};
  const request={...input(),userId:patient.uid,visitType:"clinic",serviceIds:["lab","ecg"]};
  assert.throws(()=>booking.createBooking(root,request,patient,NOW),{code:"HOME_SERVICE_SINGLE_SERVICE"});
  const created=booking.createBooking(root,request,admin,NOW);
  assert.deepEqual(created.serviceIds,["lab","ecg"]);
  assert.deepEqual(Object.values(root.appointmentServices).map(s=>s.sequence_number),[1,2]);
  booking.createBooking(root,request,admin,NOW);
  assert.equal(Object.keys(root.appointmentServices).length,2);
  assert.throws(()=>booking.createBooking(root,{...request,serviceIds:["lab"]},admin,NOW),{code:"APPOINTMENT_CONFLICT"});
  booking.updateBooking(root, created.id, { status: "completed" }, admin, NOW, "status");
  assert.equal(created.status, "completed");
  assert.ok(Object.values(root.appointmentServices).every((step) => step.completed_at));
});

test("an active catalog service stored with service_name can be booked", () => {
  const root = seed();
  root.services = {
    custom: {
      service_name: "Custom Wellness Service",
      status: "active",
      floor: "1st Floor",
      room: "Wellness Room",
    },
  };

  const appointment = booking.createBooking(
    root,
    input("custom_service", "07:00", "Custom Wellness Service"),
    patient,
    NOW,
  );

  assert.equal(appointment.serviceName, "Custom Wellness Service");
});

test("patient reschedule requests use the booking API and retain the current reservation", async () => {
  const root = seed();
  save(root, booking.defaultSlots(DAY));
  booking.createBooking(root, input(), patient, NOW);
  const fixture = requestFixture(root);

  const response = await fixture.request(
    "post",
    "/api/booking/appointments/:appointmentId/reschedule",
    { requestedScheduledAt: `${DAY}T09:00:00+08:00` },
    patient.uid,
    { params: { appointmentId: "appointment_1" } },
  );

  assert.equal(response.status, 200);
  const appointment = fixture.read().appointments.appointment_1;
  assert.equal(appointment.status, "reschedule_requested");
  assert.equal(appointment.appointmentStatus, "reschedule_requested");
  assert.equal(appointment.scheduledAt, new Date(`${DAY}T07:00:00+08:00`).toISOString());
  assert.equal(appointment.requestedScheduledAt, new Date(`${DAY}T09:00:00+08:00`).toISOString());
  assert.equal(appointment.rescheduleAutoApproveAt, new Date(NOW + 15 * 60 * 1000).toISOString());
  assert.match(fixture.read().notifications.reschedule_request_appointment_1.message, /Approve or update it within 15 minutes/);

  const slots = booking.listSlots(fixture.read(), SERVICE, DAY, NOW).slots;
  assert.equal(slots.find((slot) => slot.startTime === "07:00").bookedCount, 1);
  assert.equal(slots.find((slot) => slot.startTime === "08:00").bookedCount, 0);

  const forbidden = await fixture.request(
    "post",
    "/api/booking/appointments/:appointmentId/reschedule",
    { requestedScheduledAt: `${DAY}T09:00:00+08:00` },
    "patient_b",
    { params: { appointmentId: "appointment_1" } },
  );
  assert.equal(forbidden.status, 403);
});

test("patient appointment aliases resolve to the canonical RTDB record for reschedule and cancellation", async () => {
  const root = seed();
  save(root, booking.defaultSlots(DAY));
  const created = booking.createBooking(root, input("embedded_client_id"), patient, NOW);
  const recordKey = "rtdb_push_record_42";
  const embeddedId = "embedded_client_id";
  const reference = "APT-ALIAS-42";

  // Old clients can retain the embedded id or patient-facing reference even
  // when the live RTDB node was written under a different push-style key.
  delete root.appointments[created.id];
  root.appointments[recordKey] = {
    ...created,
    id: embeddedId,
    appointmentId: embeddedId,
    appointmentNumber: reference,
    ref: reference,
  };
  const fixture = requestFixture(root);

  const rescheduled = await fixture.request(
    "post",
    "/api/booking/appointments/:appointmentId/reschedule",
    { requestedScheduledAt: `${DAY}T09:00:00+08:00` },
    patient.uid,
    { params: { appointmentId: embeddedId } },
  );

  assert.equal(rescheduled.status, 200);
  assert.equal(fixture.read().appointments[recordKey].status, "reschedule_requested");
  assert.equal(fixture.read().appointments[embeddedId], undefined);

  const cancelled = await fixture.request(
    "post",
    "/api/booking/appointments/:appointmentId/cancel",
    { reason: "Changed plan" },
    patient.uid,
    { params: { appointmentId: reference } },
  );

  assert.equal(cancelled.status, 200);
  const saved = fixture.read().appointments[recordKey];
  assert.equal(saved.status, "cancelled");
  assert.equal(saved.appointmentStatus, "cancelled");
  assert.equal(fixture.read().appointments[reference], undefined);
  assert.ok(Object.keys(fixture.read().auditLogs).some((id) => id.startsWith(`booking_reschedule_requested_${recordKey}_`)));
  assert.ok(Object.keys(fixture.read().auditLogs).some((id) => id.startsWith(`booking_cancel_${recordKey}_`)));
});

test("an unanswered reschedule request is automatically approved after 15 minutes", () => {
  const root = seed();
  save(root, booking.defaultSlots(DAY));
  const appointment = booking.createBooking(root, input(), patient, NOW);
  booking.requestBookingReschedule(root, appointment.id, { requestedScheduledAt: `${DAY}T09:00:00+08:00` }, patient, NOW);

  assert.deepEqual(booking.autoApproveExpiredRescheduleRequests(root, NOW + 14 * 60 * 1000), []);
  assert.equal(appointment.status, "reschedule_requested");

  assert.deepEqual(booking.autoApproveExpiredRescheduleRequests(root, NOW + 15 * 60 * 1000), [appointment.id]);
  assert.equal(appointment.status, "scheduled");
  assert.equal(appointment.appointmentDate, DAY);
  assert.equal(appointment.startTime, "09:00");
  assert.equal(appointment.requestedScheduledAt, undefined);
  assert.match(root.notifications[`reschedule_auto_approved_${appointment.id}`].message, /automatically approved after 15 minutes/);
});

test("automatic reschedule approval excludes the canonical RTDB record for an embedded appointment ID", () => {
  const root = seed();
  save(root, oneSlot(1));
  const created = booking.createBooking(root, input("embedded_auto_id"), patient, NOW);
  const recordKey = "rtdb_auto_record_42";
  delete root.appointments[created.id];
  root.appointments[recordKey] = { ...created, id: "embedded_auto_id", appointmentId: "embedded_auto_id" };

  // Requesting the same slot is valid only when this exact RTDB record is
  // excluded from capacity checks. The scheduled auto-approval must use the
  // node key too, not the embedded client ID.
  booking.requestBookingReschedule(root, "embedded_auto_id", { requestedScheduledAt: `${DAY}T07:00:00+08:00` }, patient, NOW);
  assert.deepEqual(booking.autoApproveExpiredRescheduleRequests(root, NOW + 15 * 60 * 1000), ["embedded_auto_id"]);
  assert.equal(root.appointments[recordKey].status, "scheduled");
  assert.equal(root.appointments.embedded_auto_id, undefined);
  assert.ok(Object.keys(root.auditLogs).some((id) => id.startsWith(`booking_reschedule_auto_approved_${recordKey}_`)));
});

test("approved appointments receive one reminder during the hour before the visit", () => {
  const root = seed();
  const appointment = booking.createBooking(root, input(), patient, NOW);
  booking.updateBooking(root, appointment.id, {
    status: "approved", destinationFloor: "2nd Floor", destinationRoom: "Lab",
  }, admin, NOW, "decision");

  assert.deepEqual(booking.processDueAppointmentEvents(root, NOW - 1), { reminded: [], expired: [] });
  assert.deepEqual(booking.processDueAppointmentEvents(root, NOW), { reminded: [appointment.id], expired: [] });
  const reminders = Object.values(root.notifications).filter((item) => item.title === "Appointment starts soon");
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].userId, patient.uid);
  assert.equal(reminders[0].referenceId, appointment.id);
  assert.match(reminders[0].message, /home-service appointment.*keep your phone available/i);
  assert.deepEqual(booking.processDueAppointmentEvents(root, NOW + 1), { reminded: [], expired: [] });
  assert.equal(Object.values(root.notifications).filter((item) => item.title === "Appointment starts soon").length, 1);
});

test("the scheduled worker persists one reminder through the booking transaction", async () => {
  const root = seed();
  const appointment = booking.createBooking(root, input(), patient, NOW);
  booking.updateBooking(root, appointment.id, {
    status: "approved", destinationFloor: "2nd Floor", destinationRoom: "Lab",
  }, admin, NOW, "decision");
  const fixture = requestFixture(root);

  assert.deepEqual(await fixture.processDueAppointments(), { reminded: [appointment.id], expired: [] });
  assert.deepEqual(await fixture.processDueAppointments(), { reminded: [], expired: [] });
  assert.equal(Object.values(fixture.read().notifications).filter((item) => item.title === "Appointment starts soon").length, 1);
  assert.equal(fixture.listenerCount(), 0);
});

test("appointments pending clinic approval do not receive a visit reminder", () => {
  const root = seed();
  booking.createBooking(root, input(), patient, NOW);
  assert.deepEqual(booking.processDueAppointmentEvents(root, NOW), { reminded: [], expired: [] });
  assert.equal(Object.values(root.notifications).filter((item) => item.title === "Appointment starts soon").length, 0);
});

test("an unconfirmed past-day request expires and lets the patient book a new date", () => {
  const root = seed();
  const original = booking.createBooking(root, input(), patient, NOW);
  const nextDay = Date.parse("2026-09-10T00:00:00+08:00");
  assert.deepEqual(booking.processDueAppointmentEvents(root, nextDay), { reminded: [], expired: [original.id] });
  assert.equal(original.status, "expired");
  assert.match(Object.values(root.notifications).find((item) => item.title === "Appointment expired").message, /before confirmation/);

  const replacement = booking.createBooking(root, {
    ...input("appointment_2"), scheduledAt: "2026-09-10T07:00:00+08:00",
  }, patient, nextDay);
  assert.equal(replacement.status, "pending");
});

test("a missed approved appointment expires at the next Manila midnight and releases its queue and slot", () => {
  const root = seed();
  save(root, oneSlot(1));
  const appointment = booking.createBooking(root, input(), patient, NOW);
  Object.assign(appointment, { bookingSource: "desktop", booking_source: "desktop", source: "desktop", visitType: "clinic" });
  booking.updateBooking(root, appointment.id, {
    status: "approved", destinationFloor: "2nd Floor", destinationRoom: "Lab",
  }, admin, NOW, "decision");
  assert.equal(booking.listSlots(root, SERVICE, DAY, NOW).slots[0].bookedCount, 1);
  const queueEntry = Object.values(root.queueEntries)[0];
  assert.equal(queueEntry.status, "waiting");

  const beforeMidnight = Date.parse(`${DAY}T23:59:59+08:00`);
  const midnight = Date.parse("2026-09-10T00:00:00+08:00");
  assert.deepEqual(booking.processDueAppointmentEvents(root, beforeMidnight), { reminded: [], expired: [] });
  assert.equal(appointment.status, "approved");
  assert.deepEqual(booking.processDueAppointmentEvents(root, midnight), { reminded: [], expired: [appointment.id] });
  assert.equal(appointment.status, "expired");
  assert.equal(appointment.appointmentStatus, "expired");
  assert.equal(appointment.expiredAt, new Date(midnight).toISOString());
  assert.equal(queueEntry.status, "cancelled");
  assert.equal(booking.listSlots(root, SERVICE, DAY, NOW).slots[0].bookedCount, 0);
  const notices = Object.values(root.notifications).filter((item) => item.title === "Appointment expired");
  assert.equal(notices.length, 1);
  assert.equal(notices[0].userId, patient.uid);
  assert.equal(notices[0].referenceId, appointment.id);
  assert.deepEqual(booking.processDueAppointmentEvents(root, midnight + 1000), { reminded: [], expired: [] });
  assert.equal(Object.values(root.notifications).filter((item) => item.title === "Appointment expired").length, 1);
});

test("checked-in appointments and appointments already in service never expire", () => {
  const root = seed();
  save(root, booking.defaultSlots(DAY));
  const checkedIn = booking.createBooking(root, input(), patient, NOW);
  Object.assign(checkedIn, { bookingSource: "desktop", booking_source: "desktop", source: "desktop", visitType: "clinic" });
  booking.updateBooking(root, checkedIn.id, {
    status: "approved", destinationFloor: "2nd Floor", destinationRoom: "Lab",
  }, admin, NOW, "decision");
  booking.updateBooking(root, checkedIn.id, { status: "checked_in" }, admin, NOW + 1, "decision");

  const serving = booking.createBooking(root, input("appointment_2", "09:00"), { ...patient, uid: "patient_b" }, NOW);
  Object.assign(serving, { bookingSource: "desktop", booking_source: "desktop", source: "desktop", visitType: "clinic" });
  booking.updateBooking(root, serving.id, {
    status: "approved", destinationFloor: "2nd Floor", destinationRoom: "Lab",
  }, admin, NOW, "decision");
  const servingEntry = Object.values(root.queueEntries).find((entry) => entry.appointmentId === serving.id);
  assert.ok(servingEntry);
  servingEntry.status = "in_service";

  assert.deepEqual(booking.processDueAppointmentEvents(root, Date.parse("2026-09-10T00:00:00+08:00")), { reminded: [], expired: [] });
  assert.equal(checkedIn.status, "checked_in");
  assert.equal(serving.status, "approved");
  assert.equal(servingEntry.status, "in_service");
});

test("a future reschedule request is not expired when the original visit day ends", () => {
  const root = seed();
  const appointment = booking.createBooking(root, input(), patient, NOW);
  booking.requestBookingReschedule(root, appointment.id, {
    requestedScheduledAt: "2026-09-10T07:00:00+08:00",
  }, patient, NOW);

  assert.deepEqual(booking.processDueAppointmentEvents(root, Date.parse("2026-09-10T00:00:00+08:00")), { reminded: [], expired: [] });
  assert.equal(appointment.status, "reschedule_requested");
  assert.deepEqual(booking.processDueAppointmentEvents(root, Date.parse("2026-09-11T00:00:00+08:00")), { reminded: [], expired: [appointment.id] });
  assert.equal(appointment.status, "expired");
});

test("patients cannot cancel an expired appointment", () => {
  const root = seed();
  const appointment = booking.createBooking(root, input(), patient, NOW);
  booking.processDueAppointmentEvents(root, Date.parse("2026-09-10T00:00:00+08:00"));

  assert.throws(() => booking.updateBooking(root, appointment.id, { reason: "Too late" }, patient, NOW, "cancel"), {
    code: "APPOINTMENT_EXPIRED",
  });
  assert.equal(appointment.status, "expired");
});

test("patient reschedule requests reject already-approved legacy appointments", async () => {
  const legacy = {
    legacy_appointment: {
      id: "legacy_appointment",
      userId: patient.uid,
      patientName: "Saved Profile Name",
      serviceName: SERVICE,
      scheduledAt: `${DAY}T07:00:00+08:00`,
      status: "confirmed",
    },
  };
  const fixture = requestFixture(seed(), legacy);

  const response = await fixture.request(
    "post",
    "/api/booking/appointments/:appointmentId/reschedule",
    { requestedScheduledAt: `${DAY}T09:00:00+08:00` },
    patient.uid,
    { params: { appointmentId: "legacy_appointment" } },
  );

  assert.equal(response.status, 409);
  assert.equal(response.body.code, "APPOINTMENT_LOCKED");
  assert.match(response.body.error, /already been approved/i);
  assert.equal(fixture.read().appointments.legacy_appointment, undefined, "A rejected legacy request does not change the saved appointment data");
});
