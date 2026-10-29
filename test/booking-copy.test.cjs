"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const app = fs.readFileSync(path.join(__dirname, "../src/App.tsx"), "utf8");
const picker = fs.readFileSync(path.join(__dirname, "../src/components/BookingDatePicker.tsx"), "utf8");
const slots = fs.readFileSync(path.join(__dirname, "../src/components/ServiceTimeSlots.tsx"), "utf8");
const reschedule = fs.readFileSync(path.join(__dirname, "../src/components/RescheduleAppointment.tsx"), "utf8");

test("booking removes the requested instructions without changing service selection or request submission", () => {
  for (const text of [
    "Choose one service. Home visits run from 7:00 AM to 10:00 AM, with three patients per day across all services.",
    "Your request is pending staff approval. Wait for staff to approve it and coordinate your home visit and any payment before proceeding.",
    "Your request is pending staff approval. Wait for approval and staff instructions before proceeding with your home visit or any payment.",
  ]) assert.ok(!app.includes(text), text);
  assert.match(app, /serviceIds: \[service\.service_id\]/);
  assert.match(app, /Appointment request sent/);
  assert.match(app, /Submit appointment/);
  assert.match(app, />Notifications</);
  assert.match(app, /Your selected time is being checked or is no longer available/);
});

test("calendar and time choices omit informational paragraphs but retain errors and gray disabled choices", () => {
  assert.doesNotMatch(picker, /Select a date to view available appointment times|Up to 3 home-service patients per day|Gray dates are unavailable or full/);
  assert.doesNotMatch(slots, /One patient per time slot|Maximum three patients per day across all home services/);
  assert.match(picker, /Checking availability/);
  assert.match(picker, /Retry availability/);
  assert.match(picker, /accessibilityState=\{\{ disabled, selected \}\}/);
  assert.match(slots, /disabled=\{status !== "available"\}/);
  assert.match(slots, /Already booked/);
});

test("reschedule identifies the home-service time without the removed instructions or timezone label", () => {
  assert.doesNotMatch(reschedule, /Philippine time|Up to 3 home-service patients per day|One patient per time slot|Maximum three patients per day/);
  assert.match(reschedule, /Home-service time/);
  assert.match(reschedule, /Home-service appointment/);
  assert.match(reschedule, /onValidity=\{setCalendarValid\}/);
  assert.match(reschedule, /dateAvailable=\{calendarValid\}/);
});
