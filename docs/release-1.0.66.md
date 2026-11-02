# Android 1.0.66 / build 67

Release scope: the existing native Human Chat lifecycle across mobile, website, desktop and both matching backend copies.

- Patients see the saved System welcome and explicitly request support. Mobile uses the signed-in account without a name/email form.
- Staff choose Anonymous or their verified first name before connecting. The connected assistant owns replies; admin can also end a chat.
- Helpful/Not helpful feedback and an optional comment precede explicit patient ending. Ended Chats history is read-only. Mobile retains history across logout/app exit and can continue a thread in a new connection cycle.
- Website close/refresh exits the guest session, with a heartbeat lease as fallback. Opening is loading-only; the landing page cannot scroll or receive clicks while Chat with Us is open.
- Visitor-only, per-staff unread dots and Human Chat notification routing are included. Reply suggestions remain local drafts requiring staff review and Send.
- The backend includes bounded compatibility for earlier first-session senders, but never allows them to reopen ended threads or send into a continued cycle.

No changes to booking rules, clinic records, Firebase rules, signing keys, or the unrelated local TV/queue work are included in this release. The APK retains the existing development signing certificate, not a production/Play Store approval. Publication, checksum and deploy evidence are recorded after verification; a physical phone installation and real-patient chat are not part of automated checks.

Verified artifact: `Alphastar-1.0.66-build67.apk`, 96,867,981 bytes, SHA-256 `3e8f58e801fc874232f719a2932c7909113f437c64030367c71edf190fa00362`. The actual manifest reports 1.0.66/build 67; the signing certificate matches prior releases (`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`). All 103 build inputs remained unchanged, packaged source-map content matches the source, required native modules are present, and 14 prior named APKs were preserved. Website staging verified 59 prior public files and excluded unrelated local assets.

Published November 2, 2026: backend commit `5b9bc07` / Render `dep-dbk2rkivcj2c73fiqgg0` is live; website commit `6f532d6` / Render `dep-dbk2u33bc2fs73e8qq40` is live. Desktop source `9acc622` and backend `6dbe6ac` are pushed. At 2:36 PM Asia/Manila, a complete custom-domain download matched the verified bytes/checksum, with correct Android type/filename, byte ranges and English/Tagalog labels. Live support assets, backend health, access rejection and CORS checks passed without creating chats or modifying patient data. Restart the updated desktop/backend source and install the new APK over the matching existing app; do not uninstall or clear app data. Physical installation and real push delivery remain separate checks.
