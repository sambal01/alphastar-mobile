# Patient legal notices — clinic review before release

The Privacy Policy and Terms and Conditions are maintained in
`src/lib/legalNotices.ts`. They describe the inspected mobile implementation,
not Globe's telecommunications agreement. Content updated: October 29, 2026.

This implementation adds readable notices. It does **not** create a consent
checkbox, record acceptance, change charges, impose indemnities, or waive rights.
The clinic should approve the wording before distributing a new APK.

## Facts checked in the code

- Home-service requests, confirmation/status, cancellation and rescheduling.
- SMPE submissions, review/history, editing where permitted, and printing.
- Google versus email/password accounts; email verification; account PINs;
  ten-minute inactivity gate; brief app-switch page restoration.
- Patient-scoped device drafts, encrypted native draft storage, seven-day
  recovery window checked on read, and logout cleanup attempts.
- `cache.ts` uses AsyncStorage for patient data: do not claim all device copies
  are encrypted. Server-side record deletion is not implemented by logging out.
- Built-in Help Bot, English/Tagalog, patient-scoped encrypted device chat history
  with no automatic expiry, logout persistence and an explicit Clear Chat control;
  no cloud synchronization or plaintext storage fallback. Explicit tawk.to
  Agent Support shares only the patient identifier through a signed session.
  My Schedule drafts are reviewed and copied by the patient, never sent automatically.
- Firebase authentication/data/files, Render backend, SMTP delivery, public
  PSGC location-list lookups, and external links.

## Clinic decisions still requiring confirmation

1. Confirm the legal operator/controller name and the accountable privacy
   contact. The displayed existing clinic email is a general contact, not an
   invented dedicated DPO address.
2. Approve the lawful basis and consent process for health data and guardians.
3. Specify server-record, support-log, security-log, and backup retention
   schedules and a verified deletion/account-closure process. No arbitrary
   retention period or instant-deletion promise is stated in the app.
4. Confirm the actual production provider configuration, access permissions,
   processor agreements, international processing safeguards, and breach
   response arrangements.
5. Confirm current fees, coverage, cancellation/refund conditions, and any
   formal terms acceptance/version history required for clinic use.

## Primary references

- [National Privacy Commission — Data Privacy Act of 2012](https://privacy.gov.ph/data-privacy-act/): Sections 11–13, 16, 18, and 20.
- [Firebase privacy information](https://firebase.google.com/support/privacy).
- [tawk.to Privacy Policy](https://www.tawk.to/privacy-policy/).

Do not treat this plain-language draft as a legal compliance certification.
