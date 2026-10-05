# Separate Tawk conversations by patient account

The mobile app now opens Tawk with the signed-in Firebase patient UID as its
stable Tawk user ID. Tawk can then restore that user's own conversation instead
of reusing the device's previous anonymous visitor conversation.

## Configure Tawk securely

1. In the Tawk dashboard, select the property used by Alphastar mobile.
2. Open **Admin > Property Settings**, enable **Secure Mode**, and copy that
   property's Site API Key. The key is a server secret; do not paste it into the
   app's `.env`, any `EXPO_PUBLIC_*` variable, GitHub, or an APK.
3. In Render, open the `alphastar-mobile` backend service, then **Environment**.
   Add `TAWK_API_KEY` with the Site API Key as its value, then save and deploy.
4. Push the backend route change in `backend/src/server.js` to GitHub and wait
   for the Render service to show **Live**. Then rebuild and install the APK
   containing the mobile changes in `src/App.tsx` and `src/lib/api.ts`.

The backend verifies the Firebase bearer token, derives the patient UID itself,
and signs it with HMAC-SHA256. It returns only that patient's signed Tawk
identity. The app holds Tawk's automatic anonymous session until Tawk accepts
the signed identity, so it will not fall back to the shared guest conversation
if private identity setup is missing or fails.

## Verify

1. Sign in with a patient test account and send a short test message in Agent
   Support.
2. Sign out, sign in with a different patient test account, and open Agent
   Support. Its Tawk conversation should belong to that second patient.
3. Sign back in with the first account. Tawk's secure login should restore the
   first patient's conversation.

Conversations created before this secure identity setup may remain attached to
Tawk's old anonymous visitor and are not automatically reassigned. Tawk's
JavaScript API documents that secure `login` uses a server-generated HMAC-SHA256
hash and retrieves existing conversations for that stable `userId`.

## Chat opens, but no reply arrives

The Render `TAWK_API_KEY` secures the patient's identity. It does **not** enable
an automatic chatbot or make a clinic staff member available. The app's
**Chat With Us** assistant and Tawk **Agent Support** are different features.

If Agent Support instead remains on **Still connecting to human support**, install
an APK built with the latest mobile code and tap **Retry securely**. The app
now starts Tawk's connection only after secure patient login and changes a
stalled loader to a retryable error after 35 seconds. If the new APK still
cannot open the chat, confirm that Render's `TAWK_API_KEY` is the **Site API
Key for the same Tawk property as the mobile widget**, and that Secure Mode is
enabled. Never send the key in a screenshot or chat message.

1. Open **Agent Support** and send a harmless test message (no medical details).
   The app shows **Message sent** only after Tawk's visitor-message callback.
   That confirms the widget reported sending it, not that a staff member read it.
2. In the Tawk dashboard, select the **same property as the mobile widget**.
   Set your profile status to **Online**, open the incoming chat, join it, and
   reply. Check that the reply appears on the phone.
3. If you expect an automatic bot reply, check that **AI Assist** is enabled,
   available, and configured for that property. Adding the Site API Key in
   Render alone does not configure AI Assist. Do not buy or change a plan just
   to troubleshoot the mobile integration.
4. Check the widget's **Visibility Settings** and **Widget Scheduler**. Tawk
   can appear online even with no human agents available. Scheduled offline
   hours can also stop live replies. Enable **Widget offline when all Agent(s)
   offline** if that matches the clinic's intended availability.
5. If pressing Send does not put a message in the chat, note whether the chat
   shows an error, a pre-chat form, or an offline form. Share a screenshot with
   personal information hidden; never share the Site API Key.

The mobile integration now waits for secure login, widget rendering, and
maximization before dismissing its loading overlay. It reports startup failure
instead of assuming a callable `maximize()` means the chat opened. Support
status and message callbacks pass only fixed event names into the app, not
message bodies or credentials. Handoff metadata uses Tawk-compatible dash
names and values no longer than 255 characters; a summary is context, not a
message sent on the patient's behalf.

These mobile changes require rebuilding and installing the APK. Render
environment changes or a GitHub push do not update an already-installed APK.

References: [Tawk JavaScript API](https://developer.tawk.to/jsapi/) and
[Tawk online, away, and offline behavior](https://help.tawk.to/article/the-difference-between-online-away-and-invisible).
