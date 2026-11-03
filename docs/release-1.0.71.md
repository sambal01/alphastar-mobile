# Android 1.0.71 / build 72

Scope: package the previously requested November 3 mobile chat improvements and update the existing website APK download. No new booking rules, backend, desktop, database, Firebase, SDK or signing-key changes are included. The pending backend connection-lock changes remain excluded. The website's published Agent Support label, mobile footer and sliding menu must be preserved.

Mobile changes: opening saved Chat with Us shows only a spinner for a minimum of one second, waits for history hydration and avoids a second introduction delay. Retry/Close remain available for loading errors without clearing history. Staff chat has the `Type your message...` placeholder, scrolls to the latest messages when composing and keeps the typing row in the message scroller. Deliberate upward reading stops following until typing resumes. End conversation opens feedback and reports a missing rating instead of leaving an unexplained disabled action.

Prepared support messages offer Chat with staff and Back to Main Menu. Schedule, privacy, terms, PIN/authenticator guides and the staff handoff also offer the main-menu action. Cancelling the support draft clears only that draft, records the patient's Cancel bubble and shows the topics. Older topic/feedback controls are hidden and stale actions are rejected; message history is retained. Nothing is sent to staff automatically.

Pre-build verification: all 729 mobile tests and `npx tsc --noEmit` passed. Expo's exact SDK 57 reference and version configuration documentation were read before changes. App configuration and the existing native Android project agree on version 1.0.71 / versionCode 72. Packaging used the established local build and APK-verification scripts. Artifact and publication evidence follows.

Verified artifact: `Alphastar-1.0.71-build72.apk`, 96,878,009 bytes, SHA-256 `75ed0d7efbceec241b235ee5acb331f2485df8ab308678f39ac8f37160cfb7ff`. The APK's actual manifest and signature passed; certificate SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` matches earlier builds. Required native modules, the packaged JavaScript/source map and all 103 unchanged build inputs passed verification. All 19 earlier named APKs were preserved. Eleven synthetic real-component chat layouts passed, including keyboard-height panels; previews were visually reviewed. A read-only backend health retry returned 200/ok after an initial timeout. No backend change or real conversation was used.

This remains a clinic/testing APK signed with the existing development certificate, not production or Play Store signing approval. Install over a compatible existing app without uninstalling or clearing app data. Automated checks do not establish physical-phone installation, account recovery or push delivery.

## Published checkpoint — November 3, 2026

- Mobile source `fea35b2955536264e2bc6617f9c4e091a9f19e54` is pushed to the existing GitHub master branch with a Render skip marker. The pending backend connection-lock files remain local.
- Website/download source `8615e36f5335cfeeb93869658c5b9b20f6fad0b2` is live on Render deploy `dep-dbkinguk1f9s73d30l00`, completed at 8:33 AM Asia/Manila. One explicit deployment was used after a skip-marked push and pending-deploy check; no service settings were changed.
- The isolated website payload verified 60 prior public assets and passed download-integrity tests and four-width English/Tagalog browser checks. The published footer, menu and Agent Support label were preserved; unrelated local website configuration/assets were excluded.
- At 8:34 AM Asia/Manila (`2026-11-03T00:34:55.719Z`), an actual custom-domain Android-emulated touch download matched all 96,878,009 bytes and the SHA-256 above. Filename, Android content type, range support, logo, version labels and runtime-error checks passed. Live HTML/download/checksum and unchanged footer/menu/chat sources match the tested release. No patient/account operation or phone installation was performed.

[Download Android 1.0.71 / build 72](https://alphastarkasiglahan.com/downloads/Alphastar-1.0.71-build72.apk).
