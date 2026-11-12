# Patient approval, monthly records and clinical results

Implemented locally in Alphastar Mobile and Alphastar Desktop, with matching backend routes. No production records were modified, no patient details from the reference photographs were imported, and no APK or deployment was published for this change.

## Workflow

1. A patient completes SMAPE or MAPE in Mobile: Patient Information → Medical History → Review & Submit.
2. Submission or resubmission is **Pending**. Staff/admin review the actual submitted revision before approving it.
3. Approval links reviewed demographics to the same patient account and records the first approval date. It does not create a second patient account.
4. In Desktop Patient Records, open a patient and choose **Action · Select service**. Choose an active clinic service to create a visit.
5. Staff, admin or doctor enter measured vital signs and typed notes: presenting concern, findings/results, clinical assessment, treatment/instructions and follow-up instructions. Save a draft while work is incomplete.
6. Choose **Save for review** after entering findings/results. Drafts and review-pending results are not visible to patients.
7. A doctor or explicitly designated clinical reviewer checks the saved result and chooses **Release result**. Unsaved edits must be saved first. Released records are read-only.
8. The patient receives an in-app notification opening **Profile → Medical Records History**. Results are grouped by visit month. SMAPE/MAPE submissions remain separately accessible in Medical Forms History.
9. Create a new visit for a later encounter; do not overwrite a released result. This version does not implement post-release amendments, attachments, billing, booking, queues or automatic medicine deductions.

## Monthly counting

- Desktop dashboard and Patient Records default to the current month in Asia/Manila.
- Count unique patient identities in the **first application approval month**, not every form, resubmission, login or service visit.
- Approval of both SMAPE and MAPE counts one patient, not two. Later approvals do not move their first registration month.
- Switching to December shows December's new registrations (zero when none exist). November records remain selectable in the archive.
- All months and Legacy / undated records remain available. Missing approval dates are not replaced with today's date.
- Existing clinic-only registrations use their saved creation date. Mobile Accounts remains a separate directory and still includes accounts whose forms have not been approved.
- Patient directory exports use the selected month/search and retain the six demographic columns only.

## Clinical authorization and storage

`clinicalVisits`, `clinicalVisitRevisions`, `patientAdmissions` and `clinicalReviewers` are private RTDB collections. Client Rules deny direct reads and writes; the backend authenticates each request. They are not added to the broad patient synchronization feed.

Patients can fetch only their own **released** results through `GET /api/patient/clinical-records`. The server checks revoked tokens, saved account status and authenticator policy; a query parameter cannot select another patient. Private IDs/editor metadata are omitted from patient results.

Staff routes require the existing verified desktop guard and a fresh canonical role/status check. Staff/admin/doctors can save visit entries. Application approval remains staff/admin only; clinical result release is a separate permission.

Release is allowed for a saved Doctor role, a Doctor account type in the server-managed `staff/{uid}` record, or a trusted operator's private designation `clinicalReviewers/{uid}/active = true`. A self-edited user profile, caller-supplied name, body flag or token role cannot grant this permission. The clinic must verify a designated reviewer's clinical authority before enabling that designation; no clinical permission is automatically assigned to all administrators.

Writes use canonical Firebase transactions, expected revision checks, private revision snapshots and metadata-only audit events. Retried creation/release requests are idempotent. Release notifications contain no findings or diagnosis.

New patient submissions cannot create or alter vital signs or assessment remarks. Omitted measurements preserve the clinic's saved values; old clients may echo identical saved values but may not change them. Older drafts containing measurements are not sent by the updated Mobile form. Restored legacy Vital Signs steps open Review & Submit instead.

## Before publishing

- Deploy both matching backend modules/routes and the private RTDB Rules/indexes. These changes must precede use of the new client screens.
- Verify the saved Doctor account record or a clinic-approved reviewer designation.
- Ensure the existing `services` catalog has the clinic's active services. Disabled/deleted/home-service entries are excluded. This feature does not invent or silently activate services.
- Build/test a new Mobile APK and the Desktop application; update download metadata only when an actual tested artifact exists.
- Pilot with synthetic accounts first: submit, approve, create visit, save, review, release, verify own notification/history, and confirm another patient cannot see the result.

## Local verification

- Matching backend tests cover Pending status, protected vitals, one admission across both forms, stale edits, release permissions, result privacy, ownership, MFA and idempotent release.
- Desktop tests cover November's 300 patients remaining archived when December begins, canonical deduplication, undated legacy records, dashboards, directory filtering and exports.
- Offline Electron testing exercises the real desktop HTML, click handlers, service selection, typed visit, review/release and read-only results at 390, 860 and 1280 pixels. All network access is blocked in that fixture.
- Mobile component tests cover loading, retry without deletion, account-switch privacy, history grouping, read-only viewing, resume refresh, notification routing and submission without draft vitals.
- Legacy appointment/queue navigation tests still contain expectations for removed modules; they are not proof of this new workflow and were not used to claim a full-suite pass.
