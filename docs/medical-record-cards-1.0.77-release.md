# Medical Records — Android 1.0.77 / build 78

Submitted SMAPE and MAPE forms use the clinic-logo card with Complete and an explicit View / edit action. Complete indicates the patient has submitted the form, not clinic approval; Medical History keeps the actual review status.

View / edit always opens Patient Information, including repeated Back/reopen actions, switching examination types and restoring old non-history preview navigation. Unsaved changes remain in the correct account-scoped SMAPE or MAPE draft. Previously saved vital signs remain read-only.

Either form's notification opens the full submitted Medical History list. One submitted form produces one card; both submitted forms produce two. Explicit View still opens only the selected record. Back returns to the list, then Notifications. No form image is shown automatically by reopening the editor or notification list, and another patient's notification is ignored.

Verification before packaging: TypeScript, 1,100 mobile/backend tests, 85 focused form/navigation/correction/keyboard checks and ten responsive actual-card layouts passed. The new build uses the existing signing configuration and unchanged SMAPE/MAPE images. No desktop, backend, Firebase, account or patient-data change is included; unrelated local chat/reviewer work is excluded.

Publication and signed-artifact checks are recorded below only after verification. The existing development/test certificate is not Play Store or production-signing approval. Physical-phone installation, on-device interaction and actual push delivery are not tested. Install over a compatible existing app without uninstalling or clearing its data.

Verified artifact: `Alphastar-1.0.77-build78.apk`, 97,329,021 bytes. SHA-256: `2df2a7c8a517c285fc4b1e03554852f823d895a2764d071a3835644a5eaf2c03`. Manifest, signature, existing certificate, native modules, both examination images and exact bundled source/sourcemap matched. All 110 build inputs remained unchanged; 25 earlier named APKs were preserved.
