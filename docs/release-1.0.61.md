# Android 1.0.61 / build 62

Prepared on 29 October 2026 (Asia/Manila) from the current mobile sources. The APK retains package `com.alphastar.mobile` and the existing development signing certificate, so compatible prior testing installs can update without uninstalling. This is not Play Store or production-signing approval.

- Shared mint/teal dialogs, simpler booking screens, non-clickable Medical History cards, and explicit form/PDF actions.
- An existing active home-service appointment hides service offers, disables Next, and links to the saved appointment; Back returns to Book Appointment.
- Home-service booking uses Asia/Manila windows 07:00–09:00, 09:00–11:00, and 13:00–15:00, one patient per slot and at most three per date across services. Pending requests reserve capacity; cancellation releases it. The matching backend must respond with `homeServicePolicy: two-hour-v1`.
- Staff approval, On the Way, delay updates, cancellation notices, and latest-schedule reminder handling use saved patient-addressed notifications. Existing 15-minute reschedule auto-approval is unchanged by this release.

`node scripts/verify-android-release.cjs` verifies the real signed APK manifest, certificate, source fingerprints, JavaScript bundle, bundled native modules, and preservation of prior APKs. The release file is `Alphastar-1.0.61-build62.apk` (96,848,585 bytes), SHA-256 `201b7cb3a37f604210194c71b5aa5ff5bd825d4a64f0151e35141e38b702628c`.

Local verification: TypeScript/backend syntax, 675 mobile tests and 307 backend tests passed against synthetic records. No phone installation or real-patient booking is part of these checks.

## Publication boundaries

The current source branch and the previous booking-only deployment branch had diverged. Their booking/cancellation changes were already included in the local release baseline. Publication preserves both Git histories and keeps the tested current source, including existing audit and SMPE safeguards, rather than reintroducing earlier deployment-only removals.

Deploy the matching backend before switching the public website download. Keep environment files, service-account keys, account stores, signing keys and generated build caches out of Git. Firebase rules are source-controlled but are not automatically deployed by a GitHub/Render release.

Native push modules are packaged, but real push delivery additionally needs the existing Expo project ID and FCM credentials described in [home-service-push-setup.md](home-service-push-setup.md). A free Render instance can sleep; it cannot guarantee a reminder at the exact scheduled minute. Saved in-app notices remain the fallback. Do not claim real-device push delivery until independently verified.
