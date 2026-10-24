# Booking-only release for Android 1.0.57 / build 58

Prepared from live mobile backend commit `006b694142842ffb5b5d8ec5d4bd759b1381def2`, not from the entire unreleased backend tree. User explicitly approved this server deployment before publishing the updated APK.

Includes the authenticated aggregate booking calendar, shared three-patient daily allowance, default 7:00 AM–10:00 AM Philippine-time window, owned-record reschedule exclusion and related home-service/clinic-queue separation. Existing configured schedules and reservations are retained; no migration rewrites old appointments.

Only booking policy/routes, their queue safeguards, documentation and tests differ from the live baseline. Server entry point, account/PIN/authenticator logic, SMPE handling, dependencies and Firebase rules are unchanged.

Checks: backend syntax checks and all 238 isolated-backend tests passed, including daily capacity, concurrency, ownership, reschedule, authorization and clinic-queue regression tests. The current mobile HTTP client passed two additional real-Express HTTP integration tests against this exact release with synthetic in-memory auth/database fixtures. These are not real Firebase or patient tests.

The backend is deployed separately from the APK because Render builds only `backend/`. The release branch's older frontend files are not published or used to build Android 1.0.57; that APK is verified and committed on `master`.
