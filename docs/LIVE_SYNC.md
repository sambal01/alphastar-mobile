# Cached data and automatic updates

The desktop and mobile apps share the `alpha-star-clinic-mobile` Firebase project. A successful mobile signup, patient profile change, booking, cancellation, reschedule request, or notification update is visible on the desktop automatically. You do not need to reload the page or press Refresh.

## Running the apps

- Restart both backends after installing these changes: run `npm run backend:start` from each project (desktop defaults to port 4100; mobile defaults to port 4000).
- Start the desktop with `npm start`; start mobile with its normal Expo command.
- On a physical phone, the mobile API address must reach the computer's LAN address or a hosted API. `127.0.0.1` on the phone refers to the phone itself. Use the mobile project's existing `EXPO_PUBLIC_ALPHASTAR_API_BASE_URL` or Metro/LAN discovery settings.
- Both apps must use the same Firebase project and database. Keep Firebase Admin credentials in each backend's private `.env` configuration.

## What happens

The backend watches authorized Firebase records and sends a small list of changed collection names over one authenticated connection per app. The desktop reloads those collections, reuses unchanged collections from memory, updates the current screen, and saves its account-specific display cache. No patient records or login tokens are included in change messages.

The mobile app keeps an account-specific AsyncStorage snapshot, displays it before the network refresh, and listens for changes to that patient's profile, appointments, queue entries, medical records, notifications, and payments. Canonical Realtime Database profile fields take precedence over legacy Firestore fields.

Open forms keep their entered values. The desktop holds incoming data until the form is saved or closed, then applies it without a manual refresh. Incoming data does not change the save baseline before it is applied. Changes arriving during a fetch trigger another fetch after it finishes.

Both clients reconnect after interrupted connections and obtain an initial update when reconnecting. Periodic reads also recover changes if a connection is unavailable. The mobile app pauses the stream while backgrounded and reconnects when active. Logging out cancels listeners and makes late responses ineligible to update the next account.

Cached data is a last-known display, not confirmation that an offline action reached the server. Cross-device updates require a successful Firebase save and a network connection. The existing separate live queue and Firestore appointment integrations remain in use.

## Implementation and checks

- Both backends: `src/sync-routes.js`, with `GET /api/staff/sync/stream` and `GET /api/patient/sync/stream`. These require a Bearer token, verify current account access, and remove listeners on disconnect, expiry, or access changes.
- Desktop: `src/js/live-sync.js`, `src/js/firebase-service.js`, and `src/app.js`.
- Mobile: `src/lib/patientSync.ts`, `src/lib/cache.ts`, `src/lib/api.ts`, and `src/App.tsx`.
- Run `npm run verify` and `npm run test:sync` in each project. Backend tests use isolated Firebase substitutes and include HTTP streams showing mobile changes reaching staff and staff decisions reaching the owning patient.

References: [Firebase REST streaming](https://firebase.google.com/docs/database/rest/retrieve-data#section-rest-streaming) and the project's required [Expo SDK 57 documentation](https://docs.expo.dev/versions/v57.0.0/).
