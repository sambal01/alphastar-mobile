"use strict";

const crypto = require("node:crypto");
const OTPAuth = require("otpauth");
const { transactionWithLiveSnapshot } = require("./realtime-transaction");
const fail = (message, status = 400, code = "PATIENT_AUTHENTICATOR_INVALID") => Object.assign(new Error(message), { status, code });
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const random = () => crypto.randomBytes(32).toString("hex");
const safeUid = uid => typeof uid === "string" && /^[A-Za-z0-9:_-]{1,128}$/.test(uid);
const providers = new Set(["password", "google.com"]);
const expired = () => fail("This verification expired. Sign in again to get a new request.", 410, "PATIENT_AUTHENTICATOR_EXPIRED");

async function writePatientAuthenticatorPolicy(firestore, uid, policy) {
  if (!safeUid(uid) || !Number.isSafeInteger(policy.generation) || policy.generation < 1) throw fail("Invalid security policy.", 503);
  const ref = firestore.doc(`patientSecurity/${uid}`);
  return firestore.runTransaction(async transaction => {
    const previous = (await transaction.get(ref)).data();
    // A delayed duplicate of an older transition must never restore old proof
    // or block a newer policy. Within a generation, ready cannot become blocked.
    if (previous && (previous.generation > policy.generation ||
        (previous.generation === policy.generation && previous.blocked === false && policy.blocked === true))) return false;
    transaction.set(ref, policy); return true;
  });
}

function createPatientAuthenticator({ getDatabase, writePolicy, encryptionKey, enabled = false, now = Date.now,
  transact = transactionWithLiveSnapshot, generateSecret = () => new OTPAuth.Secret({ size: 20 }).base32 }) {
  const available = enabled && /^[a-f0-9]{64}$/i.test(encryptionKey || "");
  function key(purpose) {
    return Buffer.from(crypto.hkdfSync("sha256", Buffer.from(encryptionKey, "hex"), Buffer.alloc(0), `alphastar-authenticator:v1:${purpose}`, 32));
  }
  function ready(enrollment = false) {
    if (!/^[a-f0-9]{64}$/i.test(encryptionKey || "") || (enrollment && !enabled)) {
      throw fail("Authenticator setup is not available yet. Your current sign-in has not changed.", 503, "PATIENT_AUTHENTICATOR_UNAVAILABLE");
    }
  }
  function ref(uid) {
    if (!safeUid(uid)) throw fail("Sign in with your original patient account.", 401);
    return getDatabase().ref(`patientAuthenticator/${uid}`);
  }
  function checked(row) {
    if (row == null) return { version: 1, enabled: false, revision: "none", failures: 0, blockedUntil: 0 };
    if (row.version !== 1 || typeof row.enabled !== "boolean" || typeof row.revision !== "string" ||
        !Number.isSafeInteger(row.failures) || row.failures < 0 || !Number.isFinite(row.blockedUntil) ||
        (row.enabled && (!providers.has(row.provider) || !row.secret))) {
      throw fail("Your security settings could not be checked. Please try again later.", 503, "PATIENT_AUTHENTICATOR_STATE_INVALID");
    }
    return row;
  }
  function seal(uid, value) {
    ready();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key("encryption"), iv);
    cipher.setAAD(Buffer.from(`alphastar-authenticator:v1:${uid}`));
    const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
    return [iv, cipher.getAuthTag(), data].map(part => part.toString("base64")).join(".");
  }
  function open(uid, value) {
    ready();
    try {
      const [iv, tag, data] = String(value).split(".").map(part => Buffer.from(part, "base64"));
      if (iv.length !== 12 || tag.length !== 16 || !data.length) throw Error();
      const cipher = crypto.createDecipheriv("aes-256-gcm", key("encryption"), iv);
      cipher.setAAD(Buffer.from(`alphastar-authenticator:v1:${uid}`)); cipher.setAuthTag(tag);
      return JSON.parse(Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8"));
    } catch { throw fail("Your authenticator could not be checked. Please contact the clinic for secure recovery.", 503, "PATIENT_AUTHENTICATOR_KEY_INVALID"); }
  }
  function totp(secret, email = "Patient") {
    return new OTPAuth.TOTP({ issuer: "Alphastar", label: email, algorithm: "SHA1", digits: 6, period: 30, secret: OTPAuth.Secret.fromBase32(secret) });
  }
  function codeCounter(secret, code) {
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
    const delta = totp(secret).validate({ token: code, timestamp: now(), window: 1 });
    return delta == null ? null : Math.floor(now() / 30000) + delta;
  }
  function backupHash(uid, code) {
    ready();
    return crypto.createHmac("sha256", key("recovery"))
      .update(`recovery:v1:${uid}:${code}`).digest("hex");
  }
  function proof(row, uid, code, secret = open(uid, row.secret).secret, recovery = true) {
    const counter = codeCounter(secret, code);
    if (counter != null && counter > (row.lastCounter ?? -1)) return { ...row, lastCounter: counter, failures: 0, blockedUntil: 0 };
    const normalized = typeof code === "string" ? code.replace(/-/g, "").toLowerCase() : "";
    if (recovery && /^[a-f0-9]{32}$/.test(normalized)) {
      const expected = backupHash(uid, normalized);
      const codes = Object.values(row.recoveryHashes || {});
      const index = codes.findIndex(value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value) &&
        crypto.timingSafeEqual(Buffer.from(value, "hex"), Buffer.from(expected, "hex")));
      if (index >= 0) return { ...row, recoveryHashes: codes.filter((_, i) => i !== index), failures: 0, blockedUntil: 0 };
    }
    return null;
  }
  function unlocked(row) {
    if (row.blockedUntil > now()) throw fail("Too many attempts. Please wait before trying again.", 429, "PATIENT_AUTHENTICATOR_RATE_LIMITED");
  }
  function incorrect(row) {
    const failures = row.failures + 1;
    return { ...row, failures, blockedUntil: failures >= 5 ? now() + Math.min(900000, 30000 * 2 ** Math.min(5, failures - 5)) : 0 };
  }
  async function read(uid) { return checked((await ref(uid).get()).val()); }
  async function resume(uid) {
    let row = await read(uid);
    // An interrupted operation was already authorized by BOTH factors before
    // its intent was persisted. A fresh first-factor login may finish that
    // same intent, but can never create or substitute a new operation.
    if (row.transition) { await finishTransition(uid, row.transition.hash); row = await read(uid); }
    return row;
  }
  async function assertAccess(decoded) {
    const row = await read(decoded.uid);
    if (row.transition || (row.enabled && (decoded.firebase?.sign_in_provider !== "custom" ||
        decoded.alphastarMfaRevision !== row.revision || decoded.alphastarMfaProvider !== row.provider))) {
      throw fail("Complete authenticator verification by signing in again.", 401, "PATIENT_AUTHENTICATOR_REQUIRED");
    }
    return row;
  }
  // Cross-database writes intentionally block access until BOTH rule policies
  // agree. Retrying the same opaque operation completes an interrupted update.
  async function writePolicySafely(uid, policy) {
    try { await writePolicy(uid, policy); }
    catch (cause) {
      const error = fail("The clinic's security database could not finish this update. Keep this screen open and retry the same verification after the connection or database permissions are restored.",
        503, "PATIENT_AUTHENTICATOR_POLICY_UNAVAILABLE");
      Object.defineProperty(error, "cause", { value: cause });
      throw error;
    }
  }
  async function finishTransition(uid, operationHash) {
    let row = await read(uid);
    if (!row.transition) {
      if (row.receipt?.hash !== operationHash || row.receipt.expiresAt <= now()) throw expired();
      return open(uid, row.receipt.result);
    }
    const operation = row.transition;
    if (operation.hash !== operationHash) throw fail("Another security update is still finishing. Retry that update first.", 409);
    await writePolicySafely(uid, { enabled: operation.next.enabled, revision: operation.next.revision, generation: operation.next.generation, provider: operation.next.provider || null, blocked: true });
    const applied = await transact(ref(uid), current => {
      current = checked(current);
      if (current.transition?.hash !== operationHash) return;
      return { ...current, ...operation.next, ...(!operation.next.enabled ? { secret: null, provider: null, recoveryHashes: null } : {}) };
    });
    if (!applied.committed) {
      const current = await read(uid);
      if (!current.transition && current.receipt?.hash === operationHash && current.revision === operation.next.revision) return open(uid, current.receipt.result);
      throw fail("Your security update is still finishing. Please retry it.", 503);
    }
    await writePolicySafely(uid, { enabled: operation.next.enabled, revision: operation.next.revision, generation: operation.next.generation, provider: operation.next.provider || null, blocked: false });
    const committed = await transact(ref(uid), current => {
      current = checked(current);
      if (current.transition?.hash !== operationHash) return;
      const { transition, pending, logins, ...next } = current;
      return { ...next, receipt: { hash: operationHash, expiresAt: now() + 300000, result: operation.result,
        ...(operation.sessionProofHash ? { sessionProofHash: operation.sessionProofHash } : {}) } };
    });
    if (!committed.committed) {
      row = await read(uid);
      if (row.receipt?.hash !== operationHash) throw fail("Your security update is still finishing. Retry to confirm it.", 503);
    }
    return open(uid, operation.result);
  }
  return {
    assertAccess, read,
    async status(account) {
      const row = await resume(account.uid);
      return { available, enabled: row.enabled, recoveryCodesRemaining: Object.keys(row.recoveryHashes || {}).length, updating: Boolean(row.transition) };
    },
    async setup(account) {
      ready(true);
      const setupToken = random();
      const secret = generateSecret();
      const result = await transact(ref(account.uid), previous => {
        const row = checked(previous); unlocked(row);
        if (row.enabled || row.transition) throw fail("An authenticator is already enabled or an update is still finishing.", 409);
        if (row.setupRequestedAt && now() - row.setupRequestedAt < 30000) throw fail("Please wait 30 seconds before starting a new setup.", 429);
        return { ...row, setupRequestedAt: now(), pending: { hash: hash(setupToken), provider: account.authProviderId,
          secret: seal(account.uid, { secret }), expiresAt: now() + 300000 } };
      });
      if (!result.committed) throw fail("Unable to start setup. Please try again.", 503);
      return { setupToken, secret, uri: totp(secret, account.email).toString(), expiresIn: 300 };
    },
    async enable(account, setupToken, code) {
      ready(true);
      if (typeof setupToken !== "string" || !/^[a-f0-9]{64}$/.test(setupToken)) throw expired();
      const operationHash = hash(setupToken);
      const codes = Array.from({ length: 8 }, () => crypto.randomBytes(16).toString("hex").match(/.{8}/g).join("-"));
      let invalid = false;
      const prepared = await transact(ref(account.uid), previous => {
        const row = checked(previous); invalid = false;
        if (row.transition?.hash === operationHash || (row.receipt?.hash === operationHash && row.receipt.expiresAt > now())) return row;
        unlocked(row);
        if (row.transition || row.enabled || row.pending?.hash !== operationHash || row.pending?.expiresAt <= now() || row.pending?.provider !== account.authProviderId) throw expired();
        const secret = open(account.uid, row.pending.secret).secret;
        const verified = proof({ ...row, lastCounter: -1 }, account.uid, code, secret, false);
        if (!verified) { invalid = true; return incorrect(row); }
        const revision = random();
        const next = { enabled: true, revision, generation: (row.generation || 0) + 1, provider: account.authProviderId, secret: row.pending.secret,
          lastCounter: verified.lastCounter, failures: 0, blockedUntil: 0,
          recoveryHashes: codes.map(value => backupHash(account.uid, value.replace(/-/g, ""))), updatedAt: now() };
        return { ...row, transition: { hash: operationHash, next, result: seal(account.uid, { enabled: true, revision, recoveryCodes: codes }) } };
      });
      if (!prepared.committed) throw fail("Your security update could not be saved. Please retry it.", 503);
      if (invalid) throw fail("Incorrect or already-used code. Try the next code from your authenticator app.");
      return finishTransition(account.uid, operationHash);
    },
    async disable(account, operationToken, code, { useCurrentSession = false } = {}) {
      ready();
      const decoded = account.decoded;
      const sessionRequired = () => fail("Sign in to Alphastar and complete authenticator verification before changing this setting.", 401, "PATIENT_AUTHENTICATOR_REQUIRED");
      if (useCurrentSession && (account.authProviderId !== "google.com" || decoded?.uid !== account.uid ||
          decoded?.firebase?.sign_in_provider !== "custom" || decoded?.alphastarMfaProvider !== "google.com" ||
          !/^[a-f0-9]{64}$/.test(decoded?.alphastarMfaRevision || ""))) throw sessionRequired();
      const sessionProofHash = useCurrentSession ? hash(`${account.uid}:${account.authProviderId}:${decoded.alphastarMfaRevision}`) : "";
      if (typeof operationToken !== "string" || !/^[a-f0-9]{64}$/.test(operationToken)) throw fail("Start a new security update.");
      const operationHash = hash(operationToken);
      let invalid = false;
      const prepared = await transact(ref(account.uid), previous => {
        const row = checked(previous); invalid = false;
        const priorOperation = row.transition?.hash === operationHash ? row.transition
          : row.receipt?.hash === operationHash && row.receipt.expiresAt > now() ? row.receipt : null;
        if (priorOperation) {
          if (useCurrentSession && priorOperation.sessionProofHash !== sessionProofHash) throw sessionRequired();
          return row;
        }
        unlocked(row);
        if (!row.enabled || row.transition || row.provider !== account.authProviderId) throw fail("This authenticator cannot be changed with that sign-in method.", 409);
        if (useCurrentSession && decoded.alphastarMfaRevision !== row.revision) throw sessionRequired();
        const verified = proof(row, account.uid, code);
        if (!verified) { invalid = true; return incorrect(row); }
        const revision = random();
        return { ...row, transition: { hash: operationHash, ...(sessionProofHash ? { sessionProofHash } : {}), next: { enabled: false, revision, generation: (row.generation || 0) + 1, secret: null, provider: null,
          recoveryHashes: null, lastCounter: -1, failures: 0, blockedUntil: 0, updatedAt: now() },
          result: seal(account.uid, { enabled: false, revision }) } };
      });
      if (!prepared.committed) throw fail("Your security update could not be saved. Please retry it.", 503);
      if (invalid) throw fail("Incorrect or already-used code. Try a new authenticator code or an unused recovery code.");
      return finishTransition(account.uid, operationHash);
    },
    async challenge(account, session) {
      const row = await resume(account.uid);
      if (row.transition) throw fail("Your security update is still finishing. Return to Security Settings and retry it.", 409);
      if (!row.enabled) return null;
      ready();
      if (row.provider !== account.authProviderId) throw fail("Use this account's original sign-in method.", 403);
      const token = `${Buffer.from(account.uid).toString("base64url")}.${random()}`;
      const prepared = await transact(ref(account.uid), previous => {
        const current = checked(previous); unlocked(current);
        if (current.transition || current.revision !== row.revision || !current.enabled) throw expired();
        const logins = Object.fromEntries(Object.entries(current.logins || {}).filter(([, value]) => value.expiresAt > now()));
        if (Object.keys(logins).length >= 5) throw fail("Too many pending sign-ins. Wait five minutes before trying again.", 429);
        logins[hash(token)] = { expiresAt: now() + 300000, revision: row.revision, session: seal(account.uid, session) };
        return { ...current, logins };
      });
      if (!prepared.committed) throw fail("Unable to start verification. Sign in again.", 503);
      return { mfaRequired: true, challengeToken: token, expiresIn: 300, email: account.email };
    },
    async verify(challengeToken, code) {
      ready();
      if (typeof challengeToken !== "string" || challengeToken.length > 300 || !/^[A-Za-z0-9_-]+\.[a-f0-9]{64}$/.test(challengeToken)) throw expired();
      const uid = Buffer.from(challengeToken.split(".")[0], "base64url").toString("utf8");
      let result, invalid = false;
      const consumed = await transact(ref(uid), previous => {
        const row = checked(previous); result = null; invalid = false; unlocked(row);
        const login = row.logins?.[hash(challengeToken)];
        if (row.transition || !row.enabled || !login || login.expiresAt <= now() || login.revision !== row.revision) throw expired();
        const verified = proof(row, uid, code);
        if (!verified) { invalid = true; return incorrect(row); }
        result = { ...open(uid, login.session), uid, revision: row.revision, authProviderId: row.provider };
        const logins = { ...verified.logins }; delete logins[hash(challengeToken)];
        return { ...verified, logins };
      });
      if (!consumed.committed) throw fail("Verification could not be saved. Please try again.", 503);
      if (invalid) throw fail("Incorrect or already-used code. Try the next authenticator code or an unused recovery code.");
      if (!result) throw expired();
      return result;
    },
  };
}

module.exports = { createPatientAuthenticator, writePatientAuthenticatorPolicy };
