import type { Session } from "./api";
import { alphastarApiBaseUrlCandidates } from "./firebase";

export type BookingSlot = {
  id: string;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  remaining: number;
  isBreak: boolean;
  closed: boolean;
  status: "available" | "full" | "unavailable";
};
export type BookingSchedule = {
  homeServicePolicy?: string;
  mode?: string;
  serviceName: string;
  date: string;
  revision: number;
  serverNow: string;
  slots: BookingSlot[];
  dailyCapacity?: number;
  slotCapacity?: number;
  patientActiveLimit?: number;
  singleService?: boolean;
  dailyBookedCount?: number;
  dailyRemaining?: number;
};
export type BookingCalendar = {
  homeServicePolicy?: string;
  serviceName: string; month: string; serverNow: string; dailyCapacity: number; slotCapacity?: number;
  patientActiveLimit?: number; singleService?: boolean;
  days: Array<{ date: string; status: "available" | "full" | "unavailable"; bookedCount: number; remaining: number; capacity: number }>;
};

export type BookingBackendUnavailableError = Error & { code: "BOOKING_BACKEND_UNAVAILABLE" };

export function isBookingBackendUnavailable(error: unknown): error is BookingBackendUnavailableError {
  return Boolean(error && typeof error === "object" && (error as { code?: string }).code === "BOOKING_BACKEND_UNAVAILABLE");
}

// Mutations carry a stable appointment id so a transport retry is idempotent.
export async function bookingRequest<T>(session: Session, path: string, body?: unknown): Promise<T> {
  if (!alphastarApiBaseUrlCandidates.length) {
    const error = new Error("The clinic server is not configured for this app. Please contact the clinic.") as BookingBackendUnavailableError;
    error.code = "BOOKING_BACKEND_UNAVAILABLE";
    throw error;
  }
  for (const base of alphastarApiBaseUrlCandidates) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(`${base}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { Authorization: `Bearer ${session.idToken}`, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) {
        const message = typeof result?.error === "string"
          ? result.error
          : typeof result?.message === "string"
            ? result.message
            : "The clinic server could not complete your request.";
        const error = new Error(message) as Error & { code?: string; status: number };
        if (typeof result?.code === "string") error.code = result.code;
        error.status = response.status;
        throw error;
      }
      return result as T;
    } catch (error) {
      if ((error as { status?: number }).status) throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
  const error = new Error("The clinic server is temporarily unavailable. Check your connection and try again.") as BookingBackendUnavailableError;
  error.code = "BOOKING_BACKEND_UNAVAILABLE";
  throw error;
}

export async function loadBookingSlots(session: Session, service: string, date: string, excludedId = "") {
  const result = await bookingRequest<BookingSchedule>(session, `/booking/slots?mode=home_service&service=${encodeURIComponent(service)}&date=${encodeURIComponent(date)}${excludedId ? "&exclude=" + encodeURIComponent(excludedId) : ""}`);
  if (result.homeServicePolicy !== "two-hour-v1" || result.mode !== "home_service" || result.dailyCapacity !== 3 || result.slotCapacity !== 1 || result.patientActiveLimit !== 1 || result.singleService !== true || result.serviceName !== service || result.date !== date || !Array.isArray(result.slots)) {
    throw Object.assign(new Error("Home-service availability needs a clinic server update. Please contact the clinic."), { code: "BOOKING_BACKEND_OUTDATED" });
  }
  return result;
}
export async function loadBookingCalendar(session: Session, service: string, month: string, excludedId = "") {
  const result = await bookingRequest<BookingCalendar>(session, `/booking/calendar?service=${encodeURIComponent(service)}&month=${encodeURIComponent(month)}${excludedId ? "&exclude=" + encodeURIComponent(excludedId) : ""}`);
  if (result.homeServicePolicy !== "two-hour-v1" || result.dailyCapacity !== 3 || result.slotCapacity !== 1 || result.patientActiveLimit !== 1 || result.singleService !== true || result.serviceName !== service || result.month !== month || !Array.isArray(result.days)) {
    throw Object.assign(new Error("Home-service availability needs a clinic server update. Please contact the clinic."), { code: "BOOKING_BACKEND_OUTDATED" });
  }
  return result;
}

export function clinicDate(now = new Date()) {
  return new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
}

export function slotState(slot: BookingSlot, date: string, now: number): BookingSlot["status"] {
  const start = Date.parse(`${date}T${slot.startTime}:00+08:00`);
  if (slot.isBreak || slot.closed || !Number.isFinite(start) || start <= now || slot.status === "unavailable" ||
    !Number.isFinite(slot.capacity) || slot.capacity < 1 || !Number.isFinite(slot.bookedCount) || slot.bookedCount < 0 ||
    !Number.isFinite(slot.remaining) || slot.remaining < 0) return "unavailable";
  if (slot.remaining === 0 || slot.bookedCount >= slot.capacity || slot.status === "full") return "full";
  return "available";
}

export function slotTimeLabel(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}
