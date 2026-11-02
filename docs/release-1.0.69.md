# Android 1.0.69 / build 70

Release scope: live Dashboard Human Chat unread updates, separate current/history searches, accessible connection choices, consistent System identity and organized patient feedback.

The server's authenticated event stream now watches `humanChats` for admin/staff only. It publishes collection names, not private chat data. Visitor sequence, status and the connected staff account's read-marker changes invalidate the badge; typing, heartbeats, outbox cleanup and another assistant's read markers do not. Desktop mounts its independent watcher before Dashboard's in-place rendering and forwards live chat events immediately. Events during an unread read queue a follow-up. Foreground two-second polling remains available, and missing older local unread endpoints can fall back to the authorized inbox, never after authentication failure. Restart the updated desktop and its local backend to load this event path.

Current/history searches filter loaded name/email summaries independently, preserve the selected reply draft and clear across account resets. Older chats remains available for pagination. Connection choices support arrows, Home/End and Escape with restored focus, remain open through polling, and slide smoothly. End confirmation buttons have equal dimensions.

All clients display **Alphastar Support (System Message)** and an **S** profile for System records. The one-second acknowledgement uses an S typing avatar instead of the clinic logo; actual staff retain their saved chosen identity. Patient feedback uses Helpful/Not helpful cards, a Comment field and balanced Keep chatting/End actions. Website Back/minimize preserves the page session; refresh/page exit still ends the guest conversation. Mobile conversation persistence is unchanged.

Verified artifact: `Alphastar-1.0.69-build70.apk`, 96,873,421 bytes, SHA-256 `f5814049e5b28836102a663aa5b79f3b987c2d6b51ea669fff400a8a40146cc6`. Actual manifest, matching existing development certificate, native modules and packaged source passed. All 103 build inputs were unchanged, and 17 earlier named APKs were preserved. This is not production/Play Store signing approval.

Verification includes full mobile/backend regression suites, TypeScript, protected stream/noise/privacy tests and actual HTTP SSE delivery, a fresh-Dashboard Electron test before any Human Chat visit, delayed-read/coalescing and older-backend tests, search/menu/draft checks, six real-component native/web layout previews and four-width website browser checks. The desktop/backend release was also tested in an isolated checkout without unrelated TV/queue edits. Live publication evidence is recorded after deployment.

No real conversation, account/patient operation, phone installation or actual push delivery was used. Install over a compatible existing testing app without uninstalling or clearing data. No new desktop installer is built.
