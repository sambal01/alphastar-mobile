# Alphastar 1.0.51 / build 52 — SMPE viewer testing update

This local testing APK is based on the existing build-51 source commit
`90c361f5ac9e654273f352ca5d747420692533d9`, plus the pending SMPE viewer and
navigation fixes in `src/App.tsx` and their two test files. The version is
1.0.51 / Android version code 52. It is not a patient-wide production release.

## Included

- Profile → Medical History → View SMPE Record opens the selected saved record.
- The detail heading says **Your SMPE Record**. The top arrow and Android Back
  return to Medical History first, retaining the original Profile/Notifications
  return destination.
- No broken form-picture preview, transparent Alphastar logo, search field,
  “Submitted SMPE information” heading, or extra in-page Back button in details.
- Saved answers use wrapping, left-aligned labels and values. Viewing does not
  alter the record or unfinished form drafts.
- Printing remains a separate, explicit action. Viewing never launches printing.
- A missing selected record shows an unavailable state rather than a different
  submission.

## Deliberately excluded

Unpublished backend SMPE/queue changes, Firebase rules, unrelated PIN layouts,
and the newer automatic-authenticator-QR/backend diagnostics changes are not
part of this APK. It preserves build 51's existing authenticator behavior;
it does not make the unfinished authenticator rollout ready.

No GitHub upload, Render deploy, database creation, billing change or patient
record mutation is part of this local build. The source snapshot contains no
private .env or server credentials. Existing public client configuration and
the hosted API URL are used without printing credentials.

## Installation and checks

Install the new APK over the compatible existing test app. Keep its existing
signing certificate; do not uninstall, clear app storage, or remove real
patient data to work around an installation error. This build retains the
development certificate and the build-tool limitations documented in the
[dependency security review](../backend/docs/dependency-security-review.md).

Use a designated test account to open both older and newer SMPE submissions,
check the new heading and wrapping answers, use the arrow/Android Back, and
verify that optional print/PDF still opens only when requested. Confirm the
installed version in Android App info is 1.0.51 (version code 52). Local automated checks do not
replace these real-device checks.
