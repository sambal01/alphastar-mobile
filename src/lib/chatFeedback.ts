import type { ClinicAssistantTopic } from "./clinicAssistant";
import type { AssistantLocalizedCopy } from "./chatPresentation";

type FeedbackMessage = {
  id: string;
  feedbackTopic?: ClinicAssistantTopic;
  actions?: ReadonlyArray<{ id: string }>;
};

// Safe, built-in guidance only. Feedback never repeats a submission, changes a
// draft, fetches a patient's records, or connects to staff without another tap.
const simplerGuides: Partial<Record<ClinicAssistantTopic, AssistantLocalizedCopy>> = {
  "booking-guide": {
    english: "Here are the simple steps:\n1. Save your contact details and home address in Profile details.\n2. Open Book Appointment and choose a home service, date, and time.\n3. Review and submit your request.\n\nWait for clinic confirmation. Sending a request does not mean the visit is confirmed.",
    tagalog: "Ito ang madaling mga hakbang:\n1. I-save ang contact details at address sa Profile details.\n2. Buksan ang Book Appointment. Pumili ng home service, petsa, at oras.\n3. Tingnan ang detalye at i-submit ang request.\n\nHintayin ang kumpirmasyon ng clinic. Hindi pa confirmed ang visit kapag na-submit pa lang ang request.",
  },
  "records-guide": {
    english: "For your SMAPE / MAPE form:\n1. Open Medical Form. Choose Student for SMAPE or Non-student for MAPE.\n2. Fill in the form, check your answers, and submit when ready.\n3. Open Profile > Account > Medical Forms History to view your submitted form and review status.\n\nA review label is not a diagnosis or medical clearance.",
    tagalog: "Para sa SMAPE / MAPE form:\n1. Buksan ang Medical Form at piliin ang Student o Non-student.\n2. Sagutan at tingnan ang mga sagot. I-submit kapag handa na.\n3. Sa Profile > Account > Medical Forms History makikita ang submitted form at review status.\n\nHindi diagnosis o medical clearance ang review label.",
  },
  "profile-help": {
    english: "To update your details:\n1. Open Profile > Profile details.\n2. Edit your contact information or complete home address. Choose the province before the city.\n3. Check your ZIP code and tap Save profile details.\n\nChanging text alone does not save it. The saved address is used for home-service requests.",
    tagalog: "Para baguhin ang details:\n1. Buksan ang Profile > Profile details.\n2. Baguhin ang contact information o kumpletong address. Piliin muna ang province bago ang city.\n3. Tingnan ang ZIP code at pindutin ang Save profile details.\n\nHindi pa saved ang binago hangga't hindi pinipindot ang Save. Ginagamit ang saved address sa home-service requests.",
  },
  "account-help": {
    english: "For sign-in help:\n1. Email/password login: use your registered email. Use Forgot password on the login screen if needed.\n2. Google login: choose the Google account you registered with.\n3. Missing verification email: check Spam/Junk and the email spelling. Use Resend when available.\n\nNever send your password, PIN, or verification code in chat.",
    tagalog: "Kung may problema sa pag-sign in:\n1. Email/password: gamitin ang registered email. Pindutin ang Forgot password sa login screen kung kailangan.\n2. Google: piliin ang Google account na ginamit sa pag-register.\n3. Walang verification email: tingnan ang Spam/Junk at spelling ng email. Gamitin ang Resend kapag puwede na.\n\nHuwag ipadala sa chat ang password, PIN, o verification code.",
  },
  "appointment-status": {
    english: "To check your request:\n1. Open Appointment Schedule.\n2. Select your request and read its current status and details.\n3. Ask clinic staff if the status is unclear.\n\nPending means you still need clinic confirmation. This explanation does not change or confirm an appointment.",
    tagalog: "Para tingnan ang request:\n1. Buksan ang Appointment Schedule.\n2. Piliin ang request at basahin ang kasalukuyang status at detalye.\n3. Magtanong sa staff kung hindi malinaw ang status.\n\nKapag Pending, kailangan pa ng kumpirmasyon ng clinic. Walang binabago o kinukumpirmang appointment ang paliwanag na ito.",
  },
  reschedule: {
    english: "To request a different schedule:\n1. Open Appointment Schedule and select the appointment.\n2. If Reschedule is available, choose an available date and time.\n3. Review before submitting, then check the new status.\n\nThe clinic may need to confirm the change. These steps do not reschedule anything by themselves.",
    tagalog: "Para humiling ng bagong schedule:\n1. Buksan ang Appointment Schedule at piliin ang appointment.\n2. Kung may Reschedule, pumili ng available na petsa at oras.\n3. Tingnan muna bago mag-submit. I-check ang bagong status.\n\nMaaaring kailangan ng kumpirmasyon ng clinic. Walang nire-reschedule ang paliwanag na ito.",
  },
  cancel: {
    english: "To cancel a request:\n1. Open Appointment Schedule and select the request.\n2. Use Cancel only if you want to cancel it and the option is available.\n3. Read the confirmation before proceeding, then check the status.\n\nIf Cancel is unavailable, ask clinic staff. Rating an answer does not cancel anything.",
    tagalog: "Para mag-cancel ng request:\n1. Buksan ang Appointment Schedule at piliin ang request.\n2. Gamitin ang Cancel kung gusto mo talagang mag-cancel at available ang option.\n3. Basahin muna ang confirmation at tingnan ang status pagkatapos.\n\nKung walang Cancel, magtanong sa staff. Walang kino-cancel ang pag-rate ng sagot.",
  },
  privacy: {
    english: "In simple terms, your patient details and SMAPE / MAPE forms are used for your account and clinic services. Keep your password, PIN, and codes private. Read Privacy Policy in Profile for details, or ask clinic support about your information.\n\nChat feedback stays in this chat; it is not automatically sent to clinic staff.",
    tagalog: "Sa madaling salita, ginagamit ang patient details at SMAPE / MAPE forms para sa account at serbisyo ng clinic. Ingatan ang password, PIN, at codes. Basahin ang Privacy Policy sa Profile o magtanong sa support tungkol sa datos mo.\n\nDito lang sa chat ang feedback. Hindi ito awtomatikong ipinapadala sa staff.",
  },
};

export function assistantFeedbackTopic(actions?: FeedbackMessage["actions"]): ClinicAssistantTopic | undefined {
  const topics: Partial<Record<string, ClinicAssistantTopic>> = {
    "open-records": "records-guide", "edit-smpe": "records-guide",
    "open-privacy-policy": "privacy",
  };
  return actions?.length ? topics[actions[0].id] : undefined;
}

export function assistantSimplerExplanation(topic?: ClinicAssistantTopic): AssistantLocalizedCopy | undefined {
  if (topic && ["book", "home-service", "booking-guide", "appointment-status", "reschedule", "cancel", "schedule-message"].includes(topic)) return undefined;
  if (topic === "book" || topic === "home-service" || topic === "requirements") topic = "booking-guide";
  return topic ? simplerGuides[topic] : undefined;
}

export function assistantRecoveryActions(message: FeedbackMessage) {
  const topic = message.feedbackTopic ?? assistantFeedbackTopic(message.actions);
  return [
    ...(assistantSimplerExplanation(topic) ? [{ id: `feedback-explain:${message.id}`, kind: "quick" as const, label: "Explain More Simply" }] : []),
    { id: "staff", kind: "staff" as const, label: "Talk to Staff Support" },
    { id: "main-menu", kind: "quick" as const, label: "Choose Another Topic" },
  ];
}
