# Alphastar 1.0.53 / build 54 testing APK

This local testing build updates the authenticator screens and restores the transparent logo at the top of Your SMPE Record. It is not a GitHub APK upload, Render deployment, Firebase policy publication or production rollout.

## Included

- Compact authenticator settings with one On/Off control, without Recommended, Refresh status or the recovery-count label.
- Profile and security-menu notification dots that clear after opening Authenticator app, remembered per account on this device.
- A centered transparent Alphastar logo on Verify your sign-in; no automatic-date-and-time troubleshooting paragraph.
- A recovery-mode link without an underline, closer to Verify and continue.
- A centered two-line Connect your authenticator / app title, shorter instructions, compact spacing and a viewport-sized QR.
- The setup code remains readable and uses the same keyboard-aware input visibility as Create Account. Scrolling remains available when a small screen, keyboard, large text or an error needs more room.
- A centered transparent Alphastar logo inside the white SMPE record card. Existing SMPE navigation and print behavior from build 53 are retained.

## Backend dependency

Google-linked authenticator turn-off uses an existing, server-validated MFA-approved session plus a fresh authenticator or recovery code. The code submits automatically when all six digits are entered. This requires the matching unpublished backend changes in `backend/src/patient-authenticator.js` and `backend/src/patient-authenticator-routes.js`.

This APK task does **not** publish those backend changes. An older backend may reject this turn-off request; the app reports that the clinic backend needs updating and keeps protection ON. Do not treat the new turn-off flow as live until that backend is separately released and a designated test account passes the device checks. Existing setup, authenticator login and recovery-code verification retain their server checks. No Google confirmation or security check is bypassed by the UI.

## Install and test

1. Install `Alphastar-1.0.53-build54-test.apk` over the compatible existing testing app. Keep your recovery codes private and available. Do not uninstall or clear app data to resolve an installation error.
2. Check Security Settings: no Recommended or Refresh status labels, one On/Off control, and no recovery-count line. Opening Authenticator app should clear its red dot and the profile Security Settings dot; another account has its own notice state.
3. With a designated test account, inspect QR and manual-key layouts. Check portrait, landscape and larger system text. Enter a six-digit code and check that the digits and cursor stay visible above the keyboard. Switching QR/manual mode must keep the same setup and input, and must not enable protection by itself.
4. On an account that already has authenticator protection enabled, sign in and check the transparent logo, link spacing and recovery-mode option. Incorrect or expired codes must not sign in.
5. Open Medical History, view an SMPE record, check the logo inside the white card, and return with the top arrow. Check that printing is still available.
6. Test Google-linked turn-off only after the matching backend is published: five digits must not submit; six digits submit once; failure keeps protection ON; accepted verification switches it OFF without a Google sign-in popup.

The existing development signing certificate is retained for testing update compatibility, not production signing approval. A physical-device test and the separate dependency-security review remain required before wider patient rollout. No real patient data, credentials, MFA secret, Firebase rules, IAM permissions or server environment settings are changed by building this APK.
