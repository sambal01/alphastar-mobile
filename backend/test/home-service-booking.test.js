"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { registerBookingRoutes, __test: booking } = require("../src/scheduling-routes");
const DAY = "2027-02-10", NOW = Date.parse(DAY + "T06:00:00+08:00"), SERVICE = "Anti-Rabies Vaccine";
const admin = { uid: "admin", role: "admin", isStaff: true };
const actor = uid => ({ uid, role: "patient", isStaff: false });
const input = (id, serviceName = SERVICE, date = DAY) => ({ id, serviceName, scheduledAt: date + "T07:00:00+08:00" });
function seed() { return { users: Object.fromEntries(["admin", "staff", ...Array.from({length: 10}, (_, i) => "p" + i)].map(uid => [uid, { role: uid === "admin" ? "admin" : uid === "staff" ? "staff" : "patient" }])), appointments: {} }; }
const availability = (root, service = SERVICE, date = DAY, exclude = "") => booking.listSlots(root, service, date, NOW, true, exclude);
const save = (root, slots, revision = 0) => booking.saveSchedule(root, { serviceName: SERVICE, date: DAY, mode: "home_service", slots, revision }, admin, NOW);
test("the shared Vaccination Services catalog name is recognized by both backends", () => {
  const root = seed(); root.services = { vaccination_services: { service_name: "Vaccination Services", status: "active" } };
  const saved = booking.createBooking(root, input("vaccination-request", "Vaccination Services"), actor("p0"), NOW);
  assert.equal(saved.endTime, "10:00"); assert.equal(saved.visitType, "home_service");
});
test("home default is one 7 AM–10 AM window with 3 shared daily places; clinic schedule stays unchanged", () => {
  const root = seed(), info = availability(root);
  assert.equal(info.slots.length, 1); assert.equal(info.slots[0].startTime, "07:00"); assert.equal(info.slots[0].endTime, "10:00");
  assert.equal(info.dailyCapacity, 3); assert.equal(info.dailyRemaining, 3);
  assert.equal(booking.listSlots(root, SERVICE, DAY, NOW).slots.length > 1, true);
});
test("three patients across different home services fill every service for that day; retry stays idempotent", () => {
  const root = seed(), services = [SERVICE, "Check-Up Bata-Matanda", "Anti-Tetanus Toxoid"];
  services.forEach((service, i) => booking.createBooking(root, input("a" + i, service), actor("p" + i), NOW));
  const before = JSON.stringify(root);
  assert.equal(availability(root, "ECG").dailyBookedCount, 3); assert.equal(availability(root, "ECG").slots[0].status, "full");
  assert.throws(() => booking.createBooking(root, input("fourth", "ECG"), actor("p4"), NOW), { code: "HOME_SERVICE_DAY_FULL" });
  assert.equal(JSON.stringify(root), before);
  booking.createBooking(root, input("a0"), actor("p0"), NOW);
  assert.equal(Object.keys(root.appointments).length, 3);
  assert.equal(availability(root, SERVICE, "2027-02-11").dailyRemaining, 3);
});
test("cancellation and expiry release seats; completed visits still count, clinic tickets do not", () => {
  const root = seed();
  const one = booking.createBooking(root, input("a0"), actor("p0"), NOW);
  booking.createBooking(root, input("a1", "ECG"), actor("p1"), NOW);
  booking.createBooking(root, input("a2", "2D Echo"), actor("p2"), NOW);
  booking.updateBooking(root, one.id, {}, actor("p0"), NOW, "cancel");
  assert.equal(availability(root).dailyRemaining, 1);
  root.appointments.a1.status = "expired"; root.appointments.a1.appointmentStatus = "expired";
  root.appointments.a2.status = "completed";
  root.appointments.clinic = { source: "desktop", visitType: "clinic", serviceName: SERVICE, scheduledAt: DAY + "T07:00:00+08:00", status: "approved" };
  root.appointments.deleted = { ...root.appointments.a2, deleted: true };
  assert.equal(availability(root).dailyBookedCount, 1); assert.equal(availability(root).dailyRemaining, 2);
});
test("extra time slots cannot multiply the daily limit, and saved reservations are retained when closed", () => {
  const root = seed();
  const rows = [{ startTime: "07:00", endTime: "08:00", capacity: 3, isBreak: false, closed: false }, { startTime: "08:00", endTime: "10:00", capacity: 3, isBreak: false, closed: false }];
  save(root, rows);
  for (let i = 0; i < 3; i++) booking.createBooking(root, input("a" + i), actor("p" + i), NOW);
  assert.equal(availability(root).slots[1].status, "full");
  assert.throws(() => booking.createBooking(root, { ...input("fourth"), scheduledAt: DAY + "T08:00:00+08:00" }, actor("p4"), NOW), { code: "HOME_SERVICE_DAY_FULL" });
  const result = save(root, [], 1); assert.equal(result.slots.length, 1); assert.equal(result.slots[0].closed, true); assert.equal(result.slots[0].bookedCount, 3);
  assert.equal(Object.keys(root.appointments).length, 3);
  assert.throws(() => save(root, rows, 0), { code: "SCHEDULE_CONFLICT" });
  assert.throws(() => save(seed(), [{ ...rows[0], capacity: 4 }]), /at most 3/);
});
test("home reschedules recheck daily capacity and exclude only the moved canonical record", () => {
  const root = seed();
  for (let i = 0; i < 3; i++) booking.createBooking(root, input("a" + i), actor("p" + i), NOW);
  assert.equal(availability(root, SERVICE, DAY, "a0").dailyRemaining, 1);
  booking.updateBooking(root, "a0", { scheduledAt: DAY + "T07:00:00+08:00" }, admin, NOW, "schedule");
  const other = booking.createBooking(root, input("other", SERVICE, "2027-02-11"), actor("p4"), NOW);
  assert.throws(() => booking.updateBooking(root, other.id, { scheduledAt: DAY + "T07:00:00+08:00" }, admin, NOW, "schedule"), { code: "HOME_SERVICE_DAY_FULL" });
  assert.equal(other.appointmentDate, "2027-02-11");
});
function fixture() {
  let root = seed(), pending = Promise.resolve(); const handlers = new Map(), listeners = new Set();
  const snap = value => ({ val: () => structuredClone(value) });
  const database = { ref(path = "") { return {
    get: async () => snap(path ? path.split("/").reduce((value, key) => value?.[key], root) ?? null : root),
    on(_event, cb) { listeners.add(cb); queueMicrotask(() => cb(snap(root))); }, off(_event, cb) { listeners.delete(cb); },
    transaction(update) { const run = pending.then(() => { const value = update(structuredClone(root)); if (value === undefined) return { committed: false }; root = value; return { committed: true }; }); pending = run.catch(() => {}); return run; }
  }; } };
  const app = Object.fromEntries(["get","post","patch"].map(method => [method, (path, fn) => handlers.set(method + " " + path, fn)]));
  registerBookingRoutes(app, { getFirebaseApp: () => ({}), getDatabase: () => database, now: () => NOW,
    getAuth: () => ({ verifyIdToken: async uid => { if (!root.users[uid]) throw Error("invalid"); return { uid, role: root.users[uid].role }; } }) });
  return { read: () => root, async request(method, path, token = "p0", body = {}, query = {}) {
    const result = { status: 200 }; const res = { set() { return res; }, status(value) { result.status = value; return res; }, json(body) { result.body = body; return res; } };
    await handlers.get(method + " " + path)({ body, query, params: {}, headers: token ? { authorization: "Bearer " + token } : {} }, res); return result;
  } };
}
test("concurrent patients using different services get only three committed bookings", async () => {
  const f = fixture();
  const results = await Promise.all(Array.from({length: 10}, (_, i) => f.request("post", "/api/booking/appointments", "p" + i, input("a" + i, i % 2 ? SERVICE : "ECG"))));
  assert.equal(results.filter(row => row.status === 201).length, 3);
  assert.equal(results.filter(row => row.body.code === "HOME_SERVICE_DAY_FULL").length, 7);
  assert.equal(Object.keys(f.read().appointments).length, 3);
});
test("monthly calendar is aggregate-only, authenticated, gray/full after 3, and uses Philippine dates", async () => {
  const f = fixture();
  for (let i = 0; i < 3; i++) await f.request("post", "/api/booking/appointments", "p" + i, input("a" + i));
  const query = { service: SERVICE, month: "2027-02" };
  const result = await f.request("get", "/api/booking/calendar", "p0", {}, query);
  assert.equal(result.status, 200); assert.equal(result.body.days.length, 28);
  assert.equal(result.body.days.find(row => row.date === DAY).status, "full");
  assert.equal(result.body.days.find(row => row.date === "2027-02-11").remaining, 3);
  assert.doesNotMatch(JSON.stringify(result.body), /patientName|userId|scheduledAt|a0|p0/);
  assert.equal((await f.request("get", "/api/booking/calendar", "", {}, query)).status, 401);
  assert.equal((await f.request("get", "/api/booking/calendar", "p0", {}, { ...query, exclude: "a1" })).status, 403);
  const own = await f.request("get", "/api/booking/calendar", "p0", {}, { ...query, exclude: "a0" });
  assert.equal(own.body.days.find(row => row.date === DAY).remaining, 1);
  assert.equal((await f.request("get", "/api/booking/calendar", "p0", {}, { ...query, month: "2027-13" })).status, 400);
});
test("only Admin saves home slots, and custom home configuration leaves clinic schedules untouched", async () => {
  const f = fixture(), body = { mode: "home_service", serviceName: SERVICE, date: DAY, revision: 0, slots: [] };
  assert.equal((await f.request("post", "/api/booking/schedule", "staff", body)).status, 403);
  assert.equal((await f.request("post", "/api/booking/schedule", "admin", body)).status, 200);
  assert.equal(f.read().serviceSlotSchedules, undefined);
  const result = await f.request("get", "/api/booking/slots", "p0", {}, { mode: "home_service", service: SERVICE, date: DAY });
  assert.equal(result.body.slots.length, 0);
});
