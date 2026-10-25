# Android 1.0.60 / build 61

Verified APK: `Alphastar-1.0.60-build61.apk`, 95,766,856 bytes, SHA-256 `0e563a0a74c485ca3be88f412712cca5ddb46b5d23e55107cbee040a3141e2c8`. Its actual manifest reports version 1.0.60 / code 61 and package `com.alphastar.mobile`. Signature verification matches the previous certificate `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. All 95 source-manifest files were unchanged during packaging, the embedded bundle matches generated assets/source maps, and all eight previous named APKs were preserved.

This release shares logout's mint/teal popup theme across mobile alerts, confirmations, cancellation/rescheduling, success/PIN messages and choice/location dialogs. System permission/account-picker windows and full-screen editors/chat keep their native/functional behavior. Existing package and signing identity are retained; it is a development-signed APK, not Play Store or production-signing approval.

Staff home-service cancellation now atomically records the status, cancellation timestamp/reason and one private unread canonical-reference notification. An already-cancelled retry does not duplicate the notification or reset its read state. New cancellations are covered; historical records are not backfilled. This is an in-app notification, not a guarantee of operating-system push delivery.

Notifications open current terminal appointments in Home Service History. Back returns directly to Notifications and then to its original page. Directly opened Schedule/History retains its ordinary Back steps. Another patient's notification cannot be opened or marked read.

The server-only release is commit `7bace3dd10d0795f695d81d484452457f3e447e7`, live on the existing `alphastar-mobile` Render service in user-confirmed My Workspace (deploy `dep-dbekt2tg1s2s739hcc8g`). Only the scheduling module and its cancellation-notice tests were published on top of the prior live backend; public health returned HTTP 200 / `ok: true`. No live patient cancellation, credential/rule change or existing-record migration was used to test deployment.

Verification: TypeScript/backend syntax checks, 940 mobile/backend tests, 250 isolated release-backend tests, and 12 actual-component responsive popup previews at 320/390/768 pixels. Tests and previews use synthetic records and block external requests where applicable. Signed APK metadata, bundle source/content and website download integrity are verified separately before publication.

Updating the website does not remotely update an installed app. Patients download and install the new APK to update, using the existing application/signing identity.
