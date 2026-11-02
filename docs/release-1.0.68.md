# Android 1.0.68 / build 69

Release scope: consistent Human Chat message bubbles and System avatars, animated avatar/dot typing, one-second welcome/request presentation, stable sliding staff identity choices, header End confirmation and background/history unread indicators.

Website Back/minimize preserves the active conversation and draft in page memory. Refresh/page exit still sends the authenticated exit request and discards the guest capability, with the existing heartbeat/lease fallback. Explicit ending archives the thread. Registered mobile conversations remain saved across app exit/logout.

Verified artifact: `Alphastar-1.0.68-build69.apk`, 96,873,401 bytes, SHA-256 `97a3ab492769386bac9e56842945086710576601ea55a5a4908d2267b8d04b66`. The actual manifest, matching existing certificate, native modules and packaged source passed verification. All 103 build inputs stayed unchanged, and 16 earlier named APKs were preserved.

Mobile/backend regression suites, TypeScript, synthetic mobile chat/typing tests, desktop unit suites and Electron checks passed. Desktop/backend checks also passed in an isolated release checkout without the user's unrelated TV/queue changes. Website synthetic browser checks cover the one-second transitions, draft/caret preservation, Back/minimize resume, refresh ending and four responsive widths. No real conversation, patient/account operation or phone installation was used.

Desktop source `cd2de29` and backend `d81a52e` are pushed. The hosted backend, website and complete public download passed the live checks recorded below.

The APK retains the existing development signing certificate, not Play Store or production-signing approval. Install over the compatible existing testing app, without uninstalling or clearing data. Fully restart updated desktop/backend source; no new desktop installer is built. Physical-device installation and actual push delivery remain separate checks.

## Published verification — November 2, 2026

Mobile/backend source `e46e6a1` is live on Render deploy `dep-dbk6j8favr4c73cpi9q0` (6:45 PM Asia/Manila). Website/download source `012b49a` is live on `dep-dbk6ke0473hc73fpcaq0` (6:47 PM), using the existing manual static-site path after confirming there was no automatic deploy queued. Desktop source `cd2de29` and its backend `d81a52e` are pushed. The release excludes unfinished desktop TV/queue edits, website local configuration and unrelated assets.

At 7:05 PM Asia/Manila, the complete Android-emulated touch download from `https://alphastarkasiglahan.com/downloads/Alphastar-1.0.68-build69.apk` matched all 96,873,401 bytes and SHA-256 `97a3ab492769386bac9e56842945086710576601ea55a5a4908d2267b8d04b66`. Android content type, filename, byte-range requests, logo, bilingual version/size labels, checksum sidecar and all changed live HTML/chat/download asset fingerprints passed. The isolated website staging check verified 59 prior public baseline assets. Backend health, anonymous-access rejection (including the staff unread route), CORS and recent error-log checks passed; no recent backend errors were returned.

These checks did not create a valid conversation, sign in, alter patient records, install the APK or test actual push delivery.
