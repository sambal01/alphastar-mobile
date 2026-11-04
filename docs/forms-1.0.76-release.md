# Medical forms — Android 1.0.76 / build 77

Both clients use the supplied November 4 SMAPE.jpg and MAPE.jpg images and matching field positions. Form PDFs contain only the supplied form and saved answers. The remarks row and long personal fields expand in place; no generated record metadata, confidentiality footer, page numbers, “See notes” text or notes/continuation pages are added. History details are retained inside Remarks. Extra-long filled forms use a longer single PDF page rather than discarding answers.

Medical Records opens SMAPE Approval or MAPE Approval with one History switch. History has its own top heading and a return-to-Approval switch. Admin/staff can correct the latest saved history version’s vital signs and assessment remarks, save a new version and notify the owning patient. Older reviewed snapshots remain immutable. Approval state is retained for a clinic correction; correcting a pending form does not approve it. Concurrent/stale saves, patient ownership and saved-role checks remain enforced.

Patients may enter initial measurements. Once the form is saved, its six vital-sign fields are gray and read-only; later staff changes are displayed and cannot be overwritten through patient resubmission. Legacy SMPE references display as SMAPE without changing database keys or breaking saved notifications/drafts.

Desktop Current chats has contained “No current chats” and “Select a conversation” empty states. Empty chat history shows only the conversation placeholder.

Verification: TypeScript; 1,092 mobile/backend tests; synthetic correction/notification and patient-lock tests; matching desktop/mobile export layouts; four rendered form-only PDFs with text/bounds checks; desktop approval/history correction/export flows and chat empty-state layout checks. No live clinical record was created, approved or corrected for testing. Physical-phone installation, native on-device interaction and actual patient push delivery were not tested.

The existing development/test signing certificate is retained. Install over a compatible existing app without uninstalling or clearing app data. This is not Play Store or production-signing approval. Restart the development desktop and its backend to load source changes; no desktop installer is produced by this release.
