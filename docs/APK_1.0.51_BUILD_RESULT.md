# APK 1.0.51 / build 52 — SMPE viewer testing build

Built and verified on 18 October 2026 (Asia/Manila). This is a local testing
APK, not a production rollout or a public download-site update.

- APK: `C:/capstone/alphastar-mobile/android/app/build/outputs/apk/release/Alphastar-1.0.51-build52-test.apk`.
- Version: 1.0.51; Android version code: 52; package: `com.alphastar.mobile`.
- Size: 95,719,284 bytes.
- SHA-256: `d6a94772f73f904ea1c0726c773f3ee9b251d582b2c2bc8d77f927ef5de5ca15`.
- Base source: commit `90c361f5ac9e654273f352ca5d747420692533d9`, with the
  existing pending SMPE-only `src/App.tsx` changes, its two related test files,
  the version bump, and testing notes applied to an isolated snapshot.
- Reviewed App.tsx SHA-256: `d97fade922497d304cdeeb6b0351a891c5f758a2e50556d6b4287d9c83ba64c4`.

## Why the previous APK looked unchanged

Build 51 was deliberately authenticator-only and excluded the pending SMPE
viewer changes. Inspection of its actual packaged bundle confirmed that it
did not contain the new “Your SMPE Record” heading. Build 52 includes those
viewer, header, wrapping-text and back-navigation fixes.

## Verified

- All 570 tests passed against the exact isolated release source on Node.js
  22.23.3; TypeScript checks passed.
- Gradle assembleRelease succeeded in 9m 39s: 520 tasks, 43 executed and 477
  up-to-date. Existing Gradle deprecation and manifest warnings were nonfatal;
  release lint checks were not bypassed.
- APK signature verified and matches the previous development certificate:
  SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`.
- The manifest inside the APK reports the correct package, version and build.
- The actual packaged bundle contains “Your SMPE Record” and matches the
  generated isolated build bundle. Source-map App.tsx content exactly matches
  the tested snapshot; authenticator UI/API content matches the older baseline,
  not the unfinished automatic-QR changes in the mixed working tree.
- Native Clipboard support remains present.
- Previous build preserved at `.expo/apk-backups/app-release-1.0.50-build51-before-smpe.apk`;
  the named build-51 APK also remains in the release output folder.

No phone was connected, so installation and real-device viewing/printing
still need testing with a designated account. Install over the compatible
existing app; do not uninstall or clear patient data to work around an error.

No GitHub push/upload, Render deployment, Firebase rule/permission change,
database creation, billing change or patient-record write was performed by
this build task. Unrelated PIN/queue/backend work and the newer authenticator
updates remain excluded. The existing development signer and unresolved
build-tool advisories still make this a testing build. See
[testing instructions](APK_1.0.51_TESTING.md) for included features and limits.
