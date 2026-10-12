import { isBookingDate } from "./bookingDate";

export const birthMonthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function birthDateBounds(today: string) {
  const currentYear = Number(today.slice(0, 4));
  return { minimum: `${currentYear - 120}-01-01`, maximum: today, currentYear, firstYear: currentYear - 120 };
}

export function isAllowedBirthDate(value: string, today: string) {
  const { minimum, maximum } = birthDateBounds(today);
  return isBookingDate(value) && value >= minimum && value <= maximum;
}

export function birthDateInMonth(value: string, month: string, today: string) {
  const lastDay = new Date(`${month}-01T00:00:00Z`);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  const day = Math.min(isBookingDate(value) ? Number(value.slice(-2)) : 1, lastDay.getUTCDate());
  const next = `${month}-${String(day).padStart(2, "0")}`;
  const { minimum, maximum } = birthDateBounds(today);
  return next < minimum ? minimum : next > maximum ? maximum : next;
}

export function initialBirthDate(value: string, today: string) {
  if (isAllowedBirthDate(value, today)) return value;
  // Keep the previous calendar's adult-age starting point without saving an
  // assumed birthday. Only the patient's explicit OK commits this selection.
  return birthDateInMonth(today, `${Number(today.slice(0, 4)) - 18}${today.slice(4, 7)}`, today);
}

export function birthDateHeader(value: string) {
  if (!isBookingDate(value)) return "Choose a date";
  const date = new Date(`${value}T00:00:00Z`);
  return `${weekdays[date.getUTCDay()]}, ${birthMonthNames[date.getUTCMonth()].slice(0, 3)} ${date.getUTCDate()}`;
}
