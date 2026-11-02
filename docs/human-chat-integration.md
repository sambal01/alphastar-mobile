# Human Chat / Tawk.to integration

**Superseded for new conversations on November 2, 2026:** use [built-in Alphastar staff chat](native-staff-chat.md). The Tawk flow below documents older app versions and retained legacy conversations; new website/mobile chats and desktop replies no longer load or open Tawk.

## Flow

The website's first unanswered question and its staff/help topics offer **Chat with staff**. The visitor enters a name and email and agrees to share them for support. `POST /api/support/guest-identity` signs a server-generated `website_guest_…` identity. It never accepts a visitor-selected UID or searches patient accounts by email. Guest identities are kept in the current page's memory, not persisted by Alphastar. The public widget still has its own Tawk.to session/storage behavior.

The mobile Help Bot's existing unknown-answer action now uses **Chat with staff**. Its authenticated identity endpoint adds the account name and email loaded on the server; the existing HMAC remains tied to the Firebase UID. No anonymous fallback, Help Bot transcript, prepared support draft, booking reference, password, OTP or PIN is automatically sent. Existing Tawk conversations resume using that UID. Older endpoints fall back to a patient ID without exposing another account's session.

Live replies happen in the official Tawk.to agent dashboard, opened from the desktop **Human Chat** page using each staff member's own Tawk.to login. It is not a visitor widget embedded into the staff app, and no undocumented agent-send API is used.

## Staff alerts and saved conversation

Tawk sends `chat:start` only after a visitor or agent sends the first message. Opening the widget alone does not mean a message was sent or create an empty staff alert. Its signed webhook creates one saved staff notification, linked to the correct conversation. Clicking **Open this Chat** opens the desktop Human Chat inbox and selects that conversation. Retries do not duplicate the alert or reset its read status.

The desktop shows the initial message immediately after `chat:start`. Full transcripts are available only after Tawk sends `chat:transcript_created`, following the end of a session. It is not a live per-message mirror: staff use Tawk for the current conversation and replies. `chat:end` and `ticket:create` are supported too. Offline messages become visible when Tawk emits a supported ticket/start/transcript event; no delivery is invented while offline.

The backend stores summaries under `humanChats` and text transcripts under `humanChatMessages`. Listing the inbox retrieves at most 50 summaries, not all transcripts. Only authenticated clinic staff can use the inbox API. Name/email are support contact details, not proof that a website guest owns a patient account; do not use them alone to disclose medical records. Saved text is escaped in the desktop and common secret values are redacted; attachments are not fetched or embedded. The existing patient sync does not include either chat collection. The mobile Help Bot's encrypted local history remains separate.

## Setup status — November 1, 2026

The four-event **Alphastar Human Chat** webhook is saved in Tawk.to. The receiver is live on the existing Render mobile backend at commit `2087fa0`; its signing secret is server-only. Live, non-writing checks verified matching signatures, rejection of unsigned requests, guest-input validation and staff authentication. All 313 backend tests passed. No real patient messages or records were used.

The desktop inbox and local backend changes are on their existing GitHub `main` branches. This workstation has the non-secret receiver-readiness flag enabled. The desktop was fully restarted and its new local chat routes are loaded; a window reload alone is insufficient for other installations. Unrelated TV/queue working-tree changes were preserved and excluded from these chat commits.

Android `1.0.64` / build `65` is built and verified with the existing development certificate. The website and new download are live at commit `0e47c92`, Render deployment `dep-dbjlafflk1mc739je59g`, following the user's Manual Deploy approval. The custom-domain Android-emulated touch download returned exactly 96,879,333 bytes with SHA-256 `7b097c537fe52b2022b5fc5ce8d0ae1d64cbe76d7a165adc6cc8a0e50873423b`; version labels, filename, content type and range requests passed. The live unknown-answer handoff opens the name/email/consent form without loading Tawk or submitting details. Physical-phone installation and an actual visitor-to-staff message, reply and completed-transcript test remain unverified.

## Configuration and release checklist

The inbox query requires `humanChats/.indexOn: ["updatedAt"]`. Keep `humanChats` and `humanChatMessages` server-only (`.read: false`, `.write: false`); the staff API uses Firebase Admin after staff authorization. The missing index caused the desktop's generic loading error. On November 1, 2026, this index was added to the live database while preserving every unrelated rule, and the actual desktop inbox was verified to load without the error. An empty inbox means no supported chat events have been received yet; this check does not establish end-to-end message delivery.

1. Deploy the mobile backend with `TAWK_API_KEY` (the existing Property Settings secure-login key), `TAWK_PROPERTY_ID=69c333b43508461c3360e229`, and a server-only `TAWK_WEBHOOK_SECRET`. Do not put either secret in Expo public variables, HTML or the desktop renderer.
2. In Tawk **Administration > Webhooks**, add `https://alphastar-mobile.onrender.com/api/support/tawk/webhook`. Select Chat Start, Chat End, Chat Transcript Created and Ticket Created. Put Tawk's signing secret into `TAWK_WEBHOOK_SECRET` on the backend. Do not post secrets into chat or commit them.
3. Deploy/restart the desktop backend as well. Its staff-only Human Chat endpoints read the same Firebase project. The desktop host does not need the webhook secret if the mobile host receives the events. After verifying that receiver, set the non-secret flag `TAWK_WEBHOOK_RECEIVER_CONFIGURED=true` on the desktop host. Existing saved conversations also establish that the receiver has delivered an event. Never distribute Tawk secrets inside the desktop executable.
4. Publish the website assets and rebuild/install the mobile app and desktop app. Review the revised English/Tagalog privacy notices with the clinic before release.
5. Have an authorized Tawk agent sign in to the correct property. Validate with synthetic data: website guest and mobile patient each send a message, the correct visitor name/email appears, one desktop alert arrives, staff reply through Tawk, then end the chat and check the saved transcript. Also verify offline behavior, account switching, failed signatures and retries. No real patient messages were sent during automated tests.

Official references: [Tawk JavaScript API](https://developer.tawk.to/jsapi/) and [signed webhook events and transcript timing](https://developer.tawk.to/webhooks/). The publicly documented webhook does not provide a continuous stream of every live message. The private REST API is separately approved by Tawk and is not required by this implementation.
