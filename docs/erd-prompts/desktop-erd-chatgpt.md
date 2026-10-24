# Alpha Star Desktop: reference-style ERD prompt

Attach the reference picture in ChatGPT, then copy everything between START PROMPT and END PROMPT.

START PROMPT

Create an **Alpha Star Desktop ERD** in the same visual style as my attached picture. Focus on clinic entities, attributes and relationships, without backend explanations, database setup or programming details.

VISUAL STYLE
- White background and simple rectangular, table-shaped entity boxes.
- Centered entity-name headers, thin dark borders and aligned rows.
- Three columns: Data Type | Attribute Name | Key.
- PK and FK markers; do not invent UK constraints.
- Very pale gray/lavender alternating rows.
- Thin right-angle relationship lines with crow's-foot one/many and optional symbols.
- Short relationship labels, consistent text sizes, equal row heights and balanced spacing.
- Avoid overlapping boxes, clipped text, crossing labels and a needlessly tall layout.
- Match the picture's appearance only, not its telecom, subscriber, invoice or router content.

ENTITIES AND MAIN ATTRIBUTES
Use suitable logical types: string, int, decimal, boolean, date, datetime and object.

1. User: id PK, fullName, email, role, accountType, accountStatus.
2. StaffProfile: userId PK/FK to User.id, publicId, name, contact, address, jobTitle.
3. PatientProfile: userId PK/FK to User.id, patientNumber, fullName, birthDate, gender, phone, address.
4. Appointment: id PK, userId optional FK to User.id, appointmentNumber, serviceName, scheduledAt, status, visitType, createdBy optional FK to User.id.
5. Service: service_id PK, service_name, department, floor, room, estimated_duration, status.
6. AppointmentService: appointment_service_id PK, appointment_id FK to Appointment.id, service_id FK to Service.service_id, sequence_number, queue_status, started_at, completed_at.
7. QueueEntry: id PK, userId optional FK to User.id, appointmentId optional reference to Appointment.id, appointmentServiceId optional reference to AppointmentService.appointment_service_id, queueNo, serviceName, floor, room, status, queueDate.
8. SMPERecord: id PK, userId FK to User.id, medicalRecordId, revision, status, personalBackground, medicalHistory, physicalAssessment, submittedAt, reviewedBy optional FK to User.id, reviewedAt, staffRemarks.
9. Medicine: id PK, name, generic, category, stock, unit, reorder, expiry, supplier, price.
10. StockTransaction: id PK, itemId optional FK to Medicine.id, medicine, type, quantity, by, remarks, createdAt.
11. Notification: id PK, userId, title, message, type, referenceType, referenceId, isRead, createdAt.
12. AuditLog: id PK, actorId optional logical reference to User.id, actorRole, action, targetType, targetId, source, createdAt.

These are simplified, friendly diagram labels for existing clinic concepts. StaffProfile represents the clinic staff profile, SMPERecord represents a medical-record form, Medicine represents an inventory item and StockTransaction represents a stock movement.

RELATIONSHIP RULES
- A User can have zero or one StaffProfile or PatientProfile as applicable.
- A patient User can own many Appointments and SMPERecords.
- An Appointment can have zero or many ordered AppointmentService steps; each step references one Service.
- QueueEntry references are optional for walk-ins. Do not impose a permanent one-to-one Appointment/QueueEntry relationship.
- Home-service bookings do not automatically create clinic queue entries or service journeys.
- A clinic User can review many SMPERecords; reviewedBy is optional before review.
- A Medicine can have many StockTransactions, but itemId may be missing on an older or unmatched transaction.
- StockTransaction.by is display text, not a verified User reference. Do not invent a staffId field.
- Notifications can address a patient or a staff group, so not every userId is a mandatory User reference.
- AuditLog targetType/targetId can identify different kinds of targets. Do not connect every log to every entity as a mandatory relationship.
- Role, account type, supplier, department, floor and room remain attributes, not invented extra entities.
- Keep SMPE sections and version/review history grouped rather than adding many small boxes.
- Daily, weekly and monthly reports are calculated outputs. Do not add Report, ExportFile or ReportHistory entities.

Do not include passwords, PINs, OTPs, secret keys, technical infrastructure, unrelated prescriptions, laboratory results, attendance, invoices, payment processing or chat-history entities. PK/FK markers describe this logical clinic model, not implementation instructions.

OUTPUT
Provide one clean rendered diagram if supported, editable Mermaid erDiagram code and a short cardinality legend. If rendering is unavailable, provide the code and state that it is unrendered. Keep the explanation to three sentences or fewer. Use an ERD, not a dashboard, screen wireframe, process flow or decorative infographic.

END PROMPT
