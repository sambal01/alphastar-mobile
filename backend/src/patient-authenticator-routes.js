"use strict";

function registerPatientAuthenticatorRoutes(app, { service, authenticate, reauthenticate, issueSession, verifyFirstFactor }) {
  const sendFailure = (res, cause) => res.status(cause.status || 503).json({ ok: false,
    code: cause.code || "PATIENT_AUTHENTICATOR_UNAVAILABLE",
    error: cause.status ? cause.message : "Authenticator verification is temporarily unavailable. Please try again.",
  });
  const route = (action, run) => app.post(`/api/patient-auth/authenticator/${action}`, async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      if (["verify", "enable", "disable"].includes(action) && (typeof req.body?.code !== "string" || req.body.code.length < 1 || req.body.code.length > 35)) {
        throw Object.assign(new Error("Enter a current authenticator code or an unused recovery code."), { status: 400 });
      }
      res.json({ ok: true, ...await run(req) });
    }
    catch (cause) { sendFailure(res, cause); }
  });
  route("status", async req => service.status(await authenticate(req)));
  route("setup", async req => {
    const account = await authenticate(req);
    if (account.user?.emailVerified !== true && account.authProviderId !== "google.com") {
      throw Object.assign(new Error("Verify your account email before adding an authenticator. Please contact the clinic if your verified email is not recognized."), { status: 403, code: "PATIENT_AUTHENTICATOR_EMAIL_UNVERIFIED" });
    }
    await reauthenticate(account, req.body || {});
    return service.setup(account);
  });
  route("enable", async req => {
    const account = await authenticate(req);
    const result = await service.enable(account, req.body?.setupToken, req.body?.code);
    return { ...result, session: await issueSession(account, result.revision) };
  });
  route("disable", async req => {
    const account = await authenticate(req);
    const fresh = await reauthenticate(account, req.body || {});
    const result = await service.disable(account, req.body?.operationToken, req.body?.code);
    return { ...result, session: { authProviderId: account.authProviderId, email: account.email, uid: account.uid,
      idToken: fresh.idToken, refreshToken: fresh.refreshToken } };
  });
  route("verify", async req => {
    const verified = await service.verify(req.body?.challengeToken, req.body?.code);
    // Check revocation, provider and patient status again AFTER consuming the
    // challenge. Neither a reset password nor an inactive account can finish it.
    const account = await verifyFirstFactor(verified);
    return { session: await issueSession(account, verified.revision) };
  });
}

module.exports = { registerPatientAuthenticatorRoutes };
