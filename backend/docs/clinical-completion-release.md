# Clinical completion / patient delivery compatibility — 2026-11-18

Publish the current multi-service clinical API alongside its private file-storage adapter. The preceding production backend supported only the older single-service contract, while Desktop sends service selections, attachment references, and expected form-vital provenance. Readiness now declares `clinicalWorkflow: 2` and `clinicalMultiService: true`; Desktop checks these before writing, preserving saved drafts and explaining a full restart when its local backend is old.

Drafts and records awaiting review remain private. Only a saved doctor or designated reviewer can release a completed record. Release atomically writes the patient notification and the released record, with retry deduplication and immutable history. The existing mobile Medical Records API exposes only that signed-in patient's released results, measurements, notes, and service-linked file metadata. It never exposes a draft or clinical revision history.

Legacy missing/invalid visit dates no longer crash staff or patient history sorting. This is a read-path repair, not a migration or fabricated medical date.

Storage is not provisioned by this release. Missing/denied private Storage now gives a specific recoverable upload/download error. A failed upload does not publish a partial result or drop the saved draft. No public file links, inline RTDB file bytes, billing changes, project changes, or data deletions are introduced.

Scope: clinical-records and clinical-files modules, the two readiness fields, and synthetic clinical tests. Unrelated pending form-submission policy and staff-authoring changes are excluded; existing production form-policy tests are retained. Forty-four focused isolated-release tests passed, including prior school-ID/form compatibility tests. Desktop's updated completion flow passed 26 synthetic real-UI workflow checks and 24 responsive layouts. Live completion of actual patient laboratory work is not performed as a deployment test.

After deployment, read `/api/ready` to verify the new capabilities. Completely exit and reopen a local Desktop app to reload its backend and renderer; Ctrl+R alone does not reload Node modules. Save/copy any unsaved work first. Saved server drafts are retained.
