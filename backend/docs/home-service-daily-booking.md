# Home-service daily booking

## Version 1.0.59 / Android build 60

- Exactly one service per new home-service request. Mobile selects a single service; the server rejects multi-service payloads.
- One active appointment per patient, including pending, approved/scheduled and in-service records. Approval does not unlock a second booking. Completion, cancellation, expiry or another terminal outcome releases the patient guard; viewing a record does not change it.
- The patient guard and shared three-patient daily/hourly capacities are rechecked in the same transaction. Concurrent requests with different IDs can create only one appointment for the same patient. Retrying an already accepted identical ID remains idempotent.
- Each Philippine date has its own allowance. Three appointments fill that date only; another available date may be selected. Completed visits still count for their booked date. Full dates and occupied hours are gray and disabled; no patient identities are returned by availability.
- The mobile booking screen shows the existing-appointment restriction and links to Appointment Schedule. Request review, receipt and schedule guidance tell the patient to wait for staff approval and home-visit/payment coordination, not to proceed to clinic payment unapproved.
- Reschedule requests ask for confirmation in a centered mint No/Yes dialog matching logout. No keeps the current screen/selection; Yes submits once. The original reservation stays in place pending staff approval. Canonical owned record keys are used when excluding the current appointment from availability.
- Schedule cards give service names and status badges separate rows to prevent long names/status text from colliding.

Availability responses include `patientActiveLimit: 1` and `singleService: true`. The 1.0.59 mobile client requires these markers as well as the existing daily/hourly markers, so it fails closed against an older server. Deploy the matching booking modules before publishing this APK. Existing appointments, queues, account credentials and rules are not migrated or rewritten by this release.

- Default home-service hours are **7:00–8:00 AM, 8:00–9:00 AM and 9:00–10:00 AM, Philippine time**, with **one patient per time slot across all home services**. Requests must be submitted before the selected hour starts.
- A maximum of **three home-service appointments per Philippine calendar day** is shared across all home services and all time windows, not three per service or per slot.
- Pending, approved, active, and completed visits consume the allowance. Cancelled, rejected, expired, no-show, and deleted entries do not. Clinic-only bookings and clinic queue entries are separate.
- The monthly calendar and time windows use authenticated, aggregate availability responses. They do not return patient identities. A pending/accepted home visit immediately occupies its overlapping times in every home service. Mobile shows booked/full/unavailable times in gray, prevents selection, refreshes every 10 seconds and on foreground return, and clears a selection that becomes booked. A partially booked date remains available while another hour is free. Admin can inspect a full future date.
- Create, staff reschedule, reactivation, and automatic reschedule approval enforce the limit inside the existing root booking transaction. Stable request-ID retries do not consume another place.
- A reschedule request retains its original reservation until accepted. Target availability is rechecked when accepted. Read-only availability can exclude the authenticated patient's own canonical appointment, but cannot exclude another patient's appointment.
- Admin manages home schedules through `POST /api/booking/schedule` with `mode: "home_service"`. Saved settings use `homeServiceSlotSchedules`; clinic-only schedules are unchanged. Effective concurrent capacity is always one, even if an older configured slot stored a larger capacity. A saved copy of the previous default 7–10 AM/capacity-three window reads as three hourly slots. Other deliberate older configurations are retained, but cannot permit overlapping home visits. Existing appointments are never moved, shortened, rewritten or deleted: an older 7–10 AM visit occupies all overlapping hours until cancelled/completed as appropriate. A legacy record without an end time occupies one hour; an unknown same-day start time blocks availability conservatively until corrected.
- Mobile and Desktop slot management read `GET /api/booking/calendar?service=...&month=YYYY-MM` and `GET /api/booking/slots?mode=home_service&service=...&date=YYYY-MM-DD`. Both refresh availability and the server remains the authority at submission.
- Responses identify `dailyCapacity: 3` and `slotCapacity: 1`. Slot `bookedCount` includes overlapping home visits across services, `remaining` is zero or one, and the calendar's remaining count is limited by actually available times. The updated mobile client requires this policy marker; an older/mismatched backend shows an update error instead of enabling unchecked times. The server rechecks conflicts in the existing atomic transaction, so concurrent attempts for the same hour can commit only one booking. Cancelling a reservation releases its hour; reschedules exclude only the authenticated patient's owned canonical record and recheck target availability when accepted.

## Patient flow

Select service → choose an available date → select a free **hourly time slot** → review the visit details → submit for clinic confirmation. The three default hours use full-width mobile rows with Available, Selected or Already booked labels. The server rechecks both the daily allowance and overlapping visits before saving; a time conflict returns `SLOT_FULL`, while a filled day returns `HOME_SERVICE_DAY_FULL`. Choose another available time/date after a conflict.

## Local verification

- `node --test backend/test/home-service-booking.test.js` covers cross-service daily capacity, simultaneous requests, cancellation, rescheduling, roles, and aggregate calendar data.
- `node --test test/home-service-booking-http.test.cjs` runs the real mobile HTTP client against the real local Express booking routes, with isolated in-memory identity/database fixtures and no live services.
- The desktop project has matching backend tests, `test/home-service-booking-http.test.js` for its real HTTP client, and `npm run test:home-service-slots-ui` for slot editing and responsive calendar layout.
- HTTP tests also exercise old-backend, JSON-error, and HTML-error responses. These establish local client/route behavior, not hosted deployment or real Firebase integration.

## Release

Deploy the updated scheduling routes **and** `src/home-service-booking.js` to whichever backend serves each application, then reload/rebuild the updated clients. The same policy module is included in the mobile and desktop backend projects. This local implementation does not deploy either hosted service or alter existing clinic records.
