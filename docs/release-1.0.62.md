# Android 1.0.62 / build 63

Prepared on 29 October 2026 (Asia/Manila). Package `com.alphastar.mobile` and the existing development signing certificate are retained for compatible in-place updates; no uninstall or app-data clearing is required. This is not Play Store or production-signing approval.

- Chat With Us saves encrypted per-patient Help Bot conversations on this device, restoring messages, replies, language and drafts when reopened or after the same patient signs in again. Clear Chat removes the current patient's saved conversation. There is no cloud sync, automatic expiry, or automatic transfer of chat history to staff. Tawk.to live-agent history remains separate.
- Prepare a Support Message matches the white/teal reference form with a topic selector, comment field, privacy-review checkbox and explicit Prepare/Copy actions. Preparation does not send the message automatically.
- Staff appointment-update comments open in a popup from Notifications. Closing it keeps the patient in Notifications. The comment is no longer repeated inside Appointment Schedule; appointment status and other notification navigation remain intact.
- Existing home-service scheduling, patient-only access and SMPE safeguards are unchanged. This mobile release does not include the separate desktop TV display changes or require a backend/schema/rules deployment.

`node scripts/build-android-release.cjs` packages the current source while preserving prior APKs. `node scripts/verify-android-release.cjs` checks the actual APK version, certificate, native modules, required features and source-map fingerprints before the website download can be updated. No physical-phone installation or real-patient writes are part of these checks.

Publish only the verified versioned APK, checksum, release metadata and matching website download link/version. Preserve older download files and unrelated website work. The Render static-site deployment is verified independently through the custom-domain Android-emulated touch download and SHA-256 check. Real-device push delivery still requires separate Expo/FCM setup and is not established by this release.

Local verification: TypeScript and backend syntax checks, all 697 mobile tests, and the actual English/Tagalog support form at five widths passed using synthetic data. Build verification and the public download check must also pass before declaring this release published.

Verified APK: `Alphastar-1.0.62-build63.apk`, 96,878,001 bytes, SHA-256 `c6341e8b8d6446d6146c72a750971d499fe848bf8d205c2e9e6db73b6169c53f`. The actual package manifest reports 1.0.62 / 63. The signature certificate matches previous builds (`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`). All 101 build-input fingerprints remained unchanged and the source map matches the current sources. Native crypto, clipboard, notifications, SecureStore, print and sharing modules were verified in the APK. Ten prior named APKs were preserved locally. No phone installation was performed.
