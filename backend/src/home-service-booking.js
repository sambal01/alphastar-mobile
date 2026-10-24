"use strict";
// Home visits share one daily allowance across all services. Clinic queues and
// clinic-only schedules are intentionally not part of this policy.
const { isHomeServiceAppointment } = require("./appointment-mode");
module.exports.create = function ({ BookingError, serviceKey, normalizeService, requireDate, validateSlots, appointmentLocation, consumesCapacity }) {
  const DAILY_CAPACITY = 3;
  const defaultSlots = () => [{ id: "0700-1000", startTime: "07:00", endTime: "10:00", capacity: DAILY_CAPACITY, isBreak: false, closed: false }];
  function config(root, service, date) {
    const own = root.homeServiceSlotSchedules?.[date]?.[serviceKey(service)];
    if (own?.configured) return own;
    // Retain deliberately customized older schedules; revision zero was a
    // generated snapshot, not an administrator's configured booking window.
    const legacy = root.serviceSlotSchedules?.[date]?.[serviceKey(service)];
    return legacy?.configured && Number(legacy.revision) > 0 ? legacy : null;
  }
  function bookings(root, date, excludedId = "") {
    return Object.entries(root.appointments || {}).filter(([id, item]) =>
      id !== excludedId && item && !item.deleted && !["expired","cancelled","canceled","rejected","declined","deleted","no_show","no-show"].includes(String(item.status || item.appointmentStatus || "").toLowerCase()) && consumesCapacity(item) &&
      isHomeServiceAppointment(item) && appointmentLocation(item).date === date);
  }
  function listSlots(root, serviceName, date, now, excludedId = "") {
    requireDate(date);
    const saved = config(root, serviceName, date), entries = bookings(root, date, excludedId);
    const dailyBookedCount = entries.length, dailyRemaining = Math.max(0, DAILY_CAPACITY - dailyBookedCount);
    const relevant = entries.filter(([, item]) => normalizeService(item.serviceName || item.reason) === normalizeService(serviceName));
    const slots = (saved ? Object.values(saved.slots || {}) : defaultSlots()).map(slot => {
      const bookedCount = relevant.filter(([, item]) => { const time = appointmentLocation(item).time; return time >= slot.startTime && time < slot.endTime; }).length;
      const remaining = Math.min(dailyRemaining, Math.max(0, Number(slot.capacity) - bookedCount));
      const expired = Date.parse(date + "T" + slot.startTime + ":00+08:00") <= now;
      return { ...slot, bookedCount, remaining, status: slot.closed || slot.isBreak || expired ? "unavailable" : remaining === 0 ? "full" : "available" };
    });
    return { serviceName, date, mode: "home_service", revision: Number(saved?.revision || 0), serverNow: new Date(now).toISOString(),
      dailyCapacity: DAILY_CAPACITY, dailyBookedCount, dailyRemaining, slots };
  }
  function calendar(root, serviceName, month, now, excludedId = "") {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month || ""))) throw new BookingError("Choose a valid calendar month.");
    requireDate(month + "-01");
    const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
    const days = Array.from({ length: count }, (_, index) => {
      const date = month + "-" + String(index + 1).padStart(2, "0"), info = listSlots(root, serviceName, date, now, excludedId);
      const status = info.slots.some(slot => slot.status === "available") ? "available" : info.dailyRemaining === 0 || info.slots.some(slot => slot.status === "full") ? "full" : "unavailable";
      return { date, status, bookedCount: info.dailyBookedCount, remaining: info.dailyRemaining, capacity: DAILY_CAPACITY };
    });
    return { serviceName, month, dailyCapacity: DAILY_CAPACITY, serverNow: new Date(now).toISOString(), days };
  }
  function assertBookable(root, service, scheduledAt, now, excludedId = "") {
    if (typeof scheduledAt !== "string" || !/(?:Z|[+-]\d{2}:\d{2})$/.test(scheduledAt) || !Number.isFinite(Date.parse(scheduledAt))) throw new BookingError("Choose a valid appointment time with its timezone.");
    const location = appointmentLocation({ scheduledAt });
    const info = listSlots(root, service, location.date, now, excludedId);
    const slot = info.slots.find(row => row.startTime === location.time);
    if (!slot || slot.closed || slot.isBreak) throw new BookingError("This time is unavailable. Choose another time.", 409, "SLOT_UNAVAILABLE");
    if (Date.parse(scheduledAt) !== Date.parse(location.date + "T" + slot.startTime + ":00+08:00")) throw new BookingError("Choose the exact start time of an available slot.");
    if (slot.status === "unavailable") throw new BookingError("This time has already passed. Choose a later date.", 409, "SLOT_EXPIRED");
    if (info.dailyRemaining === 0) throw new BookingError("This day is fully booked (3 patients). Choose another date.", 409, "HOME_SERVICE_DAY_FULL");
    if (slot.status === "full") throw new BookingError("This time was just filled. Choose another time.", 409, "SLOT_FULL");
    return { slot, ...location };
  }
  function saveSchedule(root, input, actor, now) {
    if (actor.role !== "admin") throw new BookingError("Only an administrator can change home-service slots.", 403, "BOOKING_FORBIDDEN");
    const serviceName = String(input.serviceName || "").trim(), date = requireDate(input.date);
    const current = config(root, serviceName, date), revision = Number(input.revision);
    if (!Number.isSafeInteger(revision) || revision < 0 || revision !== Number(current?.revision || 0)) throw new BookingError("This schedule changed. Reload before saving.", 409, "SCHEDULE_CONFLICT");
    const slots = validateSlots(input.slots);
    const active = bookings(root, date).filter(([, item]) => normalizeService(item.serviceName || item.reason) === normalizeService(serviceName));
    const count = slot => active.filter(([, item]) => { const time = appointmentLocation(item).time; return time >= slot.startTime && time < slot.endTime; }).length;
    for (const slot of slots) {
      const booked = count(slot);
      if (booked > slot.capacity || slot.isBreak && booked) throw new BookingError("Keep existing reservations or move/cancel them before changing this time.", 409, "SLOT_HAS_BOOKINGS");
      if (slot.capacity > DAILY_CAPACITY && !(slot.closed && slot.capacity === booked)) throw new BookingError("Home-service capacity is at most 3 patients per day.");
    }
    for (const old of current ? Object.values(current.slots || {}) : defaultSlots()) {
      if (count(old) && !slots.some(slot => slot.id === old.id)) slots.push({ ...old, capacity: Math.max(Number(old.capacity), count(old)), closed: true, isBreak: false });
    }
    const validated = validateSlots(slots);
    root.homeServiceSlotSchedules ||= {}; root.homeServiceSlotSchedules[date] ||= {};
    root.homeServiceSlotSchedules[date][serviceKey(serviceName)] = { configured: true, serviceName, date, slots: validated, revision: revision + 1, updatedAt: new Date(now).toISOString(), updatedBy: actor.uid };
    return listSlots(root, serviceName, date, now);
  }
  return { DAILY_CAPACITY, defaultSlots, listSlots, calendar, assertBookable, saveSchedule, bookings };
};
