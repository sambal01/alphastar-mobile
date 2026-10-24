# Home-service daily booking

- The default home-service window is **7:00 AM to 10:00 AM, Philippine time**. Requests must be submitted before the selected window starts.
- A maximum of **three home-service appointments per Philippine calendar day** is shared across all home services and all time windows, not three per service or per slot.
- Pending, approved, active, and completed visits consume the allowance. Cancelled, rejected, expired, no-show, and deleted entries do not. Clinic-only bookings and clinic queue entries are separate.
- The monthly calendar and time windows use authenticated, aggregate availability responses. They do not return patient identities. Mobile disables gray full/unavailable dates and times. Admin can inspect a full future date.
- Create, staff reschedule, reactivation, and automatic reschedule approval enforce the limit inside the existing root booking transaction. Stable request-ID retries do not consume another place.
- A reschedule request retains its original reservation until accepted. Target availability is rechecked when accepted. Read-only availability can exclude the authenticated patient's own canonical appointment, but cannot exclude another patient's appointment.
- Admin manages home schedules through `POST /api/booking/schedule` with `mode: "home_service"`. Saved settings use `homeServiceSlotSchedules`; clinic-only schedules are unchanged. Deliberately configured older schedules are retained as a fallback, and existing appointments are never rewritten or removed to meet the new limit.
- Mobile and Desktop slot management read `GET /api/booking/calendar?service=...&month=YYYY-MM` and `GET /api/booking/slots?mode=home_service&service=...&date=YYYY-MM-DD`. Both refresh availability and the server remains the authority at submission.
- Both updated clients require a response identifying the three-patient home-service policy. Older or mismatched backend responses show an error rather than silently enabling clinic-only times.

## Patient flow

Select service → choose an available date → select **7:00 AM to 10:00 AM** (or an explicitly configured window) → review the visit details → submit for clinic confirmation. The server rechecks the daily allowance before saving; a filled date returns a conflict and the patient must choose another available date. The single default window uses a full-width mobile box so its text remains readable.

## Local verification

- `node --test backend/test/home-service-booking.test.js` covers cross-service daily capacity, simultaneous requests, cancellation, rescheduling, roles, and aggregate calendar data.
- `node --test test/home-service-booking-http.test.cjs` runs the real mobile HTTP client against the real local Express booking routes, with isolated in-memory identity/database fixtures and no live services.
- The desktop project has matching backend tests, `test/home-service-booking-http.test.js` for its real HTTP client, and `npm run test:home-service-slots-ui` for slot editing and responsive calendar layout.
- HTTP tests also exercise old-backend, JSON-error, and HTML-error responses. These establish local client/route behavior, not hosted deployment or real Firebase integration.

## Release

Deploy the updated scheduling routes **and** `src/home-service-booking.js` to whichever backend serves each application, then reload/rebuild the updated clients. The same policy module is included in the mobile and desktop backend projects. This local implementation does not deploy either hosted service or alter existing clinic records.
