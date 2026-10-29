# Mobile dialogs and staff cancellation

Version 1.0.60 / Android build 61 uses the logout popup's mint surface, dark green copy, outlined secondary and teal primary actions for app-owned alerts, confirmations, cancellation, rescheduling, PIN/success messages and choice/location dialogs. Labels retain their actual meaning; Android permission/account-picker windows and full-screen editors/chat remain functional surfaces, not Yes/No confirmations.

`src/theme/popup.ts` owns the shared theme. App alerts use `PatientAlertHost` inside the active account's privacy boundary instead of a native Alert window. Account/auth host changes discard old prompts. Android Back dismisses an alert or chooses its cancel action; it never confirms a destructive action. Reschedule dialogs now also use the privacy-covered modal wrapper. Busy cancellation/rescheduling still prevent duplicate submission and premature dismissal.

Staff home-service cancellation atomically stores the cancelled status, cancellation timestamp/reason and one private unread notification linked to the canonical appointment record key. Repeating an already-cancelled decision does not reset the notice's read state or generate another notification. Existing records are not backfilled or rewritten by this release; no push-notification permission or delivery guarantee is introduced.

Opening an appointment notification selects History for a terminal current record, otherwise the active schedule. Current owned records take priority over an older notice's wording. History opened from Notifications returns directly to Notifications with one Back; its own Back returns to the original page without loops. Direct Profile → Schedule → History navigation keeps the normal history-to-schedule Back step. Other patients' notifications cannot be opened or marked read.

## Staff appointment comments

The current mobile source treats `home_update_*` notices (or the existing `Home-service appointment update` title) as saved staff comments. Tapping one marks only that patient's notice read and opens its own message in the shared simple popup. Close or Android Back dismisses the popup without leaving Notifications. An older comment retains its own text even if a newer update exists or the appointment has since ended. Approval, cancellation and other appointment notices retain the schedule/history flow above.

Appointment Schedule and History no longer repeat `staffUpdate` as an inline paragraph. The saved appointment field and notification records are preserved, and current status/On the Way indicators remain visible. This client-only change needs a newly built APK before it appears in installed apps; it does not modify or backfill server records.

Tests use synthetic data and isolated local HTTP/database fixtures. No live appointment is cancelled to verify the release. Publication requires a new signed APK and a separately verified website update; existing installed apps are not remotely replaced.
