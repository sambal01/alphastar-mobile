# Android 1.0.70 / build 71

Scope: repair encrypted Help Bot history reopening, remove Clear Chat, begin saving new messages immediately, and release matching mobile/website scrolling typing indicators. Website guest conversations still end on refresh/page exit and remain in page memory across Back/minimize. Registered mobile support transcripts remain server-saved; Help Bot history remains encrypted and patient-scoped on the device. No backend, desktop, database, Firebase or signing-key deployment is needed.

The Expo 57 Android `fromCombined` binding requires bytes. Base64 ciphertext is decoded before constructing sealed data, using the same stored format, original device key and authenticated storage-key binding. No clearing or migration is needed for intact existing records. Missing keys never cause silent key replacement over protected data. This cannot reconstruct a lost original key or previously deleted chat.

Clear Chat is removed from both the error screen and menu, including legacy saved menu actions. New messages/pending replies begin saving immediately. Composer/support drafts remain debounced, and closing/backgrounding flushes pending state. No message-count truncation or automatic expiry is introduced.

Human Chat uses the same circular system/staff/clinic avatars in its typing row. The row belongs to the message scroller and does not force a reader of older messages to the bottom. Visible nonempty drafts renew the existing private typing marker; no draft text is transmitted. The pending server-side connection-lock change is excluded from this release.

Verified artifact: `Alphastar-1.0.70-build71.apk`, 96,874,785 bytes, SHA-256 `ebff398d70b8074757e9f9795b22b4bf4eb1edbe1b0e57f129b5dae5b8d299c9`. Its actual signature/manifest, matching existing development certificate, native modules, packaged JavaScript and source map passed. All 103 build inputs were unchanged; 18 earlier named APKs were preserved. This is not production/Play Store signing approval.

The complete mobile test suite and TypeScript check passed before packaging. Strict Android-argument-contract/AES-GCM tests cover 550 Unicode messages, draft/language recovery, retry, account isolation, logout retention, all base64 padding lengths and ciphertext/key failure preservation. Website synthetic chat tests cover circular avatars, scroll behavior, draft retention, lifecycle and four widths. No real patient message or account operation is used.

## Published checkpoint — November 3, 2026

- Mobile source `a09cb291387b4d2f07a56c049166a5e18a258abf` is pushed to the existing GitHub `master` branch with a Render skip marker. No mobile backend deployment is included.
- Website/download source `812f21ce28539b484c58f890d5e8e2b88c167d7e` is live on Render deploy `dep-dbkgsfgu01pc73agihb0`, completed at 6:27 AM Asia/Manila. No automatic deploy appeared after the earlier push; one manual API deployment published the prepared source without changing service settings.
- At 6:34 AM Asia/Manila (`2026-11-02T22:34:01.419Z`), a complete custom-domain Android-emulated touch download matched all 96,874,785 bytes and the SHA-256 above. Filename, Android content type, byte ranges, logo and English/Tagalog version labels passed with no browser errors.
- Live HTML, chat CSS/JavaScript, download configuration, metadata and checksum sidecar match the tested Git source at both the Render origin and custom domain. The first custom-domain check encountered an older cached configuration with a 300-second shared-cache lifetime; it passed after normal cache expiry, without another deploy or data clearing.
- Isolated payload tests passed before publication, verifying 59 earlier public baseline assets and excluding unrelated footer/menu, local Firebase configuration and image edits. Pending backend connection-lock changes remain local.

[Download Android 1.0.70/build 71](https://alphastarkasiglahan.com/downloads/Alphastar-1.0.70-build71.apk). Install over a compatible existing app without uninstalling or clearing data. No real patient conversation/account operation, physical-phone installation, recovery or push delivery is claimed.
