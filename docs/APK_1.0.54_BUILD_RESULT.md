# Alphastar testing APK: 1.0.54 / build 55

Built and verified locally on 18 October 2026 (Asia/Manila). This uses the existing development testing certificate, not production signing approval.

## APK

- File: `C:/capstone/alphastar-mobile/android/app/build/outputs/apk/release/Alphastar-1.0.54-build55-test.apk`.
- Package: `com.alphastar.mobile`.
- Version: `1.0.54`; Android version code: `55`.
- Size: 95,749,852 bytes.
- SHA-256: `35a7ff7b4ae5ddcb61b7aa33278061a5d6630f114f1a073d83aae2af8d458170`.
- Signing certificate SHA-256: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, matching the previous testing APK.

## Included and excluded

Includes Terms beside Privacy in the chatbot, legal-page chat return, English/Tagalog appointment and SMPE guidance, PIN/OTP/authenticator/recovery-code help and accidental code redaction. Also includes the latest centered authenticator verification input/cursor and removal of the setup Step 2 / Scan and verify caption. See [the testing checklist](APK_1.0.54_TESTING.md).

The isolated `.expo/apk55-source` starts from the exact build 54 snapshot. Only four of its 51 source files differ: App.tsx, AuthenticatorSettings.tsx, chatPresentation.ts and clinicAssistant.ts. The app version and reviewed tests were updated separately. Other pending PIN-layout, home-service/queue and SMPE/backend work remains excluded.

No backend was deployed. The pre-existing Google-linked authenticator turn-off client still requires its matching unpublished backend; an older backend must leave protection ON and report that an update is needed. Silent Google reconfirmation after the recent-login window and new cancellation timers are not implemented by this APK.

## Verification

- Exact snapshot: 618 mobile tests, 617 passed, zero failed, one skipped because the isolated source has no native Android folder. The root native/Expo version checks were run separately and both passed.
- TypeScript typecheck passed for the isolated snapshot.
- Gradle `assembleRelease` succeeded in 8 minutes: 520 tasks, 43 executed and 477 up-to-date. Release lint passed without bypassing it. Existing Gradle deprecation and manifest warnings were nonfatal.
- Output metadata and the packaged manifest both report `1.0.54` / `55` and the correct package.
- APK signature verification passed; the certificate matches build 54 for testing-update compatibility.
- Source-map verification matched all nine reviewed modules, including both chatbot libraries, the complete App component, authenticator screens and existing API/security support modules.
- The signed APK's JavaScript bundle hash matches the generated reviewed bundle. The native Clipboard module and chatbot/SMPE strings are present.
- Reviewed App.tsx SHA-256: `51b6c5d9855ae122b784d4467ad360f54598590b664b7199b55893799c6f9ef1`.
- Reviewed AuthenticatorSettings.tsx SHA-256: `d6ea51992045712128307e8ae49cf12d3f04abfc48d7858bc88b855286c3b40d`.
- Previous named APKs were preserved, including build 54 with unchanged SHA-256 `7dc62deca408c6c0078f97577f3396b51b3e0dc7b9642de7bc08babf499a73d6`.

No phone was connected; installation and authenticated device/hosted-service checks remain to be done using a designated test account. Do not uninstall or clear app data to resolve an installation error.

No GitHub commit/push, Render deployment, public APK upload, website download-link change, Firebase publication, IAM/billing change, server setting/secret change, real email or patient-data operation was performed. The separate dependency-security review remains required before wider rollout.
