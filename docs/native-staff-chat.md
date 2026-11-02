# Built-in staff chat — November 2, 2026

New conversations stay inside Alphastar. Mobile patients use **Chat with Us > Chat with staff**; website visitors use the name/email/consent form. Desktop staff reply in **Human Chat**. No Tawk widget, redirect, logo, paid branding add-on or agent login is used for these conversations.

The old Tawk receiver and identity endpoints remain for older app versions. Previous saved Tawk conversations are read-only under **Previous chats** on desktop. They are not silently imported into a patient's new chat or linked to an account by a visitor-supplied email.

## Access and saved messages

- Mobile access verifies the current Firebase patient, account status, token revocation and enrolled authenticator revision. A deterministic server-side conversation reference resumes the same account's staff chat. The caller cannot select another patient or supply a trusted name/email.
- Website guests explicitly share their name/email. Each new guest conversation gets an independent random reference and secret token, not a patient lookup. Only a token hash is stored on the server. The tab's session storage can resume it for 24 hours; that access expiry does not delete server messages. Closing the tab can prevent recovery. Email alone is never sufficient to recover a conversation.
- Staff endpoints retain the existing desktop saved-role/revocation guard. Client Firebase access to summaries, access records and transcripts remains denied.
- Messages are saved individually. Retries reuse the same client message reference; the server transaction avoids duplicate messages and duplicate/read-reset notifications. Network failure does not claim a successful send. All sent messages remain stored; older history is paged in indexed batches of 100, rather than truncated or loaded in one unbounded query.
- Opening an empty chat does not send the bot transcript, booking details, a message or an alert. Visitor messages generate staff notices; staff replies to signed-in patients generate their own saved notification. Those notices use generic text rather than copying the conversation into a notification preview. Staff availability is not inferred from an open page.
- Open screens poll about every three seconds, pause while hidden/inactive, preserve typed drafts, and discard stale responses when leaving or switching accounts. This is polling, not a continuous WebSocket stream. Text-only support is implemented; attachments, read receipts and typing indicators are not.

## Storage and endpoints

`humanChats` contains summaries, with an `updatedAt` index. `nativeChatAccess` is server-only ownership/token-hash metadata. `nativeChatMessages/$id` is server-only message history indexed by `time`. Existing `humanChatMessages` stores only legacy Tawk text.

- Guest: `POST /api/support/chats`, `GET /api/support/chats/:id`, `POST /api/support/chats/:id/messages`. Subsequent requests send the secret in `X-Alphastar-Chat-Token`, never in a URL.
- Patient: `POST /api/patient-support/chats/open`, `GET /api/patient-support/chats/:id`, `POST /api/patient-support/chats/:id/messages`, with the authenticated patient bearer token.
- Staff: existing inbox/detail endpoints plus `POST /api/staff/human-chats/:id/messages`.
- Message pages accept `before` cursors. Access secrets are never returned to staff or in summaries. Public guest creation and sending have instance-local rate limits; these are not a substitute for infrastructure-level abuse protection.

## Verification and release

Synthetic tests cover guest capability isolation and expiry, patient ownership/MFA/inactive-account checks, staff authorization, concurrent retries, saved notifications, pagination, desktop replies/draft preservation, and website in-panel replies across four widths without Tawk requests. Mobile component tests exercise a failed send and same-reference retry. Existing mobile and backend regression suites are also run. No real patient conversations are used.

Android 1.0.65 / build 66 contains the native screen. Publish the matching backend and private message index before updating clients. Reopen the desktop backend process after updating it; a renderer reload does not restart that process. A physical-phone installation, notification delivery and actual clinic-staff response are separate checks, not established by synthetic tests.

### Rollout checkpoint

The backend is live at commit `d606c37`, Render deploy `dep-dbju2qvavr4c73cgsr1g`. `/api/health` returns 200; invalid guest input returns 400 and anonymous patient/staff chat access returns 401. The new private access rules and message index were published without changing unrelated rules or writing conversation data. Desktop source is pushed at `ee7d797`, with its backend at `e7e67cd`; unrelated TV/queue edits remain local and excluded.

The Android APK passed manifest, existing-certificate, native-module, packaged-source and checksum verification: 96,862,469 bytes, SHA-256 `f91c6a0df0bef59d5085bc64a341b66029400db87206cea71a1d4d4c0cd4007f`. All 103 build inputs were unchanged and 13 earlier named APKs were preserved. The website/native chat/download changes at `c35756a` are live after the approved manual Render deploy `dep-dbjujvgae00c73fat04g`, completed November 2, 2026 at 9:40 AM Asia/Manila. Both the Render origin and custom domain returned the new native chat assets and Android 1.0.65 / build 66 metadata. A complete download from `https://alphastarkasiglahan.com/downloads/Alphastar-1.0.65-build66.apk` matched the exact byte count and SHA-256; the Android content type and byte-range requests also passed. No physical-device install or real staff/patient conversation was performed.

Mobile, both backend and desktop unit/regression test suites passed, along with desktop Electron and website synthetic chat/visual tests. The optional queue-rules emulator runner was not available because no emulator was listening on port 9019; it was not treated as a passing test.
