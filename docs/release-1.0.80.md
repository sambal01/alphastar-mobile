# Android 1.0.80 / build 81

Prepared November 12, 2026 (Asia/Manila). Publication and live checks are recorded separately below; this note alone does not establish a live release.

- SMAPE/MAPE submissions show Pending until reviewed by staff/admin. The patient intake flow no longer asks for vital signs; old draft measurements are not submitted, and clinic-entered values are preserved.
- Profile separates Medical Forms History from Medical Records History. Patients can read only their own released clinical results, grouped by visit month, and can open that history from a release notification.
- The matching backend stores private clinical drafts separately, checks clinical release authority, preserves first approval dates and uses revision checks. It must be deployed before advertising the new history screen as available.
- This APK also includes the current Form tab label and staff-chat system-notice wording without the time-zone caption. Saved conversations and the daily 7:00 AM–5:00 PM support window are preserved.
- The existing development/test signing certificate is retained. This is not Play Store or production-signing approval. Install over a compatible existing app without uninstalling or clearing app data.
- No real patient data, chart contents, staff replies or reviewer permissions are created or changed for verification. Physical-phone installation and push delivery are not claimed.

See [the workflow](clinical-records-workflow.md) for desktop service selection, monthly registration archives and the required clinical review/release process. A website APK update does not by itself install an updated Desktop application.
