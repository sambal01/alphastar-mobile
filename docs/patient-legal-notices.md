# Patient legal notices — clinic review before release

The Privacy Policy and Terms and Conditions are maintained in
`src/lib/legalNotices.ts`. They describe the inspected mobile implementation,
not another provider's agreement. Content updated: November 5, 2026.

This implementation adds readable notices. It does **not** create a consent
checkbox, record acceptance, change charges, impose indemnities, or waive rights.
The clinic should approve the wording before distributing a new APK.

## Facts checked in the code

- Home-service requests, confirmation/status, cancellation and rescheduling.
- SMAPE and MAPE submissions, review/history, editing where permitted, and printing.
- Google versus email/password accounts; email verification; account PINs;
  ten-minute inactivity gate; brief app-switch page restoration.
- Patient-scoped device drafts, encrypted native draft storage, seven-day
  recovery window checked on read, and logout cleanup attempts.
- `cache.ts` uses AsyncStorage for patient data: do not claim all device copies
  are encrypted. Server-side record deletion is not implemented by logging out.
- Built-in Help Bot, English/Tagalog, patient-scoped encrypted device chat history
  with no automatic expiry, logout persistence and no Clear Chat control;
  no cloud synchronization or plaintext storage fallback.
  My Schedule drafts are reviewed and copied by the patient, never sent automatically.
- Native Alphastar Staff Support shares the registered patient's account name,
  email and patient identifier with authorized staff. Messages are saved through
  the Firebase/Render backend and can be resumed from the same patient account.
  Ending a conversation does not delete its transcript. Staff-chat feedback is
  optional and available to authorized staff, unlike device-local Help Bot feedback.
- Public website guest support uses name/email/explicit support consent and a
  private token held by the current page. Refresh/page exit requests session end;
  loss of connectivity can also end a guest session. It is not account-linked
  recovery. See the website-specific sections in the generated public notices.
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
- [Render Privacy Policy](https://render.com/privacy).

## November 5 website publication scope

The website's English notices and reviewed Tagalog translations are generated
from this source revision. This policy-only publication does not rebuild or
relabel the existing Android APK. In-app wording changes take effect in a future
app build; the described chat functionality already exists in version 1.0.78.

Do not treat this plain-language draft as a legal compliance certification.
