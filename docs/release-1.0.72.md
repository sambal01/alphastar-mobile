# Android 1.0.72 / build 73

Scope: publish the tested November 3, 2026 mobile and website staff-chat navigation/feedback changes and replace the website's current Android download. No backend, desktop, database, Firebase, SDK or signing-key changes are included. Unrelated local changes remain excluded.

Mobile staff chat has a separate white Back / End conversation toolbar and thin divider below the teal header. Back, close, Android modal Back and the backdrop offer Continue conversation or End conversation for an active chat. Continue preserves the thread and unsent draft. End opens the Help Bot's **Was our staff helpful?** question with equal Like / Dislike choices. A choice explicitly saves its up/down rating and ends the cycle through the existing authenticated API. Only a confirmed end returns to the saved chatbot main menu. Failed saves remain retryable and duplicate taps are blocked. Saved chat history, later continuation and the existing one-second loading/typing flows remain intact. The website uses the matching Back, feedback and main-menu flow.

Pre-build verification: all 1,069 mobile/backend Node tests, TypeScript, 20 real-component mobile layouts, 10 selected website tests and the synthetic website lifecycle browser fixture passed. Exact Expo SDK 57 and version-configuration documentation were read. Expo and the existing native Android project agree on version 1.0.72 / versionCode 73. Artifact and publication verification will be recorded after they complete; this note alone does not claim a live release.

The established development certificate is retained. This is a clinic/testing APK, not Play Store or production-signing approval. Install over a compatible existing app without uninstalling or clearing app data. Physical-phone installation, account recovery and push delivery are not established by automated checks.

Verified artifact: `Alphastar-1.0.72-build73.apk`, 96,879,945 bytes, SHA-256 `827459bfe5e78282b05a28e11e4f10ce9e6700008d022d877a9b96e1fbc7b2c3`. The actual manifest and signature passed. Certificate SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` matches prior builds. Required native modules, packaged JavaScript/source map and all 103 unchanged build inputs passed. Twenty prior named APKs were preserved. The read-only live backend health/access/CORS checks passed without a real conversation or account operation. Website/GitHub publication evidence follows after verification.

## Published checkpoint — November 3, 2026

- Mobile source `f0e9545c153e02de556a3f814fd593a7963135f9` is pushed to GitHub master. The two unrelated backend connection-lock files remain local and excluded.
- Website/download source `aece260a27eab3d54f81c45a65f6bc0166ff3520` is live on Render deploy `dep-dbkm21jncjis73enaea0`, completed at 12:21 PM Asia/Manila (`2026-11-03T04:21:14.948Z`). The GitHub push was verified; no automatic deployment/event appeared, so one explicit existing-site deployment was triggered. No service settings or backend were changed.
- The isolated website payload verified 60 prior public assets and passed three download-integrity tests, four-width English/Tagalog checks and the full synthetic staff-chat fixture. Existing footer/drawer layout checks also passed.
- At 12:22 PM Asia/Manila (`2026-11-03T04:22:39.299Z`), an actual custom-domain Android-emulated touch download matched all 96,879,945 bytes and the SHA-256 above. Filename/type/ranges, Android logo, English/Tagalog labels and runtime-error checks passed. Live HTML/chat/download/checksum assets and preserved footer/menu fingerprints match tested source on both hostnames. Recent website error logs were empty. No patient/account operation or physical-phone installation was performed.

[Download Android 1.0.72 / build 73](https://alphastarkasiglahan.com/downloads/Alphastar-1.0.72-build73.apk).
