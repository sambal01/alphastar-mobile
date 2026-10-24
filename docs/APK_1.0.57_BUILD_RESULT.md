# Alphastar 1.0.57 / Android build 58

## Reschedule screen

- Removed the introductory “Find a date and time that works better for you.” sentence.
- Removed the colored backgrounds behind steps 1 and 2, the summary calendar icon, and the current-time badge. Icons, numbering, spacing and readable labels remain.
- Date/time validation, availability checks, busy-state protection, draft ownership and duplicate-submit protection are unchanged.

## Verified package

- File: `android/app/build/outputs/apk/release/Alphastar-1.0.57-build58.apk`.
- Package: `com.alphastar.mobile`; version `1.0.57`; Android version code `58`.
- Size: 95,758,692 bytes.
- SHA-256: `ed09ea116261545cbe1a4748c201d5c4f6f7b5e8930f1a875f1865448b3f3207`.
- Signing certificate SHA-256: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, matching the previous development-signed APK. Renaming the file or removing a website label does not change its signing/release classification.
- Gradle `assembleRelease` completed, including release lint, in 7m 10s (520 tasks: 43 executed, 477 up-to-date).
- Verified the actual signed manifest, signature and packaged bundle. All 91 recorded runtime source/configuration/assets stayed unchanged during packaging, and all 52 entry/source modules match the bundle source map. The removed sentence is absent from the APK.
- Preserved five previous named APKs and their existing checksums.

## Checks

- All 641 mobile tests passed; zero failures or skips.
- `npm run verify` passed (backend syntax and TypeScript); both new packaging/verification scripts passed Node syntax checks.
- Rendered the actual reschedule components with synthetic data at 320/360/390px phone widths and simulated 150% text. Confirmed transparent numbered steps, removed introduction, no horizontal overflow and retained selected/disabled time states. These previews are not a physical Android installation test.
- Local evidence: `.expo/apk58-source-manifest.json`, `.expo/apk58-tests.tap`, `.expo/apk58-verification.json`, and `.expo/reschedule-clean-*.png`.

## Server dependency and installation

The current frontend includes the home-service calendar/daily-capacity flow. Before publishing this APK, the matching booking backend must be available. A read-only check on 24 October 2026 found that the live mobile backend returned 404 for `/api/booking/calendar`; the slot route required authentication. No patient/account operations were performed. Publishing the APK does not deploy its backend, and Git commits use `[skip render]` unless a server release is explicitly authorized.

No physical-phone installation, real-patient test, production signing approval, backend/Firebase/rule deployment, credential change or automatic app update was performed by the packaging scripts. Install over a compatible existing app; do not uninstall or clear app data to fix installation problems.

To reproduce locally: synchronize the ignored native Android version with `app.json`, run `node scripts/build-android-release.cjs`, then `node scripts/verify-android-release.cjs`. The scripts preserve named APKs, restrict embedded environment settings to the existing public configuration and production API URL, and verify the existing certificate before creating the versioned APK/checksum.
