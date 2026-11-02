# Android 1.0.67 / build 68

Release scope: quiet Human Chat notifications, bidirectional typing indicators, relative timestamps and first-name/avatar presentation across mobile, website and desktop.

- Desktop stores one alert per conversation. Later patient messages advance per-staff unread markers and show a top-right dot; older duplicate notices are grouped without deleting data or reviving read alerts.
- Typing leases expire after eight seconds and do not transmit drafts or change unread counts/inbox ordering. Ownership, assignment, cycle checks and increasing client sequences protect typing updates. Idle, send, blur, switch, close and background cleanup are included.
- Staff choose Your account (verified first name and full-name initials) or Alphastar Staff (existing clinic logo) in the connection dropdown. Only the connected assistant can change future reply identity; historical author snapshots are preserved.
- Patient/mobile avatars use full-name initials, website self avatars say Me, and names show first names. Relative timestamps retain full Philippine date/time tooltips or accessible labels. Replies, drafts, caret and scroll survive polling and identity changes.

Verified artifact: `Alphastar-1.0.67-build68.apk`, 96,872,677 bytes, SHA-256 `7720a1fec20843257ec736cf42516340740834cfeebce8590ed5d7d4c21daf08`. Actual manifest and existing signing certificate passed; all 103 source inputs were unchanged, packaged source-map content matched source, required native modules were present and 15 prior named APKs were preserved.

Backend, mobile and desktop regression suites, TypeScript, synthetic mobile component tests, desktop Electron layouts and four-width website browser checks passed. The desktop release was verified in an isolated checkout without unrelated local TV/queue edits. No booking rules, patient records, Firebase rules, signing keys or other pending work are changed by this release.

The APK retains the existing development signing certificate, not production/Play Store signing approval. Live deployment/download evidence is recorded after publication. A physical-phone installation, actual push delivery and real staff/patient chat remain separate checks. Install over the matching existing app without uninstalling or clearing its data; fully restart updated desktop/backend source.

## Published verification — November 2, 2026

Backend source `38033f3` is live on Render deploy `dep-dbk4sgnb9u1s73cc0n0g` (4:48 PM Asia/Manila). Website/download source `1e501bd` is live on `dep-dbk4tluc6qcc73dhug0g` (4:51 PM), using the existing manual static-site deployment path after confirming no automatic deploy was queued. Desktop source `c6cadb1` and backend submodule `68803d9` are pushed to their GitHub main branches. Unrelated TV/queue edits and website local configuration/assets remain uncommitted and excluded.

At 4:52 PM, the complete public Android-emulated touch download from `https://alphastarkasiglahan.com/downloads/Alphastar-1.0.67-build68.apk` matched all 96,872,677 bytes and SHA-256 `7720a1fec20843257ec736cf42516340740834cfeebce8590ed5d7d4c21daf08`. Correct filename, Android package content type, byte ranges, Android logo and English/Tagalog version labels passed. Live HTML, chat assets, download configuration and checksum sidecar match source. Backend health, invalid-input/anonymous-access rejection for the typing routes, CORS and recent error-log checks passed without creating conversations or touching patient records. No phone installation or actual push delivery was performed.
