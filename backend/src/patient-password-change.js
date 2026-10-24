"use strict";
const { recordPatientAudit } = require("./patient-audit");

const fail = (message, status = 400, code = "PATIENT_PASSWORD_CHANGE_INVALID") => Object.assign(new Error(message), { status, code });

// Use the existing email challenge store/rate limits, with a separate purpose
// bound to the authenticated UID. Signup/recovery codes cannot change a password.
function registerPatientPasswordChangeRoutes(app, {
  authenticate, reauthenticate, updatePassword, createChallenge, verifyChallenge,
  forgetChallenge, sendEmail, isStrongPassword, passwordRulesMessage,
  maskEmail, resendDelaySeconds, now = Date.now, audit = async () => {},
}) {
  const purpose = account => `patient_password_change_otp:${account.uid}`;
  const passwordInput = (body, account) => {
    if (account.authProviderId !== "password") throw fail("Google accounts cannot change a password in Alphastar.", 403, "PATIENT_PASSWORD_CHANGE_PROVIDER");
    if (typeof body.currentPassword !== "string" || !body.currentPassword || body.currentPassword.length > 128) throw fail("Enter your current password.");
    if (typeof body.password !== "string" || body.password.length > 128 || !isStrongPassword(body.password)) throw fail(passwordRulesMessage());
    if (body.password !== body.confirmPassword) throw fail("Your new passwords do not match.");
    if (body.password === body.currentPassword) throw fail("Choose a different password from your current password.");
  };
  const checkCurrent = async (account, currentPassword) => {
    const fresh = await reauthenticate(account, currentPassword);
    if (fresh.localId !== account.uid || !fresh.idToken) throw fail("This password belongs to a different patient account. No password was changed.", 403, "PATIENT_PASSWORD_CHANGE_ACCOUNT");
    return fresh;
  };
  const sendFailure = (res, cause) => res.status(cause.status || 503).json({ ok: false,
    code: cause.code || "PATIENT_PASSWORD_CHANGE_UNAVAILABLE",
    error: cause.status ? cause.message : "Password changes are temporarily unavailable. Please try again later.",
    ...(cause.retryAfterSeconds ? { retryAfterSeconds: cause.retryAfterSeconds } : {}),
  });

  app.post("/api/patient-auth/password-change/otp/send", async (req, res) => {
    res.set("Cache-Control", "no-store");
    let challenge;
    try {
      const account = await authenticate(req);
      const body = req.body || {};
      passwordInput(body, account);
      await checkCurrent(account, body.currentPassword);
      challenge = createChallenge({ email: account.email, metadata: { uid: account.uid }, purpose: purpose(account) });
      await sendEmail(account, challenge);
      res.json({ ok: true, challengeToken: challenge.challengeToken, expiresAt: challenge.expiresAt,
        expiresIn: Math.max(0, Math.ceil((Date.parse(challenge.expiresAt) - now()) / 1000)),
        serverNow: new Date(now()).toISOString(), maskedEmail: maskEmail(account.email), resendAfterSeconds: resendDelaySeconds,
      });
    } catch (cause) {
      if (challenge) forgetChallenge(challenge.challengeToken);
      sendFailure(res, cause);
    }
  });

  app.post("/api/patient-auth/password-change/otp/confirm", async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const account = await authenticate(req);
      const body = req.body || {};
      passwordInput(body, account);
      if (typeof body.challengeToken !== "string" || !body.challengeToken || body.challengeToken.length > 256 || typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) throw fail("Enter the complete 6-digit email verification code.");
      // Check again: a password reset between sending and confirming the email
      // code must invalidate the old current-password approval.
      const fresh = await checkCurrent(account, body.currentPassword);
      let challenge;
      try { challenge = verifyChallenge({ challengeToken: body.challengeToken, code: body.code, email: account.email, purpose: purpose(account) }); }
      catch (cause) {
        if (cause.status === 401) throw fail("Incorrect verification code. Please try again.", 400, "PATIENT_PASSWORD_CHANGE_CODE_INVALID");
        if (cause.status === 410) throw fail("This code expired or was already used. Please request a new code.", 410, "PATIENT_PASSWORD_CHANGE_CODE_EXPIRED");
        throw cause;
      }
      if (challenge.metadata?.uid !== account.uid) throw fail("This code belongs to a different patient account.", 403, "PATIENT_PASSWORD_CHANGE_ACCOUNT");
      // Verification consumes the code synchronously before the asynchronous
      // mutation, so parallel requests cannot reuse it or change another UID.
      let updated;
      try { updated = await updatePassword(fresh.idToken, body.password, account); }
      catch (cause) {
        if (cause.status) throw cause;
        // Firebase may have committed before its response was interrupted.
        throw fail("Unable to confirm the change. Please sign in using your new password.", 503, "PATIENT_PASSWORD_CHANGE_UNCONFIRMED");
      }
      if (updated.localId !== account.uid || !updated.idToken || !updated.refreshToken) throw fail("Your password may have changed. Please sign in again using your new password.", 503, "PATIENT_PASSWORD_CHANGE_UNCONFIRMED");
      await recordPatientAudit(audit, account, "patient_password_changed");
      res.json({ ok: true, localId: account.uid, idToken: updated.idToken, refreshToken: updated.refreshToken });
    } catch (cause) { sendFailure(res, cause); }
  });
}

module.exports = { registerPatientPasswordChangeRoutes };
