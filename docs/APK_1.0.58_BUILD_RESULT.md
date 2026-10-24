# Alphastar 1.0.58 / Android build 59

Prepared on 25 October 2026 (Asia/Manila).

## Home-service availability

- Default hours: 7:00–8:00 AM, 8:00–9:00 AM and 9:00–10:00 AM, Philippine time. One patient per time slot across all home services, with the existing three-patient daily maximum.
- Booked/overlapping hours are gray, labelled Already booked and disabled. Free hours remain selectable. The same component is used for booking and rescheduling; three default hours use full-width phone rows.
- Availability refreshes every 10 seconds and on foreground return. A refresh that finds the selected hour booked clears it and disables submission. Server transactions recheck both overlapping reservations and daily capacity, including simultaneous requests from different services.
- Cancellation releases the reservation. Reschedules exclude only the owned canonical record and retain the original reservation until accepted; acceptance rechecks the target.
- Existing appointments are not moved, shortened or deleted. A legacy 7–10 AM visit blocks all overlapping hours. Saved copies of the former default read as three hourly slots without database migration. Other configured schedules retain their times but cannot allow concurrent home visits.
- Availability responses identify `dailyCapacity: 3` and `slotCapacity: 1`. New clients reject mismatched backend policy instead of enabling unchecked times.

## Verified APK

- File: `android/app/build/outputs/apk/release/Alphastar-1.0.58-build59.apk`.
- Package: `com.alphastar.mobile`; version `1.0.58`; Android version code `59`.
- Size: 95,759,100 bytes.
- SHA-256: `2cf28a0e042af029311c596247f71e66b51db5b582b9949bc9b412b6f4a77316`.
- Signing certificate SHA-256: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, matching the existing development-signed APK. Compatible installations can update without uninstalling or clearing their data. Production signing/Play Store approval is not claimed.
- Gradle `assembleRelease` passed with release lint: 5m 40s, 520 tasks (43 executed, 477 up-to-date).
- Verified actual signed manifest, signature, bundle and source map. All 91 recorded runtime inputs remained unchanged during packaging; all 52 entry/source modules match the current code. Six previous named APKs and their checksum files were preserved.

## Checks and release scope

- All 643 mobile tests passed; all 283 current-source backend tests passed; no failures/skips.
- The isolated live-baseline booking release passed all 244 backend tests. Two additional real mobile HTTP-client/Express integration tests passed against that exact isolated backend with synthetic in-memory auth/database fixtures.
- `npm run verify` passed (backend syntax and TypeScript). Actual mobile time-slot components were rendered at 320/390px, in booking/reschedule variants and simulated 150% text; booked gray/disabled, selected green, three readable full-width rows and no horizontal overflow were checked.
- The server release is based on the last verified live commit `d4ae6bdc66c5a53397116b727b93c7768d9607ea`. Only the home-service booking policy and its documentation/tests change in the backend. Unreleased account, authenticator, queue-record and SMPE work remains preserved separately; it is not part of this deployment.
- Evidence: `.expo/apk59-source-manifest.json`, `.expo/apk59-verification.json`, `.expo/apk59-tests.tap`, `.expo/hourly59-backend-full.log`, `.expo/hourly59-isolated-backend.log`, `.expo/hourly59-*.png`.

Build, server deployment and public website download verification are separate steps. No physical-phone installation, real patient/account booking, real email, Firebase-rule publication, credential, DNS or billing change is performed by these checks. Install the downloaded APK over a compatible existing app; the website does not automatically install updates.
