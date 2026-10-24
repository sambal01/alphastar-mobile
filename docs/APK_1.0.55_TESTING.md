# Alphastar 1.0.55 / build 56 testing APK

This testing APK retains build 55's chatbot and SMPE viewer changes, removes the two requested turn-off sentences, and recognizes the sanitized older-backend confirmation error. The matching authenticator-only backend was published separately in GitHub commit `006b694142842ffb5b5d8ec5d4bd759b1381def2`, Render deploy `dep-dbac3ke7bikc73efmdog`.

## Install and verify on a phone

1. Install `Alphastar-1.0.55-build56-test.apk` over the compatible existing testing app. Do not uninstall or clear app data to fix an installation issue. Keep recovery codes private and available.
2. Open Profile > Security Settings > Authenticator app. For an enabled Google-linked account, tap the On/Off control to open Turn off authenticator.
3. Confirm the dialog no longer says "No Google confirmation is needed" or "Protection stays ON until the code is accepted." The code field remains centered.
4. Enter a fresh current authenticator code. If that time-step code was already used to sign in, wait for the authenticator to generate its next code. Completing all six digits submits once; no additional Google credential is requested by this flow. Never send real codes in chat, screenshots, logs or test reports.
5. Wait for the server result. A successful response must switch the card OFF and close the dialog. An incorrect/used code, revoked/stale session, rate limit or storage failure must keep the setting unchanged and show its error.
6. Recovery mode is separate: choose Use a recovery code instead, enter one unused recovery code and tap Turn off. Partial recovery input must not auto-submit. Recovery codes are single-use.
7. Cancel/close before verification must not disable anything. Check that existing PIN, logout and chatbot behavior still works.

The backend requires both the verified MFA-approved Google session and a fresh enrolled factor. A raw Google token, session alone, another account, or a client toggle is not permission to disable protection. Password-linked accounts still use their existing current-password plus authenticator/recovery-code checks.

## Release limits

Only the authenticator service/routes and their tests were published to GitHub/Render. Pending SMPE, home-service queue and PIN-layout changes remain excluded. No Firebase rules, IAM, billing, keys, server environment settings, real email or patient records were changed. Public website chat/source changes and APK download-link publication are separate work.

This uses the existing development testing certificate, not production signing approval. Automated/synthetic tests and public readiness/unsigned-request checks do not replace a designated real-device account test. Recent-login requirements for new QR setup remain unchanged; no silent Google reconfirmation or new cancellation timer was added. The separate dependency-security review remains applicable before wider rollout.
