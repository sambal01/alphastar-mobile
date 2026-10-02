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
