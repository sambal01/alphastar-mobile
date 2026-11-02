# Android 1.0.68 / build 69

Release scope: consistent Human Chat message bubbles and System avatars, animated avatar/dot typing, one-second welcome/request presentation, stable sliding staff identity choices, header End confirmation and background/history unread indicators.

Website Back/minimize preserves the active conversation and draft in page memory. Refresh/page exit still sends the authenticated exit request and discards the guest capability, with the existing heartbeat/lease fallback. Explicit ending archives the thread. Registered mobile conversations remain saved across app exit/logout.

Verified artifact: `Alphastar-1.0.68-build69.apk`, 96,873,401 bytes, SHA-256 `97a3ab492769386bac9e56842945086710576601ea55a5a4908d2267b8d04b66`. The actual manifest, matching existing certificate, native modules and packaged source passed verification. All 103 build inputs stayed unchanged, and 16 earlier named APKs were preserved.

Mobile/backend regression suites, TypeScript, synthetic mobile chat/typing tests, desktop unit suites and Electron checks passed. Desktop/backend checks also passed in an isolated release checkout without the user's unrelated TV/queue changes. Website synthetic browser checks cover the one-second transitions, draft/caret preservation, Back/minimize resume, refresh ending and four responsive widths. No real conversation, patient/account operation or phone installation was used.

Desktop source `cd2de29` and backend `d81a52e` are pushed. The matching hosted backend, website and complete public download are verified after publication; their checkpoint is recorded below when complete.

The APK retains the existing development signing certificate, not Play Store or production-signing approval. Install over the compatible existing testing app, without uninstalling or clearing data. Fully restart updated desktop/backend source; no new desktop installer is built. Physical-device installation and actual push delivery remain separate checks.
