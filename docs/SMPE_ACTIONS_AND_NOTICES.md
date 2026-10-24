# Mobile SMPE actions and completed notices

## Contract

- An approved patient-submitted SMPE shows **Print your SMPE record** on its Medical History card. This action opens the existing native print/PDF screen directly, using only that saved record, never the unfinished SMPE draft. Pending, rejected, missing-status and correction-needed records remain view-only. Approval is not a signed medical clearance.
- The separate card overview always opens that record's read-only view. Record details have no internal Print button. Duplicate print taps cannot open multiple previews; a print failure does not block viewing or modify a record. Existing realtime patient-data refresh changes the action when staff approval arrives.
- Profile-completion dots wait until the signed-in patient's saved profile has loaded and been applied. Loading placeholders and another account's profile must not produce a warning. Actually incomplete home-address fields remain flagged.
- Opening Authenticator acknowledges the existing per-patient local notice immediately. Also persist only `authenticatorNoticeSeen: true` using the existing authenticated partial profile PATCH to `patientProfiles/{session.uid}` (and its existing best-effort legacy mirror). No new endpoint or rules changes. Do not send profile fields, secrets or role/security-policy fields with this preference update.
- The optional profile property is a boolean UI preference, never evidence that MFA is enabled or verified. A saved `true` suppresses the notice even after local data has been cleared; missing or malformed values do not. A preference-write failure cannot block Security Settings; the local acknowledgment remains available. Late results from a previous session must not update another account's UI.
- Do not clear these acknowledgments on normal logout, or recreate dots solely because a patient logs in again. The existing local notice key remains compatible with installed versions.

## Verification

Use fictional records and mocked authenticated requests. Cover pending/approved/live status transitions, direct print versus card-view actions, exact record selection, duplicate taps, print failure, absent internal Print buttons, loading/current-account profile checks, local/remote notice restoration, logout/login and account switches, failed preference writes, and unchanged PIN/MFA enforcement. No production writes, cloud deployments or APK build are part of this source change.
