# Medical form section scroll — Android 1.0.75 / build 76

Patient Information previously reused its native scroll viewport when Next opened Medical History. An inherited offset could hide the section heading.

SMAPE and MAPE now mount a section-specific scroll viewport and reset to the top after section changes. The reset clears the previous keyboard inset/offset and invalidates delayed input measurements, preventing stale keyboard work from moving the new section. Next and Back preserve all draft answers. Editing answers does not reset the current section; invalid Patient Information remains on its current viewport. The saved-record History list is unaffected.

Verification: TypeScript passed; all 1,086 mobile/backend tests passed, including 85 targeted form/draft/navigation/keyboard checks and three added regressions. The Android Gradle build succeeded. No patient data was submitted and no backend, database, rules, desktop, SDK or signing-key update is required. Unrelated local work was excluded.

Mobile source: 5d9b4d5cc306d61a8b63c4dc8a00690629a27a4a. Physical-phone installation and native on-device interaction were not tested. Update a compatible existing app without uninstalling or clearing app data; the existing development certificate is retained.

The actual APK verification matched all 109 build inputs, both examination images, native modules, manifest, packaged source and the previous signing certificate. All 23 prior named APKs were preserved. APK: Alphastar-1.0.75-build76.apk; 97,323,909 bytes; SHA-256 0412c7ff8e7736ead0bf590e528ea437bf913de6b48ea014bace35d00b3ad5c3.

Website source 2e16d41ea6052ad7eac6c908f5bf1c3f54bc8274 was published through Render deploy dep-dbl13361egvs73995v1g, live November 4, 2026 at 00:54:45 Asia/Manila. The custom-domain release metadata initially retained an older five-minute CDN cache entry. After cache refresh and retrying an interrupted check, the real Android-emulated touch download passed at 08:33:27: the complete APK bytes/checksum, metadata, range support, filename, MIME type, English/Tagalog labels and mobile layout matched. No phone installation or patient/account operation was performed.
