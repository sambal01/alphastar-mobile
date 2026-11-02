# Built-in staff chat — November 2, 2026

New conversations stay inside Alphastar. Mobile patients use **Chat with Us > Chat with staff**; website visitors use the name/email/consent form. Desktop staff reply in **Human Chat**. No Tawk widget, redirect, logo, paid branding add-on or agent login is used for these conversations.

The old Tawk receiver and identity endpoints remain for older app versions. Saved Tawk conversations are read-only under **Chats history** on desktop. They are not silently imported into a patient's new chat or linked to an account by a visitor-supplied email.

## Release follow-up — 1.0.68 / build 69

- All three clients use compact message bubbles, sender labels above, timestamps at the bottom-right and outside avatars. System messages have an **S** avatar. Typing uses the clinic logo or saved assistant/patient initials beside animated dots and a caption. Reduced-motion preferences are respected.
- Mobile/website wait at least one second before revealing the opening conversation and before revealing the support-request acknowledgement. This presentation delay does not send a message, claim an assistant has connected or delay backend processing.
- Desktop keeps the connection menu open through polling, with explicit open/close slide transitions. **End conversation** is in the header's top-right, with an anchored confirmation. Selecting a conversation fades its observed unread dot immediately; failed loads/read receipts restore it. A late background index cannot erase newer unread messages.
- `GET /api/staff/human-chats/unread` supplies only conversation IDs, unread sequences and history flags to authorized staff/admin. Indexed batches of 100 include older unread history, without exposing visitor details or creating notices. The desktop navigation badge updates while other pages are open; the history switch has its own badge. Reads stay account-scoped and acknowledge only loaded/observed visitor sequences.
- Website **Back** and minimize now preserve the active conversation, draft and private capability **in this page's memory only**. Continue returns to that pane without entering identity again. Refresh/page exit still sends the authenticated exit request and discards the capability; explicit ending still archives the conversation. Heartbeat/lease fallback remains unchanged. This supersedes the older Back/close behavior in the historical release notes below.

Android 1.0.68/build 69 packages this UI update with the matching backend and desktop source. Artifact and live publication evidence is recorded separately after verification. Tests use synthetic conversations, not real patient messages or a physical-device installation. The existing development signing certificate is retained; this is not Play Store or production-signing approval.

## Release follow-up — 1.0.67 / build 68

- Desktop uses one durable notification per conversation. Later visitor messages advance only that conversation's per-staff unread sequence. Existing per-message notices are grouped for display without deleting stored records or resetting read notices. The red dot sits at the top-right of the patient card.
- **Connect to this chat / Connected to this chat** opens the **Your account / Alphastar Staff** choices. Your account uses the verified first name and full-name initials; Alphastar Staff uses the existing clinic logo. The assigned assistant can change future reply identity without reconnecting or rewriting historical message authors. Other assistants cannot change it.
- Message labels use first names, mobile patient avatars use full-name initials, and the website visitor's own avatar says **Me**. Relative times retain a full Philippine date/time in the accessible label or tooltip.
- Guest, patient and staff `POST .../:id/typing` accept only `cycle`, `isTyping`, a client reference and increasing `sequence`. No draft text is stored. Typing requires ownership/assignment, expires after eight seconds, and does not change inbox ordering, notifications or unread counters. Clients throttle indicators, stop on idle/send/blur/close/background, and poll visible conversations about every two seconds. Mobile exit still preserves its conversation.

Verification: backend ownership/expiry/out-of-order typing and identity-snapshot tests; mobile component tests and TypeScript; desktop unit/notification tests and Electron checks at three sizes/themes; website synthetic browser checks at four widths. Tests use synthetic conversations only. Release 1.0.67/build 68 packages these changes with matching backend and clients. Live rollout evidence is recorded below after publication; physical-device installation is a separate check.

## Published lifecycle update — 1.0.66 / build 67

The website, mobile, desktop and both backend copies now use this flow:

1. A System greeting offers **Yes, connect me to support**. Only that explicit request creates a staff alert and a waiting inbox entry. The saved transcript contains the visitor's named request and the System acknowledgement. The acknowledgement does not promise a guaranteed response time.
2. Staff/admin choose **Anonymous** or **First name**, then **Connect to me**. The backend atomically assigns one assistant. First names come from the verified saved account, not request fields. Anonymous messages expose **Support assistant**, not the assistant's real name, email or UID. Other staff can view; only the connected assistant can reply. Administrators can also end a chat.
3. **End conversation** opens Helpful/Not helpful and a comment field. A rating is required, a comment is not. Saving ends the thread; **Chats history** is read-only in both the UI and backend. Current and historical inbox entries page in indexed batches of 50; message history pages in batches of 100.
4. Website Back, close, refresh and page exit send a capability-authenticated exit request. Each opening creates a fresh guest session; prior session-storage capabilities are not recovered. Browser exit delivery is best effort. A 15-second heartbeat extends a 90-second lease; an expired lease is ended on the next inbox/detail/mutation request. This is not a scheduled background worker or an exact wall-clock guarantee. Unrequested greetings stay outside the requested-chat index ordering.
5. Mobile uses its signed-in account and never asks again for name/email. Closing the screen, logout and app exit do not end the saved conversation. Explicit ending does; **Continue conversation** returns that same saved thread to Current chats in a new cycle and requires another staff connection.
6. Only visitor requests/messages advance the unread counter. Red dots are per conversation and per authenticated staff member; viewing a loaded, visible conversation marks only its observed sequence read. Staff/System replies do not create patient-unread dots. Support alerts route to Human Chat, not appointments or SMPE.

Lifecycle changes and accepted messages share a per-thread database transaction. A durable private outbox retries transcript/notification delivery after partial failures, using stable identifiers without resetting read notices. Cycle checks reject stale sends after continuation. Public responses use an allowlist: assignment UIDs, token hashes, read markers, outbox and deduplication metadata never reach patient/guest clients. Feedback is visible only to authorized staff.

The website opens the native pane immediately with a loading-only state, retains drafts during connection/polling, and removes the redundant Clinic staff heading. The whole Chat with Us panel locks page scrolling/clicks behind it and traps keyboard focus while open. No extra explanatory panels were added.

## Access and saved messages

- Mobile access verifies the current Firebase patient, account status, token revocation and enrolled authenticator revision. A deterministic server-side conversation reference resumes the same account's staff chat. The caller cannot select another patient or supply a trusted name/email.
- Website guests explicitly share their name/email. Each opening gets an independent random reference and secret token, not a patient lookup. Only a token hash is stored on the server. A capability has an outer 24-hour expiry, but the shorter website lifecycle above ends a departed visitor's chat. Ending or capability expiry does not delete staff transcript history. Email alone cannot recover a conversation.
- Staff endpoints retain the existing desktop saved-role/revocation guard. Client Firebase access to summaries, access records and transcripts remains denied.
- Messages are saved individually. Retries reuse the same client message reference; the server transaction avoids duplicate messages and duplicate/read-reset notifications. Network failure does not claim a successful send. All sent messages remain stored; older history is paged in indexed batches of 100, rather than truncated or loaded in one unbounded query.
- Opening an empty chat saves only the System greeting, without sending the bot transcript, booking details or a staff alert. Explicit support requests create a staff notice; subsequent messages reuse it without resetting read status. Connection updates and staff replies generate saved notifications for signed-in patients. Notices use generic text rather than copying the conversation into a preview. Staff availability is not inferred from an open page.
- Open screens poll about every two seconds in the local follow-up, pause while hidden/inactive, preserve typed drafts, and discard stale responses when leaving or switching accounts. This is polling, not a continuous WebSocket stream. Text-only support and temporary typing indicators are implemented; attachments and message read receipts are not.

## Storage and endpoints

`humanChats` contains summaries, with an `updatedAt` index. `nativeChatAccess` is server-only ownership/token-hash metadata. `nativeChatMessages/$id` is server-only message history indexed by `time`. Existing `humanChatMessages` stores only legacy Tawk text.

- Guest: `POST /api/support/chats`, `GET /api/support/chats/:id`, `POST /api/support/chats/:id/messages`. Subsequent requests send the secret in `X-Alphastar-Chat-Token`, never in a URL.
- Patient: `POST /api/patient-support/chats/open`, `GET /api/patient-support/chats/:id`, `POST /api/patient-support/chats/:id/messages`, with the authenticated patient bearer token.
- Guest/patient lifecycle: `POST .../:id/request` and `POST .../:id/end`, including the current numeric `cycle`. Guest-only `heartbeat` and `exit` endpoints use the guest capability; exit may carry it in a text/plain beacon body, never in a URL.
- Staff: inbox/detail plus `POST /api/staff/human-chats/:id/connect`, `messages`, `read` and `end`. Messages require `cycle`; connect additionally requires `identity`; read accepts only the sequence actually viewed.
- Message pages accept `before` cursors. Access secrets are never returned to staff or in summaries. Public guest creation and sending have instance-local rate limits; these are not a substitute for infrastructure-level abuse protection.

## Verification and release

Release 1.0.66 / Android build 67 packages the lifecycle/display-name changes. Publish matching clients and backend together. A narrow compatibility adapter preserves the first chat session for earlier no-cycle clients: a typed visitor message requests support without fabricating a Yes/consent message; an authorized earlier staff sender can claim a waiting thread anonymously. Original pre-lifecycle retry keys remain idempotent. The adapter never reopens ended chats or accepts stale no-cycle sends into a continued cycle; older clients must update to continue. Guest reads renew the active lease so earlier clients without heartbeat calls can remain connected while polling. Updated clients still use explicit cycle checks, connection choices and feedback. Fully restart the desktop/local backend after updating its source; a renderer reload alone does not restart it. No real conversation was sent during verification.

Synthetic tests cover guest capability isolation and expiry, patient ownership/MFA/inactive-account checks, staff authorization, concurrent retries, saved notifications, pagination, desktop replies/draft preservation, and website in-panel replies across four widths without Tawk requests. Mobile component tests exercise a failed send and same-reference retry. Existing mobile and backend regression suites are also run. No real patient conversations are used.

Android 1.0.65 / build 66 contains the native screen. Publish the matching backend and private message index before updating clients. Reopen the desktop backend process after updating it; a renderer reload does not restart that process. A physical-phone installation, notification delivery and actual clinic-staff response are separate checks, not established by synthetic tests.

### Release 1.0.68 rollout checkpoint

Published November 2, 2026: mobile/backend `e46e6a1` / Render `dep-dbk6j8favr4c73cpi9q0` and website/download `012b49a` / Render `dep-dbk6ke0473hc73fpcaq0` are live. Desktop `cd2de29` and backend `d81a52e` are pushed. The complete 7:05 PM Asia/Manila custom-domain Android touch download matched 96,873,401 bytes and SHA-256 `97a3ab492769386bac9e56842945086710576601ea55a5a4908d2267b8d04b66`. Actual APK signature/manifest, all 103 unchanged source inputs, packaged source, native modules, 16 preserved earlier APKs, 59 public baseline assets, bilingual download layout, live asset fingerprints, backend health/access checks, CORS and recent error-log checks passed. No real conversation, patient/account operation, phone installation or push delivery was performed. See [the release record](release-1.0.68.md).

### Release 1.0.67 rollout checkpoint

Published November 2, 2026: backend `38033f3` / Render `dep-dbk4sgnb9u1s73cc0n0g` is live; website/download `1e501bd` / Render `dep-dbk4tluc6qcc73dhug0g` is live. Desktop `c6cadb1` and its backend `68803d9` are pushed. The complete 4:52 PM Asia/Manila custom-domain Android touch download passed with 96,872,677 bytes and SHA-256 `7720a1fec20843257ec736cf42516340740834cfeebce8590ed5d7d4c21daf08`. Actual APK manifest/certificate, all 103 build fingerprints, native modules, packaged source, 15 preserved APKs, 59 preserved public baseline assets, bilingual version/download layout, live source fingerprints, health/access checks and CORS passed. No valid chat, account/patient operation, phone install or actual push delivery was performed. See [the release record](release-1.0.67.md).

### Release 1.0.66 rollout checkpoint

Published November 2, 2026 (Asia/Manila). Mobile/backend source is `5b9bc07`, live Render deploy `dep-dbk2rkivcj2c73fiqgg0` (2:30 PM). Website/download source is `6f532d6`, live Render deploy `dep-dbk2u33bc2fs73e8qq40` (2:35 PM). Desktop source is `9acc622`; its backend submodule is `6dbe6ac`. The desktop release was checked in an isolated checkout without unrelated local TV/queue work. A Windows line-ending normalization fixes the PIN source-reading test harness without changing sign-in behavior.

The complete public download from `https://alphastarkasiglahan.com/downloads/Alphastar-1.0.66-build67.apk` was verified at 2:36 PM: 96,867,981 bytes, SHA-256 `3e8f58e801fc874232f719a2932c7909113f437c64030367c71edf190fa00362`. Manifest, matching existing signing certificate, required native modules and all 103 unchanged source inputs passed; 14 prior named APKs were preserved. Actual custom-domain Android-emulated touch download, bilingual layout, content type, filename, range requests and checksum passed. Live HTML/chat assets match the tested source. Backend health, invalid-input/access rejection and website CORS passed; recent backend error logs were empty. No valid chat, real patient message, sign-in or phone installation was performed for verification.

### Earlier 1.0.65 rollout checkpoint

The backend is live at commit `d606c37`, Render deploy `dep-dbju2qvavr4c73cgsr1g`. `/api/health` returns 200; invalid guest input returns 400 and anonymous patient/staff chat access returns 401. The new private access rules and message index were published without changing unrelated rules or writing conversation data. Desktop source is pushed at `ee7d797`, with its backend at `e7e67cd`; unrelated TV/queue edits remain local and excluded.

The Android APK passed manifest, existing-certificate, native-module, packaged-source and checksum verification: 96,862,469 bytes, SHA-256 `f91c6a0df0bef59d5085bc64a341b66029400db87206cea71a1d4d4c0cd4007f`. All 103 build inputs were unchanged and 13 earlier named APKs were preserved. The website/native chat/download changes at `c35756a` are live after the approved manual Render deploy `dep-dbjujvgae00c73fat04g`, completed November 2, 2026 at 9:40 AM Asia/Manila. Both the Render origin and custom domain returned the new native chat assets and Android 1.0.65 / build 66 metadata. A complete download from `https://alphastarkasiglahan.com/downloads/Alphastar-1.0.65-build66.apk` matched the exact byte count and SHA-256; the Android content type and byte-range requests also passed. No physical-device install or real staff/patient conversation was performed.

Mobile, both backend and desktop unit/regression test suites passed, along with desktop Electron and website synthetic chat/visual tests. The optional queue-rules emulator runner was not available because no emulator was listening on port 9019; it was not treated as a passing test.
