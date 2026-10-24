"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), ts = require("typescript");
const React = require("react"), { act, create } = require("react-test-renderer");
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const flat = style => Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean).map(flat)) : style || {};
function load(file, mocks = {}) {
  const source = fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), module = { exports: {} };
  const code = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: name => Object.hasOwn(mocks, name) ? mocks[name] : require(name), Date, setInterval: mocks.setInterval, clearInterval: mocks.clearInterval });
  return module.exports;
}
const dates = load("lib/bookingDate.ts"), booking = load("lib/booking.ts", { "./firebase": { alphastarApiBaseUrlCandidates: [] } });
const calendar = (service = "ECG", month = "2027-02", full = "2027-02-10") => ({ serviceName: service, month, dailyCapacity: 3, serverNow: "2027-02-01T00:00:00+08:00", days: Array.from({length: 28}, (_, i) => {
  const date = month + "-" + String(i + 1).padStart(2, "0"); return { date, status: date === full ? "full" : "available", bookedCount: date === full ? 3 : 0, remaining: date === full ? 0 : 3, capacity: 3 };
}) });
async function fixture(file = "components/BookingDatePicker.tsx", extra = {}) {
  const requests = [], intervals = new Map(), selections = [], validities = [];
  const mocks = {
    react: React, "../theme/typography": { typography: { input: {}, bodySmall: {}, section: {}, buttonSmall: {}, semibold: {} } },
    "../theme/layout": { layout: { inputHeight: 48, buttonRadius: 10, buttonHeight: 48 }, colors: {}, cardSurface: {} },
    "react-native": { View: "View", Text: "Text", Pressable: "Pressable", ActivityIndicator: "ActivityIndicator", StyleSheet: { create: value => value }, useWindowDimensions: () => ({ width: 390, fontScale: 1 }),
      AppState: { currentState: "active", addEventListener: () => ({ remove() {} }) } },
    "./AppIcon": "Icon", "../lib/bookingDate": dates,
    "../lib/booking": { ...booking, clinicDate: () => "2027-02-01", loadBookingCalendar: (...args) => new Promise((resolve, reject) => requests.push({ args, resolve, reject })),
      loadBookingSlots: (...args) => new Promise((resolve, reject) => requests.push({ args, resolve, reject })) },
    setInterval: (fn, delay) => { intervals.set(fn, delay); return fn; }, clearInterval: fn => intervals.delete(fn),
  };
  const Component = load(file, mocks).default;
  let props = { session: { uid: "synthetic-patient", idToken: "synthetic-token" }, service: "ECG", value: "2027-02-10", selected: "", date: "2027-02-10", refreshKey: "", excludedId: "", onChange: value => selections.push(value), onSelect: value => selections.push(value), onValidity: value => validities.push(value), ...extra }, tree;
  await act(() => { tree = create(React.createElement(Component, props)); });
  return { tree, requests, intervals, selections, validities,
    day: date => tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel?.startsWith(dates.bookingDateLabel(date))),
    async resolve(index, result) { await act(async () => requests[index].resolve(result)); },
    async reject(index) { await act(async () => requests[index].reject(Error("synthetic failure"))); },
    async update(next) { props = { ...props, ...next }; await act(() => tree.update(React.createElement(Component, props))); },
    async poll() { await act(() => { for (const [fn, delay] of intervals) if (delay === 10000) fn(); }); },
    async close() { await act(() => tree.unmount()); },
  };
}
test("mobile dates wait for server counts; full dates are gray/unselectable and available dates remain selectable", async () => {
  const f = await fixture();
  assert.equal(f.day("2027-02-11").props.disabled, true); assert.equal(f.validities.at(-1), false);
  await f.resolve(0, calendar());
  const full = f.day("2027-02-10"), available = f.day("2027-02-11");
  assert.equal(full.props.disabled, true); assert.match(full.props.accessibilityLabel, /fully booked/); assert.equal(flat(full.props.style).backgroundColor, "#edf0f0");
  await act(() => full.props.onPress()); assert.deepEqual(f.selections, []);
  assert.equal(available.props.disabled, false); await act(() => available.props.onPress()); assert.deepEqual(f.selections, ["2027-02-11"]);
  await f.close(); assert.equal(f.intervals.size, 0);
});
test("live full-state changes invalidate a selected date and network failure never enables unchecked dates", async () => {
  const f = await fixture(undefined, { value: "2027-02-11" });
  await f.resolve(0, calendar()); assert.equal(f.validities.at(-1), true);
  await f.poll(); await f.resolve(1, calendar("ECG", "2027-02", "2027-02-11"));
  assert.equal(f.validities.at(-1), false); assert.equal(f.day("2027-02-11").props.disabled, true);
  await f.poll(); await f.reject(2); assert.equal(f.day("2027-02-12").props.disabled, true);
  assert.ok(f.tree.root.findAllByType("Text").some(node => node.props.children === "Retry availability"));
  await f.close();
});
test("month/service/session changes discard stale availability and pass canonical reschedule exclusions", async () => {
  const f = await fixture(undefined, { excludedId: "canonical-appointment" });
  assert.equal(f.requests[0].args[3], "canonical-appointment");
  await f.update({ service: "Anti-Rabies Vaccine" }); await f.resolve(0, calendar());
  assert.equal(f.day("2027-02-11").props.disabled, true);
  await f.resolve(1, calendar("Anti-Rabies Vaccine")); assert.equal(f.day("2027-02-11").props.disabled, false);
  await f.update({ session: { uid: "other-patient", idToken: "other-token" } }); assert.equal(f.day("2027-02-11").props.disabled, true);
  await f.resolve(2, calendar("Anti-Rabies Vaccine"));
  const next = f.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel === "Next month");
  await act(() => next.props.onPress()); assert.equal(f.requests.at(-1).args[2], "2027-03");
  await f.close();
});
test("mobile booked hourly windows are gray, disabled, and not selected", async () => {
  const f = await fixture("components/ServiceTimeSlots.tsx");
  const slots = [{ id: "0700-0800", startTime: "07:00", endTime: "08:00", capacity: 1, bookedCount: 1, remaining: 0, closed: false, isBreak: false, status: "full" }];
  await f.resolve(0, { serviceName: "ECG", date: "2027-02-10", serverNow: "2027-02-01T00:00:00+08:00", slots });
  const button = f.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel?.startsWith("7:00 AM to 8:00 AM"));
  assert.ok(button); assert.equal(button.props.disabled, true); assert.equal(flat(button.props.style).backgroundColor, "#d9dfe0"); assert.equal(f.validities.at(-1), false);
  assert.equal(flat(button.props.style).width, "100%", "The single morning window uses a readable full-width box");
  await act(() => button.props.onPress()); assert.deepEqual(f.selections, [], "A disabled time cannot submit even through a direct callback");
  await f.close();
});

test("time availability is scoped to the current patient and rescheduled record", async () => {
  const f = await fixture("components/ServiceTimeSlots.tsx", { selected: "07:00", excludedId: "own-record" });
  const result = { serviceName: "ECG", date: "2027-02-10", serverNow: "2027-02-01T00:00:00+08:00", slots: [{ id: "0700-1000", startTime: "07:00", endTime: "10:00", capacity: 3, bookedCount: 2, remaining: 1, closed: false, isBreak: false, status: "available" }] };
  await f.resolve(0, result); assert.equal(f.validities.at(-1), true);
  await f.update({ session: { uid: "other-patient", idToken: "other-token" }, selected: "07:00" });
  assert.equal(f.validities.at(-1), false);
  await f.resolve(1, result); assert.equal(f.validities.at(-1), true);
  await f.update({ excludedId: "different-record" }); assert.equal(f.validities.at(-1), false);
  await f.close();
});

test("both booking and reschedule show three organized hours and immediately clear a selected hour when a refresh finds it booked", async () => {
  for (const variant of ["default", "reschedule"]) {
    const f = await fixture("components/ServiceTimeSlots.tsx", { selected: "07:00", variant });
    const result = { serviceName: "ECG", date: "2027-02-10", serverNow: "2027-02-01T00:00:00+08:00", slots: [7, 8, 9].map(hour => ({
      id: String(hour), startTime: "0" + hour + ":00", endTime: String(hour + 1).padStart(2, "0") + ":00",
      capacity: 1, bookedCount: 0, remaining: 1, closed: false, isBreak: false, status: "available",
    })) };
    await f.resolve(0, result);
    let times = f.tree.root.findAllByType("Pressable").filter(node => node.props.accessibilityLabel?.includes(" AM to "));
    assert.equal(times.length, 3);
    assert.ok(times.every(node => flat(node.props.style).width === "100%"), "Hourly rows remain readable on a phone");
    assert.equal(f.validities.at(-1), true);
    await f.poll();
    await f.resolve(1, { ...result, slots: result.slots.map((slot, index) => index ? slot : { ...slot, bookedCount: 1, remaining: 0, status: "full" }) });
    times = f.tree.root.findAllByType("Pressable").filter(node => node.props.accessibilityLabel?.includes(" AM to "));
    assert.equal(times[0].props.disabled, true); assert.equal(times[0].props.accessibilityState.selected, false);
    assert.equal(flat(times[0].props.style).backgroundColor, "#d9dfe0", variant + " uses a clear booked gray");
    assert.equal(times[1].props.disabled, false); assert.equal(times[2].props.disabled, false);
    assert.equal(f.validities.at(-1), false); assert.equal(f.selections.at(-1), "");
    const count = f.selections.length; await act(() => times[0].props.onPress()); assert.equal(f.selections.length, count);
    assert.ok(f.tree.root.findAllByType("Text").some(node => node.props.children === "Already booked"));
    await f.update({ selected: "" }); await f.poll(); await f.resolve(2, result);
    times = f.tree.root.findAllByType("Pressable").filter(node => node.props.accessibilityLabel?.includes(" AM to "));
    assert.equal(times[0].props.disabled, false, "Cancellation makes the hour available again after refresh");
    await f.close();
  }
});

test("the mobile slot state fails closed for zero remaining places or invalid capacity data", () => {
  const base = { startTime: "07:00", endTime: "08:00", capacity: 1, bookedCount: 0, remaining: 1, status: "available" };
  const now = Date.parse("2027-02-01T00:00:00+08:00");
  assert.equal(booking.slotState({ ...base, remaining: 0 }, "2027-02-10", now), "full");
  assert.equal(booking.slotState({ ...base, capacity: NaN }, "2027-02-10", now), "unavailable");
  assert.equal(booking.slotState({ ...base, remaining: undefined }, "2027-02-10", now), "unavailable");
});
