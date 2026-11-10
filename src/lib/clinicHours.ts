export const CLINIC_HOURS = "7:00 AM–5:00 PM";
export const STAFF_SUPPORT_HOURS = "Staff Support is available daily from 7:00 AM to 5:00 PM (Philippine time).";
export function isClinicOpen(at: number = Date.now()): boolean {
  const date = new Date(at + 8 * 60 * 60 * 1000);
  const minutes = date.getUTCHours() * 60 + date.getUTCMinutes();
  return Number.isFinite(date.getTime()) && minutes >= 420 && minutes < 1020;
}
