# Chat assistant scope and reply contract

Implemented in local mobile and website source on 18 October 2026. No external AI service, new patient-data endpoint, automatic booking or cloud publication was added.

## Shared guidance

- Terms and Conditions appears beside Privacy Policy in the chat topic menu. Legal-page navigation is an explicit tap; mobile chat state is retained on return and remains scoped to the signed-in patient.
- English and Tagalog guidance distinguishes the saved app PIN, email verification OTP, rotating authenticator code and one-use recovery codes.
- Authenticator setup is enabled only after server verification. The bot never creates, retrieves, accepts or resets a patient's security credentials, disables MFA, or promises that email alone can bypass it.
- Losing both the authenticator and recovery codes requires the clinic's identity-checked recovery process. Do not promise automatic recovery or a guaranteed completion time.
- Guidance may explain available screens and actions, but must not claim an unpublished silent-Google-verification feature is live.
- Personal security codes must not be repeated into a staff handoff or message draft.

## Signed-in mobile chat

- Understand conversational appointment questions such as "I have booked an appointment", "what time is my book appointment", and their Tagalog equivalents as status requests, not new booking requests or clinic opening-hours questions.
- Use only appointment information already loaded for the current signed-in patient. Preserve the supplied status; a requested date/time is not a confirmed visit. Do not fabricate missing dates, times or clinic decisions.
- Handle multiple appointments explicitly rather than silently treating an arbitrary first row as the requested appointment. Appointment follow-ups must stay on topic; unrelated questions must not inherit private context.
- Medical-record assistance uses the existing app's medical-record/history pages. The chatbot must not invent review results, diagnose conditions or expose another patient's records. Sensitive form contents are not needed for general guidance.
- Opening booking, records, security or legal screens requires a patient tap; chatting or rating a reply cannot submit a booking, change an SMPE draft or alter security settings.

## Public website chat

- This is a public guide with no authenticated patient lookup. Appointment-time/status questions must clearly say that the website bot cannot see or confirm the patient's booking, and direct them to Alphastar Mobile > Profile > Appointment Schedule or clinic staff.
- SMPE replies describe where to fill, view and check review status; they do not claim to read private medical records or laboratory results.
- PIN/authenticator replies describe the mobile app, not security credentials for the public website chat.
- Privacy Policy and Terms and Conditions link to the existing local legal pages. Links must not include chat text, patient identifiers or codes.
- Enlarge the dialog while retaining viewport/keyboard limits, scrolling for long content, accessible controls, reduced-motion handling and existing explicit support-message consent.

## Verification

Test intent precedence, common spelling and mixed-language questions, follow-ups, missing/multiple appointment data, safe recovery messages, legal-page return, secret refusal/redaction, and absence of implicit mutations. Run mobile tests/typechecks and website unit/browser checks at narrow phone, regular phone, tablet and desktop widths. Publishing the website, backend or APK remains a separate release step.

### Results (18 October 2026)

- Full mobile `test/*.test.cjs` suite passed. After the final safety changes, focused chat/legal/presentation/feedback checks and the TypeScript typecheck passed again. The final matcher unit run passed all 43 tests.
- Website security/conversation unit checks passed all five tests in `C:\capstone\alphastar-web`.
- Chrome layout/conversation checks passed at 280, 320, 393, 768 and 1440 pixels, plus 740 x 390 landscape. The dialog is up to 420 x 600 pixels, constrained to the viewport; the composer remains visible.
- Existing English/Tagalog typing-indicator checks passed, including reduced motion, background/foreground and close/reopen cleanup.
- Existing legal-page checks passed at nine responsive widths, with translation, 200% zoom, contents navigation, print and no-JavaScript fallback. Chat legal links open existing pages without a transcript or patient identifier in the URL.
- Inspected phone and desktop chat screenshots. Browser checks used a local server and fictional questions; no patient account, real booking, external support message or security-setting change was used.

### Release boundary

The chatbot source task did not publish any cloud changes. Its mobile changes were subsequently built into the local [1.0.54 / build 55 testing APK](APK_1.0.54_BUILD_RESULT.md) on 18 October 2026. The earlier 1.0.53 / build 54 APK does not contain them. No GitHub push, Render deployment, public APK upload or website deployment has been performed; the public website still needs a separate release.
