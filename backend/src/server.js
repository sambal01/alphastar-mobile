const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const tls = require("node:tls");
const cors = require("cors");
const dotenv = require("dotenv");
const express = require("express");
const { registerBookingRoutes } = require("./scheduling-routes");
const { registerQueueRoutes, createStaffAccessGuard } = require("./queue-routes");
const { registerSmpeRoutes, submitSmpe, mutateSmpe } = require("./smpe-routes");
const { registerClinicalRoutes } = require("./clinical-records");
const { registerSyncRoutes } = require("./sync-routes");
const { registerHumanChatRoutes } = require("./human-chat");
const { findStaffAccount, staffAccountError, verifyPatientSignInAccess } = require("./patient-auth-access");
const { createPatientAccountPin, registerPatientAccountPinRoutes } = require("./patient-account-pin");
const { registerPatientPasswordChangeRoutes } = require("./patient-password-change");
const { createPatientAuditWriter } = require("./patient-audit");
const { createPatientAuthenticator, writePatientAuthenticatorPolicy } = require("./patient-authenticator");
const { registerPatientAuthenticatorRoutes } = require("./patient-authenticator-routes");
const { createPatientAuthenticatorAccess } = require("./patient-authenticator-access");
const { createPatientAccountMirror } = require("./patient-account-mirror");
const { registrationPhoneError } = require("./registration-phone");
const { patientProviderId, providerRegistryKey, legacyRegistryKey, providerCollections, providerEmail,
  googleProviderUid, verifiedGoogleExchangeEmail, assertSeparateProvider, ensureFirebaseProviderSeparation } = require("./patient-provider-identity");
const { applicationDefault, cert, getApp, getApps, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getDatabase } = require("firebase-admin/database");
const { getFirestore } = require("firebase-admin/firestore");
const nodemailer = require("nodemailer");
const { emailProvider, brevoConfig, brevoReady, emailUnavailableError, sendMailViaBrevo } = require("./email-delivery");

dotenv.config({ path: path.resolve(__dirname, "../.env"), quiet: true });
dotenv.config({ override: false, quiet: true });
dotenv.config({ path: path.resolve(process.cwd(), "../.env"), override: false, quiet: true });

const app = express();
const auditPatientActivity = createPatientAuditWriter({
  getDatabase: () => {
    const instance = firebaseAdminApp();
    if (!instance || !firebaseDatabaseUrl) throw new Error("Patient audit storage is unavailable.");
    return getDatabase(instance);
  },
  cache: row => upsert("auditLogs", row, "audit"),
  onError: details => console.warn("Patient activity audit could not be synchronized.", details),
});
// Staged rollout: enable only with the matching Firebase setting and new APK.
const separatePatientProviders = process.env.PATIENT_SEPARATE_AUTH_PROVIDERS === "true";
const accountPatientPinsEnabled = process.env.PATIENT_ACCOUNT_PIN_ENABLED === "true";
const port = Number(process.env.PORT || 4000);
const firebaseApiKey =
  process.env.FIREBASE_API_KEY ||
  process.env.EXPO_PUBLIC_FIREBASE_API_KEY ||
  "";
const firebaseProjectId =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ||
  "";
const firebaseDatabaseUrl =
  process.env.FIREBASE_DATABASE_URL ||
  process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL ||
  "";
const tawkApiKey = String(process.env.TAWK_API_KEY || "").trim();
const configuredChallengeDurationSeconds = Number(process.env.AUTH_CODE_EXPIRES_SECONDS || 300);
const maxChallengeDurationSeconds = 5 * 60;
const challengeDurationSeconds = Number.isFinite(configuredChallengeDurationSeconds)
  ? Math.min(maxChallengeDurationSeconds, Math.max(1, configuredChallengeDurationSeconds))
  : maxChallengeDurationSeconds;
const challengeDurationMs = challengeDurationSeconds * 1000;
const challengeDurationMinutes = Math.max(1, Math.round(challengeDurationSeconds / 60));
const challengeDurationLabel =
  challengeDurationSeconds < 120
    ? `${challengeDurationSeconds} seconds`
    : `${challengeDurationMinutes} minutes`;
const configuredPasswordResetDurationSeconds = Number(
  process.env.AUTH_PASSWORD_RESET_EXPIRES_SECONDS || 300,
);
const passwordResetDurationSeconds = Number.isFinite(configuredPasswordResetDurationSeconds)
  ? Math.min(maxChallengeDurationSeconds, Math.max(1, configuredPasswordResetDurationSeconds))
  : maxChallengeDurationSeconds;
const passwordResetDurationMs = passwordResetDurationSeconds * 1000;
const passwordResetDurationMinutes = Math.max(1, Math.round(passwordResetDurationMs / 60000));
const passwordResetDurationLabel =
  passwordResetDurationMs < 120000
    ? `${Math.round(passwordResetDurationMs / 1000)} seconds`
    : `${passwordResetDurationMinutes} minutes`;
const configuredChallengeMaxAttempts = Number(process.env.AUTH_CODE_MAX_ATTEMPTS || 3);
const challengeMaxAttempts = Number.isFinite(configuredChallengeMaxAttempts)
  ? Math.max(1, configuredChallengeMaxAttempts)
  : 3;
const configuredOtpRequestsPerHour = Number(process.env.AUTH_CODE_REQUESTS_PER_HOUR || 5);
const otpRequestsPerHour = Number.isFinite(configuredOtpRequestsPerHour)
  ? Math.max(1, configuredOtpRequestsPerHour)
  : 5;
const otpRequestWindowMs = 60 * 60 * 1000;
const configuredResendDelaySeconds = Number(process.env.AUTH_CODE_RESEND_SECONDS || 60);
const minimumResendDelaySeconds = process.env.NODE_ENV === "test" ? 1 : 30;
const resendDelaySeconds = Number.isFinite(configuredResendDelaySeconds)
  ? Math.min(challengeDurationSeconds, Math.max(minimumResendDelaySeconds, configuredResendDelaySeconds))
  : 60;
const resendDelayMs = resendDelaySeconds * 1000;
const loginFailureLimit = Number(process.env.AUTH_LOGIN_FAILURE_LIMIT || 5);
const loginLockMs = Number(process.env.AUTH_LOGIN_LOCK_SECONDS || 900) * 1000;
const challengeSecret =
  process.env.AUTH_CHALLENGE_SECRET ||
  process.env.SESSION_SECRET ||
  crypto.randomBytes(32).toString("hex");
const staffRoles = new Set(["admin", "staff", "doctor", "nurse", "receptionist"]);
const alphastarSenderEmail = "alphastar.laboratory1@gmail.com";
const dataFile = path.resolve(
  process.cwd(),
  process.env.ALPHASTAR_DATA_FILE || "./data/local-store.json",
);

app.use(cors());
app.use(express.json({ limit: "10mb", verify(req, _res, buffer) { if (req.path === "/api/support/tawk/webhook") req.rawBody = buffer; } }));
app.use((req, res, next) => {
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(req.hostname);
  if (
    process.env.NODE_ENV === "production" &&
    !req.secure &&
    forwardedProto !== "https" &&
    !localHost
  ) {
    return res.status(403).json({ error: "HTTPS is required.", ok: false });
  }
  next();
});

const emptyStore = {
  appointments: {},
  auditLogs: {},
  clinicSettings: {},
  emailRegistry: {},
  inventory: {},
  medicalRecords: {},
  notifications: {},
  profiles: {},
  queueEntries: {},
  schedules: {},
  services: {},
  staff: {},
  stockTransactions: {},
  authChallenges: {},
  authChallengeRequests: {},
  registrationTokens: {},
  loginSecurity: {},
  passwordResetLinks: {},
  users: {},
};

function ensureDataFile() {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify(emptyStore, null, 2));
  }
}

function readStore() {
  ensureDataFile();
  try {
    return { ...emptyStore, ...JSON.parse(fs.readFileSync(dataFile, "utf8")) };
  } catch {
    return { ...emptyStore };
  }
}

function writeStore(store) {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.writeFileSync(dataFile, JSON.stringify(store, null, 2));
}

function normalizeEmail(email = "") {
  return String(email || "").trim().toLowerCase();
}

const RFC_5322_EMAIL_REGEX =
  /^(?:[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*|"(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21\x23-\x5b\x5d-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])*")@(?:(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}|\[(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?|[a-zA-Z0-9-]*[a-zA-Z0-9]:[^\[\]\s]+)\])$/;

function isValidEmail(email = "") {
  const normalized = normalizeEmail(email);
  return normalized.length <= 254 && RFC_5322_EMAIL_REGEX.test(normalized);
}

function sanitizePlainText(value = "", maxLength = 160) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function maskEmail(email = "") {
  const normalized = normalizeEmail(email);
  return normalized.replace(/^(.).+(@.+)$/, "$1***$2");
}

function emailRegistryKey(email = "", authProviderId = "password") {
  if (separatePatientProviders) return providerRegistryKey(email, authProviderId);
  return crypto.createHash("sha256").update(normalizeEmail(email)).digest("hex");
}

function localEmailRegistered(email = "") {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  const store = readStore();
  const registryKey = emailRegistryKey(normalized);
  if (store.emailRegistry?.[registryKey]) return true;
  return Object.values(store.users || {}).some(
    (user) =>
      normalizeEmail(user?.email) === normalized ||
      normalizeEmail(user?.normalizedEmail) === normalized,
  );
}

function claimLocalEmailRegistry(email = "", uid = "", options = {}) {
  const normalized = normalizeEmail(email);
  const registryKey = emailRegistryKey(normalized, options.authProviderId);
  if (!normalized || !uid) return false;

  const store = readStore();
  store.emailRegistry ||= {};
  const existing = store.emailRegistry[registryKey];
  if (existing && existing.uid !== uid && !options.allowReplace) {
    throw duplicateEmailError();
  }

  store.emailRegistry[registryKey] = {
    ...(separatePatientProviders ? { authProviderId: patientProviderId(options.authProviderId) } : {}),
    createdAt: existing?.createdAt || new Date().toISOString(),
    emailHash: registryKey,
    maskedEmail: maskEmail(normalized),
    uid,
    updatedAt: new Date().toISOString(),
  };
  writeStore(store);
  return true;
}

function id(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

function smtpConfig() {
  const user =
    process.env.SMTP_USER ||
    process.env.GMAIL_USER ||
    process.env.MAIL_USER ||
    "";
  const pass = String(
    process.env.SMTP_PASS ||
    process.env.SMTP_PASSWORD ||
    process.env.GMAIL_APP_PASSWORD ||
    process.env.GMAIL_PASS ||
    "",
  ).replace(/\s+/g, "");
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = String(process.env.SMTP_SECURE || "true").toLowerCase() !== "false";
  const fromEmail = process.env.SMTP_FROM_EMAIL || user || alphastarSenderEmail;
  const fromName = process.env.SMTP_FROM_NAME || "Alphastar Laboratory";

  return { fromEmail, fromName, host, pass, port, secure, user };
}

function smtpReady() {
  const config = smtpConfig();
  return Boolean(config.user && config.pass && config.fromEmail);
}

function emailReady() {
  const provider = emailProvider();
  return provider === "brevo" ? brevoReady() : provider === "smtp" && smtpReady();
}

function emailSender() {
  return emailProvider() === "brevo" ? brevoConfig().fromEmail : smtpConfig().fromEmail;
}

function mailTransporter() {
  const config = smtpConfig();
  if (!smtpReady()) {
    throw new Error(
      "Gmail SMTP is not configured. Add SMTP_USER and SMTP_PASS/GMAIL_APP_PASSWORD to alphastar-mobile/backend/.env.",
    );
  }

  return nodemailer.createTransport({
    auth: {
      pass: config.pass,
      user: config.user,
    },
    connectionTimeout: Number(process.env.SMTP_CONNECTION_TIMEOUT_MS || 12000),
    greetingTimeout: Number(process.env.SMTP_GREETING_TIMEOUT_MS || 12000),
    host: config.host,
    port: config.port,
    secure: config.secure,
    socketTimeout: Number(process.env.SMTP_SOCKET_TIMEOUT_MS || 15000),
  });
}

function alphaStarEmailLogoPath() {
  return [
    path.resolve(__dirname, "../../assets/Logo.png"),
    path.resolve(__dirname, "../../assets/logo2.jpg"),
    path.resolve(__dirname, "../../assets/icon.png"),
    path.resolve(__dirname, "../../src/assets/logo.png"),
    path.resolve(__dirname, "../../src/assets/logoalphastarr.png"),
    path.resolve(__dirname, "../../src/assets/alphastar picture.png"),
  ].find((candidate) => {
    try {
      return fs.existsSync(candidate);
    } catch {
      return false;
    }
  }) || "";
}

function alphaStarEmailLogoMarkup() {
  if (!alphaStarEmailLogoPath()) {
    return `<div style="color:#0f8f82;font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:800;line-height:1.2;text-align:center;">Alphastar</div>`;
  }

  return `<img src="cid:alphastar-logo" width="126" alt="Alphastar Laboratory" style="border:0;display:block;height:auto;margin:0 auto;max-width:126px;outline:none;text-decoration:none;width:126px;">`;
}

function securityCodeEmailLogoUrl() {
  const configuredUrl = String(process.env.ALPHASTAR_EMAIL_LOGO_URL || "").trim();
  if (configuredUrl) {
    try {
      const parsedUrl = new URL(configuredUrl);
      if (parsedUrl.protocol === "https:") return parsedUrl.toString();
    } catch {
      // Use the public Alphastar website logo when no valid override is set.
    }
  }

  return "https://alpha-star-clinic-mobile.web.app/assets/images/alphastarlogo.png";
}

function alphaStarEmailLogoAttachments() {
  const logoPath = alphaStarEmailLogoPath();
  if (!logoPath) return [];

  return [
    {
      cid: "alphastar-logo",
      filename: path.basename(logoPath),
      path: logoPath,
    },
  ];
}

function emailAttachmentsForHtml(html = "", attachments = []) {
  const inlineLogoAttachments = String(html || "").includes("cid:alphastar-logo")
    ? alphaStarEmailLogoAttachments()
    : [];
  return [...inlineLogoAttachments, ...attachments];
}

function cleanMailHeader(value = "") {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim();
}

function encodeMimeHeader(value = "") {
  const clean = cleanMailHeader(value);
  if (!clean) return "";
  return /^[\x20-\x7e]+$/.test(clean)
    ? clean
    : `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function formatMailbox(email = "", name = "") {
  const cleanEmail = normalizeEmail(email);
  const cleanName = encodeMimeHeader(name);
  return cleanName ? `${cleanName} <${cleanEmail}>` : cleanEmail;
}

function wrapBase64(value) {
  return Buffer.from(value).toString("base64").replace(/.{1,76}/g, "$&\r\n").trimEnd();
}

function smtpAttachmentContentType(filename = "") {
  const extension = path.extname(filename).toLowerCase();
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".gif") return "image/gif";
  if (extension === ".svg") return "image/svg+xml";
  return "image/png";
}

function mailIdentityDomain(email = "") {
  const domain = normalizeEmail(email).split("@").pop() || "";
  const isPublicDomain = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain);
  return isPublicDomain ? domain : "gmail.com";
}

function createMimeMessage({ attachments = [], fromEmail, fromName, html, subject, text, to }) {
  const relatedBoundary = `alpha_related_${crypto.randomBytes(12).toString("hex")}`;
  const alternativeBoundary = `alpha_alt_${crypto.randomBytes(12).toString("hex")}`;
  const recipients = Array.isArray(to)
    ? to.map((item) => normalizeEmail(item)).filter(Boolean)
    : String(to || "")
        .split(",")
        .map((item) => normalizeEmail(item))
        .filter(Boolean);
  const safeAttachments = attachments.filter((attachment) => {
    try {
      return attachment?.path && fs.existsSync(attachment.path);
    } catch {
      return false;
    }
  });
  const hasAttachments = safeAttachments.length > 0;

  const headers = [
    `From: ${formatMailbox(fromEmail, fromName)}`,
    `To: ${recipients.join(", ")}`,
    `Subject: ${encodeMimeHeader(subject || "Alphastar verification")}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${Date.now()}.${crypto.randomBytes(8).toString("hex")}@${mailIdentityDomain(fromEmail)}>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/${hasAttachments ? "related" : "alternative"}; boundary="${hasAttachments ? relatedBoundary : alternativeBoundary}"`,
  ];

  const parts = [
    headers.join("\r\n"),
    "",
    ...(hasAttachments ? [
      `--${relatedBoundary}`,
      `Content-Type: multipart/alternative; boundary="${alternativeBoundary}"`,
      "",
    ] : []),
    `--${alternativeBoundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(text || ""),
    `--${alternativeBoundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(html || ""),
    `--${alternativeBoundary}--`,
  ];

  safeAttachments.forEach((attachment) => {
    const filename = cleanMailHeader(attachment.filename || path.basename(attachment.path));
    const cid = cleanMailHeader(attachment.cid || filename);
    parts.push(
      `--${relatedBoundary}`,
      `Content-Type: ${smtpAttachmentContentType(filename)}; name="${filename}"`,
      "Content-Transfer-Encoding: base64",
      `Content-ID: <${cid}>`,
      `Content-Disposition: inline; filename="${filename}"`,
      "",
      wrapBase64(fs.readFileSync(attachment.path)),
    );
  });

  if (hasAttachments) parts.push(`--${relatedBoundary}--`);
  parts.push("");
  return { message: parts.join("\r\n"), recipients };
}

function createSmtpResponseReader(socket) {
  let buffer = "";
  let currentLines = [];
  const responses = [];
  let waiter = null;

  function flush() {
    if (!waiter || !responses.length) return;
    const next = responses.shift();
    const resolve = waiter.resolve;
    clearTimeout(waiter.timer);
    waiter = null;
    resolve(next);
  }

  socket.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    let lineEnd = buffer.indexOf("\n");
    while (lineEnd >= 0) {
      const line = buffer.slice(0, lineEnd).replace(/\r$/, "");
      buffer = buffer.slice(lineEnd + 1);
      if (/^\d{3}[ -]/.test(line)) {
        currentLines.push(line);
        if (line[3] === " ") {
          responses.push({
            code: Number(line.slice(0, 3)),
            lines: currentLines,
          });
          currentLines = [];
          flush();
        }
      }
      lineEnd = buffer.indexOf("\n");
    }
  });

  socket.on("error", (error) => {
    if (!waiter) return;
    const reject = waiter.reject;
    clearTimeout(waiter.timer);
    waiter = null;
    reject(error);
  });

  return {
    read(timeoutMs = 12000) {
      if (responses.length) return Promise.resolve(responses.shift());
      return new Promise((resolve, reject) => {
        waiter = {
          resolve,
          reject,
          timer: setTimeout(() => {
            waiter = null;
            reject(new Error("SMTP server did not respond in time."));
          }, timeoutMs),
        };
      });
    },
  };
}

function assertSmtpCode(response, expectedCodes, label) {
  if (expectedCodes.includes(response.code)) return;

  const error = new Error(`SMTP ${label} failed with status ${response.code}.`);
  error.smtpCode = response.code;
  throw error;
}

async function smtpCommand(socket, reader, command, expectedCodes, label = command) {
  socket.write(`${command}\r\n`);
  const response = await reader.read();
  assertSmtpCode(response, expectedCodes, label);
  return response;
}

function connectSecureSmtpSocket(config) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      {
        host: config.host,
        port: config.port,
        servername: config.host,
        timeout: Number(process.env.SMTP_SOCKET_TIMEOUT_MS || 15000),
      },
      () => resolve(socket),
    );
    socket.once("error", reject);
    socket.once("timeout", () => {
      socket.destroy();
      reject(new Error("SMTP connection timed out."));
    });
  });
}

async function sendMailViaDirectSmtp({ attachments = [], fromEmail, fromName, html, subject, text, to }) {
  const config = smtpConfig();
  if (!config.secure) {
    throw new Error("Direct Gmail SMTP sending requires SMTP_SECURE=true on port 465.");
  }

  const senderEmail = fromEmail || config.fromEmail;
  const senderName = fromName || config.fromName;
  const { message, recipients } = createMimeMessage({
    attachments,
    fromEmail: senderEmail,
    fromName: senderName,
    html,
    subject,
    text,
    to,
  });
  if (!recipients.length) {
    throw new Error("Email recipient is missing.");
  }

  const socket = await connectSecureSmtpSocket(config);
  const reader = createSmtpResponseReader(socket);

  try {
    assertSmtpCode(await reader.read(), [220], "greeting");
    await smtpCommand(socket, reader, `EHLO ${mailIdentityDomain(config.user)}`, [250], "hello");
    await smtpCommand(socket, reader, "AUTH LOGIN", [334], "auth start");
    await smtpCommand(
      socket,
      reader,
      Buffer.from(config.user).toString("base64"),
      [334],
      "auth user",
    );
    await smtpCommand(
      socket,
      reader,
      Buffer.from(config.pass).toString("base64"),
      [235],
      "auth password",
    );
    await smtpCommand(socket, reader, `MAIL FROM:<${normalizeEmail(senderEmail)}>`, [250], "sender");
    for (const recipient of recipients) {
      await smtpCommand(socket, reader, `RCPT TO:<${recipient}>`, [250, 251], "recipient");
    }
    await smtpCommand(socket, reader, "DATA", [354], "data");
    const safeMessage = message.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..");
    socket.write(`${safeMessage}\r\n.\r\n`);
    assertSmtpCode(await reader.read(), [250], "message");
    await smtpCommand(socket, reader, "QUIT", [221], "quit").catch(() => {});
  } finally {
    socket.end();
  }
}

function shouldUseDirectGmailSmtp(config) {
  return /(^|\.)gmail\.com$/i.test(String(config.host || "").trim()) && config.secure;
}

async function sendMail({ attachments = [], fromEmail, fromName, html, subject, text, to }) {
  if (!emailReady()) throw emailUnavailableError();
  if (emailProvider() === "brevo") {
    // Brevo uses the verified sender configured on the server, including for resets.
    return sendMailViaBrevo({
      attachments,
      html: String(html || "").replaceAll("cid:alphastar-logo", securityCodeEmailLogoUrl()),
      subject,
      text,
      to,
    });
  }
  const config = smtpConfig();
  const senderEmail = fromEmail || config.fromEmail;
  const senderName = fromName || config.fromName;
  const mailAttachments = emailAttachmentsForHtml(html, attachments);
  try {
    if (shouldUseDirectGmailSmtp(config)) {
      await sendMailViaDirectSmtp({
        attachments: mailAttachments,
        fromEmail: senderEmail,
        fromName: senderName,
        html,
        subject,
        text,
        to,
      });
      return;
    }

    await mailTransporter().sendMail({
      ...(mailAttachments.length ? { attachments: mailAttachments } : {}),
      from: `"${senderName}" <${senderEmail}>`,
      html,
      subject,
      text,
      to,
    });
  } catch (error) {
    console.warn("SMTP delivery failed. Check server mail configuration. Free Render services require an HTTPS email provider.");
    throw emailUnavailableError();
  }
}

function escapeHtml(value = "") {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function registeredNameFromRecord(record = {}) {
  if (!record || typeof record !== "object") return "";

  return [
    record.fullName,
    record.firstName,
    record.givenName,
    record.displayName,
    record.patientName,
    record.name,
    record.profileName,
    record.registeredName,
  ]
    .map((value) => sanitizePlainText(value, 120))
    .find(Boolean) || "";
}

function patientFullNameFromRecords(...records) {
  for (const record of records) {
    if (typeof record?.fullName !== "string") continue;
    const name = sanitizePlainText(record.fullName, 120);
    if (name) return name;
  }
  return "";
}

function emailGreetingName(value = "") {
  return sanitizePlainText(value, 120)
    .replace(/^hello\s*,?\s*/i, "")
    .replace(/^hi\s*,?\s*/i, "")
    .replace(/[!,]+$/g, "")
    .trim();
}

function securityCodeEmailHtml({
  appLabel = "Alphastar mobile app",
  code,
  expiresLabel = challengeDurationLabel,
  greeting,
  intro = "Use this OTP to finish signing in to your Alphastar account.",
  recipientName = "",
  title = "Alphastar Login Security Code",
}) {
  const safeCode = escapeHtml(String(code || ""));
  const safeName = escapeHtml(emailGreetingName(recipientName || greeting));
  const safeAppLabel = escapeHtml(appLabel || "Alphastar mobile app");
  const safeExpiresLabel = escapeHtml(expiresLabel);
  const safeIntro = escapeHtml(
    intro ||
      `Please enter the verification code below on ${appLabel}.`,
  );
  const safePreview = escapeHtml(`${title}: ${code}`);
  const safeTitle = escapeHtml("Send Verification Code");
  const logoUrl = escapeHtml(securityCodeEmailLogoUrl());
  const accentColor = "#0f8f82";
  const greetingMarkup = safeName
    ? `Hi, <strong style="color:#ffffff;font-weight:700;">${safeName}!</strong>`
    : "Hello";

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle}</title>
    <style>
      @media only screen and (max-width:480px) {
        .email-content { padding-left:24px !important; padding-right:24px !important; }
        .email-title { font-size:28px !important; line-height:36px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:#252525;font-family:Arial,Helvetica,sans-serif;color:#f2f2f2;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safePreview}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#252525;margin:0;padding:0;">
      <tr>
        <td align="center" style="padding:12px 14px 20px;">
          <table role="presentation" width="900" cellspacing="0" cellpadding="0" style="width:100%;max-width:900px;border-collapse:collapse;background:#111111;border:1px solid #3a3a3a;">
            <tr>
              <td align="center" style="padding:38px 64px 20px;">
                <img src="${logoUrl}" width="86" height="86" alt="Alphastar" style="border:0;display:block;height:86px;margin:0 auto;max-width:86px;outline:none;text-decoration:none;width:86px;">
              </td>
            </tr>
            <tr>
              <td class="email-content" style="padding:4px 64px 48px;">
                <h1 class="email-title" style="margin:0;color:#f4f4f4;font-family:Arial,Helvetica,sans-serif;font-size:38px;font-weight:400;line-height:46px;"><span style="white-space:nowrap;">Send Verification</span><br>Code</h1>
                <div style="height:2px;background:${accentColor};margin:28px 0 20px;font-size:0;line-height:0;">&nbsp;</div>

                <p style="margin:0 0 20px;color:#dedede;font-size:16px;font-weight:400;line-height:24px;text-align:left;">
                  ${greetingMarkup}
                </p>
                <p style="margin:0;color:#d0d0d0;font-size:16px;font-weight:400;line-height:25px;text-align:left;">
                  ${safeIntro} Please enter the code below on ${safeAppLabel}. It expires in ${safeExpiresLabel}. Never share this code with anyone.
                </p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:74px 0 0;">
                  <tr>
                    <td align="center" style="padding:0 0 12px;color:#bcbcbc;font-size:14px;font-weight:400;line-height:22px;">Verification Code</td>
                  </tr>
                  <tr>
                    <td align="center">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;background:#111111;border:3px solid #3a3a3a;">
                        <tr>
                          <td align="center" style="padding:0 32px;color:${accentColor};font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:800;line-height:28px;letter-spacing:1.5px;">
                            ${safeCode}
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:36px 0 0;">
                  <tr>
                    <td style="color:#969696;font-size:14px;font-weight:400;line-height:22px;">
                      This is an automated email from Alphastar Laboratory.<br>
                      If you did not request this code, you can safely ignore this email.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function patientWelcomeEmailHtml({ recipientName = "" } = {}) {
  const safeName = escapeHtml(emailGreetingName(recipientName));
  const safePreview = escapeHtml("Congratulations! Your Alphastar account is ready.");
  const safeTitle = escapeHtml("Welcome to Alphastar");
  const logoUrl = escapeHtml(securityCodeEmailLogoUrl());
  const accentColor = "#0f8f82";
  const greetingMarkup = safeName
    ? `Hello, <strong style="color:#ffffff;font-weight:700;">${safeName}!</strong>`
    : "Hello!";

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle}</title>
    <style>
      @media only screen and (max-width:480px) {
        .email-content { padding-left:24px !important; padding-right:24px !important; }
        .email-title { font-size:28px !important; line-height:36px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:#252525;font-family:Arial,Helvetica,sans-serif;color:#f2f2f2;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safePreview}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#252525;margin:0;padding:0;">
      <tr>
        <td align="center" style="padding:12px 14px 20px;">
          <table role="presentation" width="900" cellspacing="0" cellpadding="0" style="width:100%;max-width:900px;border-collapse:collapse;background:#111111;border:1px solid #3a3a3a;">
            <tr>
              <td align="center" style="padding:38px 64px 20px;">
                <img src="${logoUrl}" width="86" height="86" alt="Alphastar" style="border:0;display:block;height:86px;margin:0 auto;max-width:86px;outline:none;text-decoration:none;width:86px;">
              </td>
            </tr>
            <tr>
              <td class="email-content" style="padding:4px 64px 48px;">
                <h1 class="email-title" style="margin:0;color:#f4f4f4;font-family:Arial,Helvetica,sans-serif;font-size:38px;font-weight:400;line-height:46px;">Welcome to Alphastar</h1>
                <div style="height:2px;background:${accentColor};margin:28px 0 20px;font-size:0;line-height:0;">&nbsp;</div>
                <p style="margin:0 0 20px;color:#dedede;font-size:16px;font-weight:400;line-height:24px;text-align:left;">
                  ${greetingMarkup}
                </p>
                <p style="margin:0;color:#d0d0d0;font-size:16px;font-weight:400;line-height:25px;text-align:left;">
                  Congratulations! Your account has been successfully registered. Sign in to the Alphastar mobile app to complete and review your SMAPE and MAPE forms, check notifications, and contact Staff Support.
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:36px 0 0;">
                  <tr>
                    <td style="color:#969696;font-size:14px;font-weight:400;line-height:22px;">
                      This is an automated welcome email from Alphastar Laboratory.<br>
                      We’re glad you’re here.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function passwordResetEmailHtml({ accountLabel = "mobile patient account", email, link, recipientName = "", title }) {
  const safeAccountLabel = escapeHtml(accountLabel);
  const safeLink = escapeHtml(link);
  const safeName = escapeHtml(emailGreetingName(recipientName));
  const safeTitle = escapeHtml(title || "Send Password Reset Link");
  const safeResetDurationLabel = escapeHtml(passwordResetDurationLabel);
  const accentColor = "#c8efe6";
  const greetingMarkup = safeName
    ? `Hi, <strong style="color:#222222;font-weight:700;">${safeName}!</strong>`
    : "Hello";

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#222222;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Use this secure Alphastar password reset link.</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#ffffff;margin:0;padding:0;">
      <tr>
        <td align="center" style="padding:12px 14px 20px;">
          <table role="presentation" width="900" cellspacing="0" cellpadding="0" style="width:100%;max-width:900px;border-collapse:collapse;background:#ffffff;border:1px solid #dddddd;">
            <tr>
              <td style="padding:36px 64px 48px;">
                <div style="margin:0 0 30px;text-align:left;color:${accentColor};font-family:Poppins,Arial,Helvetica,sans-serif;font-size:17px;font-weight:700;line-height:22px;letter-spacing:1.2px;white-space:nowrap;">Alphastar Laboratory</div>

                <h1 style="margin:0;color:#222222;font-family:Arial,Helvetica,sans-serif;font-size:48px;font-weight:400;line-height:58px;">Send Password<br>Reset<br>Link</h1>
                <div style="height:4px;background:${accentColor};margin:28px 0 38px;font-size:0;line-height:0;">&nbsp;</div>

                <p style="margin:0 0 28px;color:#333333;font-size:25px;font-weight:400;line-height:34px;">
                  ${greetingMarkup}
                </p>
                <p style="margin:0;color:#4b4b4b;font-size:25px;font-weight:400;line-height:46px;">
                  Click the secure button below to reset the password for your Alphastar ${safeAccountLabel}. This link is valid for ${safeResetDurationLabel}.
                </p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:46px 0 0;">
                  <tr>
                    <td align="center" style="padding:0 0 18px;color:#666666;font-size:26px;font-weight:400;line-height:32px;">Password Reset Link</td>
                  </tr>
                  <tr>
                    <td align="center">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:separate;background:#18b6a8;border-radius:28px;">
                        <tr>
                          <td align="center" height="90" style="height:90px;padding:0 18px;font-family:Poppins,Arial,Helvetica,sans-serif;line-height:90px;white-space:nowrap;">
                            <a href="${safeLink}" target="_blank" style="display:block;color:#ffffff;font-family:Poppins,Arial,Helvetica,sans-serif;font-size:30px;font-weight:600;line-height:90px;letter-spacing:0;text-decoration:none;white-space:nowrap;">Reset Password</a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:36px 0 0;">
                  <tr>
                    <td style="color:#888888;font-size:20px;font-weight:400;line-height:34px;">
                      * This is an automated e-mail from Alphastar Laboratory.<br>
                      * If you did not request this link, please ignore this email.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function challengeHash(challengeToken, code) {
  return crypto
    .createHmac("sha256", challengeSecret)
    .update(`${challengeToken}:${String(code || "").trim()}`)
    .digest("hex");
}

function securityKey(...parts) {
  return crypto
    .createHmac("sha256", challengeSecret)
    .update(parts.map((part) => String(part || "").trim().toLowerCase()).join(":"))
    .digest("hex");
}

function cleanupChallenges(store) {
  const now = Date.now();
  store.authChallenges ||= {};
  store.authChallengeRequests ||= {};
  store.registrationTokens ||= {};
  store.loginSecurity ||= {};
  Object.entries(store.authChallenges).forEach(([key, value]) => {
    if (!value?.expiresAt || new Date(value.expiresAt).getTime() <= now) {
      delete store.authChallenges[key];
    }
  });
  const requestCutoff = now - otpRequestWindowMs;
  Object.entries(store.authChallengeRequests).forEach(([key, values]) => {
    const recent = Array.isArray(values)
      ? values.filter((timestamp) => Number(timestamp) >= requestCutoff)
      : [];
    if (recent.length) {
      store.authChallengeRequests[key] = recent;
    } else {
      delete store.authChallengeRequests[key];
    }
  });
  Object.entries(store.registrationTokens).forEach(([key, value]) => {
    if (!value?.expiresAt || new Date(value.expiresAt).getTime() <= now) {
      delete store.registrationTokens[key];
    }
  });
  Object.entries(store.loginSecurity).forEach(([key, value]) => {
    if (!value?.lockedUntil && !Number(value?.failedAttempts || 0)) {
      delete store.loginSecurity[key];
      return;
    }
    if (value?.lockedUntil && Number(value.lockedUntil) <= now && !Number(value.failedAttempts || 0)) {
      delete store.loginSecurity[key];
    }
  });
}

function enforceOtpRateLimit(store, email, purpose) {
  store.authChallengeRequests ||= {};
  const key = securityKey("otp", purpose, normalizeEmail(email));
  const now = Date.now();
  const cutoff = now - otpRequestWindowMs;
  const recent = Array.isArray(store.authChallengeRequests[key])
    ? store.authChallengeRequests[key].filter((timestamp) => Number(timestamp) >= cutoff)
    : [];

  if (recent.length >= otpRequestsPerHour) {
    store.authChallengeRequests[key] = recent;
    writeStore(store);
    const error = new Error("Too many security code requests. Please try again later.");
    error.status = 429;
    throw error;
  }

  const lastRequestAt = Number(recent[recent.length - 1] || 0);
  if (lastRequestAt && now - lastRequestAt < resendDelayMs) {
    store.authChallengeRequests[key] = recent;
    writeStore(store);
    const waitSeconds = Math.max(1, Math.ceil((resendDelayMs - (now - lastRequestAt)) / 1000));
    const error = new Error(`Please wait ${waitSeconds} seconds before requesting another code.`);
    error.status = 429;
    error.retryAfterSeconds = waitSeconds;
    throw error;
  }

  store.authChallengeRequests[key] = [...recent, now];
}

function invalidateExistingChallenges(store, email, purpose) {
  const normalizedEmail = normalizeEmail(email);
  Object.entries(store.authChallenges || {}).forEach(([token, challenge]) => {
    if (challenge?.email === normalizedEmail && challenge?.purpose === purpose) {
      delete store.authChallenges[token];
    }
  });
}

function invalidateExistingRegistrationTokens(store, email, purpose) {
  const normalizedEmail = normalizeEmail(email);
  Object.entries(store.registrationTokens || {}).forEach(([tokenHash, token]) => {
    if (token?.email === normalizedEmail && token?.purpose === purpose) {
      delete store.registrationTokens[tokenHash];
    }
  });
}

function forgetChallenge(challengeToken) {
  const store = readStore();
  if (store.authChallenges?.[challengeToken]) {
    delete store.authChallenges[challengeToken];
    writeStore(store);
  }
}

function loginSecurityKey(email, audience = "patient") {
  return securityKey("login", audience, normalizeEmail(email));
}

function assertLoginAllowed(store, email, audience = "patient") {
  store.loginSecurity ||= {};
  const key = loginSecurityKey(email, audience);
  const state = store.loginSecurity[key];
  if (state?.lockedUntil && Number(state.lockedUntil) <= Date.now()) {
    delete store.loginSecurity[key];
    writeStore(store);
    return;
  }
  if (state?.lockedUntil && Number(state.lockedUntil) > Date.now()) {
    const error = new Error("Too many failed login attempts. Please try again in 15 minutes.");
    error.status = 429;
    throw error;
  }
}

function recordLoginFailure(email, audience = "patient") {
  const store = readStore();
  cleanupChallenges(store);
  store.loginSecurity ||= {};
  const key = loginSecurityKey(email, audience);
  const prior = store.loginSecurity[key] || {};
  const current =
    prior.lockedUntil && Number(prior.lockedUntil) <= Date.now()
      ? {}
      : prior;
  const failedAttempts = Number(current.failedAttempts || 0) + 1;
  const lockedUntil =
    failedAttempts >= loginFailureLimit ? Date.now() + loginLockMs : Number(current.lockedUntil || 0);

  store.loginSecurity[key] = {
    failedAttempts,
    lastFailedAt: Date.now(),
    lockedUntil,
  };
  writeStore(store);
  return failedAttempts >= loginFailureLimit;
}

function clearLoginFailures(email, audience = "patient") {
  const store = readStore();
  store.loginSecurity ||= {};
  delete store.loginSecurity[loginSecurityKey(email, audience)];
  writeStore(store);
}

function saveLocalPatientAccount({ email, fullName = "", phone = "", uid, authProviderId }) {
  const userId = String(uid || "").trim();
  const normalizedEmail = normalizeEmail(email);
  if (!userId || !normalizedEmail) return null;

  const now = new Date().toISOString();
  const store = readStore();
  const previousUser = store.users?.[userId] || {};
  const previousProfile = store.patientProfiles?.[userId] || {};
  if (findStaffAccount(store, normalizedEmail, userId)) throw staffAccountError();
  const cleanFullName =
    sanitizePlainText(fullName, 120) ||
    sanitizePlainText(previousUser.fullName || previousProfile.fullName, 120);
  const contactNumber =
    sanitizePlainText(phone, 40) ||
    sanitizePlainText(
      previousUser.contactNumber ||
        previousUser.contactPhone ||
        previousUser.mobileNumber ||
        previousUser.phone ||
        previousProfile.contactNumber ||
        previousProfile.contactPhone ||
        previousProfile.mobileNumber ||
        previousProfile.phone,
      40,
    );
  const phoneDigits = contactNumber.replace(/\D/g, "");
  const contactFields = contactNumber
    ? {
        contactNumber,
        contactPhone: contactNumber,
        mobileNumber: contactNumber,
        phone: contactNumber,
        phoneDigits,
      }
    : {};

  const user = {
    ...previousUser,
    ...contactFields,
    accountStatus: previousUser.accountStatus || "active",
    authProviderId: authProviderId || previousUser.authProviderId || "password",
    createdAt: previousUser.createdAt || now,
    email: normalizedEmail,
    emailVerified: previousUser.emailVerified ?? true,
    fullName: cleanFullName,
    id: userId,
    lastLoginAt: now,
    normalizedEmail,
    role: "patient",
    updatedAt: now,
  };
  const profile = {
    ...previousProfile,
    authProviderId: user.authProviderId,
    ...contactFields,
    createdAt: previousProfile.createdAt || now,
    email: normalizedEmail,
    fullName: cleanFullName,
    id: userId,
    normalizedEmail,
    patientNumber: previousProfile.patientNumber || `PAT-${Date.now().toString().slice(-6)}`,
    updatedAt: now,
    userId,
  };

  store.users ||= {};
  store.patientProfiles ||= {};
  store.users[userId] = user;
  store.patientProfiles[userId] = profile;
  writeStore(store);

  return { profile, user };
}

function createChallenge({ email, metadata = {}, purpose }) {
  const store = readStore();
  cleanupChallenges(store);
  enforceOtpRateLimit(store, email, purpose);
  invalidateExistingChallenges(store, email, purpose);
  const challengeToken = id("challenge");
  const code = crypto.randomInt(100000, 1000000).toString();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + challengeDurationMs).toISOString();

  store.authChallenges[challengeToken] = {
    attempts: 0,
    codeHash: challengeHash(challengeToken, code),
    createdAt: now.toISOString(),
    email: normalizeEmail(email),
    expiresAt,
    metadata,
    purpose,
  };
  writeStore(store);

  return { challengeToken, code, expiresAt };
}

function createRegistrationToken({ email, metadata = {}, purpose }) {
  const store = readStore();
  cleanupChallenges(store);
  const token = `${id("registration")}_${crypto.randomBytes(24).toString("base64url")}`;
  const tokenHash = securityKey("registration-token", token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + challengeDurationMs).toISOString();

  store.registrationTokens ||= {};
  store.registrationTokens[tokenHash] = {
    createdAt: now.toISOString(),
    email: normalizeEmail(email),
    expiresAt,
    metadata,
    purpose,
  };
  writeStore(store);

  return { expiresAt, token };
}

function consumeRegistrationToken({ email = "", purpose, token = "" }) {
  const store = readStore();
  cleanupChallenges(store);
  const tokenHash = securityKey("registration-token", token);
  const registrationToken = store.registrationTokens?.[tokenHash];

  if (!registrationToken) {
    writeStore(store);
    const error = new Error("Please verify your email security code before creating the account.");
    error.status = 401;
    throw error;
  }

  if (registrationToken.purpose !== purpose || registrationToken.email !== normalizeEmail(email)) {
    const error = new Error("This verified registration session is not valid for this email.");
    error.status = 401;
    throw error;
  }

  if (new Date(registrationToken.expiresAt).getTime() <= Date.now()) {
    delete store.registrationTokens[tokenHash];
    writeStore(store);
    const error = new Error("Your verified registration session expired. Please request a new code.");
    error.status = 410;
    throw error;
  }

  delete store.registrationTokens[tokenHash];
  writeStore(store);
  return registrationToken;
}

function verifyChallenge({ challengeToken, code, email = "", purpose }) {
  const store = readStore();
  cleanupChallenges(store);
  const challenge = store.authChallenges?.[challengeToken];

  if (!challenge) {
    writeStore(store);
    const error = new Error("This security code is expired. Please request a new code.");
    error.status = 410;
    throw error;
  }

  if (challenge.purpose !== purpose) {
    const error = new Error("This security code is not valid for this request.");
    error.status = 400;
    throw error;
  }

  if (email && challenge.email !== normalizeEmail(email)) {
    const error = new Error("This security code does not match the requested email.");
    error.status = 400;
    throw error;
  }

  if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
    delete store.authChallenges[challengeToken];
    writeStore(store);
    const error = new Error("This security code is expired. Please request a new code.");
    error.status = 410;
    throw error;
  }

  challenge.attempts = Number(challenge.attempts || 0) + 1;
  if (challenge.attempts > challengeMaxAttempts) {
    delete store.authChallenges[challengeToken];
    writeStore(store);
    const error = new Error("Too many incorrect codes. Please request a new code.");
    error.status = 429;
    throw error;
  }

  if (challenge.codeHash !== challengeHash(challengeToken, code)) {
    store.authChallenges[challengeToken] = challenge;
    writeStore(store);
    const error = new Error("Invalid security code.");
    error.status = 401;
    throw error;
  }

  delete store.authChallenges[challengeToken];
  writeStore(store);
  return challenge;
}

function isStrongPassword(password = "") {
  return (
    String(password).length >= 8 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function passwordRulesMessage() {
  return "Use at least 8 characters with uppercase, lowercase, number, and special character.";
}

function resetLinkHash(oobCode = "") {
  const cleanCode = String(oobCode || "").trim();
  if (!cleanCode) return "";

  return crypto
    .createHash("sha256")
    .update(cleanCode)
    .digest("hex");
}

function cleanupPasswordResetLinks(store) {
  const now = Date.now();
  const retentionMs = 24 * 60 * 60 * 1000;
  Object.entries(store.passwordResetLinks || {}).forEach(([key, record]) => {
    const expiresAt = new Date(record?.expiresAt || 0).getTime();
    const usedAt = new Date(record?.usedAt || 0).getTime();
    const purgeAt = Math.max(expiresAt, usedAt) + retentionMs;
    if (!Number.isFinite(purgeAt) || purgeAt <= now) {
      delete store.passwordResetLinks[key];
    }
  });
}

function rememberPasswordResetLink({ audience = "patient", email, oobCode }) {
  const codeHash = resetLinkHash(oobCode);
  if (!codeHash || !email) return null;

  const now = new Date();
  const expiresAt = new Date(now.getTime() + passwordResetDurationMs);
  const store = readStore();
  store.passwordResetLinks ||= {};
  cleanupPasswordResetLinks(store);
  store.passwordResetLinks[codeHash] = {
    audience: sanitizePlainText(audience, 24),
    createdAt: now.toISOString(),
    email: normalizeEmail(email),
    expiresAt: expiresAt.toISOString(),
    updatedAt: now.toISOString(),
  };
  writeStore(store);
  return store.passwordResetLinks[codeHash];
}

function trackedPasswordResetLink(oobCode = "") {
  const codeHash = resetLinkHash(oobCode);
  if (!codeHash) return null;

  const store = readStore();
  cleanupPasswordResetLinks(store);
  const record = store.passwordResetLinks?.[codeHash] || null;
  writeStore(store);
  return record;
}

function passwordResetAlreadyChangedError() {
  const error = new Error("You already changed your password with this reset link.");
  error.status = 409;
  error.code = "PASSWORD_RESET_ALREADY_USED";
  return error;
}

function passwordResetLinkExpiredError() {
  const error = new Error(
    `Your password reset link has expired. Password reset links are valid for ${passwordResetDurationLabel}.`,
  );
  error.status = 410;
  error.code = "PASSWORD_RESET_EXPIRED";
  return error;
}

function passwordResetLinkUnknownError() {
  const error = new Error("This password reset link is invalid or expired. Please request a new reset link.");
  error.status = 400;
  error.code = "PASSWORD_RESET_INVALID";
  return error;
}

function requireUsablePasswordResetLink(oobCode = "") {
  const record = trackedPasswordResetLink(oobCode);
  if (!record) throw passwordResetLinkUnknownError();
  if (record.usedAt) throw passwordResetAlreadyChangedError();
  if (new Date(record.expiresAt || 0).getTime() <= Date.now()) {
    throw passwordResetLinkExpiredError();
  }
  return record;
}

function markPasswordResetLinkUsed(oobCode = "", email = "") {
  const codeHash = resetLinkHash(oobCode);
  if (!codeHash) return false;

  const store = readStore();
  store.passwordResetLinks ||= {};
  cleanupPasswordResetLinks(store);
  const record = store.passwordResetLinks[codeHash];
  if (!record) return false;

  const now = new Date().toISOString();
  store.passwordResetLinks[codeHash] = {
    ...record,
    email: normalizeEmail(email || record.email),
    usedAt: record.usedAt || now,
    updatedAt: now,
  };
  writeStore(store);
  return true;
}

function cleanPublicOrigin(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";

  try {
    const url = new URL(raw);
    url.pathname = url.pathname.replace(/\/api\/?$/i, "") || "/";
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

function backendPublicOrigin(req) {
  const configuredOrigin =
    process.env.ALPHASTAR_RESET_BASE_URL ||
    process.env.ALPHASTAR_PUBLIC_BASE_URL ||
    process.env.EXPO_PUBLIC_ALPHASTAR_API_BASE_URL ||
    "";
  const configured = cleanPublicOrigin(configuredOrigin);
  if (configured) return configured;

  const forwardedProto = String(req?.headers?.["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim();
  const proto = forwardedProto || req?.protocol || "http";
  const host = String(req?.headers?.["x-forwarded-host"] || req?.headers?.host || "").trim();
  return `${proto}://${host || `127.0.0.1:${port}`}`.replace(/\/+$/, "");
}

function queryParamFromUrl(urlString = "", name = "", depth = 0) {
  if (!urlString || !name || depth > 2) return "";

  try {
    const url = new URL(urlString);
    const direct = url.searchParams.get(name);
    if (direct) return direct;

    for (const nestedParam of ["link", "continueUrl"]) {
      const nested = url.searchParams.get(nestedParam);
      if (!nested) continue;
      const nestedValue = queryParamFromUrl(nested, name, depth + 1);
      if (nestedValue) return nestedValue;
    }
  } catch {
    return "";
  }

  return "";
}

function customPasswordResetLink(firebaseLink, email, audience, req) {
  const oobCode = queryParamFromUrl(firebaseLink, "oobCode");
  if (!oobCode) return firebaseLink;

  const resetUrl = new URL("/reset-password", `${backendPublicOrigin(req)}/`);
  resetUrl.searchParams.set("oobCode", oobCode);
  resetUrl.searchParams.set("email", normalizeEmail(email));
  resetUrl.searchParams.set("audience", sanitizePlainText(audience || "patient", 24));
  return resetUrl.toString();
}

let cachedLogoDataUri;

function logoImageDataUri() {
  if (cachedLogoDataUri !== undefined) return cachedLogoDataUri;

  try {
    const logoPath = path.resolve(__dirname, "../../assets/Logo.png");
    cachedLogoDataUri = `data:image/png;base64,${fs.readFileSync(logoPath).toString("base64")}`;
  } catch (error) {
    console.warn("Unable to load Alphastar logo for reset page.", error.message);
    cachedLogoDataUri = "";
  }

  return cachedLogoDataUri;
}

function resetPasswordPageHtml() {
  const logoSrc = logoImageDataUri();
  const logoMarkup = logoSrc
    ? `<img class="logo" src="${logoSrc}" alt="Alphastar Laboratory">`
    : `<p class="brand-fallback">Alphastar Laboratory</p>`;
  const resetDurationLabel = JSON.stringify(passwordResetDurationLabel);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Reset Password | Alphastar Laboratory</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <style>
      * {
        box-sizing: border-box;
      }

      html,
      body {
        margin: 0;
        min-height: 100%;
      }

      body {
        align-items: flex-start;
        background: #c3ebe2;
        color: #173f3c;
        display: flex;
        font-family: Poppins, Arial, Helvetica, sans-serif;
        justify-content: center;
        overflow-x: hidden;
        padding: 0;
      }

      .phone-frame {
        background: #c3ebe2;
        max-width: 430px;
        min-height: 100vh;
        min-height: 100svh;
        padding: 0 20px;
        width: 100%;
      }

      .shell {
        background: transparent;
        min-height: 100vh;
        min-height: 100svh;
        padding: 72px 0 32px;
        width: 100%;
      }

      .logo {
        display: block;
        height: auto;
        margin: 0 auto 66px;
        max-width: 74%;
        width: 282px;
      }

      .brand-fallback {
        color: #031311;
        font-size: 34px;
        font-weight: 700;
        line-height: 1.1;
        margin: 0 auto 66px;
        text-align: center;
      }

      h1 {
        color: #031311;
        font-size: 38px;
        font-weight: 600;
        line-height: 1.16;
        margin: 0 0 44px;
        text-align: center;
      }

      .subtitle,
      .email,
      .expiry-text,
      .status,
      .success-text {
        color: #6f8782;
        font-size: 16px;
        line-height: 1.55;
        margin: 0;
        text-align: center;
      }

      .subtitle {
        display: none;
      }

      .email {
        color: #173f3c;
        font-size: 15px;
        font-weight: 600;
        margin: -32px 0 28px;
        overflow-wrap: anywhere;
      }

      .email:empty,
      .status:empty {
        display: none;
      }

      .status {
        margin: -24px 0 28px;
      }

      .expiry-text {
        color: #108979;
        font-size: 15px;
        font-weight: 600;
        margin: -14px 0 26px;
      }

      .form {
        display: grid;
        gap: 0;
        margin-top: 0;
      }

      .input-shell {
        align-items: center;
        background: #e7f8f6;
        border-radius: 28px;
        display: flex;
        height: 74px;
        margin-bottom: 18px;
        overflow: hidden;
        position: relative;
        width: 100%;
      }

      .input-icon {
        align-items: center;
        color: #0f8f82;
        display: flex;
        flex: 0 0 64px;
        justify-content: center;
        padding-left: 6px;
      }

      input {
        background: transparent;
        border: 0;
        color: #6f8782;
        flex: 1 1 auto;
        font: 400 22px/1.2 Poppins, Arial, Helvetica, sans-serif;
        height: 100%;
        min-width: 0;
        outline: none;
        padding: 0 60px 0 0;
        width: 100%;
      }

      input::placeholder {
        color: #7f9c98;
        opacity: 1;
      }

      input:focus {
        box-shadow: none;
      }

      .input-shell:focus-within {
        box-shadow: 0 0 0 3px rgba(24, 182, 168, 0.22);
      }

      .toggle-password {
        align-items: center;
        background: transparent;
        border: 0;
        color: #7f9c98;
        cursor: pointer;
        display: flex;
        height: 44px;
        justify-content: center;
        margin: 0;
        padding: 0;
        position: absolute;
        right: 16px;
        top: 50%;
        transform: translateY(-50%);
        width: 44px;
      }

      .toggle-password svg {
        display: block;
      }

      .toggle-password .eye-off,
      .toggle-password.shown .eye-open {
        display: none;
      }

      .toggle-password.shown .eye-off {
        display: block;
      }

      .rules {
        display: grid;
        gap: 12px;
        margin: 2px 0 38px;
        padding: 0;
      }

      .rule {
        align-items: center;
        color: #6f8782;
        display: flex;
        font-size: 16px;
        font-weight: 400;
        gap: 18px;
        line-height: 1.35;
      }

      .rule-dot {
        background: rgba(127, 156, 152, 0.22);
        border: 0;
        border-radius: 999px;
        flex: 0 0 10px;
        height: 10px;
        width: 10px;
      }

      .rule.met {
        color: #108979;
        font-weight: 600;
      }

      .rule.met .rule-dot {
        background: #20c66b;
        border-color: #18b6a8;
        box-shadow: 0 0 0 4px rgba(32, 198, 107, 0.13);
      }

      .message {
        border-radius: 16px;
        display: none;
        font-size: 14px;
        font-weight: 600;
        line-height: 1.45;
        padding: 13px 15px;
        text-align: center;
      }

      .message.show {
        display: block;
      }

      .message.error {
        background: #fee2e2;
        color: #b91c1c;
      }

      .message.ok {
        background: #d9fbef;
        color: #108979;
      }

      .submit-button {
        background: #18b6a8;
        border: 0;
        border-radius: 30px;
        color: #ffffff;
        cursor: pointer;
        font: 600 24px/1 Poppins, Arial, Helvetica, sans-serif;
        height: 76px;
        margin-top: 0;
        width: 100%;
      }

      .submit-button:disabled {
        background: rgba(24, 182, 168, 0.35);
        color: rgba(255, 255, 255, 0.78);
        cursor: not-allowed;
      }

      .state-panel {
        align-items: flex-start;
        background: #ffffff;
        border: 1px solid rgba(15, 143, 130, 0.12);
        border-radius: 8px;
        box-shadow: 0 18px 48px rgba(3, 19, 17, 0.16);
        display: none;
        flex-direction: column;
        margin: 10px auto 0;
        padding: 30px 28px 32px;
        text-align: left;
        width: 100%;
      }

      .state-panel.show {
        display: flex;
      }

      .state-title {
        color: #031311;
        font-size: 28px;
        font-weight: 700;
        line-height: 1.22;
        margin: 0 0 18px;
      }

      .state-message {
        color: #222222;
        font-size: 19px;
        font-weight: 400;
        line-height: 1.55;
        margin: 0;
      }

      .state-panel.warning .state-title {
        color: #8a2d1f;
      }

      body.final-reset-state #pageTitle,
      body.final-reset-state #emailText,
      body.final-reset-state #statusText,
      body.final-reset-state #expiryText,
      body.final-reset-state #resetForm,
      body.final-reset-state #message {
        display: none !important;
      }

      body.final-reset-state .logo {
        margin-bottom: 48px;
      }

      body.final-reset-state .state-panel.show {
        display: flex !important;
      }

      @media (max-width: 430px) {
        .shell {
          padding: 70px 0 34px;
        }

        .logo {
          margin-bottom: 64px;
          width: 270px;
        }

        h1 {
          font-size: 36px;
          margin-bottom: 42px;
        }

        .input-shell {
          border-radius: 27px;
          height: 72px;
          margin-bottom: 17px;
        }

        input {
          font-size: 22px;
        }

        .rules {
          margin-bottom: 36px;
        }

        .rule {
          font-size: 16px;
        }

        .submit-button {
          border-radius: 29px;
          font-size: 20px;
          height: 72px;
        }
      }

      body.desktop-site-mobile {
        display: block;
        min-width: 100vw;
      }

      body.desktop-site-mobile .phone-frame {
        margin: 0 auto;
        max-width: 430px;
        transform: scale(var(--mobile-scale, 1));
        transform-origin: top center;
        width: 430px;
      }

      @supports (zoom: 1) {
        body.desktop-site-mobile .phone-frame {
          transform: none;
          zoom: var(--mobile-scale, 1);
        }
      }
    </style>
  </head>
  <body>
    <div class="phone-frame">
      <main class="shell">
        ${logoMarkup}
        <h1 id="pageTitle">Reset Password</h1>
        <p class="subtitle">Create a new password that meets all requirements.</p>
        <p id="emailText" class="email"></p>
        <p id="statusText" class="status">Checking reset link...</p>
        <p id="expiryText" class="expiry-text"></p>

        <form id="resetForm" class="form" hidden>
        <label class="input-shell">
          <span class="input-icon" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
              <rect x="5" y="10" width="14" height="10" rx="2"></rect>
              <path d="M8 10V7a4 4 0 0 1 8 0v3"></path>
            </svg>
          </span>
          <input id="password" autocomplete="new-password" minlength="8" type="password" required>
          <button class="toggle-password" type="button" data-target="password" aria-label="Show password">
            <svg class="eye-open" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
            <svg class="eye-off" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 3l18 18"></path>
              <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"></path>
              <path d="M9.9 4.4A10.7 10.7 0 0 1 12 4c6.5 0 10 8 10 8a18.2 18.2 0 0 1-3.1 4.4"></path>
              <path d="M6.1 6.1C3.5 7.8 2 12 2 12s3.5 8 10 8c1.4 0 2.7-.3 3.9-.9"></path>
            </svg>
          </button>
        </label>
        <label class="input-shell">
          <span class="input-icon" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
              <rect x="5" y="10" width="14" height="10" rx="2"></rect>
              <path d="M8 10V7a4 4 0 0 1 8 0v3"></path>
            </svg>
          </span>
          <input id="confirmPassword" autocomplete="new-password" minlength="8" type="password" required>
          <button class="toggle-password" type="button" data-target="confirmPassword" aria-label="Show password">
            <svg class="eye-open" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
            <svg class="eye-off" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 3l18 18"></path>
              <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"></path>
              <path d="M9.9 4.4A10.7 10.7 0 0 1 12 4c6.5 0 10 8 10 8a18.2 18.2 0 0 1-3.1 4.4"></path>
              <path d="M6.1 6.1C3.5 7.8 2 12 2 12s3.5 8 10 8c1.4 0 2.7-.3 3.9-.9"></path>
            </svg>
          </button>
        </label>

        <div class="rules" aria-live="polite">
          <div class="rule" data-rule="length"><span class="rule-dot"></span><span>8 characters minimum</span></div>
          <div class="rule" data-rule="number"><span class="rule-dot"></span><span>At least one number</span></div>
          <div class="rule" data-rule="case"><span class="rule-dot"></span><span>Upper &amp; lowercase letters</span></div>
          <div class="rule" data-rule="special"><span class="rule-dot"></span><span>At least one special character</span></div>
        </div>

        <div id="message" class="message"></div>
        <button id="submitButton" class="submit-button" type="submit" disabled>Reset Password</button>
      </form>

      <section id="statePanel" class="state-panel" hidden>
        <h2 id="stateTitle" class="state-title"></h2>
        <p id="stateMessage" class="state-message"></p>
      </section>
      </main>
    </div>

    <script>
      function applyForcedMobileView() {
        const frameWidth = 430;
        const layoutWidth = Math.max(
          window.innerWidth || 0,
          document.documentElement.clientWidth || 0,
        );
        const screenShortSide = Math.min(screen.width || layoutWidth, screen.height || layoutWidth);
        const touchDevice =
          navigator.maxTouchPoints > 0 ||
          (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
        const phoneInDesktopMode =
          touchDevice &&
          layoutWidth > frameWidth + 80 &&
          layoutWidth <= 1100 &&
          screenShortSide <= 1100;

        if (!phoneInDesktopMode) {
          document.documentElement.style.setProperty("--mobile-scale", "1");
          document.body.classList.remove("desktop-site-mobile");
          document.body.style.minHeight = "";
          return;
        }

        const scale = Math.min(3, Math.max(1, layoutWidth / frameWidth));
        const frame = document.querySelector(".phone-frame");
        document.documentElement.style.setProperty("--mobile-scale", String(scale));
        document.body.classList.add("desktop-site-mobile");
        if (frame) {
          document.body.style.minHeight = String(Math.ceil(frame.scrollHeight * scale)) + "px";
        }
      }

      window.addEventListener("resize", applyForcedMobileView);
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", applyForcedMobileView);
      }

      const params = new URLSearchParams(window.location.search);
      const oobCode = params.get("oobCode") || "";
      const emailHint = params.get("email") || "";
      const pageTitle = document.getElementById("pageTitle");
      const emailText = document.getElementById("emailText");
      const statusText = document.getElementById("statusText");
      const expiryText = document.getElementById("expiryText");
      const form = document.getElementById("resetForm");
      const passwordInput = document.getElementById("password");
      const confirmInput = document.getElementById("confirmPassword");
      const submitButton = document.getElementById("submitButton");
      const message = document.getElementById("message");
      const statePanel = document.getElementById("statePanel");
      const stateTitle = document.getElementById("stateTitle");
      const stateMessage = document.getElementById("stateMessage");
      const resetDurationLabel = ${resetDurationLabel};
      let expiresAtMs = 0;
      let expiryTimer = null;

      const rules = {
        length: (value) => value.length >= 8,
        number: (value) => /\\d/.test(value),
        case: (value) => /[a-z]/.test(value) && /[A-Z]/.test(value),
        special: (value) => /[^A-Za-z0-9]/.test(value),
      };

      function setMessage(text, type) {
        message.textContent = text || "";
        message.className = text ? "message show " + type : "message";
        requestAnimationFrame(applyForcedMobileView);
      }

      function clearFinalState() {
        document.body.classList.remove("final-reset-state");
        statePanel.hidden = true;
        statePanel.className = "state-panel";
        stateTitle.textContent = "";
        stateMessage.textContent = "";
      }

      function showFinalState(title, text, tone) {
        stopExpiryTimer();
        document.body.classList.add("final-reset-state");
        pageTitle.textContent = title;
        emailText.textContent = "";
        statusText.textContent = "";
        expiryText.textContent = "";
        form.hidden = true;
        submitButton.disabled = true;
        setMessage("", "");
        stateTitle.textContent = title;
        stateMessage.textContent = text;
        statePanel.hidden = false;
        statePanel.className = "state-panel show " + (tone || "success");
        requestAnimationFrame(applyForcedMobileView);
      }

      function showExpiredState() {
        showFinalState(
          "Reset Link Expired",
          "Your password reset link has expired. Please request a new reset link.",
          "warning",
        );
      }

      function showAlreadyChangedState() {
        showFinalState(
          "Password Already Changed",
          "You already changed your password with this reset link.",
          "success",
        );
      }

      function showLinkErrorState(error) {
        if (error?.code === "PASSWORD_RESET_ALREADY_USED") {
          showAlreadyChangedState();
          return true;
        }
        if (error?.code === "PASSWORD_RESET_EXPIRED") {
          showExpiredState();
          return true;
        }
        if (error?.code === "PASSWORD_RESET_INVALID") {
          showUnavailableState(error.message);
          return true;
        }
        return false;
      }

      function showUnavailableState(text) {
        showFinalState(
          "Reset Link Unavailable",
          text || "This password reset link is invalid or expired. Please request a new reset link.",
          "warning",
        );
      }

      function formatCountdown(totalSeconds) {
        const safeSeconds = Math.max(0, Number(totalSeconds) || 0);
        const minutes = Math.floor(safeSeconds / 60);
        const seconds = safeSeconds % 60;
        return String(minutes) + ":" + String(seconds).padStart(2, "0");
      }

      function stopExpiryTimer() {
        if (!expiryTimer) return;
        clearInterval(expiryTimer);
        expiryTimer = null;
      }

      function updateExpiryCountdown() {
        if (!expiresAtMs) {
          expiryText.textContent = "";
          return;
        }

        const remainingSeconds = Math.ceil((expiresAtMs - Date.now()) / 1000);
        if (remainingSeconds <= 0) {
          showExpiredState();
          return;
        }

        expiryText.textContent = "Reset link expires in " + formatCountdown(remainingSeconds);
      }

      function startExpiryCountdown(expiresAt, expiresInSeconds) {
        const serverRemainingSeconds = Number(expiresInSeconds);
        if (Number.isFinite(serverRemainingSeconds) && serverRemainingSeconds > 0) {
          expiresAtMs = Date.now() + serverRemainingSeconds * 1000;
        } else {
          expiresAtMs = new Date(expiresAt || "").getTime();
        }
        if (!Number.isFinite(expiresAtMs)) return;
        stopExpiryTimer();
        updateExpiryCountdown();
        expiryTimer = setInterval(updateExpiryCountdown, 1000);
      }

      function setRule(name, met) {
        const item = document.querySelector('[data-rule="' + name + '"]');
        if (item) item.classList.toggle("met", Boolean(met));
      }

      function updateRules() {
        const value = passwordInput.value;
        const results = {
          length: rules.length(value),
          number: rules.number(value),
          case: rules.case(value),
          special: rules.special(value),
        };
        const passwordsMatch = value.length > 0 && value === confirmInput.value;

        Object.entries(results).forEach(([name, met]) => setRule(name, met));
        submitButton.disabled = !Object.values(results).every(Boolean) || !passwordsMatch;

        if (confirmInput.value && !passwordsMatch) {
          setMessage("Password and confirm password must match.", "error");
        } else if (message.textContent === "Password and confirm password must match.") {
          setMessage("", "");
        }
      }

      document.querySelectorAll(".toggle-password").forEach((button) => {
        const target = document.getElementById(button.dataset.target);
        if (!target) return;

        button.addEventListener("click", () => {
          const shouldShow = target.type === "password";
          target.type = shouldShow ? "text" : "password";
          button.classList.toggle("shown", shouldShow);
          button.setAttribute("aria-label", shouldShow ? "Hide password" : "Show password");
        });
      });

      async function api(path, body) {
        const response = await fetch(path, {
          body: JSON.stringify(body),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || result.ok === false) {
          const error = new Error(result.error || "Request failed. Please try again.");
          error.code = result.code || "";
          throw error;
        }
        return result;
      }

      async function verifyLink() {
        if (!oobCode) {
          showUnavailableState("This reset link is missing its security code.");
          return;
        }

        try {
          const result = await api("/api/password-reset/verify", { oobCode });
          clearFinalState();
          pageTitle.textContent = "Reset Password";
          emailText.textContent = result.email || emailHint;
          statusText.textContent = "";
          startExpiryCountdown(result.expiresAt, result.expiresInSeconds);
          form.hidden = false;
          passwordInput.placeholder = "Password";
          confirmInput.placeholder = "Confirm Password";
          updateRules();
          requestAnimationFrame(applyForcedMobileView);
        } catch (error) {
          if (!showLinkErrorState(error)) {
            showUnavailableState(error.message);
          }
        }
      }

      passwordInput.addEventListener("input", updateRules);
      confirmInput.addEventListener("input", updateRules);

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        setMessage("", "");
        submitButton.disabled = true;
        submitButton.textContent = "Please wait...";

        try {
          await api("/api/password-reset/confirm", {
            oobCode,
            password: passwordInput.value,
          });
          showFinalState(
            "Password Changed Successfully",
            "Your Alphastar password has been changed successfully.",
            "success",
          );
        } catch (error) {
          if (!showLinkErrorState(error)) {
            setMessage(error.message, "error");
            updateRules();
          }
        } finally {
          submitButton.textContent = "Reset Password";
        }
      });

      applyForcedMobileView();
      verifyLink();
    </script>
  </body>
</html>`;
}

function passwordResetCodeError(error) {
  const message = String(error?.message || "").toUpperCase();
  if (message.includes("EXPIRED_OOB_CODE")) {
    const next = new Error("Your password reset link has expired. Please request a new reset link.");
    next.status = 410;
    next.code = "PASSWORD_RESET_EXPIRED";
    return next;
  }
  if (message.includes("INVALID_OOB_CODE") || message.includes("MISSING_OOB_CODE")) {
    const next = new Error("This reset link is invalid or already used. Please request a new reset link.");
    next.status = 400;
    next.code = "PASSWORD_RESET_INVALID";
    return next;
  }
  if (message.includes("WEAK_PASSWORD")) {
    const next = new Error(passwordRulesMessage());
    next.status = 400;
    return next;
  }
  return null;
}

async function firebaseRequest(pathName, body) {
  if (!firebaseApiKey) {
    const error = new Error("Firebase API key is not configured on the backend.");
    error.status = 503;
    throw error;
  }

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/${pathName}?key=${encodeURIComponent(
      firebaseApiKey,
    )}`,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
  );
  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(result?.error?.message || `Firebase request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  return result;
}

async function firebaseEmailRegistered(email) {
  if (!firebaseApiKey) return null;

  try {
    const result = await firebaseRequest("accounts:createAuthUri", {
      continueUri: "https://alphastar.local",
      identifier: normalizeEmail(email),
    });
    return Boolean(result.registered);
  } catch {
    return null;
  }
}

function isFirebaseInvalidCredentials(error) {
  const message = String(error?.message || "").toUpperCase();
  return (
    message.includes("EMAIL_NOT_FOUND") ||
    message.includes("INVALID_PASSWORD") ||
    message.includes("INVALID_LOGIN_CREDENTIALS") ||
    message.includes("USER_DISABLED") ||
    message.includes("MISSING_PASSWORD") ||
    message.includes("INVALID_EMAIL")
  );
}

function isFirebaseEmailNotFound(error) {
  const code = String(error?.code || "").trim().toLowerCase();
  const message = String(error?.message || "").toUpperCase();
  return (
    code === "auth/user-not-found" ||
    code.endsWith("/user-not-found") ||
    message.includes("EMAIL_NOT_FOUND") ||
    message.includes("USER_NOT_FOUND")
  );
}

async function patientAuthEmailMissing(email, signInError) {
  if (isFirebaseEmailNotFound(signInError)) return true;
  const appInstance = firebaseAdminApp();
  if (!appInstance) return false;

  try {
    await getAuth(appInstance).getUserByEmail(normalizeEmail(email));
    return false;
  } catch (lookupError) {
    // Firebase may hide an unknown email behind INVALID_LOGIN_CREDENTIALS.
    // If Admin cannot check, keep the generic credential error.
    return isFirebaseEmailNotFound(lookupError);
  }
}

function passwordResetEmailNotRegisteredError(audience = "patient") {
  const error = new Error(
    audience === "staff"
      ? "This email is not registered in the Alphastar desktop system."
      : "Your email is not registered. This account does not exist in the Alphastar mobile app.",
  );
  error.status = 404;
  return error;
}

function customPasswordResetEmailUnavailableError() {
  const error = new Error(
    "Password reset email cannot be sent yet. Add Firebase Admin credentials to alphastar-mobile/backend/.env, then restart the backend.",
  );
  error.status = 503;
  return error;
}

async function firebaseSignInWithPassword(email, password) {
  return firebaseRequest("accounts:signInWithPassword", {
    email: normalizeEmail(email),
    password: String(password || ""),
    returnSecureToken: true,
  });
}

async function firebaseSignInWithGoogleIdToken(googleIdToken) {
  if (separatePatientProviders) {
    await ensureFirebaseProviderSeparation({ app: firebaseAdminApp(), projectId: firebaseProjectId });
  }
  return firebaseRequest("accounts:signInWithIdp", {
    postBody: `id_token=${encodeURIComponent(String(googleIdToken || ""))}&providerId=google.com`,
    requestUri: "http://localhost",
    returnIdpCredential: true,
    returnSecureToken: true,
  });
}

async function readVerifiedGoogleEmail(uid, user) {
  const subject = googleProviderUid(user);
  const appInstance = firebaseAdminApp();
  if (!subject || !uid || !appInstance) return "";
  const snapshot = await getDatabase(appInstance).ref(`patientProviderIdentities/${uid}`).get();
  const saved = snapshot.val();
  return saved?.authProviderId === "google.com" && saved.providerUid === subject ? normalizeEmail(saved.email) : "";
}

async function firebaseGoogleUserFromIdToken(idToken, exchangeResult) {
  const result = await firebaseRequest("accounts:lookup", { idToken });
  const user = Array.isArray(result?.users) ? result.users[0] : null;
  if (!user || !String(user.localId || "").trim()) {
    const error = new Error("Google sign-in expired. Please choose your Google account again.");
    error.status = 401;
    throw error;
  }

  if (separatePatientProviders) {
    assertSeparateProvider(user, "google.com");
    let email = providerEmail(user, "google.com");
    if (!email && exchangeResult) {
      email = verifiedGoogleExchangeEmail(exchangeResult, user);
      if (isValidEmail(email)) {
        // Durable, server-written identity mapping, not a patient profile.
        // In multiple-account mode Google profile/email fields can be absent.
        await getDatabase(firebaseAdminApp()).ref(`patientProviderIdentities/${user.localId}`).set({
          authProviderId: "google.com", providerUid: googleProviderUid(user), email,
        });
      }
    }
    if (!email) email = await readVerifiedGoogleEmail(user.localId, user);
    if (!isValidEmail(email)) {
      throw Object.assign(new Error("Google did not return your account email. Please choose your Google account again."), { status: 401 });
    }
    return { ...user, email, emailVerified: true };
  }

  const hasGoogleProvider = Array.isArray(user.providerUserInfo) &&
    user.providerUserInfo.some((provider) => provider.providerId === "google.com");
  if (!hasGoogleProvider) {
    const error = new Error("Please sign in using the Google button to continue.");
    error.status = 403;
    throw error;
  }
  if (!user.emailVerified || !isValidEmail(normalizeEmail(user.email))) {
    const error = new Error("Use a verified Google email address to create a patient account.");
    error.status = 403;
    throw error;
  }

  return user;
}

function googleAuthError(error) {
  const message = String(error?.message || "").toUpperCase();
  if (message.includes("EMAIL_EXISTS") || message.includes("FEDERATED_USER_ID_ALREADY_LINKED")) {
    const next = new Error(
      "This email is already linked to an Alphastar account. Sign in with that account's current method or contact the clinic to link Google sign-in.",
    );
    next.status = 409;
    return next;
  }
  if (message.includes("OPERATION_NOT_ALLOWED")) {
    const next = new Error("Google sign-in is not enabled for Alphastar yet. Please sign in with email and password.");
    next.status = 503;
    return next;
  }
  if (message.includes("INVALID_IDP_RESPONSE") || message.includes("INVALID_ID_TOKEN")) {
    const next = new Error("Google could not verify this sign-in. Please try again.");
    next.status = 401;
    return next;
  }
  return error;
}

function duplicateEmailError() {
  const error = new Error("Email is already registered. Please use a different email or login instead.");
  error.status = 409;
  error.code = "PATIENT_EMAIL_ALREADY_REGISTERED";
  return error;
}

async function checkGoogleOnlyPatientSignup(email) {
  if (separatePatientProviders) return;
  const appInstance = firebaseAdminApp();
  if (!appInstance) return;

  let authUser;
  try {
    authUser = await getAuth(appInstance).getUserByEmail(email);
  } catch (error) {
    if (isFirebaseEmailNotFound(error)) return;
    throw Object.assign(new Error("Account registration is temporarily unavailable. Please try again shortly."), { status: 503 });
  }
  const providers = authUser.providerData || [];
  if (providers.some(({ providerId }) => providerId === "google.com") &&
      !providers.some(({ providerId }) => providerId === "password")) {
    throw Object.assign(new Error("This email uses Google sign-in. Go back to Login and tap Continue with Google to access or finish setting up your account."), {
      status: 409,
      code: "PATIENT_SIGNUP_USE_GOOGLE",
    });
  }
}

function existingPatientAccountRecoveryError() {
  const error = new Error(
    "An account already exists for this email. Sign in or use Forgot password to recover it.",
  );
  error.status = 409;
  error.code = "PATIENT_EMAIL_ALREADY_REGISTERED";
  return error;
}

function isFirebaseEmailExists(error) {
  return String(error?.message || "").toUpperCase().includes("EMAIL_EXISTS");
}

function recordHasEmail(record, email) {
  const normalized = normalizeEmail(email);
  if (!record || typeof record !== "object" || !normalized) return false;

  return [
    record.email,
    record.normalizedEmail,
    record.userEmail,
    record.contactEmail,
    record.patientEmail,
  ].some((value) => normalizeEmail(value) === normalized);
}

function collectionHasEmail(collection, email, ownUid = "") {
  return Boolean(collectionEmailOwner(collection, email, ownUid));
}

function collectionEmailOwner(collection, email, ownUid = "") {
  const normalized = normalizeEmail(email);
  if (!collection || typeof collection !== "object" || !normalized) return "";

  for (const [uid, record] of Object.entries(collection)) {
    const ownerUid = String(record?.uid || record?.userId || uid);
    if (ownUid && String(uid) === String(ownUid)) continue;
    if (ownUid && ownerUid === String(ownUid)) continue;
    if (recordHasEmail(record, normalized)) return ownerUid || String(uid);
  }

  return "";
}

function accountRole(record = {}) {
  return String(record?.role || record?.accountRole || record?.userRole || "")
    .trim()
    .toLowerCase();
}

function isStaffRole(role = "") {
  return staffRoles.has(String(role || "").trim().toLowerCase());
}

function collectionEmailMatch(collection, email, ownUid = "", collectionName = "") {
  const normalized = normalizeEmail(email);
  if (!collection || typeof collection !== "object" || !normalized) return null;

  for (const [uid, record] of Object.entries(collection)) {
    const ownerUid = String(record?.uid || record?.userId || uid);
    if (ownUid && String(uid) === String(ownUid)) continue;
    if (ownUid && ownerUid === String(ownUid)) continue;
    if (recordHasEmail(record, normalized)) {
      return {
        collection: collectionName,
        record,
        role: accountRole(record),
        uid: ownerUid || String(uid),
      };
    }
  }

  return null;
}

function emailRegistryMatch(emailRegistry, email, authProviderId = "password") {
  const normalized = normalizeEmail(email);
  const registryKey = emailRegistryKey(normalized, authProviderId);
  const record = emailRegistry?.[registryKey] ||
    (separatePatientProviders ? emailRegistry?.[legacyRegistryKey(normalized)] : null);
  if (!record) return null;

  return {
    collection: "emailRegistry",
    record,
    role: "patient",
    uid: String(record.uid || ""),
  };
}

function databaseAccountFromCollections(
  collections,
  email,
  audience = "patient",
  source = "local",
  options = {},
) {
  const normalized = normalizeEmail(email);
  if (!normalized || !collections || typeof collections !== "object") return null;
  if (separatePatientProviders && audience === "patient") {
    collections = providerCollections(collections, options.authProviderId || "password");
  }
  const includePatientRegistry = options.includePatientRegistry !== false;

  const usersMatch = collectionEmailMatch(collections.users, normalized, "", "users");
  const patientProfileMatch = collectionEmailMatch(
    collections.patientProfiles,
    normalized,
    "",
    "patientProfiles",
  );
  const profileMatch = collectionEmailMatch(collections.profiles, normalized, "", "profiles");

  if (audience === "staff") {
    const account = findStaffAccount(collections, normalized);
    if (!account) return null;

    return {
      ...account,
      role: account.role || "staff",
      source,
    };
  }

  const profileAccount = [patientProfileMatch, profileMatch, usersMatch].find((candidate) => {
    if (!candidate) return false;
    return !isStaffRole(candidate.role);
  });
  const registryMatch = includePatientRegistry
    ? emailRegistryMatch(collections.emailRegistry, normalized, options.authProviderId)
    : null;
  const account = profileAccount || registryMatch;
  if (!account) return null;

  return {
    ...account,
    role: "patient",
    source,
  };
}

function localDatabaseAccount(email, audience = "patient", options = {}) {
  return databaseAccountFromCollections(readStore(), email, audience, "local", options);
}

function localPatientUidsForEmail(store, email, exceptUid = "", authProviderId = "password") {
  if (separatePatientProviders) store = providerCollections(store, authProviderId);
  const uids = new Set();
  for (const collection of ["users", "patientProfiles", "profiles"]) {
    for (const [key, row] of Object.entries(store?.[collection] || {})) {
      if (!recordHasEmail(row, email)) continue;
      const uid = String(row?.uid || row?.userId || key);
      if (uid && uid !== exceptUid) uids.add(uid);
    }
  }
  const registryUid = String(store?.emailRegistry?.[emailRegistryKey(email, authProviderId)]?.uid || "");
  if (registryUid && registryUid !== exceptUid) uids.add(registryUid);
  return [...uids];
}

function removeConfirmedOrphanLocalPatients(email, orphanUids = []) {
  if (!orphanUids.length) return;
  const store = readStore();
  const confirmed = new Set(orphanUids.map(String));
  for (const uid of confirmed) {
    if (findStaffAccount(store, email, uid)) throw staffAccountError();
  }
  for (const collection of ["users", "patientProfiles", "profiles"]) {
    for (const [key, row] of Object.entries(store[collection] || {})) {
      const uid = String(row?.uid || row?.userId || key);
      if (confirmed.has(uid) && recordHasEmail(row, email)) delete store[collection][key];
    }
  }
  const registryKey = emailRegistryKey(email);
  if (confirmed.has(String(store.emailRegistry?.[registryKey]?.uid || ""))) {
    delete store.emailRegistry[registryKey];
  }
  writeStore(store);
}

function realtimeUrl(pathName, idToken = "") {
  if (!firebaseDatabaseUrl) return "";
  const baseUrl = firebaseDatabaseUrl.replace(/\/+$/, "");
  const cleanPath = String(pathName || "").replace(/^\/+/, "");
  const authQuery = idToken ? `?auth=${encodeURIComponent(idToken)}` : "";
  return `${baseUrl}/${cleanPath}.json${authQuery}`;
}

async function realtimeGet(pathName, idToken = "") {
  const url = realtimeUrl(pathName, idToken);
  if (!url) return null;

  const response = await fetch(url);
  if (!response.ok) {
    const error = new Error(`Firebase Realtime Database request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }

  return response.json().catch(() => null);
}

async function realtimePut(pathName, idToken = "", value = {}) {
  const url = realtimeUrl(pathName, idToken);
  if (!url) return null;

  const response = await fetch(url, {
    body: JSON.stringify(value),
    headers: { "Content-Type": "application/json" },
    method: "PUT",
  });
  if (!response.ok) {
    const error = new Error(`Firebase Realtime Database write failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }

  return response.json().catch(() => null);
}

async function realtimeSet(pathName, value, idToken = "") {
  if (!firebaseDatabaseUrl) return false;

  const appInstance = firebaseAdminApp();
  if (appInstance) {
    await getDatabase(appInstance).ref(pathName).set(value);
    return true;
  }

  if (!idToken) return false;
  await realtimePut(pathName, idToken, value);
  return true;
}

const mirrorPatientAccount = createPatientAccountMirror({
  getFirebaseApp: firebaseAdminApp,
  getDatabase,
  urlFor: realtimeUrl,
  fetch: (...args) => fetch(...args),
});

function sharedPatientUserId(row = {}) {
  return String(row.userId || row.patientUserId || row.patientId || "").trim();
}

function normalizeSharedRealtimeRow(collection, row = {}) {
  const next = { ...row };
  const patientUserId = sharedPatientUserId(next);

  if (
    patientUserId &&
    ["appointments", "queueEntries", "medicalRecords", "notifications", "payments"].includes(
      collection,
    )
  ) {
    next.userId = next.userId || patientUserId;
  }

  if (collection === "appointments" && patientUserId) {
    next.patientUserId = next.patientUserId || patientUserId;
    next.patientId = next.patientId || patientUserId;
  }

  if (collection === "notifications" && !next.createdAt && next.timestamp) {
    next.createdAt = next.timestamp;
  }

  return next;
}

async function mirrorRealtimeRow(collection, row, idToken = "") {
  if (!row?.id) return false;

  const value = normalizeSharedRealtimeRow(collection, row);
  try {
    return await realtimeSet(`${collection}/${value.id}`, value, idToken);
  } catch (error) {
    console.warn(`Unable to mirror ${collection}/${value.id} to Firebase.`, error.message);
    return false;
  }
}

async function mirrorRealtimeCollection(collection, value, idToken = "") {
  try {
    return await realtimeSet(collection, value, idToken);
  } catch (error) {
    console.warn(`Unable to mirror ${collection} to Firebase.`, error.message);
    return false;
  }
}

async function databaseEmailRegistered(email, idToken = "", ownUid = "") {
  return Boolean(await databaseEmailOwner(email, idToken, ownUid));
}

async function databaseEmailOwner(email, idToken = "", ownUid = "") {
  if (!firebaseDatabaseUrl || !idToken) return null;
  const normalized = normalizeEmail(email);
  if (!normalized) return "";

  if (separatePatientProviders) {
    // Registration is email/password only. Use Admin reads: patients cannot
    // list other patients, and a Google account is not a duplicate here.
    const account = await adminDatabaseAccount(normalized, "patient", { authProviderId: "password" });
    return account?.uid && account.uid !== ownUid ? account.uid : "";
  }

  try {
    const [users, profiles] = await Promise.all([
      realtimeGet("users", idToken),
      realtimeGet("patientProfiles", idToken),
    ]);

    return (
      collectionEmailOwner(users, normalized, ownUid) ||
      collectionEmailOwner(profiles, normalized, ownUid) ||
      ""
    );
  } catch (error) {
    console.warn("Unable to check Firebase database email duplicates.", error.message);
    return null;
  }
}

async function claimDatabaseEmailRegistry(email, uid, idToken = "", options = {}) {
  if (!firebaseDatabaseUrl || !idToken || !uid) return false;

  const normalized = normalizeEmail(email);
  const registryKey = emailRegistryKey(normalized, options.authProviderId);
  const registryPath = `emailRegistry/${registryKey}`;
  if (separatePatientProviders) {
    const appInstance = firebaseAdminApp();
    if (!appInstance) throw Object.assign(new Error("Account registration is temporarily unavailable."), { status: 503 });
    const result = await getDatabase(appInstance).ref(registryPath).transaction(existing => {
      if (existing?.uid && existing.uid !== uid) return undefined;
      return {
        authProviderId: patientProviderId(options.authProviderId),
        createdAt: existing?.createdAt || new Date().toISOString(),
        emailHash: registryKey, maskedEmail: maskEmail(normalized), uid,
        updatedAt: new Date().toISOString(),
      };
    });
    if (!result.committed) throw duplicateEmailError();
    return true;
  }
  const existing = await realtimeGet(registryPath, idToken).catch((error) => {
    console.warn("Unable to read Firebase email registry.", error.message);
    return null;
  });

  if (existing && existing.uid && existing.uid !== uid && !options.allowReplace) {
    throw duplicateEmailError();
  }

  await realtimePut(registryPath, idToken, {
    ...(separatePatientProviders ? { authProviderId: patientProviderId(options.authProviderId) } : {}),
    createdAt: existing?.createdAt || new Date().toISOString(),
    emailHash: registryKey,
    maskedEmail: maskEmail(normalized),
    uid,
    updatedAt: new Date().toISOString(),
  }).catch((error) => {
    console.warn("Unable to update Firebase email registry.", error.message);
  });

  return true;
}

async function deleteFirebaseAuthSessionUser(idToken = "") {
  if (!idToken) return false;
  try {
    await firebaseRequest("accounts:delete", { idToken });
    return true;
  } catch (error) {
    console.warn("Unable to roll back duplicate Firebase Auth account.", error.message);
    return false;
  }
}

function firebaseAdminApp() {
  if (getApps().length) return getApp();

  try {
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "";
    const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || "";
    const credential = serviceAccountJson
      ? cert(JSON.parse(serviceAccountJson))
      : serviceAccountPath
        ? cert(require(path.resolve(serviceAccountPath)))
        : process.env.K_SERVICE || process.env.FUNCTION_TARGET || process.env.GAE_SERVICE || process.env.FIREBASE_CONFIG
          ? applicationDefault()
          : null;

    if (!credential) return null;

    return initializeApp({
      credential,
      databaseURL: firebaseDatabaseUrl || undefined,
      projectId: firebaseProjectId || undefined,
    });
  } catch (error) {
    console.warn("Firebase Admin is not available.", error.message);
    return null;
  }
}

async function adminDatabaseEmailOwner(email, ownUid = "") {
  const appInstance = firebaseAdminApp();
  if (!appInstance || !firebaseDatabaseUrl) return null;

  const normalized = normalizeEmail(email);
  if (!normalized) return "";

  try {
    const [usersSnapshot, profilesSnapshot] = await Promise.all([
      getDatabase(appInstance).ref("users").once("value"),
      getDatabase(appInstance).ref("patientProfiles").once("value"),
    ]);
    return (
      collectionEmailOwner(usersSnapshot.val(), normalized, ownUid) ||
      collectionEmailOwner(profilesSnapshot.val(), normalized, ownUid) ||
      ""
    );
  } catch (error) {
    console.warn("Unable to check Firebase Admin database email duplicates.", error.message);
    return null;
  }
}

async function adminDatabaseAccount(email, audience = "patient", options = {}) {
  const appInstance = firebaseAdminApp();
  if (!appInstance || !firebaseDatabaseUrl) return null;

  try {
    const [usersSnapshot, profilesSnapshot, staffSnapshot, emailRegistrySnapshot] =
      await Promise.all([
        getDatabase(appInstance).ref("users").once("value"),
        getDatabase(appInstance).ref("patientProfiles").once("value"),
        getDatabase(appInstance).ref("staff").once("value"),
        getDatabase(appInstance).ref("emailRegistry").once("value"),
      ]);

    return databaseAccountFromCollections(
      {
        emailRegistry: emailRegistrySnapshot.val(),
        patientProfiles: profilesSnapshot.val(),
        staff: staffSnapshot.val(),
        users: usersSnapshot.val(),
      },
      email,
      audience,
      "firebase",
      options,
    );
  } catch (error) {
    console.warn("Unable to check Firebase Admin account records.", error.message);
    if (separatePatientProviders) {
      throw Object.assign(new Error("Patient account lookup is temporarily unavailable. Please try again."), { status: 503 });
    }
    return null;
  }
}

async function registeredDatabaseAccount(email, audience = "patient", options = {}) {
  const localAccount = localDatabaseAccount(email, audience, options);
  // Google identities may not have a primary Auth email in multiple-account
  // mode. Never run password-email orphan cleanup against their UID.
  if (separatePatientProviders && audience === "patient" && options.authProviderId === "google.com") {
    return (await adminDatabaseAccount(email, audience, options)) || localAccount;
  }
  if (localAccount && (localAccount.collection !== "emailRegistry" || options.confirmStaleLocalPatient)) {
    if (audience === "patient" && options.confirmStaleLocalPatient) {
      const appInstance = firebaseAdminApp();
      if (!appInstance || !firebaseDatabaseUrl) return localAccount;

      const unavailable = () => Object.assign(
        new Error("Account registration is temporarily unavailable. Please try again shortly."),
        { status: 503, code: "PATIENT_SIGNUP_ACCOUNT_CHECK_UNAVAILABLE" },
      );
      const localStore = readStore();
      if (findStaffAccount(localStore, email, localAccount.uid)) return localAccount;

      const auth = getAuth(appInstance);
      const currentUid = String(options.currentPatientUid || "").trim();
      let emailAuthUser = null;

      try {
        emailAuthUser = await auth.getUserByEmail(normalizeEmail(email));
      } catch (error) {
        if (!isFirebaseEmailNotFound(error)) throw unavailable();
      }
      if (currentUid ? String(emailAuthUser?.uid || "") !== currentUid : emailAuthUser) {
        return localAccount;
      }

      const orphanUids = localPatientUidsForEmail(localStore, email, currentUid, options.authProviderId);
      for (const uid of orphanUids) {
        if (findStaffAccount(localStore, email, uid)) return localAccount;
        try {
          await auth.getUser(uid);
          return localAccount;
        } catch (error) {
          if (!isFirebaseEmailNotFound(error)) throw unavailable();
        }
      }
      if (currentUid && !orphanUids.length && String(localAccount.uid || "") === currentUid) {
        return localAccount;
      }

      let remoteCollections;
      try {
        const database = getDatabase(appInstance);
        const [users, patientProfiles, profiles, staff, emailRegistry] = await Promise.all([
          database.ref("users").get(),
          database.ref("patientProfiles").get(),
          database.ref("profiles").get(),
          database.ref("staff").get(),
          database.ref("emailRegistry").get(),
        ]);
        remoteCollections = {
          users: users.val(),
          patientProfiles: patientProfiles.val(),
          profiles: profiles.val(),
          staff: staff.val(),
          emailRegistry: emailRegistry.val(),
        };
      } catch {
        throw unavailable();
      }

      if (findStaffAccount(remoteCollections, email, localAccount.uid) ||
          orphanUids.some((uid) => findStaffAccount(remoteCollections, email, uid))) {
        return localAccount;
      }
      const remoteAccount = databaseAccountFromCollections(
        remoteCollections,
        email,
        "patient",
        "firebase",
        { ...options, includePatientRegistry: true },
      );
      if (remoteAccount?.uid && (!currentUid || String(remoteAccount.uid) !== currentUid)) {
        return remoteAccount;
      }
      if (Array.isArray(options.confirmedOrphanUids)) {
        options.confirmedOrphanUids.push(...orphanUids);
      }
      return remoteAccount;
    }
    return localAccount;
  }

  return (await adminDatabaseAccount(email, audience, options)) || localAccount;
}

function verifyPatientLogin(result, firstFactorOnly = false) {
  return verifyPatientSignInAccess({
    authProviderId: separatePatientProviders ? (result.authProviderId || "password") : undefined,
    email: normalizeEmail(result.email),
    idToken: result.idToken,
    uid: String(result.localId || ""),
  }, {
    databaseConfigured: Boolean(firebaseDatabaseUrl),
    getAuth,
    getDatabase,
    getFirebaseApp: firebaseAdminApp,
    getVerifiedGoogleEmail: readVerifiedGoogleEmail,
    readStore,
    assertAuthenticatorAccess: firstFactorOnly ? undefined : decoded => patientAuthenticator.assertAccess(decoded),
  });
}

const patientAuthenticator = createPatientAuthenticator({
  enabled: process.env.PATIENT_AUTHENTICATOR_ENABLED === "true",
  encryptionKey: process.env.PATIENT_AUTHENTICATOR_KEY,
  getDatabase: () => {
    const instance = firebaseAdminApp();
    if (!instance || !firebaseDatabaseUrl) throw Object.assign(new Error("Security settings are temporarily unavailable."), { status: 503 });
    return getDatabase(instance);
  },
  writePolicy: (uid, policy) => writePatientAuthenticatorPolicy(getFirestore(firebaseAdminApp()), uid, policy),
});

async function issuePatientAuthenticatorSession(account, revision) {
  const instance = firebaseAdminApp();
  const row = await patientAuthenticator.read(account.uid);
  if (!row.enabled || row.transition || row.revision !== revision || row.provider !== account.authProviderId) {
    throw Object.assign(new Error("Your security settings changed. Sign in again."), { status: 401 });
  }
  // Additional claims belong ONLY to this verified session, never to the
  // Firebase user's permanent customClaims (which reach first-factor tokens).
  const token = await getAuth(instance).createCustomToken(account.uid, {
    alphastarMfaRevision: revision, alphastarMfaProvider: account.authProviderId,
  });
  const result = await firebaseRequest("accounts:signInWithCustomToken", { token, returnSecureToken: true });
  const { authTime } = await verifyPatientLogin({ ...result, localId: account.uid, email: account.email, authProviderId: account.authProviderId });
  return { uid: account.uid, email: account.email, authProviderId: account.authProviderId,
    idToken: result.idToken, refreshToken: result.refreshToken, authTime };
}

const accountPatientPins = createPatientAccountPin({
  enabled: accountPatientPinsEnabled,
  pepper: process.env.PATIENT_PIN_PEPPER,
  getDatabase: () => {
    const instance = firebaseAdminApp();
    if (!instance || !firebaseDatabaseUrl) throw new Error("Account PIN database unavailable.");
    return getDatabase(instance);
  },
});

async function authenticatePatientAccount(req, firstFactorOnly = false) {
    const idToken = String(req.headers.authorization || "").match(/^Bearer (\S+)$/i)?.[1];
    const instance = firebaseAdminApp();
    if (!idToken || !instance) throw Object.assign(new Error("Please sign in again."), { status: 401 });
    let decoded;
    try { decoded = await getAuth(instance).verifyIdToken(idToken, true); }
    catch { throw Object.assign(new Error("Your sign-in expired. Please sign in again."), { status: 401 }); }
    const user = await getAuth(instance).getUser(decoded.uid);
    const provider = patientProviderId(req.body?.authProviderId || decoded.firebase?.sign_in_provider);
    if (decoded.firebase?.sign_in_provider !== provider && decoded.firebase?.sign_in_provider !== "custom") {
      throw Object.assign(new Error("Use this account's original sign-in method."), { status: 403 });
    }
    if (!user.providerData?.some(value => value.providerId === provider)) {
      throw Object.assign(new Error("Use this account's original sign-in method."), { status: 403 });
    }
    const email = providerEmail(user, provider) || (provider === "google.com" ? await readVerifiedGoogleEmail(decoded.uid, user) : "");
    await verifyPatientLogin({ localId: decoded.uid, email, idToken, authProviderId: provider }, firstFactorOnly);
    return { uid: decoded.uid, email, authProviderId: provider, authTime: decoded.auth_time, user, decoded, idToken };
}

registerPatientAuthenticatorRoutes(app, {
  audit: auditPatientActivity,
  service: patientAuthenticator,
  authenticate: req => authenticatePatientAccount(req, true),
  reauthenticate: async (account, body) => {
    assertLoginAllowed(readStore(), account.email, "patient");
    let result;
    try {
      if (account.authProviderId === "google.com") {
        if (typeof body.googleIdToken !== "string" || !body.googleIdToken || body.googleIdToken.length > 12000) {
          throw Object.assign(new Error("Confirm your Google account to continue."), { status: 400 });
        }
        result = await firebaseSignInWithGoogleIdToken(body.googleIdToken);
      } else {
        if (typeof body.currentPassword !== "string" || !body.currentPassword || body.currentPassword.length > 128) {
          throw Object.assign(new Error("Enter your current password to continue."), { status: 400 });
        }
        result = await firebaseSignInWithPassword(account.email, body.currentPassword);
      }
    } catch (cause) {
      if (isFirebaseInvalidCredentials(cause)) {
        recordLoginFailure(account.email, "patient");
        throw Object.assign(new Error("Your current password is incorrect."), { status: 400 });
      }
      throw cause;
    }
    if (String(result.localId) !== account.uid) throw Object.assign(new Error("Choose the same patient account. No settings were changed."), { status: 403 });
    await verifyPatientLogin({ ...result, email: account.email, authProviderId: account.authProviderId }, true);
    clearLoginFailures(account.email, "patient");
    return result;
  },
  issueSession: issuePatientAuthenticatorSession,
  verifyFirstFactor: async result => {
    await verifyPatientLogin({ ...result, localId: result.uid }, true);
    return { uid: result.uid, email: result.email, authProviderId: result.authProviderId };
  },
});

// Enforce MFA on every bearer-authenticated backend path, including endpoints
// that use Admin SDK access and therefore bypass Firebase client rules.
const patientAuthenticatorAccess = createPatientAuthenticatorAccess({ getFirebaseApp: firebaseAdminApp, getAuth, getDatabase });
app.use("/api", patientAuthenticatorAccess.middleware);

registerPatientAccountPinRoutes(app, {
  pins: accountPatientPins,
  authenticate: authenticatePatientAccount,
  audit: auditPatientActivity,
});

app.post("/api/patient-auth/logout", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const account = await authenticatePatientAccount(req);
    await auditPatientActivity(account, "patient_logout");
    // Device-session clearing is done by the app, not global token revocation.
    res.json({ ok: true });
  } catch (error) { sendError(res, error); }
});

registerPatientPasswordChangeRoutes(app, {
  audit: auditPatientActivity,
  authenticate: authenticatePatientAccount,
  reauthenticate: async (account, currentPassword) => {
    assertLoginAllowed(readStore(), account.email, "patient");
    try {
      const result = await firebaseSignInWithPassword(account.email, currentPassword);
      if (result.localId === account.uid) clearLoginFailures(account.email, "patient");
      return result;
    } catch (cause) {
      if (!isFirebaseInvalidCredentials(cause)) throw cause;
      const locked = recordLoginFailure(account.email, "patient");
      throw Object.assign(new Error(locked ? "Too many incorrect attempts. Please try again in 15 minutes." : "Your current password is incorrect. Please try again."), {
        status: locked ? 429 : 400, code: "PATIENT_PASSWORD_CHANGE_CURRENT_INCORRECT",
      });
    }
  },
  updatePassword: async (idToken, password, account) => {
    const result = await firebaseRequest("accounts:update", { idToken, password, returnSecureToken: true });
    const policy = await patientAuthenticator.read(result.localId);
    if (!policy.enabled) return result;
    await patientAuthenticator.assertAccess(account.decoded);
    const proof = await issuePatientAuthenticatorSession({ uid: result.localId, email: result.email, authProviderId: "password" }, policy.revision);
    return { ...result, idToken: proof.idToken, refreshToken: proof.refreshToken };
  },
  createChallenge, verifyChallenge, forgetChallenge, isStrongPassword, passwordRulesMessage, maskEmail, resendDelaySeconds,
  sendEmail: async (account, challenge) => {
    if (!emailReady()) throw Object.assign(new Error("Verification email is unavailable. Please contact the clinic."), { status: 503 });
    await sendMail({ fromEmail: alphastarSenderEmail, fromName: "Alphastar Laboratory", to: account.email,
      subject: "Alphastar password change verification code",
      html: securityCodeEmailHtml({ appLabel: "Alphastar mobile app", code: challenge.code, expiresLabel: challengeDurationLabel,
        intro: "Use this one-time code to confirm the password change you requested in Security Settings. Do not share this code with anyone.",
        recipientName: account.user.displayName || "", title: "Confirm your password change",
      }),
      text: `Your Alphastar password change verification code is ${challenge.code}. It expires in ${challengeDurationLabel}. If you did not request this change, do not share this code.`,
    });
  },
});

async function createFirebaseAuthUser(email, password) {
  if (separatePatientProviders) {
    await ensureFirebaseProviderSeparation({ app: firebaseAdminApp(), projectId: firebaseProjectId });
  }
  return firebaseRequest("accounts:signUp", {
    email: normalizeEmail(email),
    password: String(password || ""),
    returnSecureToken: true,
  });
}

async function createOrRecoverPatientAuthSession(email, password) {
  try {
    const createdSession = await createFirebaseAuthUser(email, password);
    return { ...createdSession, createdAuthUser: true };
  } catch (error) {
    if (!isFirebaseEmailExists(error)) throw error;
    await checkGoogleOnlyPatientSignup(email);

    if (separatePatientProviders) {
      const appInstance = firebaseAdminApp();
      if (!appInstance) throw Object.assign(new Error("Account registration is temporarily unavailable."), { status: 503 });
      const existingAuthUser = await getAuth(appInstance).getUserByEmail(normalizeEmail(email));
      if (!(existingAuthUser.providerData || []).some(value => value.providerId === "password")) {
        throw Object.assign(new Error("This existing Google account needs clinic review before adding a separate email/password account. Your records have not been changed."), {
          status: 409, code: "PATIENT_LINKED_ACCOUNT_REQUIRES_MIGRATION",
        });
      }
    }

    const existingDatabaseAccount = await registeredDatabaseAccount(email, "patient", {
      includePatientRegistry: false,
    });
    if (existingDatabaseAccount) {
      throw duplicateEmailError();
    }

    // Never delete an existing Firebase Auth identity to restart signup. It may
    // already own remote profile or medical data even when a mirror is missing.
    try {
      const recoveredSession = await firebaseSignInWithPassword(email, password);
      return { ...recoveredSession, createdAuthUser: false };
    } catch (recoveryError) {
      if (!isFirebaseInvalidCredentials(recoveryError)) {
        console.warn("Unable to recover unfinished Firebase Auth signup.", recoveryError.message);
      }
      throw existingPatientAccountRecoveryError();
    }
  }
}

async function sendPasswordReset(email, audience = "patient", req = null) {
  const normalizedEmail = normalizeEmail(email);
  const databaseAccount = await registeredDatabaseAccount(normalizedEmail, audience);
  if (!databaseAccount) {
    throw passwordResetEmailNotRegisteredError(audience);
  }

  const appInstance = firebaseAdminApp();
  if (!appInstance) {
    throw customPasswordResetEmailUnavailableError();
  }

  let authUser = null;
  try {
    authUser = await getAuth(appInstance).getUserByEmail(normalizedEmail);
  } catch (error) {
    if (isFirebaseEmailNotFound(error)) {
      throw passwordResetEmailNotRegisteredError(audience);
    }
    console.warn("Unable to confirm Firebase Auth user before reset email.", error.message);
  }

  if (separatePatientProviders && audience === "patient") {
    // A Google-only identity must never acquire a password through recovery.
    await registeredPatientAuthUser(normalizedEmail, "password");
  }
  const firebaseLink = await getAuth(appInstance).generatePasswordResetLink(normalizedEmail);
  const oobCode = queryParamFromUrl(firebaseLink, "oobCode");
  if (oobCode) {
    rememberPasswordResetLink({
      audience,
      email: normalizedEmail,
      oobCode,
    });
  }
  const link = customPasswordResetLink(firebaseLink, normalizedEmail, audience, req);
  const accountRecord = databaseAccount.record || {};
  let savedPatientName = "";
  if (audience === "patient" && authUser?.uid) {
    const [profileSnapshot, userSnapshot] = await Promise.all([
      getDatabase(appInstance).ref(`patientProfiles/${authUser.uid}`).once("value"),
      getDatabase(appInstance).ref(`users/${authUser.uid}`).once("value"),
    ]);
    const profile = profileSnapshot.val() || {};
    const user = userSnapshot.val() || {};
    savedPatientName = patientFullNameFromRecords(profile, user);
  }
  const recipientName = audience === "patient"
    ? savedPatientName || patientFullNameFromRecords(accountRecord)
    : registeredNameFromRecord(accountRecord) || registeredNameFromRecord(authUser || {});
  await sendMail({
    fromEmail: alphastarSenderEmail,
    fromName: "Alphastar Laboratory",
    html: passwordResetEmailHtml({
      accountLabel: audience === "staff" ? "desktop staff account" : "mobile patient account",
      email: normalizedEmail,
      link,
      recipientName,
      title:
        audience === "staff"
          ? "Reset your desktop password"
          : "Reset your patient password",
    }),
    subject: `Alphastar password reset - ${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
    text: `${recipientName ? `Hi, ${recipientName}!` : "Hello!"}\n\nUse this secure Alphastar password reset link: ${link}\n\nThis link is valid for ${passwordResetDurationLabel}. If you did not request this, ignore this email.`,
    to: normalizedEmail,
  });
  return { delivery: emailProvider(), ok: true };
}

async function registeredPatientAuthUser(email, authProviderId = "password") {
  const normalizedEmail = normalizeEmail(email);
  const provider = patientProviderId(authProviderId);
  const account = await registeredDatabaseAccount(normalizedEmail, "patient", { authProviderId: provider });
  const staffAccount = await registeredDatabaseAccount(normalizedEmail, "staff");
  // Some older Firebase Auth accounts are missing their mirrored RTDB profile.
  // Keep the patient reset flow available for those real Auth users, while
  // refusing staff-only accounts on the patient endpoint.
  if (!account && staffAccount) throw passwordResetEmailNotRegisteredError("patient");

  const appInstance = firebaseAdminApp();
  if (!appInstance) throw customPasswordResetEmailUnavailableError();

  let user;
  try {
    if (separatePatientProviders && provider === "google.com") {
      if (!account?.uid) throw passwordResetEmailNotRegisteredError("patient");
      user = await getAuth(appInstance).getUser(account.uid);
    } else {
      user = await getAuth(appInstance).getUserByEmail(normalizedEmail);
    }
  } catch (error) {
    if (isFirebaseEmailNotFound(error)) throw passwordResetEmailNotRegisteredError("patient");
    throw error;
  }

  if (separatePatientProviders) {
    assertSeparateProvider(user, provider);
    const verifiedEmail = providerEmail(user, provider) ||
      (provider === "google.com" ? await readVerifiedGoogleEmail(user.uid, user) : "");
    if (verifiedEmail !== normalizedEmail) {
      throw passwordResetEmailNotRegisteredError("patient");
    }
  }

  // A stale email/profile mirror can point at an old UID after Auth has been
  // recovered. Only apply mirror status/name data when it belongs to this Auth
  // identity (or has no UID to compare); Auth remains the canonical identity.
  const currentAccount = account && (!account.uid || account.uid === user.uid)
    ? account
    : null;
  const accountRecord = currentAccount?.record || {};
  const savedStatus = String(accountRecord.accountStatus || accountRecord.status || "").toLowerCase();
  if (
    user.disabled ||
    accountRecord.disabled === true ||
    accountRecord.deletedAt ||
    ["disabled", "blocked", "inactive", "suspended", "deleted"].includes(savedStatus) ||
    (staffAccount && (!staffAccount.uid || staffAccount.uid === user.uid)) ||
    isStaffRole(accountRole(user.customClaims || {}))
  ) {
    const error = new Error("This patient account cannot reset its password. Please contact the clinic.");
    error.status = 403;
    throw error;
  }

  return {
    account: currentAccount || { record: user, role: "patient", source: "firebase-auth", uid: user.uid },
    auth: getAuth(appInstance),
    user,
  };
}

async function createFirebaseCustomToken(uid, claims = {}) {
  const appInstance = firebaseAdminApp();
  if (!appInstance || !uid) return "";

  const policy = await patientAuthenticator.read(String(uid));
  if (policy.enabled || policy.transition) {
    throw Object.assign(new Error("Sign in and complete authenticator verification before recovering your PIN."), {
      status: 401, code: "PATIENT_AUTHENTICATOR_REQUIRED",
    });
  }

  return getAuth(appInstance).createCustomToken(String(uid), claims).catch((error) => {
    console.warn("Unable to create Firebase custom token.", error.message);
    return "";
  });
}

function sendError(res, error) {
  const body = {
    code: error.code,
    error: error.message || "Request failed.",
    ok: false,
  };
  if (error.retryAfterSeconds) {
    body.retryAfterSeconds = error.retryAfterSeconds;
  }
  res.status(error.status || 500).json(body);
}

function requestBody(req) {
  return req.body && typeof req.body === "object" ? req.body : {};
}

function decodeJwt(token = "") {
  try {
    const payload = token.split(".")[1];
    if (!payload) return {};
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(Buffer.from(normalized, "base64").toString("utf8"));
  } catch {
    return {};
  }
}

function actorFromRequest(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const decoded = decodeJwt(token);
  const uid = decoded.user_id || decoded.sub || "local-staff";
  const email = decoded.email || "staff@alphastar.ph";
  return { email, token, uid };
}

async function patientActorFromRequest(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) {
    const error = new Error("Sign in before submitting a medical record.");
    error.status = 401;
    error.code = "AUTH_REQUIRED";
    throw error;
  }

  const appInstance = firebaseAdminApp();
  if (!appInstance) {
    const error = new Error("The secure medical-record service is not configured.");
    error.status = 503;
    error.code = "SERVICE_UNAVAILABLE";
    throw error;
  }

  let decoded;
  try {
    decoded = await getAuth(appInstance).verifyIdToken(token, true);
  } catch {
    const error = new Error("Your session expired. Please sign in again.");
    error.status = 401;
    error.code = "AUTH_EXPIRED";
    throw error;
  }

  const uid = String(decoded.uid || "").trim();
  await patientAuthenticator.assertAccess(decoded);
  const user = uid ? (await getDatabase(appInstance).ref(`users/${uid}`).get()).val() : null;
  if (!uid || String(user?.role || "").toLowerCase() !== "patient" || user?.active === false || user?.disabled) {
    const error = new Error("Only an active patient account can submit this medical record.");
    error.status = 403;
    error.code = "PATIENT_ACCESS_REQUIRED";
    throw error;
  }

  return { email: decoded.email || user.email || "", token, uid };
}

function patientMedicalRecordPayload(body = {}) {
  const { validateExaminationType, personalFields: fieldsForType } = require("./examination-types");
  const examinationType = validateExaminationType(body?.examinationType);
  const source = body && typeof body === "object" ? body : {};
  const personal = source.personalBackground && typeof source.personalBackground === "object"
    ? source.personalBackground
    : {};
  const history = source.medicalHistory && typeof source.medicalHistory === "object"
    ? source.medicalHistory
    : {};
  const physical = source.physicalAssessment && typeof source.physicalAssessment === "object"
    ? source.physicalAssessment
    : {};
  const details = source.medicalHistoryDetails && typeof source.medicalHistoryDetails === "object"
    ? source.medicalHistoryDetails
    : {};
  const personalFields = fieldsForType(examinationType);
  const historyFields = ["frequentSevereHeadache", "dizzinessFaintingSpell", "eyeVisionTrouble", "noseEarThroatProblem", "allergySkinDisease", "tuberculosis", "asthmaLungDisease", "heartDiseaseHeartAttack", "highLowBloodPressure", "stomachLiverIntestinalDisease", "kidneyBladderDisease", "hernia", "diabetesMellitus", "otherEndocrineDisease", "typhoidParatyphoidFever", "hepatitisInfectiousDisease", "sexuallyTransmittedDisease", "cancerTumor", "neurologicDisorders", "mentalDisorderDepressionAnxiety", "arthritisRheumatismFracture", "previousInjuries", "previousOperations", "previousHospitalization", "delayedMenstruation", "otherMedicalCondition"];
  const physicalFields = ["height", "weight", "bloodPressure", "pulseRate", "respiratoryRate", "temperature", "remarks"];
  const cleanedPersonal = Object.fromEntries(personalFields.map((field) => [field, sanitizePlainText(personal[field] || "", 300)]));
  const patientPhoto = require("./examination-photo").examinationPhoto(source.patientPhoto);
  const schoolIdPhoto = examinationType === "smape" ? require("./examination-photo").schoolIdPhoto(source.schoolIdPhoto) : undefined;
  const cleanedHistory = Object.fromEntries(historyFields.map((field) => {
    const answer = String(history[field] || "").toLowerCase();
    return [field, ["yes", "no"].includes(answer) ? answer : ""];
  }));
  const cleanedPhysical = Object.fromEntries(physicalFields.map((field) => [field, sanitizePlainText(physical[field] || "", 120)]));
  const cleanedDetails = Object.fromEntries(historyFields.map((field) => [field, sanitizePlainText(details[field] || "", 500)]));
  return {
    examinationType,
    medicalHistory: cleanedHistory,
    medicalHistoryDetails: cleanedDetails,
    ...(patientPhoto !== undefined ? { patientPhoto } : {}),
    ...(schoolIdPhoto !== undefined ? { schoolIdPhoto } : {}),
    personalBackground: cleanedPersonal,
    physicalAssessment: cleanedPhysical,
  };
}

function upsert(collection, value, prefix) {
  const store = readStore();
  const row = {
    id: value.id || id(prefix),
    createdAt: value.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...value,
  };
  store[collection] ||= {};
  store[collection][row.id] = row;
  writeStore(store);
  return row;
}

function patchById(collection, rowId, patch) {
  const store = readStore();
  store[collection] ||= {};
  const previous = store[collection][rowId] || { id: rowId, createdAt: new Date().toISOString() };
  const next = { ...previous, ...patch, id: rowId, updatedAt: new Date().toISOString() };
  store[collection][rowId] = next;
  writeStore(store);
  return next;
}

function removeCollection(collection) {
  const store = readStore();
  store[collection] = {};
  writeStore(store);
}

function addAudit(actor, action, targetType, targetId, details = {}) {
  return upsert(
    "auditLogs",
    {
      action,
      actorEmail: actor.email,
      actorId: actor.uid,
      details,
      targetId,
      targetType,
      timestamp: new Date().toISOString(),
    },
    "audit",
  );
}

app.use(["/api/staff", "/api/staff-auth"], createStaffAccessGuard({ getFirebaseApp: firebaseAdminApp }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "alphastar-mobile-backend" });
});

app.get("/api/ready", (_req, res) => {
  const ready = Boolean(firebaseDatabaseUrl && firebaseAdminApp());
  res.status(ready ? 200 : 503).json({
    ok: ready,
    booking: ready,
    queue: ready,
    medicalRecordTypes: ["smape", "mape"],
    medicalInfoForms: 1,
    patientMedicalFormPhoto: true,
    medicalFormAttachments: ["patient-photo", "school-id"],
    medicalRecordAssessmentCorrections: true,
    clinicalRecords: 1,
    clinicalWorkflow: 2,
    clinicalMultiService: true,
    clinicalResultFiles: 2,
    patientEnteredVitals: false,
    privateClinicalDrafts: true,
    patientSavedVitalsReadOnly: true,
    patientChatOptionalFeedback: true,
    patientPinSetupLoginAudit: true,
    patientSignupGoogleAccountCheck: true,
    service: "alphastar-mobile-backend",
  });
});

app.get("/api/patient-support/tawk-identity", async (req, res) => {
  if (!tawkApiKey) {
    return res.status(503).json({
      code: "TAWK_SECURE_MODE_NOT_CONFIGURED",
      error: "Private patient support is not configured yet. Please contact the clinic.",
      ok: false,
    });
  }

  try {
    const actor = await patientActorFromRequest(req);
    const hash = crypto.createHmac("sha256", tawkApiKey).update(actor.uid).digest("hex");
    const db = getDatabase(firebaseAdminApp());
    const [user, profile] = await Promise.all([db.ref(`users/${actor.uid}`).get(), db.ref(`patientProfiles/${actor.uid}`).get()]);
    const name = sanitizePlainText(profile.val()?.fullName || user.val()?.fullName || user.val()?.name || user.val()?.publicId || "Patient", 255);
    res.set("Cache-Control", "no-store");
    return res.json({ hash, userId: actor.uid, name, email: actor.email });
  } catch (error) {
    return sendError(res, error);
  }
});

app.post("/api/auth/account-status", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const audience = String(req.body.audience || "staff").toLowerCase();
  try {
    const account = await registeredDatabaseAccount(
      email,
      audience,
      audience === "patient" ? { confirmStaleLocalPatient: true } : {},
    );
    const role = String(account?.role || "").toLowerCase();

    if (!account) {
      return res.status(404).json({
        active: false,
        error:
          audience === "patient"
            ? "Your email is not registered. This account does not exist in the Alphastar mobile app."
            : "This email is not registered in the Alphastar desktop system.",
        exists: false,
        role: null,
      });
    }

    if (audience === "staff" && !isStaffRole(role)) {
      return res.status(403).json({
        active: false,
        error: "This account is not authorized for the Alphastar desktop system.",
        exists: true,
        role,
      });
    }

    res.json({ active: true, exists: true, role: role || null });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/patient-auth/google/sign-in", async (req, res) => {
  const googleIdToken = String(requestBody(req).googleIdToken || "").trim();
  if (!googleIdToken || googleIdToken.length > 12000) {
    return res.status(400).json({ error: "Choose a Google account to continue.", ok: false });
  }

  try {
    const result = await firebaseSignInWithGoogleIdToken(googleIdToken);
    const googleUser = separatePatientProviders ? await firebaseGoogleUserFromIdToken(result.idToken, result) : null;
    const email = normalizeEmail(googleUser?.email || result.email);
    const uid = String(result.localId || "").trim();
    if (!uid || !isValidEmail(email) || !(googleUser?.emailVerified || result.emailVerified) || result.providerId !== "google.com" ||
        (googleUser && String(googleUser.localId) !== uid)) {
      const error = new Error("Google could not verify this sign-in. Please try again.");
      error.status = 401;
      throw error;
    }

    await verifyPatientLogin({ ...result, email, authProviderId: "google.com" }, true);
    const challenge = await patientAuthenticator.challenge({ uid, email, authProviderId: "google.com" }, { ...result, email });
    res.set("Cache-Control", "no-store");
    if (challenge) return res.json(challenge);
    const access = await verifyPatientLogin({ ...result, email, authProviderId: "google.com" });
    const confirmedOrphanUids = [];
    const [patientAccount, remoteProfile] = await Promise.all([
      registeredDatabaseAccount(email, "patient", {
        authProviderId: "google.com",
        confirmStaleLocalPatient: true,
        currentPatientUid: uid,
        confirmedOrphanUids,
      }),
      realtimeGet(`patientProfiles/${uid}`, result.idToken).catch(() => null),
    ]);
    const remoteUser = access.user;
    if (patientAccount?.uid && String(patientAccount.uid) !== uid) {
      throw duplicateEmailError();
    }

    const store = readStore();
    const localUser = store.users?.[uid] || {};
    const localProfile = store.patientProfiles?.[uid] || {};
    const user = remoteUser || localUser || {};
    const profile = remoteProfile || localProfile || {};
    const accountRecord = patientAccount?.record || {};
    const accountStatus = String(user.accountStatus || user.status || accountRecord.accountStatus || "active").toLowerCase();
    if (["disabled", "blocked", "inactive", "suspended", "deleted"].includes(accountStatus)) {
      const error = new Error("This patient account is inactive. Please contact the clinic for help.");
      error.status = 403;
      throw error;
    }

    const fullName = sanitizePlainText(
      user.fullName || profile.fullName || localUser.fullName || localProfile.fullName ||
        accountRecord.fullName || result.fullName || "",
      120,
    );
    const phone = sanitizePlainText(
      user.contactNumber || user.contactPhone || user.mobileNumber || user.phone ||
        profile.contactNumber || profile.contactPhone || profile.mobileNumber || profile.phone ||
        localUser.contactNumber || localUser.phone || localProfile.contactNumber || localProfile.phone ||
        accountRecord.contactNumber || accountRecord.phone || "",
      40,
    );
    const phoneDigits = phone.replace(/\D/g, "");
    const hasRequiredPatientDetails =
      Boolean(fullName) && fullName.toLowerCase() !== "patient" &&
      phoneDigits.length >= 10 && phoneDigits.length <= 13;

    if (!hasRequiredPatientDetails) {
      return res.json({
        email,
        fullName: fullName || sanitizePlainText(result.fullName || "", 120),
        idToken: result.idToken,
        localId: uid,
        ok: true,
        phone,
        refreshToken: result.refreshToken,
        requiresProfile: true,
      });
    }

    await claimDatabaseEmailRegistry(email, uid, result.idToken, { authProviderId: "google.com" });
    removeConfirmedOrphanLocalPatients(email, confirmedOrphanUids);
    claimLocalEmailRegistry(email, uid, { authProviderId: "google.com" });
    const saved = saveLocalPatientAccount({
      authProviderId: "google.com",
      email,
      fullName,
      phone,
      uid,
    });
    if (saved) {
      await Promise.all([
        mirrorPatientAccount(`users/${uid}`, saved.user, result.idToken).catch((error) => {
          console.warn("Unable to mirror Google patient sign-in to Firebase.", error.message);
        }),
        mirrorPatientAccount(`patientProfiles/${uid}`, saved.profile, result.idToken).catch((error) => {
          console.warn("Unable to mirror Google patient profile to Firebase.", error.message);
        }),
      ]);
    }

    await auditPatientActivity({ uid, email, fullName, authProviderId: "google.com", authTime: access.authTime }, "patient_login", { verification: "primary" });
    res.json({
      email,
      fullName,
      idToken: result.idToken,
      localId: uid,
      ok: true,
      phone,
      refreshToken: result.refreshToken,
      requiresProfile: false,
    });
  } catch (error) {
    sendError(res, googleAuthError(error));
  }
});

app.post("/api/patient-auth/google/complete", async (req, res) => {
  const body = requestBody(req);
  const idToken = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const fullName = sanitizePlainText(body.fullName || "", 120);
  const phoneError = registrationPhoneError(body.phone);
  if (!idToken) {
    return res.status(401).json({ error: "Your Google sign-in expired. Please sign in again.", ok: false });
  }
  if (phoneError) {
    return res.status(400).json({ error: phoneError, ok: false });
  }
  const phone = body.phone.trim();
  if (!fullName || fullName.toLowerCase() === "patient") {
    return res.status(400).json({ error: "Enter your full name to finish your patient account.", ok: false });
  }

  try {
    const user = await firebaseGoogleUserFromIdToken(idToken);
    const email = normalizeEmail(user.email);
    const uid = String(user.localId);
    const access = await verifyPatientLogin({ email, localId: uid, idToken, authProviderId: "google.com" });
    const confirmedOrphanUids = [];
    const patientAccount = await registeredDatabaseAccount(email, "patient", {
      authProviderId: "google.com",
      confirmStaleLocalPatient: true,
      currentPatientUid: uid,
      confirmedOrphanUids,
    });
    const remoteUser = access.user;
    if (patientAccount?.uid && String(patientAccount.uid) !== uid) {
      throw duplicateEmailError();
    }

    const accountStatus = String(
      remoteUser?.accountStatus || remoteUser?.status || patientAccount?.record?.accountStatus || "active",
    ).toLowerCase();
    if (["disabled", "blocked", "inactive", "suspended", "deleted"].includes(accountStatus)) {
      const error = new Error("This patient account is inactive. Please contact the clinic for help.");
      error.status = 403;
      throw error;
    }

    await claimDatabaseEmailRegistry(email, uid, idToken, { authProviderId: "google.com" });
    removeConfirmedOrphanLocalPatients(email, confirmedOrphanUids);
    claimLocalEmailRegistry(email, uid, { authProviderId: "google.com" });
    const saved = saveLocalPatientAccount({
      authProviderId: "google.com",
      email,
      fullName,
      phone,
      uid,
    });
    if (!saved) {
      const error = new Error("Patient details could not be saved. Please try again.");
      error.status = 500;
      throw error;
    }

    // The mobile app completes this profile after Create/Confirm PIN. Claim
    // the welcome email before delivery so a retry cannot repeatedly send it.
    const welcomeStore = readStore();
    const shouldSendWelcome = !remoteUser?.welcomeEmailRequestedAt &&
      !welcomeStore.users?.[uid]?.welcomeEmailRequestedAt;
    if (shouldSendWelcome) {
      saved.user.welcomeEmailRequestedAt = new Date().toISOString();
      welcomeStore.users[uid] = { ...welcomeStore.users[uid], welcomeEmailRequestedAt: saved.user.welcomeEmailRequestedAt };
      writeStore(welcomeStore);
    }

    await Promise.all([
      mirrorPatientAccount(`users/${uid}`, saved.user, idToken, [
        "fullName", "contactNumber", "contactPhone", "mobileNumber", "phone", "phoneDigits",
      ]).catch((error) => {
        console.warn("Unable to mirror Google patient profile to Firebase.", error.message);
      }),
      mirrorPatientAccount(`patientProfiles/${uid}`, saved.profile, idToken, [
        "fullName", "contactNumber", "contactPhone", "mobileNumber", "phone", "phoneDigits",
      ]).catch((error) => {
        console.warn("Unable to mirror Google patient details to Firebase.", error.message);
      }),
    ]);
    if (shouldSendWelcome) {
      try {
        await sendMail({
          html: patientWelcomeEmailHtml({ recipientName: fullName }),
          subject: "Welcome to Alphastar",
          text: `Hello, ${fullName}! Congratulations! Your patient account has been created successfully. Sign in to the Alphastar mobile app with your Google account to complete and review your SMAPE and MAPE forms, check notifications, and contact Staff Support. Never share your password, OTP, or PIN.`,
          to: email,
        });
      } catch (mailError) {
        console.warn("Unable to send Google patient welcome email.", mailError.message);
      }
    }
    await auditPatientActivity({ uid, email, fullName, authProviderId: "google.com" }, "patient_account_created");
    res.json({ email, fullName, ok: true, phone });
  } catch (error) {
    sendError(res, googleAuthError(error));
  }
});

app.post("/api/auth/login", async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");
  const audience = sanitizePlainText(req.body.audience || "patient", 24).toLowerCase();

  if (!isValidEmail(email) || !password) {
    return res.status(401).json({ error: "Invalid credentials", ok: false });
  }

  try {
    const store = readStore();
    cleanupChallenges(store);
    assertLoginAllowed(store, email, audience);

    const result = await firebaseSignInWithPassword(email, password);
    let patientAccess;
    if (audience === "patient") {
      await verifyPatientLogin({ ...result, email: result.email || email }, true);
      const challenge = await patientAuthenticator.challenge({ uid: result.localId, email: result.email || email, authProviderId: "password" }, { ...result, email: result.email || email });
      res.set("Cache-Control", "no-store");
      if (challenge) return res.json(challenge);
      patientAccess = await verifyPatientLogin({ ...result, email: result.email || email });

      // Repair missing registration fields, never replace a Firebase record
      // with the backend's stale local signup/login cache. Firebase owns the
      // patient's saved details and clinic-managed account status.
      const savedPatient = saveLocalPatientAccount({
        ...(separatePatientProviders ? { authProviderId: "password" } : {}),
        email: result.email || email,
        uid: result.localId,
      });
      if (!savedPatient) {
        throw Object.assign(new Error("Your patient account could not be loaded. Please try again."), {
          status: 503,
        });
      }
      const userMirrored = await mirrorPatientAccount(`users/${result.localId}`, savedPatient.user, result.idToken);
      if (!userMirrored) {
        throw Object.assign(new Error("Your patient account is still syncing. Please try again."), {
          status: 503,
        });
      }

      // A profile mirror is useful but the canonical patient role above is
      // what prevents a successful PIN login from being bounced back to login.
      void mirrorPatientAccount(`patientProfiles/${result.localId}`, savedPatient.profile, result.idToken).catch(
        (error) => console.warn("Unable to repair patient profile during login.", error.message),
      );
    }

    clearLoginFailures(email, audience);

    if (audience === "patient") {
      await auditPatientActivity({ uid: result.localId, email: result.email || email, authProviderId: "password", authTime: patientAccess?.authTime }, "patient_login", { verification: "primary" });
    }

    res.json({
      email: result.email,
      expiresIn: result.expiresIn,
      idToken: result.idToken,
      localId: result.localId,
      ok: true,
      refreshToken: result.refreshToken,
    });
  } catch (error) {
    if (isFirebaseInvalidCredentials(error)) {
      const locked = recordLoginFailure(email, audience);
      const missingPatientAccount = !locked && audience === "patient"
        ? await patientAuthEmailMissing(email, error)
        : false;
      return res.status(locked ? 429 : 401).json({
        error: locked
          ? "Too many failed login attempts. Please try again in 15 minutes."
          : missingPatientAccount
            ? "We couldn't find an Alphastar patient account for this email. Please create a new account."
          : "Invalid credentials",
        ok: false,
      });
    }
    sendError(res, error);
  }
});

app.post("/api/password-reset/send", async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const audience = String(req.body.audience || "patient").toLowerCase();

  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Please enter a valid email address.", ok: false });
  }

  try {
    const result = await sendPasswordReset(email, audience, req);
    res.json({
      ...result,
      message: "Password reset link sent to your email.",
    });
  } catch (error) {
    sendError(res, error);
  }
});

const patientPasswordResetPurpose = "patient_password_reset_otp";

app.post("/api/patient-auth/password-reset/otp/send", async (req, res) => {
  const email = normalizeEmail(requestBody(req).email);
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Please enter a valid email address.", ok: false });
  }

  let challenge;
  try {
    const { account, user } = await registeredPatientAuthUser(email);
    if (!emailReady()) {
      const error = new Error("Password reset email is unavailable. Please contact the clinic.");
      error.status = 503;
      throw error;
    }
    const store = readStore();
    cleanupChallenges(store);
    invalidateExistingRegistrationTokens(store, email, patientPasswordResetPurpose);
    writeStore(store);

    challenge = createChallenge({
      email,
      metadata: { uid: user.uid },
      purpose: patientPasswordResetPurpose,
    });
    const recipientName = patientFullNameFromRecords(account.record || {}, user) || user.displayName || "";
    await sendMail({
      fromEmail: alphastarSenderEmail,
      fromName: "Alphastar Laboratory",
      html: securityCodeEmailHtml({
        appLabel: "Alphastar mobile app",
        code: challenge.code,
        expiresLabel: challengeDurationLabel,
        intro: "Use this one-time code in the Alphastar mobile app to reset your password. Do not share it with anyone.",
        recipientName,
        title: "Reset your patient password",
      }),
      subject: "Alphastar patient password reset code",
      text: `Your Alphastar patient password reset code is ${challenge.code}. It expires in ${challengeDurationLabel}. Do not share it with anyone.`,
      to: email,
    });

    res.json({
      challengeToken: challenge.challengeToken,
      delivery: "email",
      expiresAt: challenge.expiresAt,
      expiresIn: challengeDurationSeconds,
      maskedEmail: maskEmail(email),
      message: "Password reset code sent to your email.",
      ok: true,
      resendAfterSeconds: resendDelaySeconds,
    });
  } catch (error) {
    if (challenge) forgetChallenge(challenge.challengeToken);
    sendError(res, error);
  }
});

app.post("/api/patient-auth/password-reset/otp/verify", (req, res) => {
  const body = requestBody(req);
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Please enter a valid email address.", ok: false });
  }

  try {
    const challenge = verifyChallenge({
      challengeToken: String(body.challengeToken || ""),
      code: String(body.code || ""),
      email,
      purpose: patientPasswordResetPurpose,
    });
    const session = createRegistrationToken({
      email: challenge.email,
      metadata: { uid: challenge.metadata?.uid },
      purpose: patientPasswordResetPurpose,
    });
    res.json({
      ok: true,
      resetToken: session.token,
      resetTokenExpiresAt: session.expiresAt,
    });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/patient-auth/password-reset/otp/confirm", async (req, res) => {
  const body = requestBody(req);
  const email = normalizeEmail(body.email);
  const password = body.password;
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Please enter a valid email address.", ok: false });
  }
  if (typeof password !== "string" || password.length > 128 || !isStrongPassword(password)) {
    return res.status(400).json({ error: passwordRulesMessage(), ok: false });
  }
  if (password !== body.confirmPassword) {
    return res.status(400).json({ error: "Passwords do not match.", ok: false });
  }

  try {
    const { auth, user } = await registeredPatientAuthUser(email);
    const session = consumeRegistrationToken({
      email,
      purpose: patientPasswordResetPurpose,
      token: String(body.resetToken || ""),
    });
    if (!session.metadata?.uid || session.metadata.uid !== user.uid) {
      const error = new Error("This password reset session is no longer valid. Please request a new code.");
      error.status = 401;
      throw error;
    }
    await auth.updateUser(user.uid, { password });
    clearLoginFailures(email, "patient");
    await auditPatientActivity({ uid: user.uid, email, authProviderId: "password", user }, "patient_password_reset");
    res.json({ message: "Password reset successfully. You can sign in with your new password.", ok: true });
  } catch (error) {
    sendError(res, error);
  }
});

const patientPinRecoveryPurpose = "patient_pin_recovery_otp";

function patientPinRecoveryPurposeFor(authProviderId) {
  return separatePatientProviders && authProviderId === "google.com"
    ? `${patientPinRecoveryPurpose}_google` : patientPinRecoveryPurpose;
}

function requirePinRecoveryAccountSelection(body) {
  if (separatePatientProviders && (!body.authProviderId || !String(body.patientUid || "").trim())) {
    throw Object.assign(new Error("Update Alphastar and sign in again to recover this account's PIN."), {
      status: 409, code: "PATIENT_PIN_RECOVERY_APP_UPDATE_REQUIRED",
    });
  }
}

app.post("/api/patient-auth/pin-reset/otp/send", async (req, res) => {
  const body = requestBody(req);
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Please enter a valid email address.", ok: false });
  }

  let challenge;
  try {
    requirePinRecoveryAccountSelection(body);
    const provider = patientProviderId(body.authProviderId);
    const purpose = patientPinRecoveryPurposeFor(provider);
    const { account, user } = await registeredPatientAuthUser(email, provider);
    if (body.patientUid && String(body.patientUid) !== user.uid) {
      throw Object.assign(new Error("This email belongs to a different patient account. Sign in with your original account and try again."), { status: 409 });
    }
    if (!emailReady()) {
      const error = new Error("PIN recovery email is unavailable. Please contact the clinic.");
      error.status = 503;
      throw error;
    }
    const store = readStore();
    cleanupChallenges(store);
    invalidateExistingRegistrationTokens(store, email, purpose);
    writeStore(store);

    challenge = createChallenge({
      email,
      metadata: { uid: user.uid, authProviderId: provider },
      purpose,
    });
    const recipientName = patientFullNameFromRecords(account.record || {}, user) || user.displayName || "";
    await sendMail({
      fromEmail: alphastarSenderEmail,
      fromName: "Alphastar Laboratory",
      html: securityCodeEmailHtml({
        appLabel: "Alphastar mobile app",
        code: challenge.code,
        expiresLabel: challengeDurationLabel,
        intro: "Use this one-time code in the Alphastar mobile app to recover your patient PIN. Do not share it with anyone.",
        recipientName,
        title: "Recover your patient PIN",
      }),
      subject: "Alphastar patient PIN recovery code",
      text: `Your Alphastar patient PIN recovery code is ${challenge.code}. It expires in ${challengeDurationLabel}. Do not share it with anyone.`,
      to: email,
    });

    res.json({
      challengeToken: challenge.challengeToken,
      delivery: "email",
      expiresAt: challenge.expiresAt,
      expiresIn: challengeDurationSeconds,
      maskedEmail: maskEmail(email),
      message: "PIN recovery code sent to your email.",
      ok: true,
      resendAfterSeconds: resendDelaySeconds,
    });
  } catch (error) {
    if (challenge) forgetChallenge(challenge.challengeToken);
    sendError(res, error);
  }
});

app.post("/api/patient-auth/pin-reset/otp/verify", async (req, res) => {
  const body = requestBody(req);
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Please enter a valid email address.", ok: false });
  }

  try {
    requirePinRecoveryAccountSelection(body);
    const provider = patientProviderId(body.authProviderId);
    const challenge = verifyChallenge({
      challengeToken: String(body.challengeToken || ""),
      code: String(body.code || ""),
      email,
      purpose: patientPinRecoveryPurposeFor(provider),
    });
    const { user } = await registeredPatientAuthUser(email, provider);
    if (!challenge.metadata?.uid || challenge.metadata.uid !== user.uid ||
        (body.patientUid && String(body.patientUid) !== user.uid) ||
        (separatePatientProviders && challenge.metadata.authProviderId !== provider)) {
      const error = new Error("This recovery code is no longer valid. Request a new code and try again.");
      error.status = 401;
      throw error;
    }

    // Email may reset a PIN, but cannot bypass an enabled authenticator.
    const policy = await patientAuthenticator.read(user.uid);
    let session, reuseSession = false;
    if (policy.enabled || policy.transition) {
      const verified = await authenticatePatientAccount(req);
      if (verified.uid !== user.uid || verified.authProviderId !== provider) {
        throw Object.assign(new Error("Sign in and verify the authenticator for this patient account first."), { status: 401, code: "PATIENT_AUTHENTICATOR_REQUIRED" });
      }
      session = { idToken: verified.idToken, localId: user.uid, email: verified.email };
      reuseSession = true;
    } else {
      const customToken = await createFirebaseCustomToken(user.uid);
      if (!customToken) throw Object.assign(new Error("PIN recovery is temporarily unavailable. Please try again shortly."), { status: 503 });
      session = await firebaseRequest("accounts:signInWithCustomToken", { returnSecureToken: true, token: customToken });
    }
    // Custom-token exchange returns tokens, not localId/email. Bind the
    // session to the OTP's account; verifyPatientLogin below verifies the
    // signed ID token's UID, revocation, provider and patient access.
    if ((session.localId && String(session.localId) !== user.uid) || !session.idToken || (!reuseSession && !session.refreshToken)) {
      const error = new Error("Unable to finish account verification. Please request a new code.");
      error.status = 401;
      throw error;
    }

    session.localId = user.uid;
    await verifyPatientLogin({ ...session, email: session.email || email, authProviderId: provider });
    const savedPatient = saveLocalPatientAccount({
      authProviderId: separatePatientProviders ? provider : user.providerData?.[0]?.providerId || "password",
      email: session.email || email,
      uid: user.uid,
    });
    if (!savedPatient) {
      const error = new Error("Your patient account could not be loaded. Please try again.");
      error.status = 503;
      throw error;
    }
    const userMirrored = await mirrorPatientAccount(`users/${user.uid}`, savedPatient.user, session.idToken);
    if (!userMirrored) {
      const error = new Error("Your patient account is still syncing. Please try again.");
      error.status = 503;
      throw error;
    }
    void mirrorPatientAccount(`patientProfiles/${user.uid}`, savedPatient.profile, session.idToken).catch((error) => {
      console.warn("Unable to mirror patient profile during PIN recovery.", error.message);
    });
    clearLoginFailures(email, "patient");

    const pinResetToken = accountPatientPinsEnabled
      ? await accountPatientPins.issueResetGrant({ uid: user.uid, authProviderId: provider }) : undefined;

    res.set("Cache-Control", "no-store");
    res.json({
      ...(pinResetToken ? { pinResetToken } : {}),
      ...(reuseSession ? { reuseSession: true } : {}),
      ...(separatePatientProviders ? { authProviderId: provider } : {}),
      email: normalizeEmail(session.email || email),
      idToken: session.idToken,
      localId: user.uid,
      ok: true,
      refreshToken: session.refreshToken,
    });
  } catch (error) {
    sendError(res, error);
  }
});

app.get("/reset-password", (req, res) => {
  res.type("html").send(resetPasswordPageHtml());
});

app.post("/api/password-reset/verify", async (req, res) => {
  const oobCode = String(req.body.oobCode || "").trim();
  if (!oobCode) {
    return res.status(400).json({ error: "This reset link is missing its security code.", ok: false });
  }

  try {
    const trackedLink = requireUsablePasswordResetLink(oobCode);
    const result = await firebaseRequest("accounts:resetPassword", { oobCode });
    if (result.requestType && result.requestType !== "PASSWORD_RESET") {
      return res.status(400).json({
        error: "This reset link is not for a password reset.",
        ok: false,
      });
    }
    const expiresAtMs = new Date(trackedLink.expiresAt).getTime();
    res.json({
      email: normalizeEmail(result.email || trackedLink.email),
      expiresAt: trackedLink.expiresAt,
      expiresInSeconds: Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000)),
      expiresLabel: passwordResetDurationLabel,
      ok: true,
    });
  } catch (error) {
    sendError(res, passwordResetCodeError(error) || error);
  }
});

app.post("/api/password-reset/confirm", async (req, res) => {
  const oobCode = String(req.body.oobCode || "").trim();
  const password = String(req.body.password || "");

  if (!oobCode) {
    return res.status(400).json({ error: "This reset link is missing its security code.", ok: false });
  }

  try {
    const trackedLink = requireUsablePasswordResetLink(oobCode);
    if (separatePatientProviders && trackedLink.audience === "patient") {
      await registeredPatientAuthUser(trackedLink.email, "password");
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({
        error: passwordRulesMessage(),
        ok: false,
      });
    }

    const result = await firebaseRequest("accounts:resetPassword", {
      newPassword: password,
      oobCode,
    });
    markPasswordResetLinkUsed(oobCode, result.email);
    res.json({
      email: normalizeEmail(result.email),
      message: "Password reset successfully.",
      ok: true,
    });
  } catch (error) {
    sendError(res, passwordResetCodeError(error) || error);
  }
});

app.post("/api/patient-auth/signup-code/start", async (req, res) => {
  const body = requestBody(req);
  const email = normalizeEmail(body.email);
  const fullName = sanitizePlainText(body.fullName || "", 120);
  const phoneError = registrationPhoneError(body.phone);

  if (phoneError) {
    return res.status(400).json({ error: phoneError, ok: false });
  }

  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Please enter a valid email address.", ok: false });
  }

  try {
    if (!emailReady()) throw emailUnavailableError();

    const existingAccount = await registeredDatabaseAccount(email, "patient", {
      includePatientRegistry: false,
      confirmStaleLocalPatient: true,
    });
    if (existingAccount) {
      if (existingAccount.uid) {
        claimLocalEmailRegistry(email, existingAccount.uid);
      }
      throw duplicateEmailError();
    }

    const challenge = createChallenge({
      email,
      metadata: { fullName },
      purpose: "patient_signup",
    });
    await sendMail({
      html: securityCodeEmailHtml({
        appLabel: "Alphastar mobile app",
        code: challenge.code,
        expiresLabel: challengeDurationLabel,
        intro: "Use this OTP to finish creating your Alphastar patient account.",
        recipientName: fullName,
        title: "Create your patient account",
      }),
      subject: "Alphastar account OTP",
      text: `Your Alphastar OTP is ${challenge.code}. It expires in ${challengeDurationLabel}. Do not share it with anyone.`,
      to: email,
    });

    res.json({
      challengeToken: challenge.challengeToken,
      delivery: "email",
      expiresAt: challenge.expiresAt,
      maskedEmail: maskEmail(email),
      message: `OTP sent from ${emailSender()}.`,
      ok: true,
      resendAfterSeconds: resendDelaySeconds,
    });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/patient-auth/signup-code/verify", async (req, res) => {
  const body = requestBody(req);
  try {
    const challenge = verifyChallenge({
      challengeToken: String(body.challengeToken || ""),
      code: String(body.code || ""),
      email: normalizeEmail(body.email),
      purpose: "patient_signup",
    });
    await checkGoogleOnlyPatientSignup(challenge.email);
    const registration = createRegistrationToken({
      email: challenge.email,
      metadata: challenge.metadata || {},
      purpose: "patient_signup",
    });
    res.json({
      ok: true,
      registrationToken: registration.token,
      registrationTokenExpiresAt: registration.expiresAt,
    });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/patient-auth/signup", async (req, res) => {
  const body = requestBody(req);
  const email = normalizeEmail(body.email);
  const fullName = sanitizePlainText(body.fullName || "", 120);
  const phoneError = registrationPhoneError(body.phone);
  const password = String(body.password || "");
  const registrationToken = String(body.registrationToken || "");

  if (phoneError) {
    return res.status(400).json({ error: phoneError, ok: false });
  }
  const phone = body.phone.trim();

  if (!fullName || !isValidEmail(email) || !password) {
    return res.status(400).json({ error: "Enter your full name, phone number, email, and password.", ok: false });
  }

  if (!isStrongPassword(password)) {
    return res.status(400).json({
      error: passwordRulesMessage(),
      ok: false,
    });
  }

  try {
    consumeRegistrationToken({
      email,
      purpose: "patient_signup",
      token: registrationToken,
    });

    const confirmedOrphanUids = [];
    const existingAccount = await registeredDatabaseAccount(email, "patient", {
      includePatientRegistry: false,
      confirmStaleLocalPatient: true,
      confirmedOrphanUids,
    });
    if (existingAccount) {
      if (existingAccount.uid) {
        claimLocalEmailRegistry(email, existingAccount.uid);
      }
      throw duplicateEmailError();
    }

    const result = await createOrRecoverPatientAuthSession(email, password);
    await verifyPatientLogin({ ...result, email: result.email || email });

    try {
      const existingDatabaseUid = await databaseEmailOwner(email, result.idToken, result.localId);
      if (existingDatabaseUid) {
        claimLocalEmailRegistry(email, existingDatabaseUid);
        throw duplicateEmailError();
      }
      await claimDatabaseEmailRegistry(email, result.localId, result.idToken, {
        allowReplace: true,
      });
      claimLocalEmailRegistry(email, result.localId, { allowReplace: true });
    } catch (registryError) {
      if (registryError?.status === 409 && result.createdAuthUser) {
        await deleteFirebaseAuthSessionUser(result.idToken);
      }
      throw registryError;
    }

    const localPatientAccount = saveLocalPatientAccount({
      email: result.email || email,
      fullName,
      phone,
      uid: result.localId,
    });
    if (localPatientAccount) {
      // These Firebase mirrors are best effort. Keep a stalled database write
      // from holding the mobile signup response (and PIN confirmation) open.
      void Promise.all([
        mirrorPatientAccount(`users/${result.localId}`, localPatientAccount.user, result.idToken).catch(
          (error) => {
            console.warn("Unable to mirror signup user to Firebase.", error.message);
          },
        ),
        mirrorPatientAccount(
          `patientProfiles/${result.localId}`,
          localPatientAccount.profile,
          result.idToken,
        ).catch((error) => {
          console.warn("Unable to mirror signup patient profile to Firebase.", error.message);
        }),
      ]).catch((error) => {
        console.warn("Unable to finish patient signup Firebase mirrors.", error.message);
      });
    }

    const appInstance = firebaseAdminApp();
    if (appInstance && result.localId) {
      await getAuth(appInstance)
        .updateUser(result.localId, { emailVerified: true })
        .catch((error) => {
          console.warn("Unable to mark Firebase Auth email verified.", error.message);
        });
    }

    void sendMail({
      html: patientWelcomeEmailHtml({ recipientName: fullName }),
      subject: "Welcome to Alphastar",
      text: `Hello, ${fullName}! Congratulations! Your account has been successfully registered. Sign in to the Alphastar mobile app to complete and review your SMAPE and MAPE forms, check notifications, and contact Staff Support.`,
      to: result.email || email,
    }).catch((mailError) => {
      // The account is already registered; a welcome-email delivery problem
      // must not make signup appear to have failed or encourage a duplicate retry.
      console.warn("Unable to send patient signup welcome email.", mailError.message);
    });

    removeConfirmedOrphanLocalPatients(email, confirmedOrphanUids);
    await auditPatientActivity({ uid: result.localId, email: result.email || email, fullName, authProviderId: "password" }, "patient_account_created");
    res.status(201).json({
      email: result.email,
      emailVerified: true,
      idToken: result.idToken,
      localId: result.localId,
      ok: true,
      refreshToken: result.refreshToken,
    });
  } catch (error) {
    if (isFirebaseEmailExists(error)) {
      return sendError(res, duplicateEmailError());
    }
    sendError(res, error);
  }
});

app.post("/api/staff-auth/start", async (req, res) => {
  const actor = actorFromRequest(req);
  const recipient = normalizeEmail(actor.email);

  if (!isValidEmail(recipient)) {
    return res.status(400).json({ error: "Secure sign-in email is missing.", ok: false });
  }

  try {
    const challenge = createChallenge({
      email: recipient,
      metadata: { uid: actor.uid },
      purpose: "staff_login",
    });
    await sendMail({
      html: securityCodeEmailHtml({
        appLabel: "Alphastar desktop app",
        code: challenge.code,
        expiresLabel: challengeDurationLabel,
        greeting: "Hello Alphastar staff,",
        intro: "Use this code to complete your secure desktop sign-in.",
        recipientName: "Alphastar staff",
        title: "Desktop sign-in code",
      }),
      subject: "Alphastar desktop security code",
      text: `Your Alphastar desktop sign-in code is ${challenge.code}. It expires in ${challengeDurationLabel}. Do not share it with anyone.`,
      to: recipient,
    });

    res.json({
      challengeToken: challenge.challengeToken,
      delivery: "email",
      expiresAt: challenge.expiresAt,
      expiresIn: challengeDurationSeconds,
      maskedEmail: maskEmail(recipient),
      message: `Verification code sent from ${emailSender()}.`,
      ok: true,
      resendAfterSeconds: resendDelaySeconds,
    });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/staff-auth/verify", (req, res) => {
  const actor = actorFromRequest(req);
  try {
    verifyChallenge({
      challengeToken: String(req.body.challengeToken || ""),
      code: String(req.body.code || ""),
      email: actor.email,
      purpose: "staff_login",
    });
    createFirebaseCustomToken(actor.uid, { source: "desktop" }).then((customToken) => res.json({
      customToken: customToken || undefined,
      deviceId: req.body.deviceId || id("device"),
      ok: true,
      sessionId: id("session"),
    })).catch((error) => sendError(res, error));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/staff-auth/session/renew", (req, res) => {
  const actor = actorFromRequest(req);
  createFirebaseCustomToken(actor.uid, { source: "desktop" })
    .then((customToken) => {
      res.json({
        customToken: customToken || undefined,
        deviceId: req.body.deviceId || id("device"),
        ok: true,
        sessionId: req.body.sessionId || id("session"),
      });
    })
    .catch((error) => sendError(res, error));
});

app.post("/api/staff-auth/session/logout", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/staff-auth/email-change/start", async (req, res) => {
  const newEmail = normalizeEmail(req.body.newEmail);
  if (!isValidEmail(newEmail)) {
    return res.status(400).json({ error: "Please enter a valid new email address.", ok: false });
  }

  try {
    const challenge = createChallenge({
      email: newEmail,
      metadata: { targetUserId: req.body.targetUserId || "" },
      purpose: "staff_email_change",
    });
    await sendMail({
      html: securityCodeEmailHtml({
        appLabel: "Alphastar desktop app",
        code: challenge.code,
        expiresLabel: challengeDurationLabel,
        greeting: "Hello Alphastar staff,",
        intro: "Use this code to verify the new email address for the desktop account.",
        recipientName: "Alphastar staff",
        title: "Verify email change",
      }),
      subject: "Alphastar email-change security code",
      text: `Your Alphastar email-change code is ${challenge.code}. It expires in ${challengeDurationLabel}.`,
      to: newEmail,
    });
    res.json({
      challengeToken: challenge.challengeToken,
      delivery: "email",
      expiresAt: challenge.expiresAt,
      expiresIn: challengeDurationSeconds,
      message: `Verification code sent from ${emailSender()}.`,
      ok: true,
    });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/staff-auth/email-change/verify", (req, res) => {
  try {
    verifyChallenge({
      challengeToken: String(req.body.challengeToken || ""),
      code: String(req.body.code || ""),
      purpose: "staff_email_change",
    });
    res.json({ ok: true });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/staff/accounts", async (req, res) => {
  const actor = actorFromRequest(req);
  const userId = req.body.userId || id("user");
  const user = patchById("users", userId, {
    email: req.body.email || "",
    fullName: req.body.name || req.body.fullName || "Clinic Staff",
    role: req.body.role || "staff",
    status: req.body.status || "active",
  });
  const staff = patchById("staff", userId, { ...req.body, userId, id: userId });
  const audit = addAudit(actor, "staff_account_created", "staff", userId);
  await Promise.all([
    mirrorRealtimeRow("users", user, actor.token),
    mirrorRealtimeRow("staff", staff, actor.token),
    mirrorRealtimeRow("auditLogs", audit, actor.token),
  ]);
  res.status(201).json({ ok: true, user });
});

app.patch("/api/staff/accounts/:userId", async (req, res) => {
  const actor = actorFromRequest(req);
  const user = patchById("users", req.params.userId, {
    email: req.body.email,
    fullName: req.body.name,
    role: req.body.role || "staff",
    status: req.body.status,
  });
  const staff = patchById("staff", req.params.userId, {
    ...req.body,
    id: req.params.userId,
    userId: req.params.userId,
  });
  const audit = addAudit(actor, "staff_account_updated", "staff", req.params.userId);
  await Promise.all([
    mirrorRealtimeRow("users", user, actor.token),
    mirrorRealtimeRow("staff", staff, actor.token),
    mirrorRealtimeRow("auditLogs", audit, actor.token),
  ]);
  res.json({ ok: true, staff, user });
});

app.patch("/api/staff/profile", async (req, res) => {
  const actor = actorFromRequest(req);
  const profile = patchById("staff", actor.uid, { ...req.body, id: actor.uid, userId: actor.uid });
  await mirrorRealtimeRow("staff", profile, actor.token);
  res.json({ ok: true, profile });
});

const bookingRoutes = registerBookingRoutes(app, { getFirebaseApp: firebaseAdminApp });
// Only the running server starts workers; imports of its helpers stay inert.
if (require.main === module) {
  const rescheduleApprovalSweep = setInterval(() => {
    bookingRoutes.autoApproveDueReschedules().catch((error) => {
      console.error("Automatic reschedule approval failed:", error.message || error);
    });
  }, 10 * 1000);
  rescheduleApprovalSweep.unref?.();
  void bookingRoutes.autoApproveDueReschedules().catch((error) => {
    console.error("Initial automatic reschedule approval check failed:", error.message || error);
  });
  const appointmentScheduleSweep = setInterval(() => {
    bookingRoutes.processDueAppointments().catch((error) => {
      console.error("Automatic appointment reminder/expiry check failed:", error.message || error);
    });
    bookingRoutes.dispatchPush().catch(() => {});
  }, 60 * 1000);
  appointmentScheduleSweep.unref?.();
  void bookingRoutes.processDueAppointments().catch((error) => {
    console.error("Initial appointment reminder/expiry check failed:", error.message || error);
  });
  void bookingRoutes.dispatchPush().catch(() => {});
}
registerQueueRoutes(app, { getFirebaseApp: firebaseAdminApp });
registerSmpeRoutes(app);
registerClinicalRoutes(app, { getFirebaseApp: firebaseAdminApp, assertAuthenticatorAccess: decoded => patientAuthenticator.assertAccess(decoded) });
registerSyncRoutes(app, { getFirebaseApp: firebaseAdminApp, assertAuthenticatorAccess: decoded => patientAuthenticator.assertAccess(decoded) });
registerHumanChatRoutes(app, { getFirebaseApp: firebaseAdminApp });

app.post("/api/staff/appointments", async (req, res) => {
  const actor = actorFromRequest(req);
  const appointment = upsert(
    "appointments",
    {
      ...req.body,
      appointmentNumber: req.body.appointmentNumber || `APT-${Date.now()}`,
      status: req.body.status || "pending",
    },
    "appt",
  );
  const audit = addAudit(actor, "appointment_created", "appointments", appointment.id);
  await Promise.all([
    mirrorRealtimeRow("appointments", appointment, actor.token),
    mirrorRealtimeRow("auditLogs", audit, actor.token),
  ]);
  res.status(201).json({ ok: true, appointment });
});

app.patch("/api/staff/appointments/:appointmentId/decision", async (req, res) => {
  const actor = actorFromRequest(req);
  const appointment = patchById("appointments", req.params.appointmentId, {
    decisionReason: req.body.reason || null,
    status: req.body.status || "scheduled",
  });
  const audit = addAudit(actor, "appointment_decision", "appointments", appointment.id);
  await Promise.all([
    mirrorRealtimeRow("appointments", appointment, actor.token),
    mirrorRealtimeRow("auditLogs", audit, actor.token),
  ]);
  res.json({ ok: true, appointment });
});

app.patch("/api/staff/appointments/:appointmentId/schedule", async (req, res) => {
  const actor = actorFromRequest(req);
  const appointment = patchById("appointments", req.params.appointmentId, {
    decisionReason: req.body.reason || null,
    scheduledAt: req.body.scheduledAt,
    status: "scheduled",
  });
  const audit = addAudit(actor, "appointment_rescheduled", "appointments", appointment.id);
  await Promise.all([
    mirrorRealtimeRow("appointments", appointment, actor.token),
    mirrorRealtimeRow("auditLogs", audit, actor.token),
  ]);
  res.json({ ok: true, appointment });
});

app.post("/api/staff/queue", async (req, res) => {
  const actor = actorFromRequest(req);
  const entry = upsert(
    "queueEntries",
    {
      ...req.body,
      queueNo: req.body.queueNo || `A-${String(Date.now()).slice(-3)}`,
      status: req.body.status || "waiting",
    },
    "queue",
  );
  const audit = addAudit(actor, "queue_created", "queueEntries", entry.id);
  await Promise.all([
    mirrorRealtimeRow("queueEntries", entry, actor.token),
    mirrorRealtimeRow("auditLogs", audit, actor.token),
  ]);
  res.status(201).json({ ok: true, entry });
});

app.patch("/api/staff/queue/:queueId", async (req, res) => {
  const actor = actorFromRequest(req);
  const entry = patchById("queueEntries", req.params.queueId, req.body);
  const audit = addAudit(actor, "queue_updated", "queueEntries", entry.id);
  await Promise.all([
    mirrorRealtimeRow("queueEntries", entry, actor.token),
    mirrorRealtimeRow("auditLogs", audit, actor.token),
  ]);
  res.json({ ok: true, entry });
});

app.post("/api/staff/medical-records", async (req, res) => {
  const actor = actorFromRequest(req);
  const record = upsert("medicalRecords", req.body, "record");
  const audit = addAudit(actor, "medical_record_created", "medicalRecords", record.id);
  await Promise.all([
    mirrorRealtimeRow("medicalRecords", record, actor.token),
    mirrorRealtimeRow("auditLogs", audit, actor.token),
  ]);
  res.status(201).json({ ok: true, record });
});

app.post("/api/patient/medical-records", async (req, res) => {
  try {
    const actor = await patientActorFromRequest(req);
    const submittedAt = new Date().toISOString();
    const body = requestBody(req);
    const requestedRecordId = String(body.recordId || "").trim();
    if (requestedRecordId && !/^[a-zA-Z0-9_-]+$/.test(requestedRecordId)) {
      const error = new Error("Invalid medical record ID.");
      error.status = 400;
      error.code = "INVALID_MEDICAL_RECORD_ID";
      throw error;
    }
    const database = getDatabase(firebaseAdminApp());
    const payload = patientMedicalRecordPayload(body);
    const ids = {
      recordKey: requestedRecordId || id("record"), editing: Boolean(requestedRecordId),
      medicalRecordId: payload.examinationType.toUpperCase() + "-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomBytes(3).toString("hex").toUpperCase(),
    };
    const { record, notification, staffNotification, audit, updated } = await mutateSmpe(database, root =>
      submitSmpe(root, payload, actor, ids, Date.parse(submittedAt)));
    try {
      upsert("medicalRecords", record, "record");
      upsert("notifications", notification, "notice");
      upsert("notifications", staffNotification, "notice");
      // The canonical audit was committed atomically with this revision.
      upsert("auditLogs", audit, "audit");
    } catch (error) {
      // Firebase is canonical; a local cache/audit failure must not invite a duplicate submission.
      console.warn("Medical record saved to Firebase, but the local mirror was not updated.", error.message);
    }
    res.status(updated ? 200 : 201).json({ ok: true, record, notification });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/staff/notifications", async (req, res) => {
  const actor = actorFromRequest(req);
  const notification = upsert(
    "notifications",
    { ...req.body, isRead: false, timestamp: new Date().toISOString() },
    "notice",
  );
  await mirrorRealtimeRow("notifications", notification, actor.token);
  res.status(201).json({ ok: true, notification });
});

app.patch("/api/staff/notifications/read-all", async (req, res) => {
  const actor = actorFromRequest(req);
  const store = readStore();
  Object.keys(store.notifications || {}).forEach((key) => {
    store.notifications[key].isRead = true;
    store.notifications[key].read = true;
  });
  writeStore(store);
  await mirrorRealtimeCollection("notifications", store.notifications, actor.token);
  res.json({ ok: true });
});

app.delete("/api/staff/notifications", async (req, res) => {
  const actor = actorFromRequest(req);
  removeCollection("notifications");
  await mirrorRealtimeCollection("notifications", null, actor.token);
  res.json({ ok: true });
});

app.post("/api/staff/stock-transactions", async (req, res) => {
  const actor = actorFromRequest(req);
  const transaction = upsert("stockTransactions", req.body, "stock");
  const audit = addAudit(actor, "stock_transaction_created", "stockTransactions", transaction.id);
  await Promise.all([
    mirrorRealtimeRow("stockTransactions", transaction, actor.token),
    mirrorRealtimeRow("auditLogs", audit, actor.token),
  ]);
  res.status(201).json({ ok: true, transaction });
});

app.put("/api/staff/clinic-settings", async (req, res) => {
  const actor = actorFromRequest(req);
  const store = readStore();
  store.clinicSettings = { ...store.clinicSettings, availability: req.body };
  writeStore(store);
  await mirrorRealtimeCollection("clinicSettings", store.clinicSettings, actor.token);
  res.json({ ok: true, clinicSettings: store.clinicSettings });
});

app.use((req, res) => {
  res.status(404).json({ message: `No Alphastar endpoint for ${req.method} ${req.path}` });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`Alphastar mobile backend listening on http://127.0.0.1:${port}/api`);
});
