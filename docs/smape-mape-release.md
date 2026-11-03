# SMAPE and MAPE — Android 1.0.74 / build 75

Medical Records lists SMAPE first and MAPE second. Each form has its own patient fields, local draft, saved records, review status and approved PDF. MAPE uses company/occupation and emergency-contact fields; SMAPE uses school and guardian fields. Both retain the shared medical-history and vital-sign sections.

Desktop Medical Records contains Patient Records, SMAPE Approval and MAPE Approval. Each approval section contains its own History tab, date/search filters and Excel/PDF exports. Saved review versions are read-only. Staff corrections, approval, patient resubmission and notices retain the record's examination type.

The original supplied SMAPE.jpg and MAPE.jpg are used at their natural 765 × 1024 ratio. The clients share matching field geometry. PDF notes preserve answers too long for a printed cell.

Existing SMPE records, identifiers, notifications and drafts remain readable as SMAPE. Internal legacy API names and identifiers are intentionally retained. No record migration or Firebase rule change is required. A saved record cannot be converted between examination types or reassigned to another patient by submission.

Verification: TypeScript; 1,083 mobile/backend tests; five responsive mobile-history layouts; synthetic desktop submission/review/history/export tests; four rendered PDFs with text and page-bound checks. APK verification matched all 109 build inputs, both packaged images, native modules, manifest and existing development certificate. Physical-phone installation and live patient submissions/push delivery were not tested.

APK: Alphastar-1.0.74-build75.apk — 97,323,417 bytes.
SHA-256: 6d649ecebeef6f44a746109d5a98ea853b522fc33e77a6f0aad88e4f47fd009d.

Install over a compatible existing app. Do not uninstall or clear app data to update. Existing development/test signing is retained; this is not Play Store or production-signing approval.
