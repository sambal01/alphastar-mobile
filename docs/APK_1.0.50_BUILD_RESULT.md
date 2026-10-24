# APK 1.0.50 / build 51 — testing build result

Built on 17 October 2026. This is a testing APK, not a production rollout.

- GitHub source commit: [90c361f5ac9e654273f352ca5d747420692533d9](https://github.com/sambal01/alphastar-mobile/commit/90c361f5ac9e654273f352ca5d747420692533d9).
- Source tree: `a66ce7534f8984f5385dab8372729986a1f13be5`.
- Version `1.0.50`; Android version code `51`; application ID `com.alphastar.mobile`.
- APK: `C:/capstone/alphastar-mobile/android/app/build/outputs/apk/release/Alphastar-1.0.50-build51-test.apk`.
- Size: 95,718,560 bytes.
- SHA-256: `70f82f245a00eb64a4b9b1cbb50c4a05d813ee14b0eddaf70a2547f552ba3f11`.
- The sibling `.apk.sha256` file contains the checksum for transfer verification.

## Verified

- 566 tests passed against the isolated release source on Node.js 22.23.3; TypeScript checks passed.
- Gradle `assembleRelease` succeeded (520 actionable tasks, 114 executed). Existing Gradle deprecation, manifest and daemon-memory warnings did not fail the build.
- APK signature verified. The signing certificate matches the previous build: SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`.
- The manifest inside the APK reports build 51 / version 1.0.50.
- Native `expo.modules.clipboard.ClipboardModule` is present in the APK.
- The packaged Hermes bundle matches the generated isolated-build bundle. Its source map's App.tsx content matches the staged source, not the mixed working tree.
- The authenticator interface/API calls and HTTPS hosted backend URL are present in the bundle.
- Previous installer backed up at `.expo/apk-backups/app-release-1.0.49-build50-before-authenticator.apk`.

## Scope and remaining checks

Only authenticator mobile changes and the version bump were published. Pending mobile SMPE/queue work, unrelated PIN-layout changes, backend changes and Firebase rules were left local. This task did not modify Render flags, secrets, Firebase policies, website downloads or patient records.

The APK is signed with the existing development certificate to preserve compatibility with the previous test install. It is not a production signing setup. The two unpatched mobile-tooling advisories remain documented in the [security review](../backend/docs/dependency-security-review.md).

No connected device was available. Installation, Google account confirmation, QR/manual setup and recovery flows still need verification on a designated test account. Install over the compatible existing app; do not uninstall or clear app storage to work around an update error.

Source was pushed to GitHub. The binary was not uploaded publicly during this task; public prerelease upload requires the outstanding user choice. See [testing instructions](APK_1.0.50_TESTING.md).
