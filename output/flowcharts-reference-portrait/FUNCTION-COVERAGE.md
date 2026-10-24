# Alpha Star flowchart coverage

Three portrait overview pages, as requested. Related operations are grouped in predefined-process boxes; this is not a button-by-button trace. The reference influences shapes, lettering and line routing only. School logos, watermarks, sample data and unsupported functions are omitted.

## Flowchart (Website)

- Sources: alphastar-web/index.html; assets/js/main.js; assets/js/clinic-assistant.js; assets/js/clinic-assistant-flow.js.
- Clinic information includes About, Why Us, service descriptions, hours, FAQs, location/map and contact links. Supported site/chat language controls and legal pages are grouped.
- The chatbot is rule-based. It offers topic guidance, language switching, answer feedback, fallback and restart/closure. It does not perform private account or booking operations.
- A support message is prepared, validated and reviewed locally. Copying it or opening Messenger/an email draft does not mean it was sent. The user sends it externally.
- The official APK button depends on a configured download URL. Missing configuration produces a notice. Download and external installation do not create an account.
- No public patient login, appointment booking, private medical-record viewer or private queue lookup is added. No persistent chat/download database is assumed.

## Flowchart (Mobile)

- Sources: src/App.tsx; src/components/RescheduleAppointment.tsx; src/components/ScheduleHistory.tsx; src/components/SecuritySettings.tsx; src/components/AuthenticatorSettings.tsx; src/lib/clinicAssistant.ts; backend/src/scheduling-routes.js; backend/src/smpe-routes.js.
- The access box groups alternative routes, not a mandatory sequence: email registration validates details and verifies an unexpired email OTP before PIN enrollment/account creation, then returns to sign-in; Google uses provider sign-in and required profile completion. Existing login does not require the signup OTP route. A completed signup/recovery without an admitted session follows No at Access allowed, shows its actual result and returns to sign-in; that result is not automatically an error.
- Login requires a permitted account, any required profile completion, an enrolled authenticator challenge only when enabled, and account PIN setup/unlock. Recovery is verified; a failed challenge cannot reach the dashboard.
- Home-service requests include service, available slot, required contact/address, review, confirmation of submission, validation and save. A successful submission remains pending clinic confirmation. It creates no clinic queue ticket.
- Current requests/history show actual statuses. Only allowed rescheduling/cancellation is offered; clinic-confirmed appointments can be canceled where allowed but rescheduling is handled by clinic staff.
- SMPE groups patient sections, draft handling and permitted revision/submission, current/past forms and review status. Staff review is external. Patients do not approve their forms or alter clinic-only vital signs. Printing/PDF is gated by approval.
- Profile includes permitted personal details and photo management. Security groups verified password, PIN, authenticator enrollment/changes/recovery, including confirmation before committing changes. Legal pages are read-only.
- Notifications support linked items and read states. No clear/delete-notification action is claimed because the displayed component exposes no such action.
- The Help Bot is custom rule-based guidance, not Tawk.to AI. It can show supported account-context guidance and navigation, English/Tagalog and feedback. Tawk.to is separate optional staff support, with secure initialization/retry and no guaranteed agent availability.
- The study excludes mobile clinic-visit booking, live queue tracking and payment processing even though legacy source helpers may still exist. Only the agreed study functions are represented.
- Grouped boxes retain validation, confirmation, draft cancellation, permission checks, save failure and retry internally. The outcome box is not an unconditional success. Logout includes confirmation and ends the patient session.

## Flowchart (Desktop)

- Sources: alphastar-desktop/src/app.js; src/js/firebase-service.js; src/js/clinic-reports.js. Navigation gates and active controls take precedence over stale policy prose or unused demo screens.
- Desktop is for active authorized Admin/Staff accounts with required account PIN setup/verification. A Doctor account type may use Staff privileges; no patient desktop login or separate Doctor dashboard is invented.
- Dashboard information is role-appropriate. Shared task selection is represented as a Yes/No cascade. Every task includes applicable checks and returns through the actual outcome. The Admin user diamond explicitly excludes Staff from the Admin tools box; Admin can select a tool or cancel.
- Home-service requests have lists/history and permitted confirmation/reschedule/cancel/completion. They do not automatically create a clinic queue or ordered service journey. Admin configures booking slots/capacity separately.
- Queue registration validates patient/service selection, issues a clinic ticket and manages ordered service progress. Authorized personnel call/start, complete or confirm cancellation, advance to the next service if applicable, view history and present the TV Now Serving display.
- Patient/SMPE includes patient details, latest submitted forms and review history. Only allowed contact/vital-sign corrections are saved. Patient answers are read-only to reviewing staff. Acknowledgement and successful approval use the current revision; failed/stale saves do not approve. Completed/reviewed/approved forms with recorded review time support PDF export.
- Inventory includes searchable/filterable quantities, details, reorder/expiry indicators and movement history. Staff can dispense; Admin controls medicine add/edit/delete and stock add/remove. Changes require validation/confirmation and successful saving. No purchasing, payments or supplier-order module is added.
- Own profile/photo and permitted security changes require the applicable verification. Verification stages a password/PIN change; final Save Changes commits it, while Cancel discards unsaved changes. Staff patient accounts are read-only. Admin manages clinic/patient account controls; clinic account creation includes required email OTP verification.
- Notifications include read state and supported linked modules. Reports and System Logs are Admin-only. Reports are daily/weekly/monthly derived summaries; current inventory is a generation-time snapshot, not necessarily historical closing stock. Logs support filters. Optional PDF/Excel exports require successful generation and a confirmed save dialog; cancel produces no export.
- The scope excludes payments/invoices, prescriptions and unrelated laboratory integrations. Legacy/demo source branches are not treated as supported study functions.
- The shared outcome can be saved data, a validation/conflict/connectivity error, or cancellation/no change. A failed action never becomes a success merely by rejoining the overview. Logout ends the clinic session; signing in again begins a new run.

## Reading the arrows

Choose the first matching function. Yes opens its grouped task; No continues to the next choice. Related checks and actions stay inside that box. Completed, failed and canceled tasks join one outcome path, then the exit decision. No at the exit returns directly to the dashboard/menu. Merged plain lines are routing joins, not undocumented connector codes. No action path joins a success-only box.
