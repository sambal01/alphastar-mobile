export type ChatLanguage = "english" | "tagalog" | "taglish";
export type ChatFeedback = "helpful" | "unhelpful";
export type AssistantLocalizedCopy = { english: string; tagalog: string; taglish?: string };

export const CHAT_TEAL = "#0d847b";
export const CHAT_INTRO_DELAY_MS = 1000;
export const CHAT_TOPIC_DELAY_MS = 1500;
export const CHAT_TIMESTAMP_INTERVAL_MS = 15000;

export function assistantCopyText(copy: AssistantLocalizedCopy, language: ChatLanguage) {
  // Older conversations may carry "taglish". Present them through the Tagalog
  // choice as well, so this interface consistently has two separate languages.
  return language === "english" ? copy.english : copy.tagalog;
}

export const assistantWelcomeCopy: AssistantLocalizedCopy = {
  english: "Hello, Patient! I’m the Alphastar Help Bot. Choose a topic below or type your question. I’m here to guide you.",
  tagalog: "Hello, Pasyente! Ako ang Alphastar Help Bot. Pumili sa ibaba o i-type ang tanong mo. Tutulungan kita sa mga hakbang.",
};

// Static interface labels only. Patient messages, names, service values and drafts
// are never translated, saved here, or sent to a translation service.
const TAGALOG_LABELS: Record<string, string> = {
  "About Alphastar": "Tungkol sa Alphastar", "About the App": "Tungkol sa App",
  "My Schedule": "Schedule Ko", "Privacy Policy": "Privacy ng Datos", "Talk to Staff Support": "Kausapin ang Support",
  "Chat with staff": "Makipag-chat sa staff", "Cancel": "Huwag ituloy",
  "Prepare schedule message": "Ihanda ang mensahe tungkol sa schedule",
  "Prepare a Support Message": "Gumawa ng Message para sa Staff",
  "Copy message": "Kopyahin ang message",
  "Terms and Conditions": "Mga Tuntunin at Kundisyon", "View Terms and Conditions": "Basahin ang Terms and Conditions",
  "PIN and Authenticator Help": "Tulong sa PIN at Authenticator", "Forgot PIN": "Nakalimutang PIN",
  "Authenticator Setup and Sign-in": "Pag-setup at Sign-in sa Authenticator", "Lost Authenticator or Recovery Codes": "Nawalang Authenticator o Recovery Codes",
  "Open Security Settings": "Buksan ang Security Settings", "Open Medical History": "Buksan ang Medical History", "Open Appointment Schedule": "Buksan ang Appointment Schedule",
  "About Home Services": "Tungkol sa Home Service", "About Medical Records": "Tungkol sa Medical Records",
  "Back to Main Menu": "Balik sa Menu", "Clinic Schedule": "Oras ng Clinic", "All Services Offered": "Mga Serbisyo",
  "Vehicle Parking": "Paradahan", "Home Service": "Home Service", "Is Alphastar Licensed?": "Lisensyado ba ang Alphastar?",
  "Book an Appointment": "Mag-request ng Home Service", "Visit Clinic Website": "Buksan ang Website ng Clinic",
  "Back to About Alphastar": "Balik sa Tungkol sa Alphastar", "Go to Book Appointment": "Buksan ang Book Appointment",
  "Ask Staff Support": "Magtanong sa Support", "Back to About the App": "Balik sa Tungkol sa App",
  "Go to Medical Records": "Buksan ang Medical Records", "Edit your latest form": "I-edit ang pinakabagong form",
  "Go to Queue": "Buksan ang Queue", "My Queue": "Queue Ko", "Ask About Parking": "Magtanong sa Paradahan",
  "Ask About Home Service": "Magtanong sa Home Service", "View Published License": "Tingnan ang Lisensya",
  "Ask About Licensing": "Magtanong sa Lisensya", "View Privacy Policy": "Basahin ang Privacy Policy",
  "Connect to Staff Support": "Kumonekta sa Support", "Continue with AlphaStar Assistant": "Ituloy ang Chat sa Bot",
  "Show Clinic Topics": "Ipakita ang Mga Paksa", "Try Again": "Subukan Ulit", "Edit details": "Baguhin ang Detalye",
  "Confirm appointment request": "Kumpirmahin ang Request", "Check Appointment Status": "Tingnan ang Status",
  "Yes, That Helped": "Oo, Nakatulong", "No, I Still Need Help": "Hindi, Kailangan Pa ng Tulong",
  "Explain More Simply": "Ipaliwanag nang Mas Simple", "Choose Another Topic": "Pumili ng Ibang Paksa",
};
export function assistantActionLabel(label: string, language: ChatLanguage) {
  const currentLabel = label === "Continue with AlphaStar Assistant" ? "Back to Main Menu" : label.replace(/Agent Support/g, "Staff Support");
  return language === "english" ? currentLabel : TAGALOG_LABELS[currentLabel] || currentLabel;
}

export function assistantActiveMessageId(messages: readonly { id: string; role: string }[]) {
  for (let index = messages.length - 1; index >= 0; index--) {
    if (messages[index].role === "patient") return "";
    if (messages[index].role === "assistant") return messages[index].id;
  }
  return "";
}

const TAGALOG_LITERALS: Record<string, string> = {
  "What would you like help with? Choose a topic below.": "Saan mo kailangan ng tulong? Pumili sa ibaba o i-type ang tanong mo.",
  "Would you like me to connect you with an Alphastar Clinic staff member?": "Gusto mo bang kumonekta sa clinic staff?",
  "Would you like me to connect you with an Alphastar Clinic staff member? Only your patient ID is shared automatically. You choose what to type and send.": "Gusto mo bang kumonekta sa clinic staff? Patient ID lang ang awtomatikong ibabahagi. Ikaw ang pipili ng ita-type at ipapadala.",
  "No problem. We can continue here. What would you like help with?": "Sige, ituloy natin ang chat. Saan mo kailangan ng tulong?",
  "I've stopped this booking draft. Your existing appointments are unchanged.": "Itinigil ko ang draft na ito. Walang binago sa dati mong appointments.",
  "Please choose a valid date and time before confirming.": "Pumili muna ng tamang petsa at oras bago kumpirmahin.",
  "Please enter the patient's full name.": "Ilagay ang buong pangalan ng pasyente.",
  "Please enter a valid contact number.": "Ilagay ang tamang contact number.",
  "Please enter a valid email address.": "Ilagay ang tamang email address.",
  "Please choose one of the listed laboratory services.": "Pumili ng isang serbisyo sa listahan.",
  "Please enter the date as YYYY-MM-DD, or type tomorrow.": "Ilagay ang petsa bilang YYYY-MM-DD, o i-type ang tomorrow.",
  "Please choose today or a future date.": "Piliin ang araw na ito o isang susunod na petsa.",
  "Please choose one of the available home-service time slots.": "Pumili ng isang available na oras sa listahan.",
  "Please confirm the request or choose Edit details.": "Kumpirmahin ang request o piliin ang Baguhin ang Detalye.",
  "Your appointment request has been submitted successfully. Please wait for confirmation from Alphastar Laboratory.": "Na-submit na ang request mo. Hintayin ang kumpirmasyon ng Alphastar Laboratory.",
  "You do not have an active appointment request yet.": "Wala ka pang aktibong appointment request.",
  "No active queue entry is currently available in your account. Your queue number will appear after clinic check-in.": "Wala pang aktibong queue entry sa account mo. Lalabas ang number kapag na-check in ka ng clinic.",
  "The clinic has not provided an estimated wait.": "Wala pang ibinigay na tantiyang oras ng paghihintay ang clinic.",
  "The clinic website could not be opened. Please try again or contact clinic staff.": "Hindi mabuksan ang website ng clinic. Subukan ulit o magtanong sa staff.",
  "Opening AlphaStar Staff Support. Please type and send your concern there. This opens a separate staff chat; it does not guarantee that a staff member is available or that a message has already been sent.": "Binubuksan ang Staff Support. I-type at ipadala doon ang concern mo. Hiwalay itong chat sa staff; hindi nito kinukumpirma na available ang staff o naipadala na ang message.",
};

function literalText(text: string, language: ChatLanguage) {
  if (language === "english") {
    return Object.entries(TAGALOG_LITERALS).find(([, tagalog]) => tagalog === text)?.[0] || text;
  }
  if (TAGALOG_LITERALS[text]) return TAGALOG_LITERALS[text];
  const prefixes: Record<string, string> = {
    "Please review your appointment request:": "Tingnan muna ang appointment request mo:",
    "Appointment update:": "Update sa appointment:", "Queue update:": "Update sa queue:",
    "Full name:": "Buong pangalan:", "Contact number:": "Contact number:", "Email address:": "Email address:",
    "Service:": "Serbisyo:", "Date:": "Petsa:", "Time:": "Oras:", "Appointment:": "Appointment:",
    "Schedule:": "Schedule:", "Status:": "Status:", "Note:": "Note:", "Your queue:": "Queue mo:",
  };
  return text.split("\n").map(line => {
    if (TAGALOG_LITERALS[line]) return TAGALOG_LITERALS[line];
    const prefix = Object.keys(prefixes).find(prefix => line.startsWith(prefix));
    return prefix ? prefixes[prefix] + line.slice(prefix.length) : line;
  }).join("\n");
}

export function assistantMessageText(message: {
  text: string; role: "assistant" | "patient" | "system"; greetingName?: string; localizedCopy?: AssistantLocalizedCopy;
}, language: ChatLanguage) {
  if (message.role === "patient") return message.text;
  if (message.greetingName) return assistantCopyText(assistantWelcomeCopy, language);
  return literalText(message.localizedCopy ? assistantCopyText(message.localizedCopy, language) : message.text, language);
}

export function assistantRelativeTime(createdAt: number, now: number, language: ChatLanguage) {
  const elapsed = Math.max(0, now - createdAt);
  const minutes = Math.floor(elapsed / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (language !== "english") return days ? `${days} araw na` : hours ? `${hours} oras na` : minutes ? `${minutes} minuto na` : "Ngayon lang";
  return days ? `${days} ${days === 1 ? "day" : "days"} ago` : hours ? `${hours} ${hours === 1 ? "hour" : "hours"} ago` : minutes ? `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago` : "Just now";
}

export function assistantSentTime(createdAt: number) {
  return new Date(createdAt).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", hour12: true });
}

export function assistantFeedbackCopy(vote: ChatFeedback, canExplain = true): AssistantLocalizedCopy {
  return vote === "helpful" ? {
    english: "Glad that helped! Your feedback stays in this chat only. What else do you need?",
    tagalog: "Mabuti at nakatulong! Dito lang sa chat ang feedback mo. Ano pa ang kailangan mo?",
  } : {
    english: canExplain
      ? "Thanks for letting me know. Choose Explain More Simply for the steps, choose another topic, or talk to clinic staff."
      : "Thanks for letting me know. You can ask another question, choose another topic, or talk to clinic staff.",
    tagalog: canExplain
      ? "Salamat sa pagsabi. Piliin ang Ipaliwanag nang Mas Simple para sa mga hakbang. Puwede ring magtanong ulit, pumili ng ibang paksa, o kumausap ng staff."
      : "Salamat sa pagsabi. Puwede kang magtanong ulit, pumili ng ibang paksa, o kumausap ng staff.",
  };
}

export function assistantRequestedLanguage(input: string): ChatLanguage | undefined {
  const text = input.toLowerCase().trim().replace(/[.!?]+$/, "").trim();
  if (/^(?:(?:use|speak|switch to|translate to|in|gamitin ang|mag|paki)[ -])?english(?: please| po| pls| lang)?$/.test(text)) return "english";
  if (/^(?:(?:use|speak|switch to|translate to|in|gamitin ang|mag|paki)[ -])?(?:tagalog|filipino)(?: please| po| pls| lang)?$/.test(text)) return "tagalog";
  return undefined;
}

export function assistantNavigates(actionId: string) {
  return ["book", "open-records", "open-queue", "open-privacy-policy", "open-terms-and-conditions", "open-schedule", "open-medical-history", "open-security-settings", "edit-smpe", "clinic-website", "license-source", "connect-human"].includes(actionId);
}
