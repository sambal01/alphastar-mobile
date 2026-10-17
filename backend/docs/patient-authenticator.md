# Patient authenticator (custom backend)

Status: implementation verified locally. The initial backend rollout keeps patient enrollment OFF; Firebase rules and a compatible APK still need their own release before activation. No Identity Platform upgrade is required. This is a custom TOTP service, not Firebase native MFA.

## Contract and access model

The existing email/password or Google sign-in is the first factor. An enabled account receives an opaque, five-minute challenge instead of a usable app session. A correct six-digit authenticator code (or an unused recovery code) completes that challenge. The existing app PIN remains a separate lock after login.

Secrets and temporary Firebase token pairs are AES-256-GCM encrypted with a dedicated, stable `PATIENT_AUTHENTICATOR_KEY` (64 hex characters, server only). TOTP uses SHA-1, six digits, 30 seconds and at most one adjacent interval. Accepted counters are atomically recorded to reject replay. Recovery codes are random, hashed, single-use and shown only on generation. Neither codes nor setup URIs may appear in logs, analytics, form drafts or persistent mobile storage.

Canonical state is backend-only RTDB `patientAuthenticator/{uid}`. UID and original provider are taken from verified Firebase credentials, never from a client-selected patient ID. Backend transactions bound attempts, serialize enrollment changes and consume challenges. Enrollment and disable require a fresh first-factor sign-in; disable also requires the existing second factor. A client toggle is not authority.

RTDB rules consult the canonical account policy. Firestore and Storage rules consult the backend-only Firestore `patientSecurity/{uid}` policy mirror. Enabled accounts require a server-issued **custom-token** session with the matching `alphastarMfaRevision` and `alphastarMfaProvider` claims. Raw Firebase password/Google tokens cannot access enabled patients' protected data. Never put those proof claims in permanent user custom claims: doing so would grant them to first-factor-only logins.

Policy changes block access during cross-database updates. A failed update remains blocked rather than allowing a first-factor fallback. Retrying the same operation can finish it. A fresh first-factor login or authenticated status check can resume only an already factor-approved persisted intent; it cannot create an unapproved intent. Firestore policy generations cannot move backwards or re-block a completed generation. Existing disabled accounts retain their current login. Email-only password/PIN recovery never mints an MFA-approved session or turns MFA off. An already MFA-approved session may authorize PIN recovery after the normal email OTP.

All endpoints return JSON and `Cache-Control: no-store`. Failures have `{ok:false,code,error}` and never include secrets. No endpoint sends an email or modifies another UID based on its body.

| Method / path | Input | Result |
| --- | --- | --- |
| POST `/api/patient-auth/authenticator/status` | Bearer session, original provider | `{available,enabled,recoveryCodesRemaining}` |
| POST `/api/patient-auth/authenticator/setup` | Bearer session, current password or fresh Google credential | `{setupToken,secret,uri,expiresIn}`; still OFF |
| POST `/api/patient-auth/authenticator/enable` | Bearer session, `setupToken`, six-digit `code` | replacement session and recovery codes, ON only after verified commit |
| POST `/api/patient-auth/authenticator/disable` | Bearer session, fresh first-factor credential, current `code` | replacement first-factor session, OFF after verified commit |
| POST `/api/patient-auth/authenticator/verify` | opaque `challengeToken`, `code` | replacement MFA-approved session |
| Existing patient password/Google login | existing credentials | existing response when OFF; `{mfaRequired:true,challengeToken,expiresIn}` when ON |

## Activation prerequisites

Do not enable enrollment until the backend, all three rules files, and compatible APK are deployed together. Storage's Firestore policy lookup needs its documented cross-product permissions. All servers that issue patient custom tokens or use Admin access must enforce this policy; deploying only the mobile UI is not sufficient. Preserve separate Google/password identities and staff permissions.

Required server settings: `PATIENT_AUTHENTICATOR_ENABLED=true`, stable `PATIENT_AUTHENTICATOR_KEY`, Firebase Admin access to the existing RTDB and default Firestore database. No real keys belong in source control or chat. Leaving the enrollment flag off must not disable enforcement for already-enrolled accounts.

### Deployment order (requires explicit approval)

1. Review the custom authentication design and existing dependency security advisories before production activation. Keep enrollment OFF while preparing the release.
2. Deploy the mobile backend and the desktop backend's `patient-authenticator-access.js`, `server.js` and `sync-routes.js` changes. The desktop does not need the OTP library or secret key; it only enforces the shared policy. Any other Admin-SDK API hosts must implement the same check.
3. Deploy this mobile repository's RTDB, Firestore and Storage rules together. Confirm the existing default Firestore database is available and approve only the documented Storage-to-Firestore rule-lookup permissions. Do not later overwrite these policies with an older rules file from another checkout. Rule lookups consume the applicable Firebase quotas; this is not a promise of zero hosting/database costs.
4. Add a dedicated random 32-byte hex `PATIENT_AUTHENTICATOR_KEY` to the mobile backend's secret settings. Back it up securely, separately from database backups; never reuse the account-PIN pepper or expose it through an `EXPO_PUBLIC_` variable. Do not replace it on each restart.
5. Build and distribute a compatible APK, then enable enrollment with `PATIENT_AUTHENTICATOR_ENABLED=true` and test using an explicitly designated test account. An enrolled patient needs the compatible app; older APKs cannot complete the new challenge. Installing code alone does not enable any patient's authenticator.
6. Verify email/password and Google sign-in, QR and same-phone manual setup, cancellation, the existing PIN lock, logout/reopen, code rejection, recovery-code login, disabling and email/PIN recovery. Only then make the optional switch generally available.

If a policy update is interrupted, restore the backend's connectivity/permissions and retry the same operation, refresh authenticated security status, or sign in again to resume its already-approved intent. Never clear an enabled policy, change patient UID, mint proof manually, or disable MFA to hide an outage. Backups/restores must preserve both the RTDB state and Firestore mirror. Never delete a policy mirror for an enrolled account.

Recovery codes are shown during successful setup and acknowledgement is required before dismissing that screen. Keep them outside the app. If the authenticator is still available but the saved codes are lost, the patient may turn protection off using fresh sign-in plus a current code and set it up again to generate a new set. Losing both the authenticator and recovery codes requires an identity-checked clinic recovery process; no email-only bypass has been added.

## Verification

Use synthetic users and clocks only. Test RFC TOTP vectors; wrong, expired and replayed codes; recovery-code single use; concurrent requests; UID/provider mismatch; first-factor bypass through RTDB, Firestore, Storage, backend and email recovery; disabled accounts; encrypted storage; policy-write failures; logout/cancel/late responses; narrow screens; same-phone QR/manual/copy flow; and password/Google account separation. Run existing PIN, recovery, security-settings and sync tests plus typechecks. Live enrollment, real emails, pushes, deployments and APK publication need a separate user request.

Local commands:

```text
npm run verify
node --test test/*.test.cjs
npm --prefix backend test
firebase emulators:exec --project demo-alphastar-authenticator --config firebase.authenticator-test.json --only database,firestore,storage "node test/authenticator-rules.emulator.cjs"
```

The isolated emulator script validates all three real rules files and actual Admin SDK enrollment, policy transactions, concurrent proof consumption and secret deletion. It checks its local emulator hosts and uses only the fixed `demo-` project and fictional records. A real APK/device QR scan and production rollout remain separate checks.

Dependency review on 2026-10-17: available fixes have been applied, including the critical shell-quote and proxy-addr fixes. The mobile backend audit now reports zero known vulnerabilities. The mobile build-tool tree still reports 44 inherited high-severity findings from two underlying advisories (braces and node-forge) without upstream fixes. See [the dependency security review](dependency-security-review.md) for scope, remaining risks and rollout restrictions. Enrollment remains OFF; this backend release does not publish the mobile UI, Firebase rules or a new APK.
