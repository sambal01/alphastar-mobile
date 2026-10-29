# Android 1.0.63 / build 64

Prepared on 29 October 2026 (Asia/Manila), retaining package `com.alphastar.mobile` and the existing development signing certificate for compatible in-place updates.

- After a successful Book Appointment submission, the confirmation popup appears over Book Appointment rather than Home. Done and Android Back dismiss it without leaving Book Appointment. Notifications remains an explicit action.
- The active-booking notice reads: “You already have an active home-service appointment. Go to your active appointment schedule.” The second sentence is underlined in teal, and the combined notice has a 44px-minimum link target. The existing Schedule Back path returns to Book Appointment. Service offers and Next remain unavailable while a request is active.
- Failed submissions do not clear the draft or show success. Duplicate taps are blocked. A late response from a previous patient cannot clear another patient's draft or open their confirmation.

This is a mobile UI/navigation release only. It does not change booking capacity, staff approvals, backend services, Firebase rules or real patient records. Existing encrypted Help Bot history and appointment-update notification popups remain included. Native APK signature/version/source verification and a full live custom-domain download/checksum check are required before publication is declared complete. No physical phone installation is part of automated verification.

Local verification: TypeScript/backend syntax, 702 mobile tests, and actual React Native Web notice/confirmation fragments at five widths passed with synthetic data. Tests include successful/failed submissions, duplicate taps, late cross-account responses, Done/Android Back, explicit Notifications navigation, active-booking controls and the existing Schedule-to-Book-Appointment return path.

Verified APK: `Alphastar-1.0.63-build64.apk`, 96,878,289 bytes, SHA-256 `1636b1b4a659538199b60ca303085243491889956b8112fcca38d96996c42dc5`. The actual package manifest reports 1.0.63 / 64 and the signing certificate matches prior builds (`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`). All 101 build-source fingerprints remained unchanged and packaged source-map content matches the current source. Required native modules and eleven prior named APKs were verified/preserved. Public website publication is checked separately.
