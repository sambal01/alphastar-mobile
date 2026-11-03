# Android 1.0.73 / build 74

Scope: restore the patient feedback comment in mobile and website staff chat, retain the existing feedback-to-main-menu return, and update the website's Android download. No backend, desktop, database, Firebase, SDK or signing-key changes are included. Unrelated local work is excluded.

End conversation opens **Was our staff helpful?** with equal Like / Dislike controls, a labeled Comment field and balanced Continue conversation / Submit feedback actions. A rating is required; the comment is optional, limited to 1,000 characters and trimmed on submission. Selecting a rating does not send anything. Submit feedback uses the existing end endpoint, blocks duplicate taps and returns to the existing chatbot main menu only after confirmation. Failed saves preserve the rating/comment for retry. Continue conversation keeps the current chat and draft without submitting feedback. Saved patient conversations, later continuation and Back/close behavior are unchanged.

Current website chat guidance no longer names the legacy chat provider. Compatibility code, saved messages and historical privacy disclosures remain intact. No actual patient conversation is used for testing.

Verification: all 1,070 mobile/backend Node tests, TypeScript, 20 real-component mobile layout cases, 11 selected website tests, the synthetic website staff-chat lifecycle fixture and the existing mobile footer/drawer fixture passed. Both rating and comment paths, empty comments, unsent feedback, failed-save retry, duplicate taps and the unchanged main-menu return were tested without real conversations. Read-only live backend health/access/CORS checks passed. Expo SDK 57 and version-configuration documentation were checked. Expo and the native Android project agree on version 1.0.73 / versionCode 74. Artifact and live-publication results follow after completion; this note alone does not establish a published release.

The established development certificate is retained. This is a clinic/testing APK, not Play Store or production-signing approval. Install over a compatible existing app without uninstalling or clearing app data. Automated checks do not establish physical-phone installation, recovery or push delivery.

Verified artifact: `Alphastar-1.0.73-build74.apk`, 96,880,409 bytes, SHA-256 `729be27ec740527ec479ecfbf3e0a96348c080fe2c1fbeedfec0bea79c61d35f`. The manifest, signature and existing certificate match passed. Certificate SHA-256: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. Required native modules, packaged bundle/source map and all 103 unchanged build inputs passed. Twenty-one earlier named APKs were preserved. Website/GitHub publication evidence follows after live verification.

## Published checkpoint — November 3, 2026

- Mobile source `c5e403e71cfc1ebf931d6fdf41cfa73b73793663` is pushed to GitHub master. Unrelated backend connection-lock edits and the untracked reviewer remain excluded.
- Website/download source `b1d80c637b978efb8f06efaf7e0e5cefb9c72bfa` is live on Render deploy `dep-dbkohuui0phs73asfgq0`, completed at 3:11 PM Asia/Manila (`2026-11-03T07:11:26.668Z`). After the successful push, no automatic deployment or event appeared; one explicit existing-site deployment was used. No service settings, backend or Firebase configuration were changed.
- The isolated payload verified 60 prior public baseline assets and passed three download-integrity tests, four-width English/Tagalog checks and the full synthetic staff-chat lifecycle fixture. Existing footer/drawer regression checks passed.
- The complete custom-domain Android-emulated touch download passed at 3:11 PM (`2026-11-03T07:11:57.625Z`), matching all 96,880,409 bytes and the SHA-256 above. Correct filename/type/ranges, Android logo, bilingual version labels and runtime-error checks passed. Published HTML/chat/download/checksum assets and preserved footer/menu fingerprints match tested source on both hostnames. Read-only backend health/access/CORS checks passed; recent website error logs were empty. No real conversation, account/patient operation, physical-phone installation or actual push delivery was performed.

[Download Android 1.0.73 / build 74](https://alphastarkasiglahan.com/downloads/Alphastar-1.0.73-build74.apk).
