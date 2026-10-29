"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), ts = require("typescript");
const { DAY, startBookingHttpFixture } = require("../backend/test/helpers/booking-http-fixture.cjs");
function mobileClient(fixture) {
  const source = fs.readFileSync(path.join(__dirname, "../src/lib/booking.ts"), "utf8"), module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    module, exports: module.exports, require: name => { assert.equal(name, "./firebase"); return { alphastarApiBaseUrlCandidates: [fixture.base] }; },
    fetch: fixture.fetch, AbortController, setTimeout, clearTimeout, Date,
  });
  return module.exports;
}
test("mobile HTTP client and real booking routes agree on a shared daily cap, full dates, cancellation and own-record rescheduling", async t => {
  const fixture = await startBookingHttpFixture(); t.after(() => fixture.close());
  const client = mobileClient(fixture), session = uid => ({ uid, idToken: uid });
  const service = "Anti-Rabies Vaccine", request = (id, serviceName, hour = 7) => ({ id, serviceName, scheduledAt: DAY + "T" + String(hour).padStart(2, "0") + ":00:00+08:00" });
  const initial = await client.loadBookingSlots(session("p0"), service, DAY);
  assert.equal(initial.dailyCapacity, 3); assert.equal(initial.slotCapacity, 1); assert.equal(initial.slots.length, 3);
  assert.equal(client.slotTimeLabel(initial.slots[0].startTime) + " to " + client.slotTimeLabel(initial.slots[0].endTime), "7:00 AM to 9:00 AM");
  for (const [index, name] of [service, "Vaccination Services", "Check-Up Bata-Matanda"].entries()) {
    await client.bookingRequest(session("p" + index), "/booking/appointments", request("a" + index, name, [7, 9, 13][index]));
    if (index === 0) {
      const otherService = await client.loadBookingSlots(session("p4"), "ECG", DAY);
      assert.equal(otherService.slots[0].status, "full");
      assert.equal(otherService.slots[1].status, "available");
      assert.equal(client.slotState(otherService.slots[0], DAY, Date.parse(DAY + "T06:00:00+08:00")), "full");
      await assert.rejects(client.bookingRequest(session("p4"), "/booking/appointments", request("blocked-hour", "ECG")), { code: "SLOT_FULL", status: 409 });
      const partlyBooked = await client.loadBookingCalendar(session("p4"), "ECG", DAY.slice(0, 7));
      assert.equal(partlyBooked.days.find(day => day.date === DAY).status, "available");
      assert.equal(partlyBooked.days.find(day => day.date === DAY).remaining, 2);
    }
  }
  const full = await client.loadBookingCalendar(session("p3"), service, DAY.slice(0, 7));
  assert.equal(full.days.find(day => day.date === DAY).status, "full");
  assert.equal((await client.loadBookingSlots(session("p3"), service, DAY)).slots[0].remaining, 0);
  await assert.rejects(client.bookingRequest(session("p3"), "/booking/appointments", request("a3", service)), { code: "HOME_SERVICE_DAY_FULL", status: 409 });
  await client.bookingRequest(session("p0"), "/booking/appointments", request("a0", service));
  assert.equal(Object.keys(fixture.read().appointments).length, 3, "A transport retry never consumes a fourth place");
  assert.equal((await client.loadBookingSlots(session("p0"), service, DAY, "a0")).dailyRemaining, 1);
  await assert.rejects(client.loadBookingCalendar(session("p3"), service, DAY.slice(0, 7), "a0"), { status: 403 });
  await client.bookingRequest(session("p0"), "/booking/appointments/a0/cancel", {});
  assert.equal((await client.loadBookingSlots(session("p3"), service, DAY)).dailyRemaining, 1);
  await client.bookingRequest(session("p3"), "/booking/appointments", request("a3", service));
  assert.equal((await client.loadBookingCalendar(session("p4"), "ECG", DAY.slice(0, 7))).days.find(day => day.date === DAY).status, "full");
  assert.ok(fixture.traffic.some(row => row.path === "/api/booking/slots" && row.status === 200));
  assert.ok(fixture.traffic.some(row => row.path === "/api/booking/appointments" && row.status === 409));
});
test("mobile real HTTP handling rejects old-backend availability and preserves server error codes", async t => {
  const fixture = await startBookingHttpFixture(); t.after(() => fixture.close());
  const client = mobileClient(fixture), session = { uid: "p0", idToken: "p0" };
  fixture.setFault("old-backend");
  await assert.rejects(client.loadBookingSlots(session, "ECG", DAY), { code: "BOOKING_BACKEND_OUTDATED" });
  await assert.rejects(client.loadBookingCalendar(session, "ECG", DAY.slice(0, 7)), { code: "BOOKING_BACKEND_OUTDATED" });
  fixture.setFault("json-error");
  await assert.rejects(client.loadBookingSlots(session, "ECG", DAY), { status: 503, code: "BOOKING_UNAVAILABLE" });
  fixture.setFault("html-error");
  await assert.rejects(client.loadBookingSlots(session, "ECG", DAY), { code: "BOOKING_BACKEND_UNAVAILABLE" });
  assert.equal(Object.keys(fixture.read().appointments).length, 0, "Reading failures create no bookings");
});
