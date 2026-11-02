import type { AssistantConversationState } from "../App";
import { containsAssistantSecret, type ClinicAssistantTopic } from "./clinicAssistant";

const object = (value: unknown): value is Record<string, any> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const text = (value: unknown) => typeof value === "string" ? value : "";
const safeText = (value: unknown) => containsAssistantSecret(text(value)) ? "[Security value removed]" : text(value);

export function normalizeChatConversation(value: unknown): AssistantConversationState | undefined {
  if (!object(value) || !Array.isArray(value.messages)) return undefined;
  const ids = new Set<string>();
  let invalidMessage = false;
  const messages = value.messages.flatMap((message: unknown) => {
    if (!object(message) || !text(message.id) || !["assistant", "patient", "system"].includes(message.role) || typeof message.text !== "string" || !Number.isFinite(message.createdAt)) { invalidMessage = true; return []; }
    if (ids.has(message.id)) return [];
    ids.add(message.id);
    const copy = object(message.localizedCopy) ? message.localizedCopy : undefined;
    const actions = Array.isArray(message.actions) ? message.actions.filter((action: any) => object(action) && typeof action.id === "string" && action.id !== "clear-chat-history" && typeof action.label === "string" && ["quick", "service", "time", "confirm", "edit", "staff", "status", "copy"].includes(action.kind)).map((action: any) => ({
      id: action.id, label: safeText(action.label), kind: action.kind,
      ...(typeof action.value === "string" ? { value: safeText(action.value) } : {}),
      ...(typeof action.date === "string" ? { date: action.date } : {}),
    })) : undefined;
    return [{ id: message.id, role: message.role, text: safeText(message.text), createdAt: message.createdAt,
      ...(actions ? { actions } : {}), ...(text(message.greetingName) ? { greetingName: "Patient" } : {}),
      ...(copy && typeof copy.english === "string" && typeof copy.tagalog === "string" ? { localizedCopy: { english: safeText(copy.english), tagalog: safeText(copy.tagalog), ...(typeof copy.taglish === "string" ? { taglish: safeText(copy.taglish) } : {}) } } : {}),
      ...(typeof message.feedbackEligible === "boolean" ? { feedbackEligible: message.feedbackEligible } : {}),
      ...(typeof message.feedbackTopic === "string" ? { feedbackTopic: message.feedbackTopic as ClinicAssistantTopic } : {}),
    }];
  });
  if (invalidMessage || !messages.length) return undefined;
  const draft = object(value.bookingDraft) ? value.bookingDraft : {};
  return {
    assistantLanguage: ["english", "tagalog", "taglish"].includes(value.assistantLanguage) ? value.assistantLanguage : "english",
    languagePinned: value.languagePinned === true,
    feedback: object(value.feedback) ? Object.fromEntries(Object.entries(value.feedback).filter(([id, vote]) => ids.has(id) && ["helpful", "unhelpful"].includes(String(vote)))) : {},
    bookingDraft: Object.fromEntries(["contactNumber", "email", "fullName", "preferredDate", "serviceName", "timeSlot"].map(field => [field, safeText(draft[field])])) as AssistantConversationState["bookingDraft"],
    bookingStep: ["idle", "fullName", "contactNumber", "email", "serviceName", "preferredDate", "timeSlot", "summary"].includes(value.bookingStep) ? value.bookingStep : "idle",
    composerText: safeText(value.composerText), latestAppointment: text(value.latestAppointment),
    lastQueueSummary: typeof value.lastQueueSummary === "string" ? safeText(value.lastQueueSummary) : null,
    lastStatusTopic: value.lastStatusTopic === "queue" ? "queue" : "appointment", lastClinicTopic: value.lastClinicTopic,
    messages, pendingHandoffSummary: "", welcomeTopicsReady: value.welcomeTopicsReady === true || messages.some(message => message.role === "patient"),
    ...(object(value.supportDraft) ? { supportDraft: { topic: text(value.supportDraft.topic), comments: safeText(value.supportDraft.comments), reviewed: false }, supportFormOpen: value.supportFormOpen === true } : {}),
  };
}
