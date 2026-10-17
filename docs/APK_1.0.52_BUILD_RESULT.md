# Authenticator testing release: 1.0.52 / build 53

Built and verified on 18 October 2026 (Asia/Manila). This is a local testing APK, not a public APK upload or a patient-wide activation.

## Delivered

- APK: `C:/capstone/alphastar-mobile/android/app/build/outputs/apk/release/Alphastar-1.0.52-build53-test.apk`.
- Package: `com.alphastar.mobile`; version `1.0.52`; Android version code `53`.
- Size: 95,721,156 bytes.
- SHA-256: `82925410bbd82b610aa6e38a474535f88dc036b2ed13544a973f96b6ac0d103f`.
- GitHub source commit: `9504ad1ae3e77570f1bd3de53a72d76b4f4b48ab` on `master`.
- Render backend deploy: `dep-db9qm2m1egvs73d2eb4g`, verified live on that commit. Health and readiness returned HTTP 200; authenticator setup/status without sign-in returned HTTP 401 with `Cache-Control: no-store`. No app-level error logs were returned for the checked post-deploy interval.
- Published and re-read the exact RTDB and default Firestore rules for `alpha-star-clinic-mobile`.
- Firestore ruleset: `projects/alpha-star-clinic-mobile/rulesets/df913444-8231-427e-bac4-b3390708a9c6`.
- Published RTDB JSON SHA-256: `737d927637d69cfbe2bd1edf9e7b81ba3e97897fdb05890d559b880a893eace8`.
- Published normalized Firestore source SHA-256: `f8ccc9fd39efa3771722fc2b318d9cef5c04eb55a1337c6f469ac21bee9b5306`.

## Scope and verification

The release snapshot starts at `90c361f5ac9e654273f352ca5d747420692533d9`, applies the reviewed authenticator source changes now committed in `9504ad1`, and retains the exact SMPE viewer source already delivered in build 52. App.tsx SHA-256 remains `d97fade922497d304cdeeb6b0351a891c5f758a2e50556d6b4287d9c83ba64c4`. Those existing SMPE screen edits remain outside this authenticator-only GitHub commit; unrelated PIN, queue, home-service and SMPE backend work was not published or bundled.

Full mobile tests, backend tests and the TypeScript check passed against the exact isolated source on Node 22.23.3. The isolated RTDB/Firestore emulators passed first-factor bypass rejection, forged/stale proof rejection, backend-only policy protection, transition blocking, normal disabled-account access, real Admin SDK policy mirroring, concurrent one-use verification and secret cleanup. The new RTDB release rules test proves that removing only the new MFA guards reconstructs the backed-up live permissions exactly; no pending queue/SMPE rule changes were included. A fresh backend npm audit reported zero known vulnerabilities.

Gradle `assembleRelease` succeeded in 9m 10s with 520 tasks (43 executed, 477 up-to-date). Release lint was not bypassed. Manifest and Gradle deprecation warnings were nonfatal. The APK manifest, package/version, native Clipboard module, bundle hash, and source-map contents for App.tsx, AuthenticatorSettings.tsx and api.ts were verified. Automatic recent-Google-session QR setup is present; no second Google setup popup is needed for a valid sign-in within five minutes. Stale sign-ins still require a fresh Alphastar login, and disabling protection still requires fresh confirmation plus the second factor.

The APK signer matches the existing development certificate: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. This retains testing update compatibility, not production signing approval. Build 52 was preserved as a named APK and at `.expo/apk-backups/app-release-before-authenticator53.apk`.

Cloud Storage remains unprovisioned and unpublished. No API activation, bucket creation, IAM grant, billing change, encryption-key replacement, environment-variable change, real-patient enrollment, patient-record access/write, public GitHub APK upload or website download update was performed by this release. Rule publication necessarily changed the two active database access policies; its existing role/ownership permissions were preserved and MFA checks were added.

No phone was connected. Authenticated setup/enable/login against the hosted backend, including its actual service-account Firestore write permissions and the owner's existing enrollment flag/key settings, still requires a designated test-account device test. Health checks and publishing rules with the owner's CLI credentials do not prove that end-to-end activation succeeds. Do not enable for other patients until login, recovery and disable are tested. Existing build-tool dependency advisories remain subject to the separate production review.

Follow [device testing steps](APK_1.0.52_TESTING.md). Install over the compatible existing test app; do not uninstall or clear app data to work around an error.
