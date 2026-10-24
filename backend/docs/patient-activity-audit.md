# Patient activity in Admin System Logs

This is a local source change. Deploy the updated **mobile patient backend**,
release the updated app, and apply the reviewed Firebase rules before expecting
these new events in the live Desktop System Logs. No production deployment,
live account registration, real email delivery or patient-data access was
performed for this change. The older desktop backend is not the patient
Google/authenticator backend; do not copy its whole server over the mobile one.

## Recorded actions

| Group | Completed actions |
| --- | --- |
| Patient Registration | Email/password signup after email verification; Google profile/account completion. Method is explicitly identified. |
| Authentication / PIN Checks | Verified primary sign-in, or completed two-factor sign-in; successful account PIN checks; known incorrect/locked PIN checks; authenticated device sign-out requests. |
| Security Changes | Account PIN creation/change/email-verified reset; confirmed password change/reset; authenticator enabled/disabled. |
| SMPE / Medical Records | Patient SMPE submission and resubmission, record number, and revision. Existing clinic review/correction events remain supported. |

“Patient Sign-in Verified” means the server verified authentication, not that
the patient has passed the separate app PIN gate or reached the dashboard.
PIN checks are separate events, including unlocks after an idle lock. Repeated
status reads, unconfirmed enrollment setup, OTP drafts, screen navigation,
chat messages and keystrokes are not audit events. Failed unauthenticated
password/Google/MFA attempts are not attributed to a patient from an unverified
email/UID. Existing rate limits still apply.

## Accuracy, privacy and storage

- Backend routes derive actor UID/provider from verified credentials and saved
  account data, not client-supplied actor fields. Successful mutations are
  logged only after committing. An MFA policy change is still logged if the
  subsequent session issuance fails; an unfinished MFA login is not successful.
- SMPE record, notices and its audit row commit atomically in the same Firebase
  transaction. Audits contain no form sections, answers, vital signs or remarks.
- Registration IDs are stable per UID/provider. SMPE revisions and authenticator
  policy operations also have stable event IDs. Existing random-ID historical
  duplicates are not deleted or guessed away.
- Canonical new events use shared Realtime Database auditLogs, not a second
  independent patient Firestore audit. Client-side duplicate writes are removed.
- Whitelisted metadata only: method, verification type, SMPE record number and
  revision, or a fixed PIN-failure reason. Never store passwords, PIN values,
  OTPs, recovery codes, secrets, tokens, QR URIs or raw request bodies.
- Audit acknowledgements are bounded to 2.5 seconds. Storage errors preserve the already completed account/security action
  result, keep a local backend audit fallback and emit sanitized diagnostics.
  This fallback is not a durable delivery queue: investigate storage warnings;
  a restart/ephemeral disk loss can lose an unsynchronized event. Offline or
  expired-session sign-out cannot guarantee an audit, but still clears the app.
- System Logs, details and exports remain Admin-only. New category filters also
  apply to Excel/PDF exports; exported rows exclude raw detail objects. Date
  filtering uses Philippine time. Existing logs remain readable.

## Rollout and verification

1. Run the backend/mobile tests and type check, then Desktop tests/UI checks.
2. Deploy the mobile backend with its new patient-audit.js dependency. Keep
   current Firebase project, credentials, provider separation and MFA settings.
3. Review/apply the mobile Firebase rules, including the isolated authenticator
   release rules in security/authenticator/database.rules.json: patients cannot forge audit entries;
   clinic-client audit creation remains supported and log reads are Admin-only.
   The desktop Firestore audit-create rule is aligned, but its older complete
   ruleset must not overwrite the active mobile MFA rules.
4. Release the app with client audit duplicates removed and the new best-effort
   authenticated sign-out request. Restart the Desktop app to load the filters.
5. With a designated test account, check email and Google registration, normal
   and MFA login, PIN unlock/failure/change/reset, authenticator enable/disable,
   password change/reset, and SMPE submission/resubmission. Confirm the actor,
   method, result, timestamp, target and revision. Confirm Staff cannot open logs.

Local unit/route tests isolate Firebase and email; they do not establish real
Google sign-in, SMTP delivery, deployed rules or production connectivity.
