# Alphastar 1.0.54 / build 55 testing APK

This local build carries the chatbot updates and the two latest authenticator layout fixes over the tested 1.0.53 / build 54 source. It is a testing APK, not a public release or backend deployment.

## Included

- Terms and Conditions beside Privacy Policy in the chatbot menu. Both legal pages return to the same patient conversation and preserve its unsent question.
- English/Tagalog appointment questions such as "I have booked an appointment" and "what time?" use only that signed-in patient's loaded appointments. Requested times are not labelled as confirmed visits; missing data does not create a booking.
- SMPE guidance links to Medical Records and Medical History without inventing review decisions or interpreting medical findings.
- PIN, email OTP, authenticator/2FA and lost recovery-code help. The chatbot cannot retrieve codes, bypass two-factor protection, or change security settings.
- Accidentally pasted code values are omitted from new patient messages and staff summaries. Urgent-care guidance still takes priority when a message also contains a code.
- Removed "Step 2 of 2 / Scan and verify" from authenticator setup and retained centered, readable verification input and cursor positioning.

## Install and check

1. Install `Alphastar-1.0.54-build55-test.apk` over the compatible existing test app. Do not uninstall or clear app data if installation fails; keep recovery codes private and available.
2. Open the chatbot. Check Terms beside Privacy, open each notice, then return. Your unsent question should remain and no booking should be submitted.
3. With a designated test account, ask about an existing appointment and its time. Compare the reply with Appointment Schedule. A Pending request must remain a request, not a confirmed visit. An empty account should not invent a booking.
4. Ask how to submit or view an SMPE form, then tap its page link. Ask whether a form was submitted; the reply must not invent approval or medical clearance.
5. Ask about a forgotten PIN, Google Authenticator and lost recovery codes. The replies must explain the difference between PIN, email OTP, authenticator and recovery codes. Never enter real security codes in chat.
6. Switch English/Tagalog and repeat a short appointment follow-up. Try phone background/foreground and close/reopen chat; the typing indicator must finish normally.
7. Inspect authenticator QR/manual-key layout and verification input on the device, including when the keyboard is visible. This build does not relax server authentication checks.

## Release limits

The matching Google-linked authenticator turn-off backend changes remain unpublished, as documented for build 54. An older backend may report that a clinic backend update is needed and must keep protection ON. This APK does not implement silent Google reconfirmation after the recent-login window expires, change enrollment retry/cancellation timers, or deploy security policy changes.

Other pending PIN recovery-layout, SMPE/backend and home-service/queue work is not added by this build. The larger public website chatbot is a separate local website change; building this APK does not publish the website.

Existing development-certificate signing is retained for update compatibility. Physical-device checks and the separate dependency-security review remain required before wider patient rollout. No real patient data, email, Firebase rules, IAM permissions, billing or server secrets are changed by this build.
