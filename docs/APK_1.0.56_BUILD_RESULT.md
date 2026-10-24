# Alphastar testing APK: 1.0.56 / build 57

Built locally from the current mobile project, not the older isolated build-56 snapshot. This uses the existing development testing certificate, not production signing approval.

## APK

- File: `android/app/build/outputs/apk/release/Alphastar-1.0.56-build57-test.apk`.
- Package: `com.alphastar.mobile`.
- Version: `1.0.56`; Android version code: `57`.
- Size: 95,754,420 bytes.
- SHA-256: `fe7b66d003c068392c5d2eb309c7e37785a47b94752037f4903868bc431f8d3c`.
- Checksum sidecar: `Alphastar-1.0.56-build57-test.apk.sha256` in the same directory.
- Signing certificate SHA-256: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, matching the previous testing APKs.

## SMPE update

- Native form preview and printed/PDF form now show only `III. VITAL SIGN`, matching the existing desktop form's heading treatment. The original longer raster heading is covered, rather than leaving both headings visible.
- The mobile and desktop form images are identical: SHA-256 `0f9b2e85055546d3e77b94039aea4874bb7aecefd700584b14eacd2015dec06b`.
- Height, weight, blood pressure, pulse rate, respiratory rate, and temperature retain their existing saved-value mappings and six-column positions.
- The responsive saved-record detail view remains text based and uses the singular heading `Vital Sign`. This change does not give patients staff measurement-edit access or modify saved answers.
- No real patient record was used for print verification or altered by this build.

## Checks completed

- All 633 root mobile tests passed; zero failed and zero skipped.
- `npm run verify` passed: backend JavaScript syntax checks and TypeScript `--noEmit`. This is not a backend integration-test or deployment claim.
- New preview tests cover widths 320, 390 and 768 with unchanged measurement positions, title geometry, saved-view behavior, and input immutability.
- Actual mobile print HTML was rendered with synthetic data, printed to a one-page PDF, reopened, and rendered to an image for visual inspection. The singular heading and all six measurements were present within the page bounds.
- Gradle `assembleRelease` succeeded in 8m 55s: 520 actionable tasks, 46 executed and 474 up-to-date. Release lint completed without being bypassed; existing manifest/deprecation warnings were nonfatal.
- APK signature and actual packaged manifest confirmed package/version/build. Expo and native Android version settings agree.
- All 91 recorded source/configuration/asset files were unchanged during packaging. All 52 mobile entry/source modules matched the signed bundle's source map, with none missing. This includes current PIN, recovery, authenticator, security, chatbot, notice and SMPE frontend changes.
- The signed APK's JavaScript bundle matches the generated bundle byte for byte. Native Clipboard and the exact SMPE JPEG are packaged. `III. VITAL SIGN` is in the bundle; the two previously removed authenticator turn-off sentences remain absent.
- Four older named testing APKs (builds 53–56) were preserved with unchanged hashes, including build 56's checksum file.

Build/verification evidence is retained locally in `.expo/apk57-source-manifest.json`, `.expo/apk57-check-results.json`, `.expo/apk57-verification.json`, and `.expo/tmp/pdfs/`.

## Release limits

No phone installation or real-device account test was performed. Follow [the testing checklist](APK_1.0.56_TESTING.md) before wider use. Install over the compatible existing testing app; do not uninstall or clear data to fix an installation issue.

This release packages the current mobile frontend only. No GitHub push, Render/backend deployment, Firebase database/rule publication, IAM/billing/key/environment change, public APK upload, website download-link update, real email, or patient-data operation was performed. Pending server/rule changes remain unpublished; installing this APK does not make those server changes live. The separate dependency-security review remains applicable before production rollout.
