# Patient account data persistence

## Source of truth

Saved information belongs to the verified Firebase Auth UID, not the phone,
email alone, or Render's local JSON file. Do not keep private phone caches after
logout as a substitute for a cloud save.

| Information | Durable location |
| --- | --- |
| Patient identity and clinic-controlled account status | `users/{uid}` |
| Saved name, contact, address, patient number and health profile | `patientProfiles/{uid}` |
| Profile picture | Firebase Storage object with its HTTPS URL/path in the profile |
| Submitted SMPE forms and clinical records | `medicalRecords/{recordId}` with `userId: uid` |
| Appointments, queue, notifications and payments | Their existing RTDB collections, scoped by `userId` |
| Account PIN verifier | Server-only `patientAccountPins` (never a raw PIN) |

After logout or reinstall, sign in with the **same account and sign-in method**.
The APK reloads the records from Firebase after PIN verification. Same-email
Google and password accounts may have separate UIDs and deliberately separate
patient records. Do not combine their medical information based on email.

## Fix and rollout

The old authentication code replaced Firebase `users/{uid}` and
`patientProfiles/{uid}` with stale local signup copies on login and PIN recovery.
`patient-account-mirror.js` now preserves existing Firebase fields using an
Admin transaction (or ETag-conditional REST write). Normal login fills only
missing registration fields and updates login metadata. Explicit Google profile
completion can change only its submitted name/contact fields.

1. Back up the current RTDB data before deploying.
2. Deploy `backend/src/server.js` together with
   `backend/src/patient-account-mirror.js` to the existing Render backend.
   This fix requires a backend deployment; rebuilding the APK alone cannot fix
   old server code that overwrites saved profiles. No database rule change or
   patient data migration is required. Existing APK 1.0.11 can use this fix.
3. Use a test patient, save its profile and submit a test SMPE form, and wait
   for success. Log out and sign in with the same provider. Verify all fields,
   patient number, picture and existing records are still present.
4. On that test account/device only, reinstall and repeat. Test a Render restart
   with empty local mirrors too; Firebase data must remain unchanged.
5. Repeat Google sign-in and PIN recovery, and verify a different UID cannot
   see the test patient's data.

Only successfully saved/submitted data can survive uninstall. Unsaved drafts,
an interrupted/offline upload, an expired OTP and a login session are not a
durable patient record. Deleting an account or its Firebase data is different
from uninstalling the APK. Data already overwritten by the old backend may need
recovery from a backup; never auto-import stale local medical data or merge
accounts by email to guess what was lost.
