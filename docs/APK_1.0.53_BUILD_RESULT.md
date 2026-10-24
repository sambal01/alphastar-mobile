# Alphastar testing APK: 1.0.53 / build 54

Built and verified locally on 18 October 2026 (Asia/Manila). This is a development-certificate testing APK, not a public release or production approval.

## APK

- File: `C:/capstone/alphastar-mobile/android/app/build/outputs/apk/release/Alphastar-1.0.53-build54-test.apk`.
- Package: `com.alphastar.mobile`.
- Version: `1.0.53`; Android version code: `54`.
- Size: 95,729,092 bytes.
- SHA-256: `7dc62deca408c6c0078f97577f3396b51b3e0dc7b9642de7bc08babf499a73d6`.
- Signing certificate SHA-256: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, matching the previous testing APK.

## Included and excluded

Includes the compact authenticator settings, per-patient notice dots, transparent sign-in logo, closer recovery-mode link without an underline, centered two-line setup title, shorter setup text, responsive QR size and keyboard-aware readable code field. Also restores the transparent logo inside the white SMPE record card while retaining the SMPE viewer/navigation changes from build 53.

The isolated snapshot at `.expo/apk54-source` starts from published HEAD `54c6f84b20f44c9237def99102a07d0787b9c4b0` and overlays the reviewed UI/API changes. Compared with build 53, only App.tsx, AuthenticatorSettings.tsx, AuthenticatorLoginScreen.tsx, SecuritySettings.tsx, api.ts and the new useAuthenticatorNotice.ts differ under src. Pending PIN-layout edits, home-service/queue changes and SMPE/backend work are excluded.

The Google-linked turn-off client is included, but its matching backend remains unpublished by this task. Without that backend release, turn-off may report that a clinic backend update is required and must keep protection ON. This is not a claim that the new turn-off flow works against the currently hosted backend. See [the testing notes](APK_1.0.53_TESTING.md) before testing it.

## Verification

- Full mobile test suite passed against the exact isolated snapshot on Node 22.
- TypeScript check passed against that snapshot.
- Expo/native version settings were checked; the packaged manifest and Android output metadata both report `1.0.53` / `54`.
- Gradle `assembleRelease` succeeded in 13m 32s: 520 actionable tasks, 43 executed and 477 up-to-date. Release lint ran and passed; it was not bypassed. Manifest/deprecation warnings were nonfatal.
- Source-map verification matched all seven reviewed modules: App.tsx, AuthenticatorSettings.tsx, AuthenticatorLoginScreen.tsx, SecuritySettings.tsx, api.ts, useAuthenticatorNotice.ts and useKeyboardFormScroll.ts.
- Reviewed App.tsx SHA-256: `8205172274777370dec51d5c6f49fd8e316106d6a01bda46e6ea524d90b2f6db`.
- Reviewed AuthenticatorSettings.tsx SHA-256: `00c4c607c7d6c04350b1b7cddec6f706f11cc1a6cb45e826e8cf8c545664dfee`.
- APK signature verification passed and the certificate matches build 53.
- The packaged JavaScript bundle hash matches the verified generated bundle. Native Clipboard and the SMPE heading are present.
- Build 53 was preserved at `.expo/apk-backups/app-release-before-authenticator54.apk` and restored to its original named APK path after Android refreshed the output folder. Its SHA-256 remains `82925410bbd82b610aa6e38a474535f88dc036b2ed13544a973f96b6ac0d103f`.

Windows blocked direct execution of the local PowerShell verification script under its existing execution policy. The verification commands were run directly instead; no execution-policy setting was changed.

No phone was connected, so physical-device installation, keyboard/layout behavior and authenticated hosted-service flows still need testing. Install over the existing compatible test app; do not uninstall or clear app data to work around an error.

No GitHub commit/push, Render deployment, public APK upload, website-download update, Firebase publication, IAM/billing change, server environment/key change, real email or patient-data operation was performed by this build. The separate dependency-security review remains applicable before wider rollout.
