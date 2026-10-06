# Separate email/password and Google patient accounts

This rollout does not move, delete, duplicate, or merge any patient records.
Appointments, medical records, caches and device PINs remain owned by the original
Firebase UID. A new Google UID starts a new profile, even with the same Gmail.

## Rollout order

1. Back up Firebase Auth and Realtime Database. Review existing accounts with both
   password and Google providers; the setting below does not split those UIDs.
2. Deploy the new backend with `PATIENT_SEPARATE_AUTH_PROVIDERS=false` (default).
   Install the new APK, which carries the sign-in provider and patient UID through
   PIN recovery. Existing APKs cannot select a Google account for email recovery.
   In separated mode, recovery requests missing the provider or expected UID are
   rejected with an app-update message instead of guessing which account to open.
3. Set `PATIENT_SEPARATE_AUTH_PROVIDERS=true` in Render and redeploy. Google sign-in
   will temporarily return a setup message while Firebase still links accounts.
4. Firebase Console > Authentication > Settings > User account linking:
   choose **Create multiple accounts for each identity provider**, then Save.
5. Using test accounts, check both registration orders, both logins, both PIN
   recoveries, password reset, logout/account switching, and patient-data isolation
   on a real Android device before allowing patients to use the new flow.

The backend reads `projects/{projectId}/config` and requires
`signIn.allowDuplicateEmails=true` before exchanging Google credentials or
creating password accounts. Its service account needs permission to read that
configuration; a failed/denied read fails closed. It never changes this setting.

Provider-scoped hashed email registry entries are claimed transactionally. Legacy
email-only entries are left untouched and are used only for the appropriate
legacy owner. Google email is read from Firebase's Google provider identity, as
multiple-account mode may omit the primary Auth/token email.
If Firebase omits provider profile fields too, the email is obtained from
Firebase's verified OAuth response, bound to Google's provider subject, and
retained in a server-written `patientProviderIdentities/{uid}` mapping. No Google
credential or PIN is stored there; client writes are denied by default rules.

## Already-linked accounts

No automatic migration is performed. Email/password can still open its original
UID. Google sign-in refuses an already-linked/password-owned UID with
`PATIENT_LINKED_ACCOUNT_REQUIRES_MIGRATION`; the clinic must first review ownership,
back up the account, and arrange a controlled provider unlink/migration. Do not
delete a patient or move medical records just to resolve this message.
Google-only accounts created before the setting change may still have a primary
Auth email; if Firebase refuses a new password account for that email, clinic
review is required rather than attaching a password to the Google UID.

## Recovery and PIN limitations

Password reset is for the password provider only; it must not add a password to a
Google-only UID. Google and password PIN-recovery challenges have separate purposes
and are bound to a provider and UID. A recovery response for the wrong UID is also
rejected by the APK. Contact email is not used as account ownership proof.

Provider separation isolates PINs by account UID. The account-linked PIN
rollout is described in `account-linked-pins.md`; enable that backend before
distributing the new APK. Existing device-only PINs must be migrated once.

Do not roll back to an email-only backend or simply disable the feature after
separate same-email UIDs exist. That would reintroduce ambiguous account lookup.

References:
- https://support.google.com/firebase/answer/9134820
- https://cloud.google.com/identity-platform/docs/reference/rest/v2/projects/getConfig
- https://cloud.google.com/identity-platform/docs/reference/rest/v2/Config
