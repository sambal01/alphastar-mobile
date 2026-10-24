# Authenticator turn-off compatibility fix — 18 October 2026

## Observed cause and contract

The installed APK sends `useCurrentSession:true` for a Google-linked patient's turn-off request. During the investigation, Render was running commit `54c6f84b20f44c9237def99102a07d0787b9c4b0`, whose disable route always called primary-account reconfirmation and did not understand that flag. Its missing-Google-credential error was deliberately sanitized to HTTP 400, `PATIENT_AUTHENTICATOR_UNAVAILABLE`, "Confirm your current account details and try again." The mobile compatibility handler previously recognized only the unsanitized message, leaving this generic rejection on screen. The approved backend release below resolves that version mismatch.

- Keep the existing Google-only current-session contract in `backend/docs/patient-authenticator.md`: verified, non-revoked MFA-approved bearer session plus a fresh enrolled authenticator or unused recovery code, bound atomically to the same UID, provider, policy revision and operation. Session alone is insufficient.
- Publish only the matching authenticator service/routes/tests when approved. Do not publish pending queue/SMPE changes, alter server secrets, or change Firebase rules, IAM or billing.
- Mobile recognizes only the known legacy HTTP-400 confirmation response as a backend compatibility problem. Wrong codes, expired sessions, throttling and storage failures keep their distinct handling. Do not retry with weaker credentials or mark OFF without a server-confirmed result.
- Remove the two requested explanatory sentences from the turn-off dialog. Retain automatic six-digit submission, explicit recovery-code submission, centered input, duplicate prevention and cancellation/error behavior.

## Verification required

Run mobile API/UI tests and typechecking; backend authenticator route/service tests, including wrong/replayed codes, stale/raw session rejection and approved-operation retries. A deployment requires separate approval, exact-source isolation and live-state checks. Real-account turn-off must be performed by the patient, not by testing with a code from a screenshot.

## Local results and release status

- Mobile API and authenticator UI: 37 tests passed, including the exact sanitized legacy confirmation error, no fallback/retry, confirmed OFF, failed-code ON state and the removed sentences.
- Backend authenticator routes/service: 28 tests passed, including both proof requirements, wrong/stale/raw session rejection, concurrency, single-use factors and interrupted-operation retry.
- Mobile TypeScript typecheck passed. The code-verification and confirmed-server-result requirements remain unchanged.
- Hosted service identity and live commit were verified read-only. No live patient request was attempted and no code from the screenshot was used.
- The user approved the authenticator-only release. GitHub commit `006b694142842ffb5b5d8ec5d4bd759b1381def2` contains exactly the two authenticator source files and their two tests; unrelated working changes remain untouched.
- Render deploy `dep-dbac3ke7bikc73efmdog` automatically deployed that commit and reached `live` on 18 October 2026 at 20:56 Manila time. The public readiness endpoint returned 200; an unsigned disable request returned 401 with `Cache-Control: no-store`. The post-release authenticator error-log query was empty. No real patient account was used to disable protection.
- The exact backend release snapshot passed all 224 tests and syntax checks. Firebase rules, environment settings, keys, IAM and billing were not changed.
- [APK 1.0.55 / build 56](APK_1.0.55_BUILD_RESULT.md) was built and verified from the prior tested build plus only the mobile authenticator text/compatibility changes. Its source passed 618 mobile tests, with one native-project-only check skipped in the isolated snapshot; TypeScript and both root version checks passed. The signed APK's source, signature, version and absence of the removed text were verified. APK 1.0.54 / build 55 still contains the earlier text. No phone was connected for a real account test.
