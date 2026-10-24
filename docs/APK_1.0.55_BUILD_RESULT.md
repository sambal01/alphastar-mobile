# Alphastar testing APK: 1.0.55 / build 56

Built and verified locally on 18 October 2026 (Asia/Manila). This uses the existing development testing certificate, not production signing approval.

## APK

- File: `C:/capstone/alphastar-mobile/android/app/build/outputs/apk/release/Alphastar-1.0.55-build56-test.apk`.
- Package: `com.alphastar.mobile`.
- Version: `1.0.55`; Android version code: `56`.
- Size: 95,750,024 bytes.
- SHA-256: `00c1109adc7b490d1834d07c98772b8e5a9a9b672dd6b7e8f9766b97cbf74bcb`.
- Signing certificate SHA-256: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, matching the previous testing APKs.

## Approved backend release

- Published GitHub commit `006b694142842ffb5b5d8ec5d4bd759b1381def2` to master. Exactly four files changed: the authenticator service, its routes and their two tests. No force push was used; unrelated local changes were preserved.
- Render automatically deployed that commit as `dep-dbac3ke7bikc73efmdog`; it reached `live` at 20:56 Manila time on 18 October 2026 and was checked again after APK packaging.
- Public `/api/ready` returned 200 with booking/queue ready. An unsigned `/api/patient-auth/authenticator/disable` request returned 401 and `Cache-Control: no-store`. The relevant post-release error-log query was empty.
- The exact isolated backend release passed all 224 tests and syntax checks.
- No live patient account or real authenticator code was used. The deployment does not disable anyone's protection by itself. Actual authenticated turn-off still requires a patient device test with a fresh factor.

## APK changes and checks

The isolated `.expo/apk56-source` retains build 55. Only AuthenticatorSettings.tsx and api.ts differ among its 51 mobile source files: the requested turn-off sentences were removed, and the sanitized older-backend confirmation response now has an accurate compatibility message. Existing chatbot and SMPE viewer changes are retained. The snapshot also includes the reviewed backend/authenticator tests without unrelated shared-server changes.

- Mobile snapshot: 619 tests, 618 passed, zero failed, one skipped because the isolated snapshot has no native Android folder. Both root native/Expo version tests passed separately.
- Snapshot TypeScript typecheck passed.
- Gradle `assembleRelease` succeeded in 6m 43s: 520 tasks, 43 executed and 477 up-to-date. Release lint passed without bypassing checks. Existing manifest/deprecation warnings were nonfatal.
- Source-map verification matched all nine reviewed modules, including the chatbot libraries, App, authenticator screens, API and security support modules.
- APK signature, manifest package/version, native Clipboard and exact generated/packaged JavaScript bundle hash checks passed.
- Both removed sentences were confirmed absent from the signed APK bundle, not just from the editable source.
- Reviewed AuthenticatorSettings.tsx SHA-256: `1b3ec8e015daf17fa296c086d75e3e48eb8fd7ca61f66266a1cab9c07b93ce1e`.
- Reviewed api.ts SHA-256: `d7e19031398660aad40c873a8a6ba5579a4a56f7fdd833f31052ad693e527ce4`.
- Previous named APKs were preserved, including build 55 with unchanged SHA-256 `35a7ff7b4ae5ddcb61b7aa33278061a5d6630f114f1a073d83aae2af8d458170`.

No phone was connected. Follow [the device-testing checklist](APK_1.0.55_TESTING.md), install over the compatible testing app, and do not uninstall or clear app data to fix an installation problem.

Only the approved authenticator backend files were pushed/deployed. No public APK upload, website download-link change, Firebase rule publication, IAM/billing/key/environment change, real email or patient-data operation was performed. Pending SMPE, home-service queue and other PIN-layout work remains excluded. New-setup recent-login requirements are unchanged; no silent Google reconfirmation or new cancellation timer was added. The separate dependency-security review remains applicable before wider rollout.
