# Alpha Star Mobile: reference-style flowchart prompt

Attach your reference picture in ChatGPT, then copy the text between START PROMPT and END PROMPT.

START PROMPT

Create a separate **Alpha Star Mobile System Flowchart** using the same visual style as my attached picture. Use the picture for appearance only and correct the workflow connectors. Show patient actions and system responses, not an ERD, backend architecture or screen wireframe. Follow the confirmed scope below rather than adding generic clinic-app features.

VISUAL STYLE
- White background, readable black text, thin dark outlines and consistent shape sizes.
- Top-to-bottom main flow with balanced side branches and right-angle arrows.
- Ovals for Start/End, rectangles for processes, parallelograms for input/output and diamonds for conditions.
- Use labeled predefined-process boxes for detailed security or recovery subflows so the overview remains readable.
- Avoid crossing labels, overlapping shapes, colors and icons. Connect shapes directly with arrows; do not use coded continuation circles or off-page connector symbols.
- Do not display reference codes such as D2-A, D2-R, A1 or B2, or numbered prefixes inside shapes. Use short, plain-language labels such as Sign in, Patient dashboard, Retry and Return to dashboard.
- Mermaid node IDs may exist internally in the code, but every rendered node must have an explicit, readable label without those IDs. Return arrows must point to the actual destination shape, not a floating code. Adjust spacing or canvas size when needed.

AUTHENTICATION FLOW
- Start -> Open Alphastar Mobile -> Sign-in or account-registration screen.
- Email registration: enter the required details -> Validate details -> Send email OTP -> Enter code -> Is the code valid and unexpired? No: show an error and allow retry or resend. Yes: create and confirm the 6-digit account PIN -> Complete account creation -> Show success -> Return to sign-in.
- Existing patient: sign in with email/password or Google -> Is authentication successful and the account permitted? No: display the error and return to sign-in. Yes: complete any required Google profile setup, then pass the required security gates before displaying the patient dashboard.
- Show authenticator verification only when two-factor authentication is enabled. A failed challenge must not reach the dashboard. Then verify the saved account PIN, or create and confirm it if enrollment is required.
- Keep Google registration/profile completion and account recovery as labeled subprocesses. Do not imply they follow the email-signup OTP route or bypass security checks.

PATIENT DASHBOARD BRANCHES
1. Profile: view/edit permitted personal details -> Validate -> Save changes -> Show the actual save result -> Return to dashboard. Cancel returns without saving the draft.
2. Home-service booking: choose a service and available date/time -> Enter required contact and visit-address details -> Review request -> Confirm submission -> Validate details and slot availability -> Save successfully? No: show the error and return to the relevant step. Yes: display the submitted request as pending clinic confirmation -> Return to dashboard. Patient confirmation means submitting the request, not confirming the clinic's visit.
3. Appointment schedule/history: view the patient's home-service requests and current statuses -> If an allowed reschedule/cancellation is selected, confirm the action and save it -> Display the actual outcome -> Return to the appointment list or dashboard.
4. Student Medical & Physical Examination (SMPE): complete patient sections -> Validate -> Confirm submission -> Save successfully? No: show the error and preserve the draft. Yes: display Pending Review -> Return to dashboard. Reviewing and approving are external clinic-staff actions, not patient actions. Patients can view their records; printing/saving the SMPE as PDF is available only after approval.
5. Notifications: view notices -> Open the supported linked item or mark a notice as read -> Return to dashboard.
6. Help: ask the built-in rule-based chatbot a question -> Display supported guidance or a fallback -> Ask another question or return to dashboard. Optional Agent Support opens Tawk.to staff support; do not promise an available agent or instant response.
7. Security settings: use a labeled subprocess for permitted password, PIN and optional authenticator changes -> Show success only after the required confirmation and successful save -> Return to profile/dashboard.
8. Logout -> End the patient session -> Return to sign-in. Closing the application -> End.

ACCURACY AND CONNECTOR RULES
- Mobile booking is for home services only. Omit clinic-visit booking and live queue tracking from this study flowchart.
- Do not connect a home-service request to an in-clinic queue number.
- Staff confirmation/review happens separately; show a patient viewing the updated status, not approving their own request or SMPE.
- Email OTP is not a mandatory step on every login; optional authenticator codes and the account PIN are separate checks.
- All binary decisions need labeled Yes/No branches. Navigation choices need function labels.
- Invalid inputs, failed saves and cancellations must return to the appropriate step, never to a success state.
- Include no payments, prescriptions, laboratory-results module, credentials or sample patient data.

OUTPUT
Provide one readable rendered overview flowchart if supported, plus editable Mermaid flowchart TD code. If rendering is unavailable, clearly label the code as unrendered. Keep explanations to three sentences or fewer. Verify that every branch reconnects directly to the correct shape and no internal node IDs or coded connector labels appear in the rendered diagram.

END PROMPT
