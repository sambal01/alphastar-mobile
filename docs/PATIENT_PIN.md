# Patient PIN (Android and iOS app)

The six-digit PIN is a **per-patient, per-device app lock**, not a replacement
for Firebase authentication and not a server-side second authentication factor.
The web login is unchanged. Never send the PIN in email, logs, API requests,
Firebase records, or Render environment variables.

## Patient flows

- Email signup: fill details → verify email OTP → Create your PIN → Confirm
  your PIN → account creation and welcome email attempt → success popup → OK
  → regular login → PIN login → Home.
- Google signup: authenticate with Google → complete patient details → Create
  your PIN → Confirm your PIN → account completion and welcome email attempt
  → success popup → OK → PIN login → Home.
- Existing patients: sign in normally. If this device has no PIN for that UID,
  create and confirm one, then go directly to Home after it is saved. Otherwise enter the
  previously chosen PIN. Different accounts do not share PIN records.
- A saved native session always opens behind PIN login on a cold start. After
  ten minutes without interaction (including time in the background), the app
  locks again. Returning sooner keeps the current session. App content is
  covered while the application is inactive/backgrounded.
- Forgot PIN: sign out of the locked session, then authenticate again with the
  same account's password or Google account to create a replacement PIN.
  Confirming the replacement opens Home without asking for that PIN again.
  Password recovery remains available through its existing email OTP flow.
  Signing in as a different patient never resets the original patient's PIN.
- Log out returns to normal login. It removes the saved auth session, not the
  patient's PIN or their failed-attempt counter.

## Storage and limitations

Native session credentials and salted PIN verifiers use Expo SecureStore
(Android Keystore / iOS Keychain). The PIN is derived using PBKDF2-HMAC-SHA256,
600,000 iterations and a random 32-byte salt. Plain PIN digits exist only
temporarily in process memory while entering/confirming them. Keypad dots never
reveal digits. Installed builds derive the verifier using the operating system's
PBKDF2 implementation on a native background thread, rather than performing
600,000 rounds in JavaScript. The algorithm, iteration count and verifier format
are unchanged, so existing PINs continue working without a reset. Expo Go and
older development clients and Android 7 retain the slower JavaScript compatibility
fallback (Android's SHA-256 PBKDF2 provider requires Android 8 or newer).
Native errors fail closed and do not launch another hashing attempt.

Five incorrect attempts trigger a persisted 30-second cooldown; further failures
increase it. Ten failures require primary-account reauthentication via Forgot
PIN. Restarting the app or logging out does not reset these restrictions.
Storage errors fail closed. SecureStore backup rules exclude device-bound keys.
Existing unencrypted saved login sessions are removed on upgrade and require
one fresh login. This app lock does not encrypt all existing patient caches or
protect against a rooted device / modified application. Firebase and backend
authorization remain the authority for access to clinical records.

Uninstalling/clearing app data can remove the Android PIN. iOS Keychain items
may survive reinstall. A newly installed device requires primary authentication
before creating a PIN; it does not share another device's PIN.

## Deployment

1. Build/install a new APK: this adds native SecureStore and Crypto modules;
   and the local `modules/alphastar-pin-crypto` module; updating GitHub/Render
   alone cannot update an installed APK. Install over the existing app to retain
   its PIN; do not uninstall or clear data just to update it.
2. Deploy the updated backend for the Google welcome-email addition. Existing
   email signup already sends its welcome email; the mobile app now waits until
   PIN confirmation to call account creation.
3. Keep the existing Brevo sender/API configuration. No new Render secret or
   Firebase billing setup is needed for PIN locking. Mail delivery failure does
   not undo an already-created account. Welcome email attempts are not proof
   of inbox delivery; check the provider logs if needed.

## Verification

Run `node --test test/patient-pin*.test.cjs`, `npm run verify`, and the existing
signup/auth suites. On a physical device test both signup methods, mismatched
confirmation, a wrong PIN, Forgot PIN with both login methods, account switching,
cold restart, return before/after ten minutes, and foreground idle locking.
Also test Android Back, large accessibility text, and small displays. PIN screens
scroll when needed rather than clipping the keypad or recovery links.
