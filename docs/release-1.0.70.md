# Android 1.0.70 / build 71

Scope: repair encrypted Help Bot history reopening, remove Clear Chat, begin saving new messages immediately, and release matching mobile/website scrolling typing indicators. Website guest conversations still end on refresh/page exit and remain in page memory across Back/minimize. Registered mobile support transcripts remain server-saved; Help Bot history remains encrypted and patient-scoped on the device. No backend, desktop, database, Firebase or signing-key deployment is needed.

The Expo 57 Android `fromCombined` binding requires bytes. Base64 ciphertext is decoded before constructing sealed data, using the same stored format, original device key and authenticated storage-key binding. No clearing or migration is needed for intact existing records. Missing keys never cause silent key replacement over protected data. This cannot reconstruct a lost original key or previously deleted chat.

Clear Chat is removed from both the error screen and menu, including legacy saved menu actions. New messages/pending replies begin saving immediately. Composer/support drafts remain debounced, and closing/backgrounding flushes pending state. No message-count truncation or automatic expiry is introduced.

Human Chat uses the same circular system/staff/clinic avatars in its typing row. The row belongs to the message scroller and does not force a reader of older messages to the bottom. Visible nonempty drafts renew the existing private typing marker; no draft text is transmitted. The pending server-side connection-lock change is excluded from this release.

Verified artifact: `Alphastar-1.0.70-build71.apk`, 96,874,785 bytes, SHA-256 `ebff398d70b8074757e9f9795b22b4bf4eb1edbe1b0e57f129b5dae5b8d299c9`. Its actual signature/manifest, matching existing development certificate, native modules, packaged JavaScript and source map passed. All 103 build inputs were unchanged; 18 earlier named APKs were preserved. This is not production/Play Store signing approval.

The complete mobile test suite and TypeScript check passed before packaging. Strict Android-argument-contract/AES-GCM tests cover 550 Unicode messages, draft/language recovery, retry, account isolation, logout retention, all base64 padding lengths and ciphertext/key failure preservation. Website synthetic chat tests cover circular avatars, scroll behavior, draft retention, lifecycle and four widths. No real patient message or account operation is used.

Publication is pending website payload/download checks and live verification. Install over a compatible existing app without uninstalling or clearing data. No physical-phone installation, recovery or push delivery is claimed.
