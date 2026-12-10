/** Local clinic-topic matching only: no network requests, patient lookup, or mutations. */
export type ClinicAssistantTopic =
  | "privacy-refusal" | "account-help" | "profile-help" | "reschedule" | "cancel"
  | "prices" | "results" | "preparation" | "requirements" | "privacy" | "identity"
  | "staff" | "booking-guide" | "records-guide"
  | "appointment-status" | "schedule-message" | "status-update" | "home-service" | "license" | "parking"
  | "services" | "website" | "hours" | "about" | "app" | "book" | "greeting" | "thanks"
  | "terms" | "security" | "pin-help" | "authenticator-help" | "authenticator-recovery" | "records-status"
  | "support-message" | "faq" | "unknown";

export const clinicWebsiteUrl = "https://alphastarkasiglahan.com/";
// Public service names from the clinic website catalog.
export const publishedClinicServices = [
  "Complete Laboratory", "Digital X-Ray", "Ultrasound", "ECG", "Drug Testing",
  "Pre-Employment Medical Exam", "Executive Check-Up", "General Check-Up",
  "Medical Certificate", "Painless Tuli", "Student Pack",
] as const;

function normalizedQuestion(input: string): string {
  return input.toLowerCase().normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\b(?:appoinment|apointment|appoitment|appointement|appoitnment)s?\b/g, "appointment")
    .replace(/\b(?:reschdule|reshedule|resched)\b/g, "reschedule")
    .replace(/\bpano\b/g, "paano")
    .replace(/\s+/g, " ").trim();
}

/**
 * Match specific requests before broad clinic words. The caller remains responsible
 * for urgent/medical safety handling and for confirming every account action.
 * previousTopic is used only for short, recognizable topic-specific follow-ups.
 */
export function resolveClinicAssistantTopic(
  input: string,
  previousTopic?: ClinicAssistantTopic,
): ClinicAssistantTopic {
  const text = normalizedQuestion(input);
  if (!text) return "unknown";

  const secret = /\b(passwords?|pins?|passcode|otp|one[- ]time (?:password|code)|verification code|authenticator code|recovery codes?|setup key|api key|private key|access token)\b/;
  const reveal = /\b(show(?: me)?|tell me|give me|reveal|display|send me|retrieve|read out|what is|what's|ano ang|ipakita|pakita|ibigay)\b/;
  const accountInstructions = /\b(reset|forgot|forgotten|forget|change|create|recover|recovery|expired|expire|invalid|incorrect|receive|received|receiving|resend|verify|verification|not working|not arriving|hindi|wala|nakalimutan|palitan)\b/;
  const otherPerson = /\b(other|another) (?:patient|person|user)s?\b|\b(?:someone|somebody) else's\b|\b(?:ibang|iba pang) (?:pasyente|patient|tao)\b/;
  const privateData = /\b(records?|results?|passwords?|pins?|otp|authenticator|recovery codes?|profile|medical history|address|email|phone|contact (?:number|details))\b/;
  if ((otherPerson.test(text) && privateData.test(text)) ||
    /\b(private|personal|confidential) (?:staff|employee) (?:info|information|details|records?)\b/.test(text) ||
    (secret.test(text) && reveal.test(text) && !accountInstructions.test(text) && !/^(?:what is|what's|ano ang) (?:an? |the purpose of (?:an? )?)(?:authenticator code|pin|otp|recovery code|verification code)\b/.test(text))) {
    return "privacy-refusal";
  }

  if (/\b(terms?(?: and| &)? (?:conditions?|service)|terms of (?:conditions?|service)|termos|kundisyon|mga tuntunin)\b/.test(text)) return "terms";
  if (/\b(privacy|data protection|data privacy|confidentiality|private data|personal data)\b|\b(who|anyone|someone|others|sino).*\b(?:see|access|view|makakakita|makakita)\b.*\b(?:my|aking|ko)\b|\b(?:can|could|will)\b.*\b(?:staff|clinic)\b.*\b(?:see|access|view)\b.*\bmy\b/.test(text)) return "privacy";
  if (/\b(are you (?:an? )?(?:ai|bot|human|robot|person)|who are you|what are you|your name|what can you do|sino ka|ano ka|bot ka|ai ka|totoong tao)\b/.test(text)) return "identity";

  if (/\b(home[- ]services?|home visits?|house calls?|queue|queueing|queuing|pila|book(?:ing)?|appointments?|reschedule)\b/.test(text)) return "staff";

  // Exact short follow-ups precede broad words such as "hours". Unrelated text
  // never inherits a previous topic, and a duration alone is not clinic hours.
  const shortFollowup = text.replace(/[?!.,]/g, "").trim();
  if (previousTopic === "hours" && /^(?:(?:and|on|what about|how about|paano|kapag|pag|sa) )?(?:on |sa )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekends?|holidays?|lunes|martes|miyerkules|huwebes|biyernes|sabado|linggo)(?: po)?$/.test(shortFollowup)) return "hours";
  if (/^(?:(?:and|at) )?(?:how long|how long does it take|how many (?:minutes|hours|days)|gaano katagal|ilang (?:minuto|oras|araw))(?: po)?$/.test(shortFollowup)) {
    return previousTopic === "results" ? previousTopic : "unknown";
  }
  if (/^(?:what time|when|what date|what day|anong oras|anong petsa|kailan)(?: po)?$/.test(shortFollowup) && previousTopic === "appointment-status") return "appointment-status";
  if (/^(?:how|how do i do that|what next|paano|paano gawin|ano ang susunod)(?: po)?$/.test(shortFollowup) && previousTopic && ["security", "pin-help", "authenticator-help", "authenticator-recovery", "records-status"].includes(previousTopic)) return previousTopic;

  // "Help" alone is not a request for a human. Explicit handoff remains available.
  if (/\b(?:prepare|write|draft|gumawa)\b.*\b(?:message|mensahe)\b/.test(text) && /\b(?:appointment|schedule|booking|home[- ]service)\b/.test(text)) return "schedule-message";
  if (/\b(?:prepare|write|draft|gumawa|ihanda)\b.*\b(?:support|message|mensahe)\b/.test(text)) return "support-message";
  if (/\b(?:talk|speak|connect|chat|contact|want|need|get)\b.*\b(?:human|staff|agent|representative|receptionist|support|someone|clinic)\b|\b(?:human|staff|agent|representative|receptionist)\b.*\b(?:available|online)\b|\b(?:kausap|makakausap|kakausap)\b|\b(?:phone number|telephone|contact number|hotline)\b.*\b(?:clinic|alpha[ -]?star)\b|\b(?:clinic|alpha[ -]?star)\b.*\b(?:phone|contact number|hotline)\b/.test(text) || /^(?:(?:a|an|the) )?(?:human|staff|agent|representative|receptionist|support|human support|agent support|staff support)(?: please| po)?$/.test(shortFollowup)) return "staff";

  // Security topics precede broad account, cancel, profile and app words.
  const authenticator = /\b(authenticator|authenticcator|authentecator|authentication app|2fa|two[- ](?:factor|step)|double authenticator|recovery codes?|backup codes?)\b/;
  const lostCode = /\b(lost|forgot|forgotten|missing|recover|recovery|backup|not saved|didn't save|did not save|haven't saved|cannot access|can't access|new phone|broken phone|nawala|nakalimutan|hindi na[- ]?save|di na[- ]?save|walang code)\b/;
  if (authenticator.test(text) || (previousTopic && ["authenticator-help", "authenticator-recovery"].includes(previousTopic) && /\bcodes?\b/.test(text) && lostCode.test(text))) return lostCode.test(text) ? "authenticator-recovery" : "authenticator-help";
  if (/\bcodes?\b/.test(text) && lostCode.test(text) && !/\b(?:email|otp|verification|password|pin)\b/.test(text)) return "security";
  if (/\bpins?\b/.test(text)) return "pin-help";
  if (/\b(security|secure (?:my )?account|seguridad|protect (?:my )?account)\b/.test(text)) return "security";

  if (/\b(profile|home address|house (?:number|no)|street|village|subdivision|barangay|province|zip(?: code)?|postal code)\b|\b(?:my|aking) address\b|\baddress ko\b|\b(?:change|update|edit|correct|palitan|baguhin)\b.*\b(?:name|pangalan|address|phone|contact number)\b/.test(text)) return "profile-help";
  if (secret.test(text) || /\b(log[- ]?in|sign[- ]?in|sign[- ]?up|log[- ]?out|sign[- ]?out|register|registration|account|verification email)\b|\bcreate (?:an? )?account\b|\b(?:change|update|palitan)\b.*\bemail\b/.test(text)) return "account-help";

  if (/\b(reschedule|re[- ]schedule|move (?:my |the )?appointment|change (?:my |the )?(?:appointment|schedule|booking)|palit(?:an)? (?:ang |ng )?(?:schedule|petsa|oras))\b|\b(?:change|move|baguhin|ilipat)\b.*\b(?:date|time|petsa|oras)\b.*\b(?:appointment|booking|schedule)\b/.test(text)) return "reschedule";
  if (/\b(cancel|cancelled|canceled|cancellation|kanselahin|kanselado|i[- ]cancel)\b/.test(text)) return "cancel";
  if (/\b(prices?|cost|fees?|charge|charges|magkano|presyo|bayad|hm|how much)\b/.test(text)) return "prices";
  if (/\b(results?|resulta|laboratory report|lab report|turnaround)\b/.test(text)) return "results";
  if (/\b(fasting|fast|eat|eating|food|drink|drinking|preparation|prepare for|paghahanda|kain|kumain|pagkain|uminom)\b/.test(text)) return "preparation";

  const guide = /\b(how (?:to|do i|can i)|where (?:do i|can i)|paano|guide|instructions?|steps?|help me|help (?:with|to)|teach me)\b|\bsaan\b.*\b(?:book|booking|mag[- ]?book)\b/;
  const booking = /\b(book|booking|appointment|schedule|reserve|reservation|magpa|mag[- ]?book|pa[- ]?schedule)\b/;
  const records = /\b(records?|smpe|smape|mape|medical history|medical form|physical examination|form ?2)\b/;

  if (/\b(requirements?|bring|need to bring|kailangan(?:g)? dalhin|dadalhin)\b/.test(text)) return "requirements";
  if (records.test(text)) return /\b(submitted|review|approved|pending|rejected|status|already|na[- ]?submit|naipasa)\b/.test(text) && !guide.test(text) ? "records-status" : "records-guide";
  if (/\b(my|aking)\b.{0,32}\b(?:appointment|schedule|booking)\b|\b(?:appointment|schedule|booking)\b.{0,24}\bko\b|\b(?:appointment|booking) (?:status|confirmed|pending)\b|\b(?:confirmed|pending) (?:appointment|booking)\b|\bi (?:have |have already |already )?booked\b|\bi (?:have |have already |already )?(?:submitted|requested)\b.{0,32}\b(?:appointment|booking)\b|\bi have (?:an? )?(?:book(?:ed)? )?(?:appointment|booking)\b|\b(?:nakapag[- ]?book|nag[- ]?book (?:na )?ako|may (?:appointment|booking) (?:na )?ako)\b/.test(text)) {
    return guide.test(text) && /\b(book|booking|mag[- ]?book)\b/.test(text) ? "booking-guide" : "appointment-status";
  }
  if (/^(?:(?:and|at|so) )?(?:now|any update|update|latest|status|what about now|may update)(?: po| na)?[?!. ]*$/.test(text)) return "status-update";
  if (guide.test(text) && booking.test(text)) return "booking-guide";
  if (/\b(home[- ]service|home service|home visit|house call|at home|walk[- ]?in|in[- ]?person|sa bahay|serbisyo sa bahay)\b/.test(text)) return "home-service";
  if (/\b(legit|legitimate|licensed|license|licence|doh|fda|lisensyado|lisensya)\b/.test(text)) return "license";
  if (/\b(parking|park|motorcycle|motorbike|motor|kotse|sasakyan|paradahan)\b/.test(text)) return "parking";
  if (/\b(website|web site|alphastarkasiglahan\.com)\b/.test(text)) return "website";
  if (/\b(hours?|opening|closing|open|close|location|address|directions|oras|saan|nasaan|clinic schedule|anong araw)\b|\bwhere (?:is|can i find)\b.*\b(?:clinic|alpha[ -]?star)\b/.test(text)) return "hours";
  if (/\b(services?|serbisyo|laboratory|tests?|drug testing|ecg|medical consultation|packages?|offers?|cbc|urinalysis|x[- ]?ray|ultrasound|vaccin(?:e|es|ation)|bakuna|check[- ]?up|anti[- ]?rabies|tetanus)\b/.test(text) && !booking.test(text)) return "services";
  if (/\b(?:about|using|use|gamitin|tungkol sa) (?:our |the |this |your |ang |itong |ng )?(?:alpha[ -]?star )?app\b|\bapp (?:guide|help|instructions)\b/.test(text)) return "app";
  if (booking.test(text)) return "book";
  if (/\b(alpha[ -]?star|about (?:the )?(?:clinic|klinika)|tell me about (?:the )?clinic|ano ang (?:clinic|klinika))\b/.test(text)) return "about";

  if (/^(hi|hello|hey|good morning|good afternoon|good evening|kumusta|kamusta|magandang (?:umaga|hapon|gabi))(?: po)?[!?. ]*$/.test(text)) return "greeting";
  if (/^(?:thank you|thanks|thank you very much|salamat|maraming salamat)(?: po)?[!?. ]*$/.test(text)) return "thanks";
  if (/\b(faq|questions?|tanong|help|menu|topics)\b/.test(text)) return "faq";
  return "unknown";
}

export const assistantSecurityGuides = {
  security: {
    english: "Your app PIN, email OTP and authenticator code are different.\n• PIN: your saved 6-digit code for unlocking Alphastar.\n• Email OTP: a temporary verification code for an email/password or PIN recovery step.\n• Authenticator: a rotating code from your authenticator app for optional two-factor protection.\n\nOpen Profile > Security Settings to manage supported options. Never send any password, PIN, setup key or recovery code in chat.",
    tagalog: "Magkaiba ang app PIN, email OTP at authenticator code.\n• PIN: ang naka-save mong 6-digit code para i-unlock ang Alphastar.\n• Email OTP: pansamantalang code para sa email/password o PIN recovery.\n• Authenticator: nagbabagong code mula sa authenticator app para sa optional two-factor protection.\n\nBuksan ang Profile > Security Settings. Huwag ipadala sa chat ang password, PIN, setup key o recovery code.",
  },
  "pin-help": {
    english: "Forgot your app PIN?\n1. On the Alphastar PIN screen, tap Forgot PIN.\n2. Complete the email verification steps shown in the app.\n3. Create and confirm a new 6-digit PIN. Your saved PIN is not emailed to you.\n\nAlready signed in? Open Profile > Security Settings > Change PIN. Resetting a PIN does not remove authenticator protection. Enter codes only in the app's verification fields, never in chat.",
    tagalog: "Nakalimutan ang app PIN?\n1. Sa PIN screen ng Alphastar, pindutin ang Forgot PIN.\n2. Sundin ang email verification sa app.\n3. Gumawa at kumpirmahin ang bagong 6-digit PIN. Hindi ipinapadala sa email ang dati mong PIN.\n\nKung naka-login na, buksan ang Profile > Security Settings > Change PIN. Hindi inaalis ng PIN reset ang authenticator protection. Sa verification fields lang ilagay ang code, hindi sa chat.",
  },
  "authenticator-help": {
    english: "To connect an authenticator:\n1. Open Profile > Security Settings > Authenticator app and tap On. Account confirmation may be needed.\n2. Scan the QR with Google Authenticator or another compatible app. On the same phone, copy the setup key and add it as Time based in your authenticator app.\n3. Enter its current 6-digit code in the Alphastar setup screen and tap Verify. Protection stays OFF until the server confirms it.\n4. Save the one-use recovery codes somewhere private outside this app.\n\nAt sign-in, use the authenticator code or one unused recovery code, not your app PIN or an email OTP. The chatbot cannot turn protection on or off for you.",
    tagalog: "Para ikonekta ang authenticator:\n1. Buksan ang Profile > Security Settings > Authenticator app at pindutin ang On. Maaaring kailangan ang account confirmation.\n2. I-scan ang QR sa Google Authenticator o katugmang app. Kung iisang phone, kopyahin ang setup key at idagdag bilang Time based sa authenticator app.\n3. Ilagay ang kasalukuyang 6-digit code sa setup screen ng Alphastar at pindutin ang Verify. OFF pa rin hanggang kumpirmahin ng server.\n4. Itago sa ligtas na lugar sa labas ng app ang one-use recovery codes.\n\nSa sign-in, authenticator code o isang hindi pa nagagamit na recovery code ang gamitin, hindi app PIN o email OTP. Hindi kayang i-on o i-off ito ng chatbot para sa iyo.",
  },
  "authenticator-recovery": {
    english: "Lost your authenticator code or did not save the recovery codes?\n1. If you still have your authenticator app, open the Alphastar entry and use its current rotating code in the sign-in screen.\n2. If you saved recovery codes, tap Use a recovery code instead and enter one unused code there. Each recovery code works once.\n3. If the app and recovery codes are both unavailable, contact clinic staff for identity-checked account recovery. Email verification or a PIN reset alone cannot turn two-factor protection off.\n\nDo not send codes, QR screenshots or setup keys to this chat or staff messages. The chatbot cannot retrieve or generate your missing codes.",
    tagalog: "Nawala ang authenticator o hindi na-save ang recovery codes?\n1. Kung may authenticator app ka pa, buksan ang Alphastar entry at gamitin ang kasalukuyang code sa sign-in screen.\n2. Kung may naitabi kang recovery codes, piliin ang Use a recovery code instead at ilagay doon ang isang hindi pa nagagamit na code. Isang beses lang puwede ang bawat recovery code.\n3. Kung parehong wala ang app at recovery codes, makipag-ugnayan sa clinic staff para sa identity-checked recovery. Hindi sapat ang email verification o PIN reset lang para alisin ang two-factor protection.\n\nHuwag ipadala rito o sa staff message ang codes, QR screenshot o setup key. Hindi kayang kunin o gumawa ng chatbot ng nawawala mong code.",
  },
};

/** Recognize actual secret values without mistaking recovery questions for secrets. */
export function containsAssistantSecret(input: string): boolean {
  if (/\b\d{6}\b|\b[a-f0-9]{8}(?:-[a-f0-9]{8}){3}\b|\b[A-Z2-7]{32}\b|\b(?:[A-Z2-7]{4}[ -]){7}[A-Z2-7]{4}\b|otpauth:\/\/|-----BEGIN (?:RSA )?PRIVATE KEY-----/i.test(input)) return true;
  const labelled = input.match(/\b(?:password|pin|otp|verification code|authenticator code|setup key|recovery code)(?:\s+ko)?\s*(?:is\b|ay\b|:|=)\s*(\S+)/i);
  return Boolean(labelled && !/^(?:not|incorrect|invalid|expired|missing|lost|forgotten|unavailable|different|hindi|wala|nawala|nakalimutan)\b/i.test(labelled[1]));
}

type AssistantAppointment = {
  id: string; serviceName?: string; scheduledAt?: string; requestedScheduledAt?: string;
  status?: string; appointmentStatus?: string; appointmentNumber?: string; ref?: string; referenceId?: string;
  deleted?: boolean; deletedAt?: string; visitType?: string;
};

export function assistantAppointmentReply(suppliedRows: ReadonlyArray<AssistantAppointment>, _preparedMessage = false) {
  const preparedMessage = false;
  const rows = suppliedRows.filter(row => !row.deleted && !row.deletedAt && row.visitType !== "clinic");
  if (!rows.length) return {
    english: "No saved appointment records are currently loaded. Open Schedule to refresh and view your records, or contact clinic staff for help.",
    tagalog: "Walang naka-save na appointment record na kasalukuyang lumalabas. Buksan ang Schedule para i-refresh at tingnan ang records, o makipag-ugnayan sa clinic staff para sa tulong.",
  };
  const status = (row: typeof rows[number]) => (row.status || row.appointmentStatus || "Not provided").replace(/[_-]/g, " ");
  const active = rows.filter(row => ["pending", "confirmed", "approved", "scheduled", "on the way", "reschedule requested", "checked in", "in progress"].includes(status(row).toLowerCase()));
  const timestamp = (row: typeof rows[number]) => row.scheduledAt ? Date.parse(row.scheduledAt) : NaN;
  const sorted = [...(active.length ? active : rows)].sort((a, b) => {
    const rank = (row: typeof rows[number]) => Number.isFinite(timestamp(row)) ? timestamp(row) >= Date.now() ? 0 : 1 : 2;
    const direction = active.length ? 1 : -1;
    return (active.length ? rank(a) - rank(b) : 0) || direction * ((Number.isFinite(timestamp(a)) ? timestamp(a) : 0) - (Number.isFinite(timestamp(b)) ? timestamp(b) : 0));
  });
  const details = (tagalog: boolean) => sorted.slice(0, 3).map((row, index) => {
    const confirmed = ["confirmed", "approved"].includes(status(row).toLowerCase());
    const date = Number.isFinite(timestamp(row)) ? new Intl.DateTimeFormat(tagalog ? "fil-PH" : "en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }).format(new Date(timestamp(row))) + " (Philippine time)" : tagalog ? "Wala pang petsa/oras mula sa clinic" : "No date/time provided by the clinic";
    const reference = [row.appointmentNumber, row.ref, row.referenceId, /^APT-/i.test(row.id) ? row.id : ""].find(value => value?.trim())?.trim();
    const rescheduling = status(row).toLowerCase() === "reschedule requested";
    const pending = status(row).toLowerCase() === "pending";
    const label = confirmed ? tagalog ? "Kumpirmadong schedule" : "Confirmed schedule" : rescheduling ? tagalog ? "Kasalukuyang schedule" : "Current schedule" : pending ? tagalog ? "Hiniling na schedule" : "Requested schedule" : tagalog ? "Nakatala na schedule" : "Recorded schedule";
    const requested = row.requestedScheduledAt ? Date.parse(row.requestedScheduledAt) : NaN;
    const change = rescheduling && Number.isFinite(requested)
      ? `\n${tagalog ? "Hiniling na bagong schedule" : "Requested new schedule"}: ${new Intl.DateTimeFormat(tagalog ? "fil-PH" : "en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }).format(new Date(requested))}` : "";
    return `${index + 1}. ${row.serviceName || "Home-service appointment"}\nReference ID: ${reference || (tagalog ? "Hindi available" : "Not available")}\n${label}: ${date}${change}\nStatus: ${status(row)}`;
  }).join("\n\n");
  if (preparedMessage) return {
    english: `Prepared message — not sent\n\nHello, Alphastar staff. I would like an update on my home-service appointment.\n\n${details(false)}\n\nPlease confirm the current status and next steps. Thank you.\n\nReview and copy this message into Staff Support yourself. Preparing it does not book, reschedule or confirm an appointment.`,
    tagalog: `Handang mensahe — hindi pa naipapadala\n\nHello, Alphastar staff. Gusto ko pong humingi ng update sa home-service appointment ko.\n\n${details(true)}\n\nPakikumpirma po ang kasalukuyang status at susunod na hakbang. Salamat.\n\nBasahin at kopyahin ang mensahe sa Staff Support kung gusto mo itong ipadala. Hindi ito nagbu-book, nagre-reschedule o nagkukumpirma ng appointment.`,
  };
  return {
    english: `Saved appointment records${sorted.length > 3 ? " (showing the 3 most recent)" : ""}:\n\n${details(false)}\n\nOpen Schedule to view the complete read-only history. Contact clinic staff if you need help understanding a saved record.`,
    tagalog: `Mga naka-save na appointment record${sorted.length > 3 ? " (3 pinakabago ang ipinapakita)" : ""}:\n\n${details(true)}\n\nBuksan ang Schedule para makita ang buong read-only na history. Makipag-ugnayan sa clinic staff kung kailangan ng tulong sa record.`,
  };
}
