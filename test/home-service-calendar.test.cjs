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

test("date changes keep the same calendar open without another availability fetch or resetting the selected day", async () => {
  const f = await fixture(undefined, { value: "2027-02-11" });
  await f.resolve(0, calendar());
  const heading = () => f.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel === "Next month");
  const field = () => f.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel?.startsWith("Preferred date"));
  const originalHeading = heading();
  const previousChecks = f.validities.length;
  await act(() => f.day("2027-02-12").props.onPress());
  await f.update({ value: "2027-02-12" });
  assert.equal(field().props.accessibilityState.expanded, true);
  assert.equal(heading(), originalHeading, "Date selection must not unmount and reopen the calendar");
  assert.equal(f.day("2027-02-12").props.accessibilityState.selected, true);
  assert.equal(f.validities.at(-1), true);
  assert.equal(f.validities.length, previousChecks + 1, "A different available day must notify the parent to re-enable its date gate");
  assert.equal(f.requests.length, 1, "The loaded month remains usable when only its selected day changes");
  const selectedCount = f.selections.length;
  await act(() => f.day("2027-02-12").props.onPress());
  assert.equal(f.selections.length, selectedCount, "Tapping the selected day is a no-op");
  await act(() => f.day("2027-02-13").props.onPress());
  await f.update({ value: "2027-02-13" });
  assert.equal(field().props.accessibilityState.expanded, true);
  assert.equal(f.day("2027-02-13").props.accessibilityState.selected, true);
  assert.equal(f.day("2027-02-10").props.disabled, true, "Full dates remain disabled");
  assert.ok(!f.tree.root.findAllByType("Text").some(node => /Select a date to view|Up to 3 home-service|Gray dates/.test(String(node.props.children))));
  await act(() => field().props.onPress());
  assert.equal(field().props.accessibilityState.expanded, false, "Only an explicit header tap collapses the calendar");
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
    const result = { serviceName: "ECG", date: "2027-02-10", serverNow: "2027-02-01T00:00:00+08:00", slots: [7, 9, 13].map(hour => ({
      id: String(hour), startTime: String(hour).padStart(2, "0") + ":00", endTime: String(hour + 2).padStart(2, "0") + ":00",
      capacity: 1, bookedCount: 0, remaining: 1, closed: false, isBreak: false, status: "available",
    })) };
    await f.resolve(0, result);
    let times = f.tree.root.findAllByType("Pressable").filter(node => node.props.accessibilityLabel?.includes(" to "));
    assert.equal(times.length, 3);
    assert.ok(times.every(node => flat(node.props.style).width === "100%"), "Hourly rows remain readable on a phone");
    assert.equal(f.validities.at(-1), true);
    await f.poll();
    await f.resolve(1, { ...result, slots: result.slots.map((slot, index) => index ? slot : { ...slot, bookedCount: 1, remaining: 0, status: "full" }) });
    times = f.tree.root.findAllByType("Pressable").filter(node => node.props.accessibilityLabel?.includes(" to "));
    assert.equal(times[0].props.disabled, true); assert.equal(times[0].props.accessibilityState.selected, false);
    assert.equal(flat(times[0].props.style).backgroundColor, "#d9dfe0", variant + " uses a clear booked gray");
    assert.equal(times[1].props.disabled, false); assert.equal(times[2].props.disabled, false);
    assert.equal(f.validities.at(-1), false); assert.equal(f.selections.at(-1), "");
    const count = f.selections.length; await act(() => times[0].props.onPress()); assert.equal(f.selections.length, count);
    assert.ok(f.tree.root.findAllByType("Text").some(node => node.props.children === "Already booked"));
    assert.ok(!f.tree.root.findAllByType("Text").some(node => /One patient per time slot|Maximum three patients per day/.test(String(node.props.children))));
    await f.update({ selected: "" }); await f.poll(); await f.resolve(2, result);
    times = f.tree.root.findAllByType("Pressable").filter(node => node.props.accessibilityLabel?.includes(" to "));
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

test("all reserved home-service windows show Fully Booked, including the afternoon slot", async () => {
  const f = await fixture("components/ServiceTimeSlots.tsx");
  await f.resolve(0, { serviceName: "ECG", date: "2027-02-10", dailyBookedCount: 3, dailyRemaining: 0, serverNow: "2027-02-01T00:00:00+08:00", slots: [7, 9, 13].map(hour => ({
    id: String(hour), startTime: String(hour).padStart(2, "0") + ":00", endTime: String(hour + 2).padStart(2, "0") + ":00", capacity: 1, bookedCount: 1, remaining: 0, closed: false, isBreak: false, status: "full",
  })) });
  const choices = f.tree.root.findAllByType("Pressable").filter(node => node.props.accessibilityLabel?.includes(" to "));
  assert.equal(choices.length, 3); assert.ok(choices.every(node => node.props.disabled));
  assert.match(choices[2].props.accessibilityLabel, /1:00 PM to 3:00 PM/);
  assert.ok(f.tree.root.findAllByType("Text").some(node => node.props.children === "Fully Booked"));
  await f.close();
});

test("daily counts gray out full dates even when a stale status says available, without locking the date picker", async () => {
  const f = await fixture();
  const result = calendar();
  result.days[9].status = "available";
  result.days[11].remaining = undefined;
  await f.resolve(0, result);
  const full = f.day("2027-02-10"), unknown = f.day("2027-02-12");
  assert.equal(full.props.disabled, true);
  assert.match(full.props.accessibilityLabel, /fully booked/);
  assert.equal(flat(full.props.style).backgroundColor, "#edf0f0");
  assert.equal(unknown.props.disabled, true, "Missing counts must not permit a booking");
  assert.equal(f.validities.at(-1), false);
  const field = f.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel?.startsWith("Preferred date"));
  assert.match(field.props.accessibilityLabel, /unavailable/);
  assert.equal(flat(field.props.style).backgroundColor, "#edf0f0");
  assert.ok(!field.props.disabled, "The patient can still open the calendar and choose another date");
  assert.equal(f.day("2027-02-11").props.disabled, false, "The next available date is not blocked by a full day");
  await f.close();
});

test("a full reschedule date disables every stale available time and clears its selection until the day is available again", async () => {
  const f = await fixture("components/ServiceTimeSlots.tsx", { variant: "reschedule", selected: "07:00", dateAvailable: true });
  const result = { serviceName: "ECG", date: "2027-02-10", serverNow: "2027-02-01T00:00:00+08:00", slots: [7, 9, 13].map(hour => ({
    id: String(hour), startTime: String(hour).padStart(2, "0") + ":00", endTime: String(hour + 2).padStart(2, "0") + ":00",
    capacity: 1, bookedCount: 0, remaining: 1, closed: false, isBreak: false, status: "available",
  })) };
  await f.resolve(0, result);
  assert.equal(f.validities.at(-1), true);
  await f.update({ dateAvailable: false });
  const times = () => f.tree.root.findAllByType("Pressable").filter(node => node.props.accessibilityLabel?.includes(" to "));
  assert.equal(times().length, 3);
  assert.ok(times().every(node => node.props.disabled && !node.props.accessibilityState.selected && flat(node.props.style).backgroundColor === "#d9dfe0"));
  assert.equal(f.validities.at(-1), false);
  assert.equal(f.selections.at(-1), "");
  const count = f.selections.length;
  await act(() => times()[1].props.onPress());
  assert.equal(f.selections.length, count, "Disabled times cannot be selected through direct callbacks");
  await f.update({ selected: "", dateAvailable: true });
  assert.ok(times().every(node => !node.props.disabled));
  assert.equal(f.requests.length, 1, "Calendar validation does not refetch or flicker the time list");
  await f.close();
});
