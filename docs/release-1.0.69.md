# Android 1.0.69 / build 70

Release scope: live Dashboard Human Chat unread updates, separate current/history searches, accessible connection choices, consistent System identity and organized patient feedback.

The server's authenticated event stream now watches `humanChats` for admin/staff only. It publishes collection names, not private chat data. Visitor sequence, status and the connected staff account's read-marker changes invalidate the badge; typing, heartbeats, outbox cleanup and another assistant's read markers do not. Desktop mounts its independent watcher before Dashboard's in-place rendering and forwards live chat events immediately. Events during an unread read queue a follow-up. Foreground two-second polling remains available, and missing older local unread endpoints can fall back to the authorized inbox, never after authentication failure. Restart the updated desktop and its local backend to load this event path.

Current/history searches filter loaded name/email summaries independently, preserve the selected reply draft and clear across account resets. Older chats remains available for pagination. Connection choices support arrows, Home/End and Escape with restored focus, remain open through polling, and slide smoothly. End confirmation buttons have equal dimensions.

All clients display **Alphastar Support (System Message)** and an **S** profile for System records. The one-second acknowledgement uses an S typing avatar instead of the clinic logo; actual staff retain their saved chosen identity. Patient feedback uses Helpful/Not helpful cards, a Comment field and balanced Keep chatting/End actions. Website Back/minimize preserves the page session; refresh/page exit still ends the guest conversation. Mobile conversation persistence is unchanged.

Verified artifact: `Alphastar-1.0.69-build70.apk`, 96,873,421 bytes, SHA-256 `f5814049e5b28836102a663aa5b79f3b987c2d6b51ea669fff400a8a40146cc6`. Actual manifest, matching existing development certificate, native modules and packaged source passed. All 103 build inputs were unchanged, and 17 earlier named APKs were preserved. This is not production/Play Store signing approval.

Verification includes full mobile/backend regression suites, TypeScript, protected stream/noise/privacy tests and actual HTTP SSE delivery, a fresh-Dashboard Electron test before any Human Chat visit, delayed-read/coalescing and older-backend tests, search/menu/draft checks, six real-component native/web layout previews and four-width website browser checks. The desktop/backend release was also tested in an isolated checkout without unrelated TV/queue edits.

## Published checkpoint — November 2, 2026

- Mobile/hosted backend source: `dd50758c9f90592a1c5134da0da026e70ef0983a`, live Render deploy `dep-dbk7ogrncjis73ebialg`, completed 8:05 PM Asia/Manila.
- Desktop source: `dd909f7f8e6980e945a16c7a2730b3aa75af39e3`; its backend: `b3ea9e426b62c34f50028e33c2a40f90f13fe5cd`. Both are pushed to their existing GitHub main branches. Unrelated local TV/queue edits remain excluded.
- Website/download source: `bb7b047e99ea254c103618e2b2317a7363eba60c`, live Render deploy `dep-dbk7qrgae00c73839ri0`, completed 8:09 PM Asia/Manila. Staging checked 59 prior public baseline files and excluded unrelated local configuration/assets.
- At 8:10 PM Asia/Manila (`2026-11-02T12:10:39.239Z`), the complete custom-domain Android-emulated touch download matched all 96,873,421 bytes and SHA-256 `f5814049e5b28836102a663aa5b79f3b987c2d6b51ea669fff400a8a40146cc6`. Filename, Android content type, range support, checksum sidecar, Android logo and English/Tagalog labels passed, with no browser errors.
- Live HTML/chat/download asset fingerprints match the tested sources. Backend health, anonymous-access rejection (including unread and event-stream routes), CORS and recent error-log checks passed. Live verification did not create a valid conversation; correct unread delivery was verified with synthetic HTTP SSE and desktop browser fixtures.

[Download Android 1.0.69/build 70](https://alphastarkasiglahan.com/downloads/Alphastar-1.0.69-build70.apk). Fully restart the updated desktop and its local backend; reloading the renderer alone does not load the new server event path.

No real conversation, account/patient operation, phone installation or actual push delivery was used. Install over a compatible existing testing app without uninstalling or clearing data. No new desktop installer is built.
