# Alphastar 1.0.52 / build 53 testing release

Scope: authenticator-only backend/QR changes and active-database security rules. Retain the SMPE viewer fixes already delivered in testing build 52. Exclude other pending PIN, queue, home-service and SMPE backend changes. No public APK upload, billing change, bucket creation, IAM grant or real-patient enrollment is authorized by this release.

Google-linked accounts can open QR setup from a server-verified Google sign-in no older than five minutes. Older sign-ins must log in to Alphastar again; refreshing a token does not bypass this check. Disabling protection still requires fresh first-factor confirmation and a current authenticator/recovery code. Password accounts still confirm their password. No second Google sign-in popup is needed for recent-session setup.

The QR is generated in the app. Same-phone setup supports a private copyable manual key. Protection stays OFF until the backend verifies the code and commits both policies. Keep the eight one-use recovery codes somewhere secure outside the app; never send keys, QR codes or recovery codes in screenshots.

Cloud Storage remains unprovisioned. Publish only RTDB and Firestore through `firebase.authenticator-release.json`. Any future Storage activation needs its own guarded-rules review and permissions/billing approval. Database quotas still apply; this is not a promise of unlimited free hosting.

This APK retains the existing development signing certificate for test-update compatibility, not production release signing. Install over the existing test app. Do not uninstall or clear app data to work around an installation error. A physical-device smoke test remains required before wider patient rollout.
