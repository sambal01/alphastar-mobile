# Android 1.0.83 / build 84

This release updates mobile medical forms and released-result history:

- Save/PDF prepares and validates a private PDF, then opens Android's native save/share chooser. The private file survives the viewer hand-off instead of being deleted as soon as the print window appears. Direct printing remains a fallback if sharing is unavailable.
- Student/Non-student, Sex, Civil Status and Relation to You use one connected, anchored selector. Its original box and fields below do not change position when options open. Options scroll within the available space and may open above the box near the screen bottom.
- Teal top headings follow Patient Information, Medical History and Review & Submit. Yes/No guidance follows the medical-history question prompt.
- MAPE Requested By is optional. Optional item 26 is Remarks for SMAPE and Last Menstrual Period for MAPE. Patient remarks use the existing history-detail storage and are mapped into the PDF remarks field without changing staff-entered vital signs.
- Validation messages sit below inputs on the mint page, without an extra white strip outside the error border. The previous cropped privacy banner is restored below Next.
- Medical Records shows released clinical results, not SMAPE/MAPE application cards. Its empty state explains when results appear and links to Medical Form. Submission confirmation explains pending clinic review and staff-entered vital signs.

Verification: TypeScript and 95 focused form/history/draft/PDF/version tests passed. Actual PDF canonical fields, widget appearances and A4 renders were checked. Offline visual checks passed for 20 anchored selector layouts, 10 invalid-field layouts and five Medical Records empty states across five widths. Browser layout checks use a portal stand-in for native Modal; they are not physical-device testing. Signed APK checks inspect the actual package, version, bundled source, PDF assets and signing continuity. Website download and live-server verification are separate release gates.

The immediate PDF deletion bug was confirmed in source and regression-tested; the user's exact phone crash was not reproduced because no device was connected. The existing development/test signing certificate is retained for compatible in-place updates. Do not uninstall or clear app data. This is not Play Store or production-signing approval. No backend, database rules, account cleanup or stored patient-data changes are included. Drafts, photos, previous forms, results and conversations are preserved.
