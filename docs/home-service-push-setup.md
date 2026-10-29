# Home-service notifications: release setup

The feature is implemented locally; these steps are required before claiming delivery on a phone.

1. Use the app's existing Expo/EAS project. Set `EXPO_PUBLIC_EAS_PROJECT_ID` to its real project UUID; no project ID was invented or new cloud project created here.
2. Supply the Android Firebase `google-services.json` through the local `GOOGLE_SERVICES_JSON` path and configure the matching FCM v1 credentials for that Expo project. Do not commit service-account keys. For iOS, configure APNs credentials too.
3. Apply the `expo-notifications` config plugin using the project's native/prebuild workflow, preserving the existing native customizations, and rebuild/install the app. The installed old APK cannot gain native push support from a JavaScript-only reload.
4. Deploy the updated booking/notification modules to both backends before distributing the new client. Slot responses must contain `homeServicePolicy: two-hour-v1`. Apply the server-only RTDB rules for `patientPushDevices`, `pushOutbox`, and `appointmentReminderReceipts`.
5. Keep at least one backend process running: its minute sweep creates due reminders and retries the outbox. A suspended/free sleeping process cannot guarantee a reminder at the scheduled minute. Both backends may sweep the same database; transactional claims and reminder receipts deduplicate them.
6. If Expo enhanced push security is enabled, set the server-only `EXPO_ACCESS_TOKEN`. Do not use an `EXPO_PUBLIC_` variable for it. Enable notification permission on a real device and sign into the intended patient account.
7. Verify approval, a reminder at one hour before the latest saved start, On the Way and a delay message on that device. Check Expo tickets/receipts; an accepted ticket is not proof the phone displayed it. Check the in-app Notifications screen even when permission is denied or the device is offline.

The app unregisters its binding on session cleanup, re-registers on foreground/token changes, and binds a device token to one account at a time. Offline sign-out cannot instantly revoke a registration already saved remotely; avoid sharing a signed-in device. Push transports may deliver more than once after an ambiguous network failure. Saved reminder IDs and in-app notices are deduplicated; absolute exactly-once device delivery cannot be promised.

Provider discovery was attempted through Orbit; it returned unrelated providers, so the implementation follows the official [Expo SDK 57 notifications reference](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/) and [push API contract](https://docs.expo.dev/push-notifications/sending-notifications/). Local integration tests exercise real HTTP against a controlled provider stand-in. They do not contact Expo, FCM, APNs, live Firebase, or real patients.
