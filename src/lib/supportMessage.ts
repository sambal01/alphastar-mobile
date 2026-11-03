import { containsAssistantSecret } from "./clinicAssistant";

export const supportTopics = [
  { id: "booking", label: "Home-service request", tagalog: "Pag-book ng home service" },
  { id: "app", label: "App / sign-in problem", tagalog: "Problema sa app / login" },
  { id: "smpe", label: "SMAPE / MAPE form / review status", tagalog: "SMAPE / MAPE form / status" },
  { id: "services", label: "Service availability / fees", tagalog: "Serbisyo / presyo" },
  { id: "results", label: "Result-release enquiry", tagalog: "Pagkuha ng resulta" },
  { id: "other", label: "Other clinic question", tagalog: "Ibang tanong sa clinic" },
] as const;
export type SupportMessageDraft = { topic: string; comments: string; reviewed: boolean };
export const blankSupportMessage = (): SupportMessageDraft => ({ topic: "", comments: "", reviewed: false });

export function prepareSupportMessage(draft: SupportMessageDraft, language = "english") {
  const tagalog = language !== "english", say = (en: string, tl: string) => tagalog ? tl : en;
  const topic = supportTopics.find(item => item.id === draft.topic), comments = draft.comments.trim();
  if (!topic) return { error: say("Choose a support topic.", "Pumili ng paksa.") };
  if (!comments || comments.length > 600) return { error: say("Describe the issue in 1–600 characters.", "Isulat ang problema sa 1–600 characters.") };
  if (containsAssistantSecret(comments) || /[^\s@]+@[^\s@]+\.[^\s@]+|(?:\+?63|0)\s*9[\d\s()-]{8,}|\b(?:my name|patient id|record id|medical result|lab result|my diagnosis|my address)\s*(?:is|ay|:|=)/i.test(comments)) {
    return { error: say("Remove personal details, passwords, PINs, codes and medical results.", "Alisin ang personal na detalye, password, PIN, code at medical result.") };
  }
  if (/\b(?:can't breathe|cannot breathe|chest pain|severe bleeding|unconscious|hirap huminga)\b/i.test(comments)) return { error: say("For urgent symptoms, seek emergency medical help instead of waiting for chat.", "Para sa emergency, humingi agad ng tulong medikal; huwag maghintay sa chat.") };
  if (!draft.reviewed) return { error: say("Confirm that you checked your message.", "Kumpirmahing na-check mo ang message.") };
  return { message: say(
    `Hello, Alphastar staff.\n\nTopic: ${topic.label}\n${comments}\n\nPlease let me know the next steps. Thank you.`,
    `Hello, Alphastar staff.\n\nTungkol sa: ${topic.tagalog}\n${comments}\n\nAno po ang susunod na gagawin? Salamat.`,
  ) };
}
