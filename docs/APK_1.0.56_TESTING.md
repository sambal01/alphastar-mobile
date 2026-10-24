# Alphastar 1.0.56 / build 57 testing checklist

This release packages the current mobile frontend, including the pending mobile UI changes. It is not a backend or Firebase deployment. Features requiring unpublished clinic backend/rule changes still require that separate release.

## Install safely

1. Install `android/app/build/outputs/apk/release/Alphastar-1.0.56-build57-test.apk` over the compatible existing testing app. Do not uninstall or clear app data to solve an installation problem.
2. Confirm Android App info reports version `1.0.56`. The Android version code is `57`.
3. Keep recovery codes private and available. Do not share real PINs, setup keys, authenticator codes, recovery codes, or patient records in screenshots or test reports.

## SMPE checks

1. Open Medical Records and an existing saved SMPE record. The responsive record-details view remains available; patient answers and staff measurements must match the saved record.
2. Check the SMPE form preview and an approved record's print/share output. Section III must say only `III. VITAL SIGN`, matching the desktop form. The old physical-assessment wording must not show through the heading.
3. Check all six measurement columns: height, weight, blood pressure, pulse rate, respiratory rate, and temperature. Verify units, values, and alignment against the same saved desktop record. Patients must not gain staff measurement-edit access.
4. A pending submission must remain viewable. An approved record's print action should open print/share, while tapping its card opens the saved record. There must not be an extra print button inside the saved detail view.
5. If testing a staff vital-sign update, use a designated test record and the separately released clinic backend. Refresh/reopen the patient record and compare all six saved values. This APK build did not edit any real records or publish the backend.

## Existing mobile updates

1. Check profile completion and the authenticator notice after reopening and signing back in. A previously acknowledged notice must remain acknowledged for that account.
2. Check PIN creation, confirmation, recovery steps, visibility controls, keyboard handling, and centered code input on a small phone.
3. Check authenticator setup, sign-in, and turn-off with a designated test account. The requested removed explanatory sentences must stay absent. Protection must change only after successful server verification; never treat an error as success.
4. Check chatbot Terms and Conditions/Privacy links, appointment-time questions, saved medical-record status, and PIN/authenticator help. The assistant must not request security codes or expose another patient's information.

The APK uses the existing development testing certificate. Automated tests and a synthetic printed-form check do not replace phone testing or production release approval. No automatic installation, GitHub push, Render deployment, Firebase publication, or public download-link update is part of this build.
