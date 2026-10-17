# Alphastar 1.0.50 — build 51 (testing)

Purpose: test the optional patient authenticator interface against the existing hosted backend. This is not a patient-wide production release.

## Included

- Security Settings → Authenticator app (Recommended).
- QR/manual setup, authenticator verification, recovery-code acknowledgement and protected ON/OFF changes.
- Password/Google first factor → authenticator verification → existing app PIN.
- PIN recovery preserves an existing authenticator-approved session; email verification does not bypass the authenticator.
- Native Clipboard support for the explicit Copy action.

Pending SMPE, queue, unrelated PIN-layout and Firebase rules changes are excluded. The APK must be built from the same staged source snapshot as the GitHub commit, not the mixed working tree. Preserve the previous APK and use the existing certificate so this testing update can be installed over its compatible predecessor without uninstalling.

## Restrictions

The existing Android project uses a development signing certificate. Keep this build for testing. Do not replace the certificate or uninstall an existing app merely to work around an update error; investigate the installed version and signer first.

The mobile tooling still has the two unpatched upstream findings documented in [the security review](../backend/docs/dependency-security-review.md). This build does not resolve or hide those findings. Do not expose Metro publicly or use the affected certificate-verification tooling as approval for a production signing/OTA workflow.

Publishing source or an APK does not deploy Firebase rules, set the authenticator key, change enrollment flags, or update an app already installed on a phone. No such server changes are part of this APK task. Before attempting enrollment, confirm the complete backend/rules/permissions/key setup using the [authenticator checklist](../backend/docs/patient-authenticator.md).

## Test on a designated account

1. Install the compatible build-51 APK over the existing app (do not uninstall).
2. Open Profile → Security Settings → Authenticator app (Recommended).
3. Confirm the password or the same Google account; scan the QR with another device or copy the manual setup key on the same phone.
4. Enter a current authenticator code, verify, and save the recovery codes outside the app before acknowledging them.
5. Log out and test password/Google → authenticator → app PIN. Test incorrect codes and a single-use recovery code.
6. Test turning protection off using fresh sign-in and the current authenticator/recovery code. Never use a real patient account for rollout checks.

No physical device was connected at the beginning of this build task; device installation, Google account confirmation and QR/manual enrollment need separate device verification.
