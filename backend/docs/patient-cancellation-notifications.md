# Patient home-service cancellation notifications

`POST /api/booking/appointments/:appointmentId/cancel` keeps its existing request and response. The authenticated patient must own the appointment and be allowed to cancel it.

On the first successful patient cancellation of a home-service appointment, the same database transaction saves the cancelled status, cancellation timestamp/reason, released availability, audit entry and an unread staff/admin notification. The alert uses the existing `desktop-staff` audience, `appointment_cancelled` type, `mobile` source and the canonical appointment key in `referenceId`.

The alert includes the saved patient name, appointment reference, service, schedule in Philippine time and cancellation reason when supplied. Existing staff notification subscriptions and the desktop panel display it; it is not sent to other patients. The appointment remains in Home Service History.

The notification ID is stable across canonical keys, legacy IDs and displayed references. Repeated or concurrent cancellation requests do not duplicate the alert or reset its read status. Rejected requests create no cancellation alert. Staff-initiated cancellation retains its separate patient-facing behavior.

Matching changes are included in both local mobile and desktop booking backends. Hosted behavior requires deploying the updated scheduling routes to the server that handles patient cancellations. No APK change or historical-record backfill is required.

Verification: `node --test backend/test/patient-home-service-cancellation-notice.test.js backend/test/home-service-cancellation-notice.test.js backend/test/scheduling.test.js` in the mobile repository. The desktop repository has the matching patient cancellation tests and scheduling route tests. These checks use synthetic records and isolated database/auth fixtures.
