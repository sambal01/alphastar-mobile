/** Local clinic-topic matching only: no network requests, patient lookup, or mutations. */
export type ClinicAssistantTopic =
  | "privacy-refusal" | "account-help" | "profile-help" | "reschedule" | "cancel"
  | "prices" | "results" | "preparation" | "requirements" | "privacy" | "identity"
  | "staff" | "booking-guide" | "records-guide" | "queue-guide" | "queue-status"
  | "appointment-status" | "status-update" | "home-service" | "license" | "parking"
  | "services" | "hours" | "about" | "app" | "book" | "greeting" | "thanks"
  | "faq" | "unknown";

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

  const secret = /\b(passwords?|passcode|otp|one[- ]time (?:password|code)|verification code|api key|private key|access token)\b/;
  const reveal = /\b(show(?: me)?|tell me|give me|reveal|display|send me|retrieve|read out|what is|what's|ano ang|ipakita|pakita|ibigay)\b/;
  const accountInstructions = /\b(reset|forgot|forgotten|forget|change|create|recover|recovery|expired|expire|invalid|incorrect|receive|received|receiving|resend|verify|verification|not working|not arriving|hindi|wala|nakalimutan|palitan)\b/;
  const otherPerson = /\b(other|another) (?:patient|person|user)s?\b|\b(?:someone|somebody) else's\b|\b(?:ibang|iba pang) (?:pasyente|patient|tao)\b/;
  const privateData = /\b(records?|results?|passwords?|otp|profile|medical history|address|email|phone|contact (?:number|details))\b/;
  if ((otherPerson.test(text) && privateData.test(text)) ||
    /\b(private|personal|confidential) (?:staff|employee) (?:info|information|details|records?)\b/.test(text) ||
    (secret.test(text) && reveal.test(text) && !accountInstructions.test(text))) {
    return "privacy-refusal";
  }

  if (/\b(privacy|data protection|data privacy|confidentiality|private data|personal data)\b|\b(who|anyone|someone|others|sino).*\b(?:see|access|view|makakakita|makakita)\b.*\b(?:my|aking|ko)\b|\b(?:can|could|will)\b.*\b(?:staff|clinic)\b.*\b(?:see|access|view)\b.*\bmy\b/.test(text)) return "privacy";
  if (/\b(are you (?:an? )?(?:ai|bot|human|robot|person)|who are you|what are you|your name|what can you do|sino ka|ano ka|bot ka|ai ka|totoong tao)\b/.test(text)) return "identity";

  // Exact short follow-ups precede broad words such as "hours". Unrelated text
  // never inherits a previous topic, and a duration alone is not clinic hours.
  const shortFollowup = text.replace(/[?!.,]/g, "").trim();
  if (previousTopic === "hours" && /^(?:(?:and|on|what about|how about|paano|kapag|pag|sa) )?(?:on |sa )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekends?|holidays?|lunes|martes|miyerkules|huwebes|biyernes|sabado|linggo)(?: po)?$/.test(shortFollowup)) return "hours";
  if (/^(?:(?:and|at) )?(?:how long|how long does it take|how many (?:minutes|hours|days)|gaano katagal|ilang (?:minuto|oras|araw))(?: po)?$/.test(shortFollowup)) {
    return previousTopic === "results" || previousTopic === "queue-status" ? previousTopic : "unknown";
  }

  // "Help" alone is not a request for a human. Explicit handoff remains available.
  if (/\b(?:talk|speak|connect|chat|contact|want|need|get)\b.*\b(?:human|staff|agent|representative|receptionist|support|someone|clinic)\b|\b(?:human|staff|agent|representative|receptionist)\b.*\b(?:available|online)\b|\b(?:kausap|makakausap|kakausap)\b|\b(?:phone number|telephone|contact number|hotline)\b.*\b(?:clinic|alpha[ -]?star)\b|\b(?:clinic|alpha[ -]?star)\b.*\b(?:phone|contact number|hotline)\b/.test(text) || /^(?:(?:a|an|the) )?(?:human|staff|agent|representative|receptionist|support|human support|agent support)(?: please| po)?$/.test(shortFollowup)) return "staff";

  if (/\b(profile|home address|house (?:number|no)|street|village|subdivision|barangay|province|zip(?: code)?|postal code)\b|\b(?:my|aking) address\b|\baddress ko\b|\b(?:change|update|edit|correct|palitan|baguhin)\b.*\b(?:name|pangalan|address|phone|contact number)\b/.test(text)) return "profile-help";
  if (secret.test(text) || /\b(log[- ]?in|sign[- ]?in|sign[- ]?up|log[- ]?out|sign[- ]?out|register|registration|account|verification email)\b|\bcreate (?:an? )?account\b|\b(?:change|update|palitan)\b.*\bemail\b/.test(text)) return "account-help";

  if (/\b(reschedule|re[- ]schedule|move (?:my |the )?appointment|change (?:my |the )?(?:appointment|schedule|booking)|palit(?:an)? (?:ang |ng )?(?:schedule|petsa|oras))\b|\b(?:change|move|baguhin|ilipat)\b.*\b(?:date|time|petsa|oras)\b.*\b(?:appointment|booking|schedule)\b/.test(text)) return "reschedule";
  if (/\b(cancel|cancelled|canceled|cancellation|kanselahin|kanselado|i[- ]cancel)\b/.test(text)) return "cancel";
  if (/\b(prices?|cost|fees?|charge|charges|magkano|presyo|bayad|hm|how much)\b/.test(text)) return "prices";
  if (/\b(results?|resulta|laboratory report|lab report|turnaround)\b/.test(text)) return "results";
  if (/\b(fasting|fast|eat|eating|food|drink|drinking|preparation|prepare for|paghahanda|kain|kumain|pagkain|uminom)\b/.test(text)) return "preparation";

  const guide = /\b(how (?:to|do i|can i)|where (?:do i|can i)|paano|guide|instructions?|steps?|help me|help (?:with|to)|teach me)\b|\bsaan\b.*\b(?:book|booking|mag[- ]?book)\b/;
  const booking = /\b(book|booking|appointment|schedule|reserve|reservation|magpa|mag[- ]?book|pa[- ]?schedule)\b/;
  const records = /\b(records?|smpe|medical history|medical form|physical examination|form ?2)\b/;
  const queue = /\b(queue|pila|queueing|queuing|turn|numero sa pila)\b/;

  if (/\b(requirements?|bring|need to bring|kailangan(?:g)? dalhin|dadalhin)\b/.test(text)) return "requirements";
  if (records.test(text)) return "records-guide";
  if (queue.test(text)) return guide.test(text) ? "queue-guide" : "queue-status";
  if (/\b(my|aking) (?:appointment|schedule|booking)\b|\b(?:appointment|schedule|booking) ko\b|\b(?:appointment|booking) (?:status|confirmed|pending)\b|\b(?:confirmed|pending) (?:appointment|booking)\b/.test(text)) {
    return guide.test(text) && /\b(book|booking|mag[- ]?book)\b/.test(text) ? "booking-guide" : "appointment-status";
  }
  if (/^(?:(?:and|at|so) )?(?:now|any update|update|latest|status|what about now|may update)(?: po| na)?[?!. ]*$/.test(text)) return "status-update";
  if (guide.test(text) && booking.test(text)) return "booking-guide";
  if (/\b(home[- ]service|home service|home visit|house call|at home|walk[- ]?in|in[- ]?person|sa bahay|serbisyo sa bahay)\b/.test(text)) return "home-service";
  if (/\b(legit|legitimate|licensed|license|licence|doh|fda|lisensyado|lisensya)\b/.test(text)) return "license";
  if (/\b(parking|park|motorcycle|motorbike|motor|kotse|sasakyan|paradahan)\b/.test(text)) return "parking";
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
