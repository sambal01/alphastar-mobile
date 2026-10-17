# Alphastar 1.0.52 / build 53 testing release

Scope: authenticator-only backend/QR changes and active-database security rules. Retain the SMPE viewer fixes already delivered in testing build 52. Exclude other pending PIN, queue, home-service and SMPE backend changes. No public APK upload, billing change, bucket creation, IAM grant or real-patient enrollment is authorized by this release.

Google-linked accounts can open QR setup from a server-verified Google sign-in no older than five minutes. Older sign-ins must log in to Alphastar again; refreshing a token does not bypass this check. Disabling protection still requires fresh first-factor confirmation and a current authenticator/recovery code. Password accounts still confirm their password. No second Google sign-in popup is needed for recent-session setup.

The QR is generated in the app. Same-phone setup supports a private copyable manual key. Protection stays OFF until the backend verifies the code and commits both policies. Keep the eight one-use recovery codes somewhere secure outside the app; never send keys, QR codes or recovery codes in screenshots.

Cloud Storage remains unprovisioned. Publish only RTDB and Firestore through `firebase.authenticator-release.json`. Any future Storage activation needs its own guarded-rules review and permissions/billing approval. Database quotas still apply; this is not a promise of unlimited free hosting.

This APK retains the existing development signing certificate for test-update compatibility, not production release signing. Install over the existing test app. Do not uninstall or clear app data to work around an installation error. A physical-device smoke test remains required before wider patient rollout.

## First device test

1. Install build 53 over the existing compatible testing app; do not uninstall it.
2. Use a designated test account. Sign out and sign back in to Alphastar, rather than only unlocking the app PIN.
3. Within five minutes, open Security Settings and turn on Authenticator app. Google-linked accounts should open QR setup without a second Google confirmation popup; password accounts confirm their current password.
4. Scan the QR with an authenticator on another device. On the same phone, select the manual-key option, copy the key, and add a time-based account in the authenticator app. Never share the QR or setup key.
5. Enter the rotating six-digit authenticator code, not the app PIN or an email OTP. Verify and securely save all eight recovery codes outside the app.
6. Sign out and sign in again. Confirm that the authenticator/recovery-code check is required before the app PIN and patient screens. Verify that an incorrect code cannot enter the account.

Do not enable this for other patients until the device login, recovery and disable flows have passed. The last recorded mobile build-tool dependency review still has unresolved advisories; see `backend/docs/dependency-security-review.md`. This testing release does not waive that production review.
