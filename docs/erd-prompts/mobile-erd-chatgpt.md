# Alpha Star Mobile: reference-style ERD prompt

Attach the reference picture in ChatGPT, then copy everything between START PROMPT and END PROMPT.

START PROMPT

Create an **Alpha Star Mobile ERD** in the same visual style as my attached picture. Focus on the clinic's main entities and their relationships. Do not explain backend services, database setup or application code.

VISUAL STYLE
- White background with rectangular table-shaped entity boxes.
- Centered entity-name header and thin dark grid lines.
- Three aligned columns: Data Type | Attribute Name | Key.
- PK for logical primary identifiers and FK for references. Do not invent UK constraints.
- Very pale gray/lavender alternating rows.
- Thin, right-angle crow's-foot relationship lines showing one, many and optional connections.
- Short relationship labels, consistent font sizes, equal row heights and balanced spacing.
- No overlapping boxes, clipped text, crossing labels or excessive empty space.
- Use the picture for appearance only. Do not copy its subscriber, invoice, payment or router entities.

ENTITIES AND MAIN ATTRIBUTES
Use logical types such as string, int, boolean, date, datetime and object.

1. User: id PK, fullName, email, role, authProviderId.
2. PatientProfile: userId PK/FK to User.id, patientNumber, fullName, birthDate, gender, phone, address.
3. Appointment: id PK, userId FK to User.id for patient requests, appointmentNumber, serviceName, scheduledAt, status, visitType, createdAt.
4. SMPERecord: id PK, userId FK to User.id, medicalRecordId, revision, status, personalBackground, medicalHistory, physicalAssessment, submittedAt, reviewedBy optional FK to User.id, reviewedAt.
5. Notification: id PK, userId FK to User.id for patient-addressed notices, title, message, type, referenceType, referenceId, isRead, createdAt.
6. QueueEntry: id PK, userId optional FK to User.id, appointmentId optional reference to Appointment.id, queueNo, serviceName, floor, room, status.

RELATIONSHIPS
- A patient User can have zero or one PatientProfile.
- A patient User can request many Appointments, submit many SMPERecords and receive many patient-addressed Notifications.
- SMPERecord.reviewedBy optionally identifies a clinic User who reviewed the form.
- QueueEntry account and appointment references are optional because walk-ins can exist without either.
- Patients view queue information; they do not operate the queue.
- Home-service appointment requests do not automatically create in-clinic queue entries.
- Notification.referenceId is a contextual reference, not a required relationship to every entity.

Keep SMPE answers and vital signs grouped as attributes. SMPERecord is a friendly label for the existing medical-record form concept, not an additional entity. This is a simplified logical diagram, not a physical implementation specification.

Do not include passwords, PINs, OTPs, secret keys, technical infrastructure, chat-history tables, prescriptions, laboratory results or payment processing. Do not introduce more entities just to fill the page.

OUTPUT
Provide a clean rendered diagram if supported, editable Mermaid erDiagram code and a short cardinality legend. If rendering is unavailable, give the code and state that it is unrendered. Keep the explanation to three sentences or fewer.

END PROMPT
