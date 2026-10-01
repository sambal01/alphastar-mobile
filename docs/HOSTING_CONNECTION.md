# Booking and queue connection setup

## Local phone testing

Run `npm start` from the mobile project. It starts the backend and Expo, and passes the computer's current private Wi-Fi address to the app for this development session. Keep the phone and computer on the same network. If the computer changes networks, restart `npm start` and reload Expo Go.

Run `node scripts/start-realtime.js --check-api-address` to see the address that `npm start` will use without starting either server. Open that address with `/ready` on the phone's browser to verify that the phone can reach the backend.

Leave `EXPO_PUBLIC_ALPHASTAR_API_BASE_URL` and `EXPO_PUBLIC_ALPHASTAR_API_HOST` blank in the local `.env` unless you intentionally use a public backend. The old LAN address can become stale.

## Hosting or installing a release build

Firebase Hosting serves static files; it does not run this Node backend by itself. Host `backend/` as a separate HTTPS service, such as Cloud Run, or route Hosting `/api` to a deployed backend. For the queue's live stream, a direct backend URL is preferable: Firebase Hosting rewrites have a 60-second request timeout. The app also falls back to read-only queue snapshots while a stream reconnects.

1. Deploy the backend and set `FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`, and `FIREBASE_DATABASE_URL` to the same Firebase project used by the app. Configure email delivery and `AUTH_CHALLENGE_SECRET` for account/OTP features. On free Render, use [Brevo HTTPS email setup](RENDER_EMAIL_SETUP.md); Gmail SMTP ports are blocked there. On Google-hosted services, use the runtime service account (Application Default Credentials) rather than uploading a Firebase Admin JSON key. Other hosts need a securely stored Admin credential.
2. Open `https://YOUR-BACKEND/api/ready`. It must return HTTP 200 with `booking` and `queue` both `true`. This checks configuration; it does not replace an authenticated booking/queue test.
3. Set `EXPO_PUBLIC_ALPHASTAR_API_BASE_URL=https://YOUR-BACKEND/api` in the production Expo/EAS environment before building or exporting the app. Rebuild/redeploy after changing it: Expo embeds `EXPO_PUBLIC_` values in the client bundle. A release build deliberately does not fall back to localhost or a private Wi-Fi address.
4. Sign in with a test patient account and verify service loading, appointment slots, booking, and the live queue from a device **outside** the development Wi-Fi. Confirm staff actions appear in the queue. The backend, mobile app, and desktop app must use the same Firebase project and Realtime Database.

The backend also has a local file store for older account/staff flows (`ALPHASTAR_DATA_FILE`). A serverless filesystem is not durable across restarts or multiple instances. Before calling the *whole* system production-ready, move that store to shared persistent storage or replace those flows with Firebase-backed storage. Booking and queue records are already handled through Realtime Database.

Appointment reminders and missed-day expiry are checked by the running backend once a minute and when it starts. Keep at least one backend process running so these checks happen on time; a host that sleeps or scales to zero will delay them until the process starts again. These reminders are saved to the app's in-app Notifications feed. Native phone push notifications while the app is closed are not configured.

Never commit a Firebase Admin service-account JSON or a real `.env`. If one was staged or shared, remove it from Git and rotate the credential before deployment.

References: [Expo environment variables](https://docs.expo.dev/guides/environment-variables/), [Firebase Admin credentials](https://firebase.google.com/docs/admin/setup), [Firebase Hosting with Cloud Run](https://firebase.google.com/docs/hosting/cloud-run).
