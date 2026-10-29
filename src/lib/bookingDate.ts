export function isBookingDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function shiftBookingMonth(month: string, amount: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return date.toISOString().slice(0, 7);
}

export function bookingCalendarDays(month: string): Array<string | null> {
  const first = new Date(`${month}-01T00:00:00Z`);
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const days: Array<string | null> = Array(first.getUTCDay()).fill(null);
  for (let day = 1; day <= last.getUTCDate(); day++) days.push(`${month}-${String(day).padStart(2, "0")}`);
  while (days.length % 7) days.push(null);
  return days;
}

export function bookingDateLabel(value: string): string {
  return isBookingDate(value)
    ? new Date(`${value}T00:00:00Z`).toLocaleDateString("en-PH", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" })
    : "Choose a date";
}

export function bookingDayState(day?: { status: string; capacity: number; bookedCount: number; remaining: number } | null): "available" | "full" | "unavailable" {
  if (!day || !Number.isSafeInteger(day.capacity) || day.capacity < 1 ||
    !Number.isSafeInteger(day.bookedCount) || day.bookedCount < 0 ||
    !Number.isSafeInteger(day.remaining) || day.remaining < 0 || day.remaining > day.capacity ||
    day.status === "unavailable") return "unavailable";
  if (day.status === "full" || day.bookedCount >= day.capacity || day.remaining === 0) return "full";
  return day.status === "available" && day.remaining <= day.capacity - day.bookedCount ? "available" : "unavailable";
}
