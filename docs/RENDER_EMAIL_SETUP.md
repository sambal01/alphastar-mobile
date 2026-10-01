# OTP email on free Render (Brevo)

Free Render services block SMTP ports 25, 465, and 587. A Gmail app password
does not remove that restriction. This backend now supports Brevo's HTTPS API
for signup verification and password-reset emails; Firebase remains the account
and database service.

## Configure the sender

1. Create a Brevo account and select the Free plan if it meets your needs.
2. In Brevo, open Settings > Senders, Domains & Dedicated IPs > Senders.
   Add **Alphastar Laboratory** with an address you control. Complete sender
   verification. Follow any domain-authentication or transactional-account
   activation requirements shown by Brevo. Prefer a clinic-owned domain.
3. Open SMTP & API > API Keys and generate a new API key. This is **not** a
   Gmail password or a Brevo SMTP key. Keep it private.

## Configure Render

Open the existing `alphastar-mobile` web service > Environment > Edit and add:

| Key | Value |
| --- | --- |
| `EMAIL_PROVIDER` | `brevo` |
| `BREVO_API_KEY` | Your private Brevo API key |
| `EMAIL_FROM_ADDRESS` | The exact sender email verified in Brevo |
| `EMAIL_FROM_NAME` | `Alphastar Laboratory` |

Keep your existing Firebase settings and `AUTH_CHALLENGE_SECRET`. Never put
these secrets into `EXPO_PUBLIC_*`, the APK, a screenshot, or GitHub. SMTP
settings are ignored when `EMAIL_PROVIDER=brevo`.

Deploy the backend revision containing `backend/src/email-delivery.js` through
your private GitHub repository, then choose **Save, rebuild, and deploy** in
Render. Local edits alone do not update the live service.

## Verify

1. Wait for Render to show the new deploy as Live.
2. Using a patient test email that you own, request signup OTP once. Check the
   inbox and spam folder, then enter the code in the APK. Never post the OTP.
3. Test Forgot password with an existing patient test account.
4. Check Brevo Transactional logs if the message is not delivered. A successful
   API response means accepted for delivery, not guaranteed inbox arrival.
   Check sender verification, account activation, daily quota, and bounces.
5. If Render logs `Brevo email delivery rejected (HTTP 401)`, check the API key;
   for 400/403, check sender/account configuration; for 429, check sending limits.
   The API never returns raw provider errors or keys to patients.

This setup has not sent a live test email until you supply the server-side
credentials. Free plans have sending limits; do not upgrade or add payment
details unless you choose to. Also note that the backend's local OTP challenge
store is not durable across Render restarts, so an in-progress code may need to
be requested again after a deployment/restart.

Sources: [Render free-service limits](https://render.com/docs/free),
[Brevo sender setup](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email),
[Brevo API keys](https://developers.brevo.com/docs/api-key-authentication),
[Brevo transactional API](https://developers.brevo.com/reference/send-transac-email),
[Brevo plan limits](https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans).
