# Live patient queue

The mobile Queue screen is a read-only view of today's clinic queue in Philippine
time. It shows Now serving, Next, Waiting, skipped tickets, and the signed-in
patient's ticket and position. Position counts all active tickets, including
those being served. Staff can serve more than one patient at a time.

The server shortens names to first name and last initial; unrecognizable or
single names become Patient. The patient feed contains no contact details,
account IDs, appointment IDs, notes, or full names. Patients have no queue
mutation controls. The API rejects patient POST, PATCH, and DELETE requests
against staff queue routes. Legacy staff/profile and staff session routes also
verify staff access, preventing a patient from obtaining staff access there.

## Synchronization

- GET `/api/queue/live` returns one masked snapshot.
- GET `/api/queue/stream` streams `event: queue` snapshots using server-sent
  events. Both require a verified Firebase ID token in the Authorization header.
- The server listens to Realtime Database `queueEntries` and `appointments`.
  Staff changes push a new snapshot; the patient does not refresh the page.
- Streams reconnect after network errors. The UI labels disconnected data as
  the last update, instead of claiming it is live. Returning to the foreground
  starts a new stream. Operating systems may suspend a background app.
- Queue additions use a stable ID or deduplicate by linked appointment. The
  desktop check-in flow includes the patient's appointment and service.
- Desktop staff can also link a walk-in to a registered patient account, so
  the mobile app recognizes the patient's own ticket without an appointment.
- Approving today's appointment adds one waiting ticket atomically. Future
  approved appointments join on check-in on the visit day. Starting, completing,
  canceling, or rescheduling an appointment updates its linked queue.
- Queue management remains on the desktop. The website is not given management
  permissions; this change does not add a new website queue page.

## Verification

Run `npm run verify` and `npm run test:queue` in the mobile project. Backend
fixtures verify name privacy, ordering, position changes, current-day filtering,
staff permissions, approval/check-in deduplication, and immediate SSE delivery.
Client tests verify incremental parsing, reconnect behavior, and read-only
rendered UI. Tests contain synthetic patients only.

`node backend/test/queue-rules.emulator.cjs 9019` exercises the checked-in
Realtime Database rules against an isolated local emulator on port 9019. It
checks denied patient mutations and role escalation, as well as permitted own
profile, notification, appointment-request and staff queue operations.

## Release status

Both local backend projects include the same `src/queue-routes.js`. Restart
them after changing the module. Rebuild an installed APK through the usual
release process; Expo Go reloads the source.

The database-rule changes are local until deployed. Deploy
`alphastar-mobile/database.rules.json` to the shared Realtime Database before
claiming read-only access is enforced against direct database requests.
The former authenticated root write grant otherwise bypasses child rules.

Firestore queue restrictions were updated in both repositories' rule files.
These two files also have different pre-existing permissions for other features;
do not replace the active Firestore rules with the other application's entire
file without reconciling them. The queue uses Realtime Database through the
backend. No production rules or real patient records were modified by tests.
