# Android 1.0.59 / build 60

The verified APK is `Alphastar-1.0.59-build60.apk`, 95,763,080 bytes. SHA-256: `3606ed1b3784bd3dc91697de2e8d245e71483b92c98f2c10494f7e8ab67eb74b`.

Its package remains `com.alphastar.mobile`; signature verification matches the prior development certificate (`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`). This is not production-signing or Play Store approval. No phone installation is performed by the release checks.

Changes: exactly one service, one active appointment per patient (including approved visits), server-side atomic spam prevention, three shared patients per Philippine date, disabled gray occupied hours/full dates, accurate staff-approval/home-visit/payment guidance, a logout-style No/Yes reschedule confirmation and separate service/status rows.

The matching booking-only backend commit `dc655ccf7c56d11d08f85bc733dca47e16797438` is live on `alphastar-mobile` in the user-confirmed My Workspace (deploy `dep-dbeke015efls73b52e9g`). Only scheduling/policy modules, their tests and booking documentation were overlaid on the prior live backend. Unrelated local authentication, queue and SMPE changes were not published. Existing patient records/rules/credentials were not migrated.

Verification: 933 mobile/backend tests; 248 isolated release-backend tests; TypeScript/backend syntax checks; actual packaged version, certificate, bundled-feature strings, source manifest and bundle-source comparisons; responsive web rendering of the actual ScheduleHistory and confirmation components at 320/390/768px with the app's bundled fonts and synthetic data.

Website activation uses an explicit download-file allowlist and is verified separately after deployment. Patients must download and install the APK to update; updating the website does not remotely install it on a phone.
