# Authenticator backend release status — 17 October 2026

## Completed

- Published the authenticator-only mobile backend and reviewed dependency fixes to GitHub master: `60a28c4ee11411425d4a9346277adba7422bd044`.
- Render mobile service `srv-dav41lh7lnhs73ao6ub0` automatically deployed that commit. Deployment `dep-db9o24bm8hqs73amdgo0` reached `live`.
- Production `/api/ready` returned HTTP 200 with booking and queue ready. An unsigned POST to `/api/patient-auth/authenticator/status` returned HTTP 401 with `Cache-Control: no-store`.
- Set only `PATIENT_AUTHENTICATOR_ENABLED=false` in the mobile Render environment using a merge; other environment variables were preserved. No key was generated or rotated.
- Created and pushed the private [desktop backend repository](https://github.com/sambal01/alphastar-desktop-backend), initial commit `0d2bf98`. Its local repository root is `C:/capstone/alphastar-desktop/backend`, not the desktop UI folder. The initial backend baseline includes the existing API source plus the shared authenticator guard and dependency fixes; local data, .env, credentials and desktop UI are excluded.
- No new Render service was created for desktop. Its backend remains local unless a separate hosting deployment is approved.

## Checks

- Exact mobile backend release snapshot: 214 tests passed on Node.js 22.23.3, syntax checks passed, clean npm ci and npm audit reported zero known vulnerabilities. Render's own install also reported zero vulnerabilities.
- Current mobile app source: 573 tests passed on Node.js 22.23.3; npm run verify (backend syntax checks plus TypeScript) passed.
- Desktop backend: 185 tests passed on Node.js 22.23.3 and npm audit reported zero known vulnerabilities.
- Dependency tests compiled synthetic SMTP messages into memory. No real email was sent and no real patient was enrolled or signed in for these checks.

## Not included at the backend-only rollout

- Mobile SMPE/home-service queue changes were deliberately excluded from the mobile release, including their shared-server hunks. They remain in the working tree.
- Mobile screens and Firebase rules remain unpublished. No APK was built or updated. Existing patient installations do not gain authenticator UI from this backend deployment.
- New authenticator enrollment is OFF. Do not turn it on until all three Firebase rules, the default Firestore/Storage permissions, stable server encryption key, compatible APK, recovery process and test-account checks are ready.
- The app-root audit still has 44 inherited high-severity entries from two underlying build-tool issues (braces and node-forge) without upstream fixes. Critical findings were fixed, but this is not a clean app-tooling audit or approval to release a patient-facing APK. See [the security review](../backend/docs/dependency-security-review.md).

Deployment success and a clean backend audit do not certify all application behavior. Real-device QR/manual enrollment, Google/password login, recovery and clinical rollout checks remain separate.

## Follow-up: testing APK

The authenticator-only mobile source was subsequently pushed in commit `90c361f`, and APK 1.0.50/build 51 was built and verified locally. The earlier "not included" list describes the backend-only rollout, not the current APK build. Firebase rules and server settings were not changed by the APK task. This remains a development-certificate testing build, not production approval. See [the APK build result](APK_1.0.50_BUILD_RESULT.md) for its path, checksum, completed checks and remaining device tests.

## Follow-up: 18 October 2026 — SMPE-only testing APK

APK 1.0.51/build 52 was built locally from the build-51 baseline plus the pending SMPE viewer/navigation fixes. It preserves build 51's authenticator behavior; the newer automatic-QR and backend diagnostic changes are not included. No backend deployment, public APK upload or Firebase change was performed by the SMPE build. See [the SMPE build result](APK_1.0.51_BUILD_RESULT.md). Separately, the explicitly approved Firestore API activation completed, but its metadata check found no default Firestore database; that activation did not finish the authenticator rollout. See the dated notes in [patient-authenticator.md](../backend/docs/patient-authenticator.md).
