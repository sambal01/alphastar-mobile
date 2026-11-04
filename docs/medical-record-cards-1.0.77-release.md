# Medical Records — Android 1.0.77 / build 78

Submitted SMAPE and MAPE forms use the clinic-logo card with Complete and an explicit View / edit action. Complete indicates the patient has submitted the form, not clinic approval; Medical History keeps the actual review status.

View / edit always opens Patient Information, including repeated Back/reopen actions, switching examination types and restoring old non-history preview navigation. Unsaved changes remain in the correct account-scoped SMAPE or MAPE draft. Previously saved vital signs remain read-only.

Either form's notification opens the full submitted Medical History list. One submitted form produces one card; both submitted forms produce two. Explicit View still opens only the selected record. Back returns to the list, then Notifications. No form image is shown automatically by reopening the editor or notification list, and another patient's notification is ignored.

Verification before packaging: TypeScript, 1,100 mobile/backend tests, 85 focused form/navigation/correction/keyboard checks and ten responsive actual-card layouts passed. The new build uses the existing signing configuration and unchanged SMAPE/MAPE images. No desktop, backend, Firebase, account or patient-data change is included; unrelated local chat/reviewer work is excluded.

Publication and signed-artifact checks are recorded below only after verification. The existing development/test certificate is not Play Store or production-signing approval. Physical-phone installation, on-device interaction and actual push delivery are not tested. Install over a compatible existing app without uninstalling or clearing its data.

Verified artifact: `Alphastar-1.0.77-build78.apk`, 97,329,021 bytes. SHA-256: `2df2a7c8a517c285fc4b1e03554852f823d895a2764d071a3835644a5eaf2c03`. Manifest, signature, existing certificate, native modules, both examination images and exact bundled source/sourcemap matched. All 110 build inputs remained unchanged; 25 earlier named APKs were preserved.

Published November 4, 2026: mobile source `b7623b1e5517af02c0cc1969a9d2b1ff6ffde81b` is on GitHub master. Website source `ae6d1b44b3c5315e0f6ffe09924f219b33a632c5` became live on Render deploy `dep-dbll65om7kps73bs86s0` at 23:46:31 Asia/Manila (`2026-11-04T15:46:31.137Z`). The existing compatible backend remains on `d12dad49c378b4eb2b4864b36bdd30b1ca719b16`; no backend deployment was performed.

At 23:47:23 Asia/Manila, the actual custom-domain Android-emulated touch download passed: all 97,329,021 bytes and SHA-256 matched, along with filename, Android MIME type, range support, bilingual version labels and phone layout. Live website source/checksum and safe backend readiness/access/CORS checks passed without clinical/account operations. Download: https://alphastarkasiglahan.com/downloads/Alphastar-1.0.77-build78.apk
