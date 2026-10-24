# Patient authenticator (custom backend)

Status: the authenticator-only backend and active-database rules are published, and local testing APK 1.0.52/build 53 is built and verified. The owner approved using the existing Realtime Database and default Firestore database, leaving Cloud Storage unprovisioned and billing unchanged. Real-device setup/login/recovery/disable still need a designated test account before wider enrollment. No Identity Platform upgrade is required. This is a custom TOTP service, not Firebase native MFA.

The popup-free Google turn-off flow documented below is a newer local source update, not part of that published APK/backend release yet.

## Contract and access model

The existing email/password or Google sign-in is the first factor. An enabled account receives an opaque, five-minute challenge instead of a usable app session. A correct six-digit authenticator code (or an unused recovery code) completes that challenge. The existing app PIN remains a separate lock after login.

Secrets and temporary Firebase token pairs are AES-256-GCM encrypted with a dedicated, stable `PATIENT_AUTHENTICATOR_KEY` (64 hex characters, server only). TOTP uses SHA-1, six digits, 30 seconds and at most one adjacent interval. Accepted counters are atomically recorded to reject replay. Recovery codes are random, hashed, single-use and shown only on generation. Neither codes nor setup URIs may appear in logs, analytics, form drafts or persistent mobile storage.

Canonical state is backend-only RTDB `patientAuthenticator/{uid}`. UID and original provider are taken from verified Firebase credentials, never from a client-selected patient ID. Backend transactions bound attempts, serialize enrollment changes and consume challenges. Enrollment requires a fresh first-factor credential or the recent Google sign-in described below. Password-account disable requires a fresh password and the existing second factor. Google-account disable can instead use an existing MFA-approved signed-in session and a freshly verified enrolled factor as described below. A client toggle is not authority.

RTDB rules consult the canonical account policy. Firestore and Storage rules consult the backend-only Firestore `patientSecurity/{uid}` policy mirror. Enabled accounts require a server-issued **custom-token** session with the matching `alphastarMfaRevision` and `alphastarMfaProvider` claims. Raw Firebase password/Google tokens cannot access enabled patients' protected data. Never put those proof claims in permanent user custom claims: doing so would grant them to first-factor-only logins.

Policy changes block access during cross-database updates. A failed update remains blocked rather than allowing a first-factor fallback. Retrying the same operation can finish it. A fresh first-factor login or authenticated status check can resume only an already factor-approved persisted intent; it cannot create an unapproved intent. Firestore policy generations cannot move backwards or re-block a completed generation. Existing disabled accounts retain their current login. Email-only password/PIN recovery never mints an MFA-approved session or turns MFA off. An already MFA-approved session may authorize PIN recovery after the normal email OTP.

All endpoints return JSON and `Cache-Control: no-store`. Failures have `{ok:false,code,error}` and never include secrets. No endpoint sends an email or modifies another UID based on its body.

| Method / path | Input | Result |
| --- | --- | --- |
| POST `/api/patient-auth/authenticator/status` | Bearer session, original provider | `{available,enabled,recoveryCodesRemaining}` |
| POST `/api/patient-auth/authenticator/setup` | Bearer session, current password/fresh Google credential, or `useRecentSignIn:true` for a recent verified Google session | `{setupToken,secret,uri,expiresIn}`; still OFF |
| POST `/api/patient-auth/authenticator/enable` | Bearer session, `setupToken`, six-digit `code` | replacement session and recovery codes, ON only after verified commit |
| POST `/api/patient-auth/authenticator/disable` | Bearer session, `operationToken`, current `code`; fresh first-factor credential for legacy/password clients, or `useCurrentSession:true` for a Google MFA-approved session | OFF only after verified commit; legacy clients receive a replacement session; the Google session flow returns `reuseSession:true` |
| POST `/api/patient-auth/authenticator/verify` | opaque `challengeToken`, `code` | replacement MFA-approved session |
| Existing patient password/Google login | existing credentials | existing response when OFF; `{mfaRequired:true,challengeToken,expiresIn}` when ON |

### Direct Google-account QR setup

When a Google-linked patient turns setup ON, the app requests the QR automatically using its current bearer session; it does not sign out of Google or open the Google account chooser. The backend first performs its existing revocation, UID, provider, patient-role and account-status checks. It accepts `useRecentSignIn:true` only when the verified Firebase token's original provider is `google.com` and its signed `auth_time` is at most five minutes old and not in the future. A refreshed token's `iat`, a client timestamp, a custom-token session, or a password session cannot satisfy this check. Stale/missing authentication returns HTTP 428 / `PATIENT_AUTHENTICATOR_RECENT_LOGIN_REQUIRED`; the user must sign in to Alphastar again. No silent fallback weakens this check. The flag is not accepted as authorization to disable an existing authenticator.

Unexpected failures return a safe action/stage-specific message and a bounded error code. Server diagnostics include only the action, stage, error class and allowlisted upstream reason; never account identifiers, email, credentials, tokens, QR URIs, setup keys or recovery codes. An interrupted policy write stays blocked and retains its approved operation for retry; errors must not clear policies or report that protection is ON/OFF without confirmation.

### Google-account turn-off without a Google popup

The patient explicitly opens Turn off, then enters a fresh six-digit authenticator code. Completing the six digits submits that operation once automatically; an unused recovery code is a separate, manually submitted fallback. The app does not open Google sign-in, request Google permission, or send a Google ID token in this flow. It sends `useCurrentSession:true`, the existing bearer session, a stable random `operationToken`, the original provider and the entered code. Password-account confirmation is unchanged.

The backend still validates bearer signature/revocation, UID, original provider, patient role and account status. The new Google-only path additionally requires a custom session with the correct signed MFA provider and policy revision; the atomic disable transaction verifies that proof against the current policy before accepting a new operation, then verifies and consumes the current TOTP or unused recovery code. Raw first-factor tokens, missing/wrong-provider/stale proofs, wrong/replayed codes and an active session alone cannot turn protection off. Retries may finish only the same already-approved operation, preserving existing fail-closed policy transitions and rate limits.

After both policy stores confirm OFF, the response contains `reuseSession:true` instead of issuing another primary sign-in. The app retains the same UID, provider and existing token pair; no credentials are sent back to the server for this purpose, and no MFA proof is minted. The old proof cannot authorize access after a later enrollment changes its revision. Starting a new Google setup still requires the separately documented recent original Google sign-in.

The user-approved backend-only turn-off fix was published on 18 October 2026 in commit `006b694142842ffb5b5d8ec5d4bd759b1381def2`. Render deploy `dep-dbac3ke7bikc73efmdog` reached `live` at 20:56 Manila time; readiness and unsigned-request rejection checks passed. No real patient authenticator was disabled by the release checks. Compatible current-session turn-off clients are included in the testing APKs from build 54 onward; the shorter dialog and legacy-error explanation are included in the verified local 1.0.55/build 56 testing APK. This deployment does not change new-setup freshness requirements, Firebase rules, secrets or patient-wide rollout approval.

## Activation prerequisites

Do not enable enrollment until the backend, rules for every active data service, and compatible APK are deployed together. For the owner-approved October 18 rollout, Cloud Storage is not provisioned and must remain unavailable: do not create a bucket, enable billing or grant Storage permissions as part of this release. The QR is rendered locally, not uploaded. Use `firebase.authenticator-release.json` for only RTDB and Firestore; its RTDB rules preserve the live access rules and add the authenticator guard without pending SMPE/queue changes. Before introducing Storage later, deploy and test its MFA-aware rules and approve its documented Firestore lookup permissions; never introduce an unguarded bucket. All servers that issue patient custom tokens or use Admin access must enforce this policy; deploying only the mobile UI is not sufficient. Preserve separate Google/password identities and staff permissions.

Required server settings: `PATIENT_AUTHENTICATOR_ENABLED=true`, stable `PATIENT_AUTHENTICATOR_KEY`, Firebase Admin access to the existing RTDB and default Firestore database. No real keys belong in source control or chat. Leaving the enrollment flag off must not disable enforcement for already-enrolled accounts.

### Observed hosted blocker — 17 October 2026

A read-only Firebase CLI database-metadata check for `alpha-star-clinic-mobile` returned HTTP 403: Cloud Firestore API has not been used in the project before or is disabled. This is a confirmed blocker to completing the authenticator's Firestore policy update, not proof that a patient's code is incorrect. No patient records were read and no API, database, IAM or billing configuration was changed by that check. Enable the API with the project owner's approval, then re-check whether `(default)` exists before deciding whether database creation is needed. Do not create a database, select its permanent region, weaken rules, rotate keys or clear an interrupted policy to hide this failure. The direct-QR and safe-error source changes remain local until separately released to the backend and a new APK.

### Follow-up — 18 October 2026: API enabled, database still absent

The owner explicitly approved enabling the Firestore API only. Verified the target project, observed `firestore.googleapis.com` as `DISABLED`, enabled only that service through Google Service Usage, waited for the operation to complete, and re-read its live state as `ENABLED`. A subsequent metadata-only Firestore database listing succeeded and returned zero databases with no unreachable locations; `(default)` does not exist yet. No database, IAM grant, security rule, billing configuration, encryption key, patient record, GitHub release, backend deployment or APK was created or changed by this API activation. Authenticator activation still requires the default database and appropriate permissions/rules. Database creation needs separate approval and a location decision; do not treat API enablement as a complete authenticator rollout.

### Deployment order (requires explicit approval)

Completion recorded on 18 October 2026: `(default)` now exists in `us-west1`, Standard/Firestore Native. GitHub commit `9504ad1ae3e77570f1bd3de53a72d76b4f4b48ab` is live on Render deploy `dep-db9qm2m1egvs73d2eb4g`. The exact isolated RTDB and default Firestore rules were published and re-read successfully. Cloud Storage, billing, IAM, keys and environment settings were not changed. Full mobile/backend tests, typecheck and the two-store emulator security tests passed. The signed testing APK is 1.0.52/build 53 and retains the existing build-52 SMPE viewer fixes. No real patient was enrolled and no phone was available; actual hosted setup/enable/login and backend service-account write access remain device-test checks, not claims proved by health or owner-credential rule deployment. See `docs/APK_1.0.52_BUILD_RESULT.md` and `docs/APK_1.0.52_TESTING.md` from the repository root.

1. Review the custom authentication design and existing dependency security advisories before production activation. Keep enrollment OFF while preparing the release.
2. Deploy the mobile backend and the desktop backend's `patient-authenticator-access.js`, `server.js` and `sync-routes.js` changes. The desktop does not need the OTP library or secret key; it only enforces the shared policy. Any other Admin-SDK API hosts must implement the same check.
3. Deploy the rules for active services together. The approved no-Storage rollout uses `firebase deploy --config firebase.authenticator-release.json --only database,firestore:rules --project alpha-star-clinic-mobile`. Its isolated RTDB source preserves live permissions and excludes pending SMPE/queue rule edits. Confirm the existing default Firestore database is available. Cloud Storage stays unprovisioned: no bucket, billing upgrade or IAM grant is part of this release. If Storage is added later, first deploy its MFA-aware rules and approve the documented Firestore lookup permissions. Do not overwrite active policies with an older or unrelated checkout. Rule lookups consume applicable Firebase quotas; this is not a promise of zero hosting/database costs.
4. Add a dedicated random 32-byte hex `PATIENT_AUTHENTICATOR_KEY` to the mobile backend's secret settings. Back it up securely, separately from database backups; never reuse the account-PIN pepper or expose it through an `EXPO_PUBLIC_` variable. Do not replace it on each restart.
5. Build and distribute a compatible APK, then enable enrollment with `PATIENT_AUTHENTICATOR_ENABLED=true` and test using an explicitly designated test account. An enrolled patient needs the compatible app; older APKs cannot complete the new challenge. Installing code alone does not enable any patient's authenticator.
6. Verify email/password and Google sign-in, QR and same-phone manual setup, cancellation, the existing PIN lock, logout/reopen, code rejection, recovery-code login, disabling and email/PIN recovery. Only then make the optional switch generally available.

If a policy update is interrupted, restore the backend's connectivity/permissions and retry the same operation, refresh authenticated security status, or sign in again to resume its already-approved intent. Never clear an enabled policy, change patient UID, mint proof manually, or disable MFA to hide an outage. Backups/restores must preserve both the RTDB state and Firestore mirror. Never delete a policy mirror for an enrolled account.

Recovery codes are shown during successful setup and acknowledgement is required before dismissing that screen. Keep them outside the app. If the authenticator is still available but the saved codes are lost, the patient may turn protection off using the appropriate verified-session/primary-credential flow plus a current code and set it up again to generate a new set. Losing both the authenticator and recovery codes requires an identity-checked clinic recovery process; no email-only bypass has been added.

## Verification

Use synthetic users and clocks only. Test RFC TOTP vectors; wrong, expired and replayed codes; recovery-code single use; concurrent requests; UID/provider mismatch; first-factor bypass through RTDB, Firestore, Storage, backend and email recovery; disabled accounts; encrypted storage; policy-write failures; logout/cancel/late responses; narrow screens; same-phone QR/manual/copy flow; and password/Google account separation. Run existing PIN, recovery, security-settings and sync tests plus typechecks. Live enrollment, real emails, pushes, deployments and APK publication need a separate user request.

Local commands:

```text
npm run verify
node --test test/*.test.cjs
npm --prefix backend test
firebase emulators:exec --project demo-alphastar-authenticator --config firebase.authenticator-release-test.json --only database,firestore "node test/authenticator-release-rules.emulator.cjs"
firebase emulators:exec --project demo-alphastar-authenticator --config firebase.authenticator-test.json --only database,firestore,storage "node test/authenticator-rules.emulator.cjs"
```

The isolated emulator script validates all three real rules files and actual Admin SDK enrollment, policy transactions, concurrent proof consumption and secret deletion. It checks its local emulator hosts and uses only the fixed `demo-` project and fictional records. A real APK/device QR scan and production rollout remain separate checks.

Dependency review on 2026-10-17: available fixes were applied, including the critical shell-quote and proxy-addr fixes. The mobile backend audit reported zero known vulnerabilities (also rechecked for the October 18 release). The mobile build-tool review recorded 44 inherited high-severity findings from two underlying advisories (braces and node-forge) without upstream fixes at that review. See [the dependency security review](dependency-security-review.md) for scope, remaining risks and rollout restrictions. The initial October 17 backend-only release kept enrollment OFF and excluded mobile UI, rules and APK publication. The October 18 testing release status above supersedes those initial publication notes; it does not approve patient-wide production activation.
