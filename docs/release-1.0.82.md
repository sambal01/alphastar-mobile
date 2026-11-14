# Android 1.0.82 / build 83

This release packages the tested Medical Form layout and navigation update:

- Medical Forms History is under Profile > Account; notification links still open the combined history list.
- Keep Your Records Safe is on the Form landing page, now titled Medical Form.
- Student/Non-student options expand inside a single attached selector. Patient type is not repeated inside the editor.
- White form inputs fit the available width. Labels animate to the top-left inside the input, leaving room for entered text and validation messages.
- Next, Back and Submit scroll with the form instead of forming a sticky footer.
- Existing private drafts, photos, PDF templates, submitted forms, previous forms and released results are preserved.

Verification: 80 focused release tests, TypeScript checking, 10 offline responsive control layouts and an Android Metro export passed. Built-in form help uses the current Medical Form name and Profile > Account history path in both languages. A wider run has 22 failures also reproduced against unchanged source; it is not a claim that the complete historical suite passes. Signed-APK inspection and public download verification are separate release gates recorded locally under .expo/apk83-*.json and the website test-results folder.

The existing development/test signing certificate is retained for compatible in-place updates. Do not uninstall or clear app data. This release is not Play Store or production-signing approval; physical-phone installation and actual push delivery are not verified. No backend, Firebase rules, account cleanup or patient-data changes are included.
