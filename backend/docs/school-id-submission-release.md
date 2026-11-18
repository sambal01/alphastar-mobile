# School-ID submission compatibility fix — 2026-11-18

The mobile student form checks `/api/ready` before submitting an attached school ID. The previously deployed backend neither advertised nor persisted this attachment, so the client correctly retained its draft instead of submitting incomplete proof.

This release validates and persists `schoolIdPhoto` on student forms, retains the image in reviewed/corrected snapshots, and advertises `medicalFormAttachments: ["patient-photo", "school-id"]`. New student submissions require proof; non-student forms do not. Existing saved forms without proof remain reviewable and editable. Images are private inline form data, not public URLs or notification/audit payloads. No Cloud Storage provisioning or data migration is required.

Only the attachment validator, submission payload/transaction, readiness capability, and synthetic tests are included. Other pending mobile, clinical-service, and staff-authoring work is excluded.

Validation: 45 focused tests passed across school ID, payload, clinical records, examination types, form reviews, and staff edits. Syntax and diff checks passed. The broader legacy suite contains unrelated retired-booking/reminder expectations against endpoints that already return 410; this release does not change those endpoints.

After deployment, verify `/api/health` and `/api/ready` over HTTPS and confirm the `school-id` capability. Do not claim the fix is live based only on a Git push. No live patient data is used for deployment verification.
