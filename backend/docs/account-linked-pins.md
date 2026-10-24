# Account-linked patient PIN rollout

The new APK uses authenticated account PIN endpoints. Deploy and enable the
backend **before distributing this APK**; the old APK can stay installed while
the backend is updated. Source changes do not change Render or Firebase.

1. Back up patient data and deploy the updated backend (including
   `src/patient-account-pin.js`). Keep the existing provider-separation rollout
   order in `separate-patient-accounts.md`.
2. In Render secrets set `PATIENT_ACCOUNT_PIN_ENABLED=true` and
   `PATIENT_PIN_PEPPER` to a cryptographically random 32-byte hex value (64 hex
   characters). Generate it locally using Node crypto, copy it into Render,
   and keep a separate secure backup. Never put it in `EXPO_PUBLIC_*`, Git,
   screenshots, the APK, patient profiles, logs, or database exports.
3. Deploy the database rules and backend, then install the newly built APK over
   the existing app without uninstalling or clearing its data.
4. Sign in and enter the existing device PIN correctly once. If no account PIN
   exists, this verifies the old device PIN before linking it to the account.
   Only after this migration can the same PIN survive clearing data/reinstall.
5. If the old device PIN is already gone, or corrupt/locked, use Forgot PIN,
   verify the email code, and set a PIN once. The old PIN cannot be recovered
   retroactively from erased device data.
6. With test accounts, verify reinstall/clear-data and both providers, incorrect
   attempts, email recovery, and resetting on one device followed by logging in
   on another. Do not erase a real patient's app data to test migration.

## Security and behavior

- The PIN is an app access gate after Firebase login, not a replacement for
  Firebase authentication or server-side authorization of medical records.
- The owner comes from a revocation-checked Firebase token and account role,
  never from a client UID/email. UID and provider are both bound to the verifier.
- Firebase Admin stores a random salt and PBKDF2-HMAC-SHA256 (600,000 iterations)
  verifier protected by HMAC-SHA256 with the server-only pepper. The raw PIN is
  sent only in an HTTPS request, never saved or logged. API responses do not
  expose the salt/verifier. TLS must terminate at a trusted Render proxy.
- Root client reads and writes are denied. Staff reads are granted on the
  clinic-data collections rather than at the root, so `patientAccountPins`,
  `patientProviderIdentities`, `emailRegistry` and `socialAccounts` stay
  backend-only. Firebase Admin bypasses these rules; ordinary patient and
  staff/admin-token clients cannot read or write these internal records.
  The server-only pepper remains essential protection against offline
  enumeration of the one-million-value PIN space if an Admin export is exposed.
- Live legacy rules that grant root access to every signed-in user must not
  remain in place during PIN rollout. A child deny cannot override them.
  Test the staff website against the replacement rules before rollout. It
  must read allowed collections, not the entire root database or internal
  identity registries. Rules do not delete existing database data.
- Ten failed attempts require email recovery. From five attempts there is an
  increasing delay. Attempts are durable RTDB transactions with a per-account
  in-flight reservation; restarting the backend/reinstalling cannot clear them.
- Reset grants last five minutes, are UID/provider-bound, and are consumed in
  the same transaction that replaces the PIN. A reset invalidates the previous
  PIN on all devices; it does not force-close an already-unlocked session.
- The new APK requires an internet connection for each PIN unlock. It never
  falls back to a cached old PIN on backend/connection failure. Device hashes
  remain only as a legacy migration aid and local cache.
- New PIN enrollment requires a Firebase authentication time within five
  minutes. Re-sign in if a legacy enrollment is attempted from an old saved
  session. An existing account PIN cannot be overwritten by enrollment.
- Preserve the pepper across deploys. Rotation/loss requires affected patients
  to use email recovery; it must not be automatically regenerated on restart.
- Do not roll patients back to an old APK after remote PIN reset: old versions
  still use independent local PINs. Upgrade all devices used by a patient.

The implementation and tests are local until deployed. Do not publish this APK
as ready for patients while account PIN configuration is still disabled.

## Security Settings update (v1.0.14 / build 15)

- Profile > Account > Security Settings contains Change PIN and Change password.
- Deploy the updated `src/patient-account-pin.js` before distributing this APK.
  No additional secret or Firebase rules change is needed if account-linked
  PINs are already enabled. Preserve the existing pepper.
- `POST /api/patient-auth/pin/beginChange` checks the current PIN using the same
  durable attempt limits as login. Only a successful check creates a five-minute
  change approval. Its hashed value is bound to the UID/provider and PIN revision.
- `POST /api/patient-auth/pin/change` consumes that approval and replaces the PIN
  atomically. Recovery, a competing change, or a new approval invalidates the
  earlier approval. Ordinary PIN verification never creates change permission.
- Change-password reauthentication must return the signed-in patient UID before
  calling Firebase's password-update endpoint. Replacement tokens are saved
  before success is shown. Background refresh is suspended during that operation
  so an old refresh cannot overwrite the replacement session.
- Google passwords remain managed by Google Account settings. This feature does
  not link or merge separate Google and password patient accounts.
- PINs, passwords and change approvals are held in memory only and are not part
  of saved form drafts. Test both providers, confirmation mismatches, wrong
  credentials, expiry, loss of network, and background/lock behavior before
  distributing the APK to patients.
