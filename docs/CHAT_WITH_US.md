# AlphaStar Chat With Us

**Chat With Us** is the app's built-in, guided clinic assistant. It answers
supported clinic and app questions automatically; it is **not a generative AI
model, a doctor, or a live staff member**. There is no extra AI-provider account,
API key, or per-message AI charge for these local replies. Existing Firebase,
Render, network, and Tawk usage are separate.

## What patients can ask

- “What services does AlphaStar offer?”
- “Help me book an appointment.” / “Paano mag-book?”
- “Why did my OTP not arrive?”
- “How do I update my home address or ZIP code?”
- “How do I reschedule or cancel my appointment?”
- “Where is AlphaStar?” followed by “And Sunday?”
- “How long for my results?”
- “Show my schedule.” / “What is my queue number?”
- “How do I complete the SMPE form?”
- “Who can see my information?”

Replies use English or Filipino based on the question. Topic buttons are
available immediately. Specific questions take priority over broad words such
as “help,” “code,” and “how long.” Limited follow-ups stay with the recent topic;
unrecognized questions get an explanation and clinic/support choices.

## Boundaries

- Question classification and guided replies run inside the app. They do not
  send conversations to an AI provider. No AI-provider secret belongs in an APK.
- Appointment/queue replies use data already available to the signed-in
  patient. They do not look up other patients or claim a live refresh occurred.
- Asking about booking, cancellation, or rescheduling only explains the steps.
  The patient must open and confirm the relevant form to change an appointment.
- No invented prices, home-service coverage, result-release promises,
  diagnoses, prescriptions, or test-preparation instructions.
- Never paste passwords, OTPs, payment details, or sensitive medical results
  into chat. The assistant does not retrieve verification codes.
- **Agent Support** is a separate Tawk staff chat. Opening it requires the
  patient's explicit action and may share a short recent-chat summary with
  Tawk. It does not mean a staff member is online or a message has been sent.

## Knowledge maintenance

Topic matching is in `src/lib/clinicAssistant.ts`; replies and navigation are
in `src/App.tsx` (`Chat`). Home-service choices come from the app's booking
service definitions, with the current bookable catalog shown on Book Appointment.
The clinic's broader service list must not be presented as all available at home.

Clinic service categories and Kasiglahan address/hours were checked against
the [AlphaStar clinic website](https://alphastarlabclinic.com/) on October 4,
2026. Published hours are not a live holiday or appointment availability feed.
Keep the existing license validity warning and ask clinic staff for current
details when facts are unavailable. Review copied clinic facts when they change.

## Verify and release

Run `node --test test/clinic-assistant.test.cjs test/assistant-privacy.test.cjs`
and `npx tsc --noEmit`. Then rebuild and install the Android APK to receive the
mobile changes. A GitHub push or Render deployment alone does not update an
already-installed APK. No new Render environment variables are needed for the
built-in assistant.

If a generative conversational AI is wanted later, select a provider and agree
on its costs and patient-data handling first. That is a separate integration,
not something the Tawk Site API Key enables.
