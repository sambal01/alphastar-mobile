import { randomUUID } from "expo-crypto";
import { refreshFirebaseSession, type Session } from "./api";
import { bookingRequest } from "./booking";

export type StaffChatMessage = { id: string; sender: "visitor" | "staff" | "system"; name: string; avatar?: "clinic" | "initials"; initials?: string; staffRole?: "staff" | "admin"; text: string; time: string; cycle?: number };
export type StaffConversation = { id: string; provider: "alphastar"; status: "welcome" | "waiting" | "connected" | "ended"; cycle: number; visitorName: string; visitorInitials?: string; connectedName?: string; connectedAvatar?: "clinic" | "initials"; connectedInitials?: string; typing?: { visitor?: { expiresAt: number }; staff?: { expiresAt: number } }; updatedAt: string; messages: StaffChatMessage[]; before: string; supportHours?: { open: boolean; timeZone: string; opensAt: string; closesAt: string; message: string } };
async function request<T>(session: Session, path: string, body?: unknown): Promise<T> {
  try { return await bookingRequest<T>(session, path, body); }
  catch (cause) {
    if ((cause as { status?: number })?.status !== 401) throw cause;
    const renewed = await refreshFirebaseSession(session);
    if (renewed.uid !== session.uid) throw Error("Sign in again with your original account.");
    return bookingRequest<T>(renewed, path, body);
  }
}
export const staffMessageId = () => randomUUID();
export const openStaffConversation = (session: Session) => request<{ id: string; conversation: StaffConversation }>(session, "/patient-support/chats/open", {});
export const readStaffConversation = (session: Session, id: string, before = "") => request<{ conversation: StaffConversation }>(session, `/patient-support/chats/${encodeURIComponent(id)}${before ? "?before=" + encodeURIComponent(before) : ""}`);
export const sendStaffMessage = (session: Session, id: string, text: string, clientId: string, cycle: number) => request<{ message: StaffChatMessage }>(session, `/patient-support/chats/${encodeURIComponent(id)}/messages`, { text, clientId, cycle });
export const requestStaffConnection = (session: Session, id: string, cycle: number) => request<{ conversation: StaffConversation }>(session, `/patient-support/chats/${encodeURIComponent(id)}/request`, { cycle });
export const endStaffConversation = (session: Session, id: string, cycle: number, rating: "up" | "down" | null, comment: string) => request<{ conversation: StaffConversation }>(session, `/patient-support/chats/${encodeURIComponent(id)}/end`, { cycle, rating, comment });
export const sendStaffTyping = (session: Session, id: string, body: { cycle: number; isTyping: boolean; clientId: string; sequence: number }) => (body.isTyping ? request<{ ok: boolean }> : bookingRequest<{ ok: boolean }>)(session, `/patient-support/chats/${encodeURIComponent(id)}/typing`, body);
export function mergeStaffMessages(previous: StaffChatMessage[], next: StaffChatMessage[]) {
  return [...new Map([...previous, ...next].map(row => [row.id, row])).values()].sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
}
