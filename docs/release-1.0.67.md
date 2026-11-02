# Android 1.0.67 / build 68

Release scope: quiet Human Chat notifications, bidirectional typing indicators, relative timestamps and first-name/avatar presentation across mobile, website and desktop.

- Desktop stores one alert per conversation. Later patient messages advance per-staff unread markers and show a top-right dot; older duplicate notices are grouped without deleting data or reviving read alerts.
- Typing leases expire after eight seconds and do not transmit drafts or change unread counts/inbox ordering. Ownership, assignment, cycle checks and increasing client sequences protect typing updates. Idle, send, blur, switch, close and background cleanup are included.
- Staff choose Your account (verified first name and full-name initials) or Alphastar Staff (existing clinic logo) in the connection dropdown. Only the connected assistant can change future reply identity; historical author snapshots are preserved.
- Patient/mobile avatars use full-name initials, website self avatars say Me, and names show first names. Relative timestamps retain full Philippine date/time tooltips or accessible labels. Replies, drafts, caret and scroll survive polling and identity changes.

Verified artifact: `Alphastar-1.0.67-build68.apk`, 96,872,677 bytes, SHA-256 `7720a1fec20843257ec736cf42516340740834cfeebce8590ed5d7d4c21daf08`. Actual manifest and existing signing certificate passed; all 103 source inputs were unchanged, packaged source-map content matched source, required native modules were present and 15 prior named APKs were preserved.

Backend, mobile and desktop regression suites, TypeScript, synthetic mobile component tests, desktop Electron layouts and four-width website browser checks passed. The desktop release was verified in an isolated checkout without unrelated local TV/queue edits. No booking rules, patient records, Firebase rules, signing keys or other pending work are changed by this release.

The APK retains the existing development signing certificate, not production/Play Store signing approval. Live deployment/download evidence is recorded after publication. A physical-phone installation, actual push delivery and real staff/patient chat remain separate checks. Install over the matching existing app without uninstalling or clearing its data; fully restart updated desktop/backend source.
