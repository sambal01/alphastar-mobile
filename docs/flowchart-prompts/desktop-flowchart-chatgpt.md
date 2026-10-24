# Alpha Star Desktop: reference-style flowchart prompt

Attach your reference picture in ChatGPT, then copy the text between START PROMPT and END PROMPT.

START PROMPT

Create a separate **Alpha Star Desktop System Flowchart** in the visual style of my attached picture. Match its simple academic flowchart appearance only; correct all connectors and use the actual clinic workflow below. This is a user/system process flowchart, not an ERD, database diagram, backend architecture or screen wireframe.

VISUAL STYLE
- White background, readable black text, thin dark borders and consistent spacing.
- A compact top-to-bottom main flow with clearly separated module branches.
- Ovals for Start/End, rectangles for actions, parallelograms for input/output and diamonds for decisions.
- Use labeled predefined-process boxes for complex modules rather than squeezing every field or button into the overview.
- Thin right-angle directional arrows. No overlapping boxes, clipped labels, decorative colors or icons.
- Connect shapes directly with arrows; do not use coded continuation circles or off-page connector symbols.
- Do not display reference codes such as D2-A, D2-R, A1 or B2, or numbered prefixes inside shapes. Use short, plain-language labels such as Sign in, Admin dashboard, Staff dashboard, Retry and Return to dashboard.
- Mermaid node IDs may exist internally in the code, but every rendered node must have an explicit, readable label without those IDs. Return arrows must point to the actual destination shape, not a floating code. Adjust spacing or canvas size when needed.

ACCESS FLOW
Start -> Open Alphastar Desktop -> Enter clinic account credentials -> Are credentials valid and the account active and authorized? No: display an error and return to sign-in. Yes: verify the saved 6-digit account PIN, or create and confirm a PIN if required -> Security checks successful? No: remain at the relevant security screen or return to sign-in. Yes: load the role-appropriate dashboard.

The desktop is for authorized Admin and Staff users. A Doctor account type can operate under the Staff role; do not invent a separate patient or doctor desktop dashboard. Keep PIN/password recovery as a labeled subprocess that cannot bypass required checks.

DASHBOARD MODULES
1. Home-service appointments: view requests and history -> Select a request -> Choose an action permitted by its current status, such as clinic confirmation, rescheduling, cancellation or completion -> Validate and save -> Display the actual result -> Return to appointments/dashboard. Admin can also configure home-service booking slots and capacity. Do not connect home-service bookings to the in-clinic queue.
2. In-clinic queue monitoring: select/add the patient and required clinic service -> Validate -> Assign a queue number -> Add to the queue -> Authorized staff call/start service and complete or cancel the entry as appropriate -> Update the queue, TV Now Serving display and history -> Return to queue monitoring/dashboard. Keep this branch separate from home-service booking.
3. Medical Records: choose Patient Records, SMPE Approval or SMPE History. Staff can view submitted SMPE forms and edit permitted vital signs. When vital signs are edited: validate -> Save changes -> Successful save? No: remain in the editor and show the error. Yes: return to the current form. Then follow the required review acknowledgement -> Approve & Complete -> Approval saved successfully? No: remain pending/show the error. Yes: show approved status/history. Patient-entered answers are not a staff-editing branch. Return to Medical Records/dashboard.
4. Medicine inventory: view medicines, quantities, low-stock/expiry information and stock history -> Enter an authorized stock movement -> Validate quantity/details -> Confirm and save -> Show success or the error -> Return to inventory/dashboard. Staff can record permitted stock movements; medicine-detail management is Admin-only.
5. Account access: Admin manages clinic accounts and patient-account status; Staff has read-only Patient Accounts access. Keep clinic account creation and required verification as a labeled subprocess. For editing clinic accounts or Update Profile, confirming a password/PIN marks it Verified but does not commit the change; Save Changes performs the update. Cancel discards unsaved edits.
6. Reports, Admin-only: choose Daily, Weekly or Monthly and the date -> Generate aggregate clinic counts -> Data loaded successfully? No: display an error, not a completed report. Yes: display the report -> Optional Export to PDF or Export to Excel -> Save dialog -> Save confirmed? Yes: save the file and display the result. No: return without exporting. These are generated summaries, not a stored-report management workflow.
7. System Logs, Admin-only: view/filter activity records -> Optionally export to PDF or Excel using the Save dialog -> Return to logs/dashboard.
8. Logout -> End the session -> Return to sign-in. Closing the application -> End.

PERMISSIONS AND CONNECTOR RULES
- Admin has Dashboard, Medical Records, Appointments, Queue Monitoring, Account Access, Medicine Inventory, Reports and System Logs. Staff has Dashboard, Appointments, Queue Monitoring, Medical Records, Medicine Inventory and read-only Patient Accounts.
- Show the Admin-only branches separately or behind an explicit role check. Never give Staff a connector into Admin account controls, slot configuration, Reports or System Logs.
- Every binary condition has labeled Yes/No outputs. Menu branches use action/module labels; menus need not be binary diamonds.
- Each module returns to its own list or the authorized dashboard. A failed save, Cancel or invalid PIN must not connect to a success state.
- Patient request submission, clinic confirmation, on-site queuing and SMPE approval are different actions; do not merge them.
- No payments, invoices, prescriptions or unsupported laboratory-result processing.
- No dangling arrows, coded connector labels or connectors that jump between unrelated modules.

OUTPUT
Provide one readable rendered overview flowchart if supported, plus editable Mermaid flowchart TD code. If you cannot render it, say the code is unrendered. Keep explanations to three sentences or fewer. Audit decision branches, role restrictions, save outcomes and direct return paths before presenting the result. No internal node IDs or coded connector labels should appear in the rendered diagram.

END PROMPT
