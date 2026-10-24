# Alpha Star Mobile: reference-style DFD prompt

Attach the DFD reference picture in ChatGPT. Copy the text between START PROMPT and END PROMPT and send it separately from the website and desktop prompts.

START PROMPT

Create separate **Alpha Star Mobile Data Flow Diagrams (DFDs), Levels 0, 1 and 2**, in the simple black-and-white visual style of my attached picture. Match its appearance while correcting the notation and connectors. Use the supplied scope rather than inventing features or claiming you inspected inaccessible local projects.

PRESENTATION AND LINE STYLE
- White background, black text, thin dark rectangular shapes and a centered bordered title for each sheet.
- Use consistent Gane–Sarson-style notation: plain external-entity rectangles, process rectangles with a numbered header, and open-ended data-store rectangles with identifier compartments and readable names.
- Make all outlines and connectors clearly visible with a consistent approximately 1.5–2 px dark stroke at normal export size. Use readable text, clear arrowheads and short data labels beside every arrow.
- Route connectors at right angles outside boxes and labels. Use balanced spacing, no overlapping arrows and as few crossings as possible. A crossing is not a junction; split dense diagrams onto the specified separate sheets rather than shrinking text.
- Show read and write directions as separate labeled arrows. Do not use unexplained connector labels such as D2-A or D2-R or floating continuation circles. Normal DFD process numbers and named store identifiers are permitted.

BOUNDARY AND DFD RULES
- Use **Level 0 as the context diagram**, Level 1 for main functions, and Level 2 to decompose a specific Level 1 process. Put each figure on a separate sheet; levels are not steps connected by arrows.
- Model the logical patient-facing mobile functions and their supporting services/data. Do not turn backend routes, APIs, servers or database technologies into business processes.
- Mobile and desktop views can share the same logical data stores. Separate platform diagrams do not mean separate databases or a direct phone-to-desktop network connection. Clinic reviews/status updates are written through desktop operations and subsequently read by mobile; do not portray a patient approving their own records.
- No Start/End, decision diamonds, Yes/No arrows, navigation loops or ERD relationships. Data-flow labels are noun phrases, not Click, Next or Save button.
- Every process needs meaningful input and output. Route all store access through a process; no external entity-to-store or store-to-store arrows.
- Balance context/Level 1 and each parent/Level 2 decomposition. Preserve boundary inputs, outputs and external parties; do not introduce unrelated functions in a child diagram.

CONFIRMED SCOPE
Patients manage their own accounts/profiles, request **home-service appointments only**, view request status/history, submit and view Student Medical & Physical Examination (SMPE) forms, receive notifications, and use rule-based help. Optional Agent Support uses Tawk.to. Omit mobile clinic-visit booking and live queue tracking from this study view. Home-service requests do not create clinic queue tickets.

LEVEL 0 — MOBILE CONTEXT
- One process: **0 — Alpha Star Mobile Patient System**. No internal data stores on this sheet.
- External entity **Patient** provides Account/profile and verification details, Home-service request/change details, SMPE submission/view requests, Notice selections, Help questions and support requests.
- The system returns Access/profile results, Service and slot information, Appointment receipts/current statuses, SMPE status/form or approved PDF, Notifications, Help answers and support information.
- External entity **Tawk.to Agent Support Service** receives explicitly requested support context/messages and supplies support availability and agent responses through the mobile help function. These exchanges must appear consistently in Level 1; do not add a chatbot database or promise a live agent is always available.
- Treat OTP/PIN/authenticator inputs as generic verification data, never actual codes or credentials. The local rule-based chatbot is internal, not a separate external actor.

LEVEL 1 — MAIN PROCESSES
1. **1.0 Manage Patient Access and Profile:** account details, sign-in/verification data and permitted profile/security changes enter; account status/profile and security results leave. Email signup/recovery OTP, saved account PIN and optional enrolled authenticator verification are distinct checks; email OTP is not mandatory on every login.
2. **2.0 Manage Home-Service Requests:** receive service/date requests, visit/contact details and allowed cancellation/reschedule requests; read services/slots and the patient's requests; write valid request/reservation changes and related notices; return availability, receipt, current status or validation feedback. A new request is pending clinic confirmation, not automatically confirmed.
3. **3.0 Manage Patient SMPE Forms:** receive patient form answers and record/view requests; read permitted profile/form data; save a submitted form/revision and notices; return submission result, current review status, permitted form details or approved-form PDF. Patients do not write staff vital-sign corrections or approval decisions.
4. **4.0 Present Patient Notifications:** read the patient's notices and accept read-status changes; return notices and supported referenced-item details. Other business processes generate relevant notices; this process must not fabricate appointment or SMPE approval.
5. **5.0 Provide Patient Assistance:** receive questions/topics and return rule-based guidance. Where relevant, use only the authenticated patient's available appointment/SMPE status. Optional explicit Agent Support exchanges go to/from the external Tawk.to service. The chatbot does not silently book visits, change accounts or approve forms.

LOGICAL DATA STORES
- **D1 Patient Account and Profile Data:** supported account/profile/security information; do not list or expose secrets. Authentication identity and application profile are distinct concepts grouped for this logical view, not one invented physical table.
- **D2 Service Catalog and Booking Availability:** home-service offers, slot configuration and reservation/capacity information. Mobile reads catalog/slot configuration; accepted requests can update reservation counts through supporting booking operations. Patients do not configure offers or capacity.
- **D3 Home-Service Appointment Records:** the patient's requests, allowed changes and current statuses.
- **D4 SMPE Records:** submissions, revisions and clinic review information, grouped rather than split into invented stores for every form section.
- **D5 Notifications:** saved patient/staff-addressed notices; patients access only their own notices.
- **D6 Help Content and Rules:** local read-only guidance, not a persistent conversation database.
Use only relevant process/store connections, not an all-to-all network. Security/identity context may be shown as data where necessary, not as a navigation chain forcing every module through every other module.

LEVEL 2 — TWO SEPARATE DECOMPOSITIONS
**Sheet A: LEVEL 2 — 2.0 Manage Home-Service Requests**
- 2.1 Retrieve Service and Slot Information: read D2 from patient service/date selection; return relevant availability.
- 2.2 Validate Request and Allowed Change: receive booking/change details and relevant D3/D2 information; produce validated request/change data or validation feedback.
- 2.3 Record Accepted Request or Change: write accepted request changes to D3 and corresponding reservation/capacity changes to D2; produce saved-request information. A failed request produces feedback, not a stored-success record.
- 2.4 Prepare Request Result and Notice: use saved/current D3 information to return the receipt/status and write the related D5 notice. Include viewing existing request history through relevant read paths without inventing a new history database.
- Balance this sheet with 2.0, including its availability outputs, request/change inputs, status outputs and notice/reservation effects. No in-clinic queue store or self-confirmation branch.

**Sheet B: LEVEL 2 — 3.0 Manage Patient SMPE Forms**
- 3.1 Retrieve Permitted Profile/Form Data: read relevant D1/D4 information from the patient's form/view request.
- 3.2 Validate Patient Submission: transform entered patient sections into validated submission data or correction feedback.
- 3.3 Store SMPE Submission: write the accepted form/revision to D4 as pending review and generate related D5 notices; return the submission result.
- 3.4 Prepare Record View or Approved PDF: read D4 review/form data and return the permitted form/status; approved forms can produce a PDF output. A pending form does not become approved because a PDF is requested.
- Keep the parent inputs/outputs and relevant store interfaces balanced. Clinic staff review happens in the desktop view, not in these patient subprocesses.

OUTPUT AND FINAL CHECK
Provide four separate figures: Level 0, Level 1, Level 2 for 2.0 and Level 2 for 3.0. Prefer a rendered diagram plus an editable .drawio file/XML with one page per figure. If rendering/files are unavailable, provide editable source or clearly organized node/flow specifications and identify what remains unrendered. Never claim a file or image exists when it does not.

Check readable line weights, arrowheads, noun-phrase labels, process inputs/outputs, patient-only access and balancing across levels. Do not add payments, prescriptions, laboratory-results processing, mobile live queues or persistent chatbot transcripts. Use no actual patient information or secret values. Keep explanations brief.

END PROMPT
