# Alpha Star Desktop: reference-style DFD prompt

Attach the DFD reference picture in ChatGPT. Copy the text between START PROMPT and END PROMPT and send it separately from the website and mobile prompts.

START PROMPT

Create separate **Alpha Star Desktop Data Flow Diagrams (DFDs), Levels 0, 1 and 2**, using the simple black-and-white visual style of my attached picture. Use the reference for appearance only. Correct missing arrowheads, unlabeled lines and incorrect notation; do not reproduce unsupported stores or processes. Use the business scope below without claiming to inspect unavailable local projects.

PRESENTATION AND LINE STYLE
- White background, readable black text, thin dark rectangular shapes and a centered bordered title on each sheet.
- Use consistent Gane–Sarson-style notation: plain rectangles for external entities, process rectangles with numbered header compartments, and open-ended data-store rectangles with identifier compartments and readable names.
- Keep all connectors and outlines clearly visible and consistent, approximately 1.5–2 px at normal export size. Every flow needs an arrowhead and a short data label beside the line.
- Use right-angle routing, balanced spacing and separate arrows for opposite directions. Do not route lines through text or boxes. Avoid crossings and overlapping arrowheads; enlarge/split the diagram rather than shrinking labels.
- Use normal process numbers such as 3.0 and 3.1. Do not use unexplained connector codes such as D2-A or D2-R, floating continuation circles, icons or colors.

BOUNDARY AND DFD RULES
- Here **Level 0 means context diagram**; Level 1 contains main processes; Level 2 decomposes selected Level 1 processes on separate sheets. Do not connect levels as sequential steps.
- Model logical desktop clinic functions and their supporting services/data, not API routes, hosting, server components or physical database architecture.
- Mobile and desktop share relevant logical records. Repeated stores across platform views do not imply separate databases. Desktop reads submitted home-service/SMPE records and writes status/review data and notices; mobile subsequently reads those records. Do not invent direct client-to-client transmission.
- Every process transforms input into output. Name processes with verbs and data flows with nouns. No Start/End, decision diamonds, Yes/No branches, page-navigation arrows or ERD connectors.
- All store access must pass through a process. No external entity-to-store, store-to-store or external entity-to-entity arrows.
- Preserve parent/child boundary flows and external parties. A child sheet refines its parent only; it must not invent new unrelated interfaces.

LEVEL 0 — DESKTOP CONTEXT
- Single process: **0 — Alpha Star Desktop Clinic System**. Do not show internal stores here.
- External entity **Administrator** provides clinic account/profile changes, authorized patient-account changes, booking/slot decisions, queue/service updates, SMPE reviews, inventory updates and report/log requests. Return authorized account information/results, operational lists/statuses, stock information, notifications, aggregate reports and log/export outputs.
- External entity **Clinic Staff** provides permitted own-profile changes, home-service decisions, queue/service updates, SMPE vital-sign/review data, stock movements and operational queries. Return permitted operational information/results, notifications and read-only patient account information. Do not give Staff access to Admin account controls, slot configuration, aggregate Reports or System Logs.
- External entity **Waiting-Area Viewers** receives Now Serving queue information through the clinic TV display. They do not submit queue changes.
- Patients are not desktop users. Their submissions are read from shared records, not entered by a fictional patient desktop login. A Doctor account type can use the Staff role; do not invent an additional desktop role/dashboard.

LEVEL 1 — MAIN PROCESSES
1. **1.0 Manage Access and Accounts:** verify clinic access/PIN and return authorized access results; manage permitted own-profile changes and Admin-only clinic/patient account changes. Staff patient-account access is read-only. Required verification does not replace the final Save Changes operation for a staged account edit.
2. **2.0 Manage Home-Service Appointments and Slots:** read shared requests/current statuses; accept permitted clinic decisions and Admin-only slot/capacity configuration; write appointment/reservation changes, notices and audit entries; return operational lists and action results. Home-service requests do not automatically enter an in-clinic queue.
3. **3.0 Manage In-Clinic Queues:** accept patient/service registration data and authorized call/start/complete/cancel updates; read patient and service information; write queue/service-progress records and audit entries; return queue status/history and Now Serving data for waiting-area viewers.
4. **4.0 Manage Patient and SMPE Records:** read patient information and submitted forms; accept permitted contact-detail changes, vital-sign corrections and acknowledged review decisions; write allowed patient/form changes, review history, notices and audit entries; return permitted details/review results. Patient-entered SMPE answers are read-only to reviewing staff.
5. **5.0 Manage Medicine Inventory and Stock:** read medicine/stock data; accept Admin-only medicine-detail changes and permitted staff stock movements; write valid stock balances, movement history and audit entries; return inventory, low-stock/expiry information and transaction results.
6. **6.0 Generate Clinic Reports:** receive an Admin's Daily/Weekly/Monthly period/date and export selection; read appointment, queue, SMPE, stock-movement and current inventory data; return aggregate summaries and optional PDF/Excel output. Reports are derived outputs, not a Report database. Current inventory is a generation-time snapshot, not a guaranteed historical closing balance.
7. **7.0 Present Notifications and System Logs:** read authorized notices; accept supported notice read-state changes. For Admin only, read/filter audit records and return logs or PDF/Excel exports. Other business processes write their relevant notices/audit records; do not invent a background messaging queue merely to join lines.

LOGICAL DATA STORES
- **D1 Accounts and Patient/Clinic Profiles:** access role/status and permitted account/profile information, with authentication/security details abstracted; never show secret values.
- **D2 Service and Booking Configuration:** service catalog, clinic service destinations and home-service booking slots/capacity.
- **D3 Appointment Records:** shared booking requests and current statuses.
- **D4 Queue and Service-Progress Records:** clinic tickets and ordered service-progress information; group related records rather than inventing a store for every status.
- **D5 SMPE Records:** submissions, revisions, vital-sign updates and review history.
- **D6 Medicine Inventory:** medicine details, quantities and reorder/expiry information.
- **D7 Stock Movements:** recorded restocks, dispensing and permitted adjustments.
- **D8 Notifications:** relevant patient/staff notices and read states.
- **D9 Audit Logs:** recorded activity and action results; only authorized Admin log queries read this store for System Logs.
These are friendly logical groupings, not new physical tables or instructions to change the application. Use only supported process/store connections. Do not draw every process connected to every store.

LEVEL 2 — THREE SEPARATE DECOMPOSITIONS
**Sheet A: LEVEL 2 — 3.0 Manage In-Clinic Queues**
- 3.1 Prepare Patient and Service Details: use supplied registration/service data and relevant D1/D2 reads to produce validated queue-entry details or correction feedback.
- 3.2 Record Clinic Queue Entry: store accepted ticket/service-progress information in D4 and relevant activity in D9; produce ticket details.
- 3.3 Apply Authorized Service Updates: combine an authorized queue update with current D4 state; write valid progress/status changes and D9 activity; produce updated service information or conflict feedback.
- 3.4 Prepare Queue Views: read D4 and relevant destination information; return queue status/history to authorized personnel and Now Serving information to waiting-area viewers.
- Retain 3.0's boundary/store interfaces. Do not add home-service-to-queue conversion or a patient mobile queue interface.

**Sheet B: LEVEL 2 — 4.0 Manage Patient and SMPE Records**
- 4.1 Retrieve Permitted Patient/Form Data: read D1/D5 using the authorized record request; return permitted contact/form information for review.
- 4.2 Apply Permitted Contact/Vital-Sign Corrections: validate authorized contact changes against D1 and vital-sign corrections against the current D5 revision; write only permitted changes and relevant D8/D9 records; return saved corrections or conflict/validation feedback. Patient SMPE answers remain unchanged.
- 4.3 Record Acknowledged Review: combine the review decision/acknowledgement with the latest D5 form; write the accepted review result/history and related D8/D9 records; return the review result. A stale or failed review must not produce an approval result.
- 4.4 Prepare Record and Review History: read authorized D1/D5 information and return permitted record/history views.
- Retain the parent interface, role restrictions and store effects. Do not add patient self-approval or unrelated laboratory results.

**Sheet C: LEVEL 2 — 5.0 Manage Medicine Inventory and Stock**
- 5.1 Retrieve Inventory Information: read D6/D7 for an authorized inventory/history request and return current medicine/stock information.
- 5.2 Validate Medicine or Stock Change: use the authorized change details and current inventory to produce a permitted change or validation feedback; medicine metadata changes remain Admin-only.
- 5.3 Record Accepted Stock Change: write the accepted balance/detail change to D6, a stock movement to D7 where applicable, and relevant activity to D9; produce the saved result. Do not invent a stock movement for an unrelated metadata edit.
- 5.4 Prepare Stock Status: use saved/current D6 information to return updated quantity and low-stock/expiry information to authorized personnel.
- Preserve 5.0's parent inputs, outputs and stores; no automatic purchasing, supplier ordering or payments.

OUTPUT AND FINAL CHECK
Provide five separate figures: Level 0, Level 1 and the three Level 2 sheets above. Use clear figure titles identifying the decomposed parent. Prefer rendered images and editable draw.io XML/a .drawio file with a separate page per figure. If rendering/files are unavailable, provide editable diagram source or organized node/flow specifications and state what is unrendered. Do not claim nonexistent images/files.

Check all arrows and noun-phrase labels, parent-child balancing, process inputs/outputs, Admin/Staff permissions, shared-store consistency and readability. Generated reports and exported files are outputs, not invented database stores. Omit payment processing, prescriptions, unrelated laboratory integrations, secrets and actual patient information. Keep explanations brief.

END PROMPT
