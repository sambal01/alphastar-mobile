"use strict";
const { recordPatientAudit } = require("./patient-audit");

function registerPatientAuthenticatorRoutes(app, { service, authenticate, reauthenticate, issueSession, verifyFirstFactor,
  audit = async () => {}, now = Date.now, onError = details => console.error("Patient authenticator request failed.", details) }) {
  function recentGoogleSignIn(account) {
    // authenticate() has already checked the token signature, revocation, UID,
    // provider and account access. Never trust an unverified client timestamp
    // or iat: refreshing an old session does not make its login recent.
    const authTime = account.decoded?.auth_time;
    const seconds = Math.floor(now() / 1000);
    if (account.authProviderId !== "google.com" || account.decoded?.firebase?.sign_in_provider !== "google.com" ||
        account.decoded?.uid !== account.uid || !Number.isSafeInteger(authTime) || authTime <= 0 ||
        authTime > seconds || seconds - authTime > 300) {
      throw Object.assign(new Error("For your security, sign in to Alphastar again, then open authenticator setup within 5 minutes. You will not need a second Google sign-in popup during setup."),
        { status: 428, code: "PATIENT_AUTHENTICATOR_RECENT_LOGIN_REQUIRED" });
    }
  }
  function sendFailure(res, cause, action, stage) {
    const status = Number.isInteger(cause?.status) && cause.status >= 400 && cause.status <= 599 ? cause.status : 503;
    const known = /^PATIENT_[A-Z0-9_]{1,80}$/.test(cause?.code || "");
    const reasons = { "7": "permission-denied", PERMISSION_DENIED: "permission-denied", "permission-denied": "permission-denied",
      "database/permission-denied": "permission-denied", "auth/insufficient-permission": "permission-denied",
      "5": "not-found", NOT_FOUND: "not-found", "14": "unavailable", UNAVAILABLE: "unavailable",
      "4": "timeout", DEADLINE_EXCEEDED: "timeout", ETIMEDOUT: "timeout", ECONNRESET: "connection-reset" };
    const reason = value => Object.hasOwn(reasons, value) ? reasons[value] : undefined;
    if (status >= 500) onError({ action, stage,
      reason: reason(cause?.cause?.code) || reason(cause?.code) || "unexpected",
      errorClass: ["TypeError", "ReferenceError", "RangeError"].includes(cause?.name) ? cause.name : "Error" });
    const fallback = stage === "setup-storage" ? "Unable to generate your QR code because the clinic's security storage is unavailable. Please try again."
      : stage === "session-issue" && action === "enable" ? "Your security update was saved, but sign-in could not finish. Keep this setup open and tap Verify again."
      : stage === "session-issue" ? "Unable to finish secure sign-in. Please sign in again."
      : status === 401 ? "Your sign-in expired. Please sign in again."
      : status < 500 ? "Confirm your current account details and try again."
      : "The clinic's security service could not finish this request. Please try again.";
    return res.status(status).json({ ok: false, code: known ? cause.code : "PATIENT_AUTHENTICATOR_UNAVAILABLE",
      error: known ? cause.message : fallback });
  }
  const route = (action, run) => app.post(`/api/patient-auth/authenticator/${action}`, async (req, res) => {
    res.set("Cache-Control", "no-store");
    let stage = "authenticate";
    try {
      if (["verify", "enable", "disable"].includes(action) && (typeof req.body?.code !== "string" || req.body.code.length < 1 || req.body.code.length > 35)) {
        throw Object.assign(new Error("Enter a current authenticator code or an unused recovery code."), { status: 400, code: "PATIENT_AUTHENTICATOR_INVALID" });
      }
      res.json({ ok: true, ...await run(req, value => { stage = value; }) });
    }
    catch (cause) { sendFailure(res, cause, action, stage); }
  });
  route("status", async (req, stage) => {
    const account = await authenticate(req);
    stage("policy-status");
    return service.status(account);
  });
  route("setup", async (req, stage) => {
    const account = await authenticate(req);
    if (account.user?.emailVerified !== true && account.authProviderId !== "google.com") {
      throw Object.assign(new Error("Verify your account email before adding an authenticator. Please contact the clinic if your verified email is not recognized."), { status: 403, code: "PATIENT_AUTHENTICATOR_EMAIL_UNVERIFIED" });
    }
    stage("account-confirmation");
    if (req.body?.useRecentSignIn === true) recentGoogleSignIn(account);
    else await reauthenticate(account, req.body || {});
    stage("setup-storage");
    return service.setup(account);
  });
  route("enable", async (req, stage) => {
    const account = await authenticate(req);
    stage("policy-update");
    const result = await service.enable(account, req.body?.setupToken, req.body?.code);
    await recordPatientAudit(audit, account, "patient_authenticator_enabled", { eventKey: result.revision });
    stage("session-issue");
    const { authTime: _authTime, ...session } = await issueSession(account, result.revision);
    return { ...result, session };
  });
  route("disable", async (req, stage) => {
    const account = await authenticate(req);
    if (req.body?.useCurrentSession === true) {
      stage("policy-update");
      // The service atomically binds the existing verified MFA session and a
      // fresh enrolled factor to this operation. Never accept a session alone.
      const result = await service.disable(account, req.body?.operationToken, req.body?.code, { useCurrentSession: true });
      await recordPatientAudit(audit, account, "patient_authenticator_disabled", { eventKey: result.revision });
      return { ...result, reuseSession: true };
    }
    stage("account-confirmation");
    const fresh = await reauthenticate(account, req.body || {});
    stage("policy-update");
    const result = await service.disable(account, req.body?.operationToken, req.body?.code);
    await recordPatientAudit(audit, account, "patient_authenticator_disabled", { eventKey: result.revision });
    return { ...result, session: { authProviderId: account.authProviderId, email: account.email, uid: account.uid,
      idToken: fresh.idToken, refreshToken: fresh.refreshToken } };
  });
  route("verify", async (req, stage) => {
    stage("verify-code");
    const verified = await service.verify(req.body?.challengeToken, req.body?.code);
    // Check revocation, provider and patient status again AFTER consuming the
    // challenge. Neither a reset password nor an inactive account can finish it.
    stage("verify-account");
    const account = await verifyFirstFactor(verified);
    stage("session-issue");
    const { authTime, ...session } = await issueSession(account, verified.revision);
    await recordPatientAudit(audit, { ...account, authTime }, "patient_login", { verification: "two_factor" });
    return { session };
  });
}

module.exports = { registerPatientAuthenticatorRoutes };
