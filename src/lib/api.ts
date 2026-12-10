import { bookingRequest } from "./booking";
import { patientDataCacheKey, readCache, writeCache } from "./cache";
import { subscribeToPatientChanges } from "./patientSync";
import { registrationPhoneError } from "./registrationPhone";
import {
  alphastarApiBaseUrl,
  alphastarApiBaseUrlCandidates,
  firebaseConfig,
} from "./firebase";

export type Session = {
  authProviderId?: "password" | "google.com";
  email: string;
  idToken: string;
  refreshToken: string;
  uid: string;
};

export type PatientPinRecoverySession = Session & { pinResetToken?: string };

export type AuthenticatorChallenge = { challengeToken: string; expiresIn: number; email: string; authProviderId: NonNullable<Session["authProviderId"]> };
export class PatientAuthenticatorRequired extends Error {
  constructor(public challenge: AuthenticatorChallenge) { super("Enter the code from your authenticator app to continue."); this.name = "PatientAuthenticatorRequired"; Object.defineProperty(this, "challenge", { value: challenge, enumerable: false }); }
}
function checkAuthenticatorChallenge(result: { mfaRequired?: boolean; challengeToken?: string; expiresIn?: number | string; email?: string }, authProviderId: NonNullable<Session["authProviderId"]>, email = "") {
  if (!result.mfaRequired) return;
  if (typeof result.challengeToken !== "string" || !/^[A-Za-z0-9_-]+\.[a-f0-9]{64}$/.test(result.challengeToken) || result.challengeToken.length > 300 || !Number.isFinite(Number(result.expiresIn)) || Number(result.expiresIn) <= 0 || Number(result.expiresIn) > 300) throw new Error("Unable to start authenticator verification. Sign in again.");
  throw new PatientAuthenticatorRequired({ challengeToken: result.challengeToken, expiresIn: Number(result.expiresIn), email: result.email || email, authProviderId });
}
export type AuthenticatorSetup = { setupToken: string; secret: string; uri: string; expiresIn: number };
export type AuthenticatorChange = { enabled: boolean; session: Session; recoveryCodes?: string[]; warning?: string };
export type AuthenticatorCredential = { currentPassword?: string; googleIdToken?: string };
export type AuthenticatorDisableCredential = AuthenticatorCredential & { useCurrentSession?: boolean };
export type AuthenticatorStatus = { available: boolean; enabled: boolean; recoveryCodesRemaining: number; updating?: boolean };
function isLegacyGoogleAuthenticatorConfirmation(cause: unknown): boolean {
  if (!(cause instanceof Error) || (cause as RequestError)?.status !== 400) return false;
  return /^Confirm your Google account to continue\.?$/i.test(cause.message) ||
    ((cause as RequestError).code === "PATIENT_AUTHENTICATOR_UNAVAILABLE" && /^Confirm your current account details and try again\.?$/i.test(cause.message));
}
async function authenticatorRequest<T>(session: Session, action: string, input: Record<string, unknown> = {}): Promise<T> {
  const request = (active: Session) => authenticatedApiRequest<T>(`/patient-auth/authenticator/${action}`, active, { ...input, authProviderId: session.authProviderId || "password" });
  try { return await request(session); }
  catch (cause) {
    const error = cause as RequestError;
    if (error?.status === 404) throw new Error("Authenticator setup needs the clinic's backend update. Your current sign-in is unchanged.");
    // The backend checks the bearer token before requesting the primary credential.
    // Refresh can recover that check while preserving Google auth_time and the password check.
    if (["status", "setup", "enable"].includes(action) && error?.status === 401 && error.code === "PATIENT_AUTHENTICATOR_UNAVAILABLE") {
      const refreshed = await refreshFirebaseSession(session);
      if (refreshed.uid !== session.uid) throw new Error("Sign in again with your original patient account.");
      return request(refreshed);
    }
    throw cause;
  }
}
function checkedAuthenticatorSession(value: Session | undefined, owner?: Session): Session {
  if (!value?.uid || !value.email || !value.idToken || !value.refreshToken || !["password", "google.com"].includes(value.authProviderId || "") ||
      (owner && (value.uid !== owner.uid || value.authProviderId !== (owner.authProviderId || "password")))) throw new Error("Your security settings may have changed. Sign in again with your original patient account.");
  return value;
}
export async function loadPatientAuthenticatorStatus(session: Session) {
  const result = await authenticatorRequest<AuthenticatorStatus>(session, "status");
  if (typeof result.available !== "boolean" || typeof result.enabled !== "boolean" || !Number.isInteger(result.recoveryCodesRemaining) || result.recoveryCodesRemaining < 0 || result.recoveryCodesRemaining > 8) throw new Error("Unable to check authenticator settings. Please try again.");
  return result;
}
export async function startPatientAuthenticatorSetup(session: Session, credential: AuthenticatorCredential & { useRecentSignIn?: boolean }) {
  let result: AuthenticatorSetup;
  try { result = await authenticatorRequest<AuthenticatorSetup>(session, "setup", credential); }
  catch (cause) {
    if (credential.useRecentSignIn && isLegacyGoogleAuthenticatorConfirmation(cause)) {
      throw new Error("Automatic QR setup needs the clinic's backend update. Your authenticator settings have not changed.");
    }
    throw cause;
  }
  if (!/^[a-f0-9]{64}$/.test(result.setupToken || "") || !/^[A-Z2-7]{32}$/.test(result.secret || "") || !result.uri?.startsWith("otpauth://totp/") || result.expiresIn <= 0) throw new Error("Unable to start authenticator setup. Please try again.");
  return result;
}
export async function enablePatientAuthenticator(session: Session, setupToken: string, code: string) {
  const result = await authenticatorRequest<AuthenticatorChange>(session, "enable", { setupToken, code });
  checkedAuthenticatorSession(result.session, session);
  if (result.enabled !== true || !Array.isArray(result.recoveryCodes) || result.recoveryCodes.length !== 8 || result.recoveryCodes.some(value => !/^[a-f0-9]{8}(?:-[a-f0-9]{8}){3}$/.test(value))) throw new Error("Authenticator settings may have changed. Sign in again to confirm them.");
  return result;
}
export async function disablePatientAuthenticator(session: Session, credential: AuthenticatorDisableCredential, operationToken: string, code: string) {
  let result: Omit<AuthenticatorChange, "session"> & { session?: Session; reuseSession?: boolean };
  try { result = await authenticatorRequest(session, "disable", { ...credential, operationToken, code }); }
  catch (cause) {
    if (credential.useCurrentSession && isLegacyGoogleAuthenticatorConfirmation(cause)) {
      throw new Error("Authenticator turn-off needs the clinic's backend update. Please try again after it is deployed.");
    }
    throw cause;
  }
  if (result.enabled !== false) throw new Error("Unable to confirm the authenticator was turned off. Sign in again to check.");
  if (result.reuseSession === true) {
    if (credential.useCurrentSession !== true || session.authProviderId !== "google.com" || result.session !== undefined) throw new Error("Unable to confirm this security update. Sign in again with your original patient account.");
    return { ...result, session: checkedAuthenticatorSession(session) };
  }
  return { ...result, session: checkedAuthenticatorSession(result.session, session) };
}
export async function verifyPatientAuthenticatorLogin(challenge: AuthenticatorChallenge, code: string) {
  const result = await publicApiRequest<{ session: Session }>("/patient-auth/authenticator/verify", { challengeToken: challenge.challengeToken, code });
  const session = checkedAuthenticatorSession(result.session);
  if (session.authProviderId !== challenge.authProviderId || (challenge.email && normalizeEmail(session.email) !== normalizeEmail(challenge.email))) throw new Error("Sign in again with your original patient account.");
  return finishPatientSignIn(session);
}

async function accountPinRequest<T>(session: Session, action: string, body: Record<string, unknown> = {}): Promise<T> {
  try {
    return await authenticatedApiRequest<T>(`/patient-auth/pin/${action}`, session, {
      ...body, ...(session.authProviderId ? { authProviderId: session.authProviderId } : {}),
    });
  } catch (cause) {
    if ((cause as RequestError)?.status === 401 && (cause as RequestError)?.code !== "PATIENT_PIN_FRESH_LOGIN_REQUIRED") {
      const refreshed = await refreshFirebaseSession(session);
      if (refreshed.uid !== session.uid) throw new Error("Please sign in again with your original patient account.");
      return authenticatedApiRequest<T>(`/patient-auth/pin/${action}`, refreshed, {
        ...body, ...(session.authProviderId ? { authProviderId: session.authProviderId } : {}),
      });
    }
    if ((cause as RequestError)?.status === 404) {
      throw new Error("Account PIN access needs a backend update. Please contact the clinic.");
    }
    throw cause;
  }
}

export async function loadPatientAccountPinStatus(session: Session) {
  const result = await accountPinRequest<{ configured: boolean }>(session, "status");
  if (typeof result?.configured !== "boolean") throw new Error("Unable to check your account PIN. Please try again shortly.");
  return result;
}

export async function createPatientAccountPin(session: Session, pin: string) {
  await accountPinRequest(session, "create", { pin });
}

export async function verifyPatientAccountPin(session: Session, pin: string) {
  await accountPinRequest(session, "verify", { pin });
}

export async function resetPatientAccountPin(session: Session, pin: string, resetToken: string) {
  await accountPinRequest(session, "reset", { pin, resetToken });
}

export async function beginPatientAccountPinChange(session: Session, pin: string) {
  const result = await accountPinRequest<{ changeToken: string; expiresAt: number }>(session, "beginChange", { pin });
  if (!/^[a-f0-9]{64}$/.test(result?.changeToken || "") || !Number.isFinite(result?.expiresAt)) {
    throw new Error("Unable to verify your current PIN. Please try again.");
  }
  return result;
}

export async function changePatientAccountPin(session: Session, pin: string, changeToken: string) {
  try {
    await accountPinRequest(session, "change", { pin, changeToken });
  } catch (cause) {
    // If a successful response was lost, only the server can confirm the new
    // PIN. Never accept a local verifier as proof of an account change.
    if ((cause as RequestError)?.code !== "PATIENT_PIN_CHANGE_REQUIRED") throw cause;
    try { await verifyPatientAccountPin(session, pin); }
    catch { throw cause; }
  }
}

export type TawkPatientIdentity = {
  hash: string;
  userId: string;
  name?: string;
  email?: string;
};

export function loadTawkPatientIdentity(session: Session): Promise<TawkPatientIdentity> {
  return bookingRequest<TawkPatientIdentity>(session, "/patient-support/tawk-identity");
}

export type GooglePatientSignInResult = {
  fullName: string;
  phone: string;
  requiresProfile: boolean;
  session: Session;
};

export type PatientProfile = {
  address?: string;
  // UI acknowledgment only; never use as proof that MFA is enabled.
  authenticatorNoticeSeen?: boolean;
  allergies?: string;
  avatarUrl?: string;
  birthDate?: string;
  bloodType?: string;
  barangay?: string;
  barangayCode?: string;
  city?: string;
  cityCode?: string;
  conditions?: string;
  contactNumber?: string;
  contactPhone?: string;
  createdAt?: string;
  email?: string;
  fullName?: string;
  gender?: string;
  houseNumber?: string;
  landmark?: string;
  mobileNumber?: string;
  normalizedEmail?: string;
  patientNumber?: string;
  phone?: string;
  phoneDigits?: string;
  province?: string;
  provinceCode?: string;
  photoURL?: string;
  profilePhotoPath?: string;
  profilePhotoUrl?: string;
  profilePicturePath?: string;
  profilePictureUrl?: string;
  street?: string;
  village?: string;
  zipCode?: string;
  updatedAt?: string;
  userId: string;
};

export type Appointment = {
  homeServiceAddress?: string;
  onTheWayAt?: string;
  staffUpdate?: string;
  staffUpdatedAt?: string;
  deletedAt?: string;
  deleted?: boolean;
  appointmentId?: string;
  appointmentDate?: string;
  appointmentNumber?: string;
  appointmentStatus?: string;
  bookingSource?: string;
  booking_source?: string;
  contactEmail?: string;
  contactNumber?: string;
  contactPhone?: string;
  createdAt?: string;
  createdBy?: string;
  decisionReason?: string;
  destinationDepartment?: string;
  destinationFloor?: string;
  destinationRoom?: string;
  destinationServiceId?: string;
  doctor?: string;
  email?: string;
  endTime?: string;
  expiredAt?: string;
  expiryReason?: string;
  fullName?: string;
  guestEmail?: string;
  guestName?: string;
  guestPhone?: string;
  id: string;
  notes?: string;
  patientEmail?: string;
  patientId?: string | null;
  patientName?: string;
  patientUserId?: string;
  paymentStatus?: string;
  phone?: string;
  reason?: string;
  // The Realtime Database node key. This is the only value that may be used
  // for booking mutations; display references are not database paths.
  recordKey?: string;
  referenceId?: string;
  ref?: string;
  requestedScheduledAt?: string;
  scheduledAt?: string;
  serviceName?: string;
  serviceId?: string;
  serviceIds?: string[];
  sourceId?: string;
  source?: string;
  startTime?: string;
  status?: string;
  time?: string;
  timeSlotId?: string;
  updatedAt?: string;
  updatedBy?: string;
  userId?: string;
};

export type QueueEntry = {
  appointmentId?: string;
  estimatedWaitMinutes?: number;
  id: string;
  patientName?: string;
  queueNo?: string;
  queueNumber?: number;
  status?: string;
  updatedAt?: string;
  userId?: string;
};

export type MedicalRecord = {
  deleted?: boolean;
  deletedAt?: string;
  patientPhoto?: string;
  schoolIdPhoto?: string;
  revision?: number;
  createdAt?: string;
  updatedAt?: string;
  reviewedAt?: string;
  lastEditedAt?: string;
  reviewHistory?: MedicalRecord[] | Record<string, MedicalRecord>;
  revisionHistory?: MedicalRecord[] | Record<string, MedicalRecord>;
  examinationType?: "smape" | "mape" | "smpe";
  clinicianName?: string;
  id: string;
  medicalHistory?: Record<string, "yes" | "no">;
  medicalHistoryDetails?: Record<string, string>;
  medicalRecordId?: string;
  patientSubmitted?: boolean;
  personalBackground?: PatientMedicalRecordPersonalBackground;
  physicalAssessment?: PatientMedicalRecordPhysicalAssessment;
  recordedAt?: string;
  recordType?: string;
  staffRemarks?: string;
  status?: "Pending Review" | "Approved" | "Rejected" | "Needs Correction" | string;
  submittedAt?: string;
  summary?: string;
  title?: string;
  userId?: string;
};

export type PatientMedicalRecordPersonalBackground = {
  presentAddress?: string;
  requestedBy?: string;
  lastMenstrualPeriod?: string;
  companyOccupation?: string;
  emergencyContactName?: string;
  emergencyContactNumber?: string;
  age: string;
  civilStatus: string;
  contactNumber: string;
  dateOfBirth: string;
  emailAddress: string;
  firstName: string;
  guardianContactNumber: string;
  guardianName: string;
  lastName: string;
  middleName: string;
  placeOfBirth: string;
  relationship: string;
  religion: string;
  school: string;
  sex?: string;
};

export type PatientMedicalRecordPhysicalAssessment = {
  bloodPressure: string;
  height: string;
  pulseRate: string;
  respiratoryRate: string;
  temperature: string;
  weight: string;
  remarks: string;
};

export type PatientMedicalRecordInput = {
  patientPhoto?: string;
  schoolIdPhoto?: string;
  examinationType?: "smape" | "mape";
  medicalHistory: Record<string, "yes" | "no">;
  medicalHistoryDetails: Record<string, string>;
  personalBackground: PatientMedicalRecordPersonalBackground;
  physicalAssessment: PatientMedicalRecordPhysicalAssessment;
  recordId?: string;
};

export type NotificationItem = {
  createdAt?: string;
  id: string;
  isRead?: boolean;
  message?: string;
  read?: boolean;
  readAt?: string;
  referenceId?: string;
  referenceType?: string;
  title?: string;
  type?: string;
  updatedAt?: string;
  userId?: string;
};

export type Payment = {
  amount?: number;
  currency?: string;
  id: string;
  paidAt?: string;
  receiptNumber?: string;
  status?: string;
  userId?: string;
};

export type PatientData = {
  appointments: Appointment[];
  cachedAt?: string;
  isCached?: boolean;
  sharedAppointmentsStale?: boolean;
  // Keep legacy sources separate so a failed read cannot erase older bookings
  // or bring back a deleted Realtime Database booking from the merged cache.
  legacyFirestore?: LegacyFirestoreSnapshot;
  notifications: NotificationItem[];
  payments: Payment[];
  profile: PatientProfile | null;
  queue: QueueEntry[];
  records: MedicalRecord[];
  user: Record<string, unknown> | null;
};

type LegacyReadSnapshot<T> = {
  value: T;
  retryAt?: number;
  failures?: number;
  stale?: boolean;
};

type LegacyFirestoreSnapshot = {
  uid: string;
  byUserId?: LegacyReadSnapshot<Appointment[]>;
  byPatientUserId?: LegacyReadSnapshot<Appointment[]>;
  profile?: LegacyReadSnapshot<PatientProfile | null>;
};

type CollectionValue<T> = Record<string, Omit<T, "id"> & { id?: string }> | null;

type RequestError = Error & {
  code?: string;
  status?: number;
};

type FirestoreValue = {
  arrayValue?: { values?: FirestoreValue[] };
  booleanValue?: boolean;
  doubleValue?: number;
  integerValue?: string;
  mapValue?: { fields?: Record<string, FirestoreValue> };
  nullValue?: "NULL_VALUE";
  stringValue?: string;
  timestampValue?: string;
};

type FirestoreDocument = {
  createTime?: string;
  fields?: Record<string, FirestoreValue>;
  name: string;
  updateTime?: string;
};

type FirestoreBatchGetResult = {
  found?: FirestoreDocument;
  missing?: string;
};

type FirestoreRunQueryResult = {
  document?: FirestoreDocument;
};

type SignupCodeStartResult = {
  challengeToken: string;
  delivery?: string;
  expiresAt?: string;
  maskedEmail?: string;
  message?: string;
  ok?: boolean;
  resendAfterSeconds?: number;
};

type SignupCodeVerifyResult = {
  ok?: boolean;
  registrationToken: string;
  registrationTokenExpiresAt?: string;
};

type PasswordResetCodeStartResult = {
  challengeToken: string;
  expiresAt?: string;
  expiresIn?: number;
  maskedEmail?: string;
  resendAfterSeconds?: number;
};

type PasswordResetCodeVerifyResult = {
  resetToken: string;
  resetTokenExpiresAt?: string;
};

type PatientPinRecoveryCodeStartResult = {
  challengeToken: string;
  expiresAt?: string;
  expiresIn?: number;
  maskedEmail?: string;
  resendAfterSeconds?: number;
};

type PatientProfilePictureInput = {
  fileName?: string | null;
  fileSize?: number;
  mimeType?: string | null;
  uri: string;
};

export type PatientProfilePictureResult = {
  profilePhotoPath: string;
  profilePhotoUrl: string;
};

type RefreshTokenResult = {
  expires_in?: string;
  id_token?: string;
  refresh_token?: string;
  user_id?: string;
};

type FirebaseStorageObject = {
  bucket?: string;
  contentType?: string;
  downloadTokens?: string;
  metadata?: Record<string, string | undefined>;
  name?: string;
  size?: string;
};

const FIRESTORE_DATABASE = "(default)";
const PUBLIC_API_TIMEOUT_MS = 15000;
const SIGNUP_MIRROR_TIMEOUT_MS = 5000;
// Render's free web service can take about a minute to wake after idling.
// Keep clinic-backend requests alive long enough for that cold start.
const RENDER_COLD_START_TIMEOUT_MS = 75000;
const LEGACY_FIRESTORE_TIMEOUT_MS = 3000;
const LEGACY_RETRY_BASE_MS = 30000;
const LEGACY_RETRY_MAX_MS = 300000;
const CLINIC_TIME_ZONE = "Asia/Manila";
const DEFAULT_MAX_BOOKINGS_PER_SLOT = 5;
const DEFAULT_SLOT_MINUTES = 60;
export const PROFILE_PICTURE_MAX_BYTES = 3 * 1024 * 1024;
export const PROFILE_PICTURE_ACCEPTED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export const PROFILE_PICTURE_MAX_MB = Math.round(PROFILE_PICTURE_MAX_BYTES / 1024 / 1024);
const FIRESTORE_TIMESTAMP_FIELDS = new Set([
  "cancelledAt",
  "completedAt",
  "createdAt",
  "noShowAt",
  "rescheduledAt",
  "serviceStartedAt",
  "updatedAt",
]);

function databaseUrl(
  path: string,
  idToken?: string,
  query?: Record<string, string | number | boolean>,
) {
  const cleanBase = firebaseConfig.databaseURL.replace(/\/+$/, "");
  const cleanPath = path.replace(/^\/+/, "");
  const params = new URLSearchParams();

  if (idToken) params.set("auth", idToken);
  Object.entries(query || {}).forEach(([key, value]) => {
    params.set(key, JSON.stringify(value));
  });

  const suffix = params.toString() ? `?${params.toString()}` : "";
  return `${cleanBase}/${cleanPath}.json${suffix}`;
}

export const subscribeToPatientDataChanges = subscribeToPatientChanges;

function firestoreBaseUrl(path = "") {
  const cleanPath = path.replace(/^\/+/, "");
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId,
  )}/databases/${encodeURIComponent(FIRESTORE_DATABASE)}/documents`;

  if (!cleanPath) return base;
  if (cleanPath.startsWith(":")) return `${base}${cleanPath}`;
  return `${base}/${cleanPath}`;
}

function apiUrl(path: string, baseUrl = alphastarApiBaseUrl) {
  const base = baseUrl.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${cleanPath}`;
}

function firestoreDocumentName(path: string) {
  return `projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DATABASE}/documents/${path.replace(
    /^\/+/,
    "",
  )}`;
}

function storageObjectUrl(path = "") {
  const base = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
    firebaseConfig.storageBucket,
  )}/o`;
  return path ? `${base}/${encodeURIComponent(path)}` : base;
}

function profilePictureExtension(mimeType: string) {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

function profilePhotoObjectPath(uid: string, mimeType: string) {
  return `profile-pictures/${uid}/profile-${Date.now()}.${profilePictureExtension(
    mimeType,
  )}`;
}

function storageDownloadToken() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random()
    .toString(36)
    .slice(2)}`;
}

function getStorageObjectDownloadToken(object: FirebaseStorageObject, fallbackToken: string) {
  return (
    object.downloadTokens ||
    object.metadata?.firebaseStorageDownloadTokens ||
    object.metadata?.downloadTokens ||
    fallbackToken
  );
}

function downloadUrlForStorageObject(object: FirebaseStorageObject, fallbackPath: string, token: string) {
  const objectPath = object.name || fallbackPath;
  const downloadToken = getStorageObjectDownloadToken(object, token);
  return `${storageObjectUrl(objectPath)}?alt=media${
    downloadToken ? `&token=${encodeURIComponent(downloadToken)}` : ""
  }`;
}

export function resolveProfilePictureMimeType(input: {
  fileName?: string | null;
  mimeType?: string | null;
  uri?: string | null;
}) {
  const normalizedMimeType = String(input.mimeType || "")
    .trim()
    .toLowerCase()
    .split(";")[0];

  if (
    PROFILE_PICTURE_ACCEPTED_TYPES.includes(
      normalizedMimeType as (typeof PROFILE_PICTURE_ACCEPTED_TYPES)[number],
    )
  ) {
    return normalizedMimeType;
  }

  const fileHint = [input.fileName, input.uri]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .split(/[?#]/)[0];

  if (/\.(jpe?g)(\s|$)/.test(fileHint)) return "image/jpeg";
  if (/\.png(\s|$)/.test(fileHint)) return "image/png";
  if (/\.webp(\s|$)/.test(fileHint)) return "image/webp";
  return "";
}

function assertProfilePictureInput(input: PatientProfilePictureInput) {
  const mimeType = resolveProfilePictureMimeType(input);

  if (!mimeType) {
    throw new Error("Please choose a JPG, PNG, or WEBP image for your profile picture.");
  }

  if (typeof input.fileSize === "number" && input.fileSize > PROFILE_PICTURE_MAX_BYTES) {
    throw new Error(`Please choose an image smaller than ${PROFILE_PICTURE_MAX_MB} MB.`);
  }

  return mimeType;
}

async function jsonRequest<T>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 0,
): Promise<T> {
  const timeoutController = timeoutMs > 0 ? new AbortController() : null;
  const timeoutId = timeoutController
    ? setTimeout(() => timeoutController.abort(), timeoutMs)
    : null;

  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      signal: options.signal || timeoutController?.signal,
    });
    const body = await response.json().catch(() => ({}));

    if (!response.ok) {
      const responseError =
        typeof body?.error === "string" ? body.error : body?.error?.message;
      const error = new Error(
        String(
          responseError ||
          body?.message ||
          `Request failed (${response.status})`,
        ).replaceAll("_", " "),
      ) as RequestError;
      error.status = response.status;
      error.code =
        typeof body?.error === "string"
          ? body?.code
          : body?.error?.status || body?.error?.code;
      throw error;
    }

    return body as T;
  } catch (error) {
    if (timeoutController?.signal.aborted) {
      const timeoutError = new Error(
        "Request timed out. Please check your connection and try again.",
      ) as RequestError;
      timeoutError.code = "REQUEST_TIMEOUT";
      throw timeoutError;
    }
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function isNetworkRequestError(error: unknown) {
  if (!(error instanceof Error)) return false;
  const message = error.message.toUpperCase();
  return (
    (error as RequestError).code === "REQUEST_TIMEOUT" ||
    error.name === "TypeError" ||
    error.name === "AbortError" ||
    message.includes("FETCH FAILED") ||
    message.includes("NETWORK REQUEST FAILED") ||
    message.includes("CANNOT REACH THE ALPHASTAR BACKEND") ||
    message.includes("FAILED TO FETCH") ||
    message.includes("LOAD FAILED")
  );
}

function isPermissionDeniedError(error: unknown) {
  const requestError = error as RequestError;
  const code = String(requestError?.code || "").toUpperCase();
  const message = error instanceof Error ? error.message.toUpperCase() : "";
  return (
    requestError?.status === 403 ||
    code === "PERMISSION_DENIED" ||
    message.includes("PERMISSION DENIED") ||
    message.includes("REQUEST FAILED (403)")
  );
}

function clinicApiTimeout(baseUrl: string) {
  return /^https:\/\/[^/]+\.onrender\.com(?:\/|$)/i.test(baseUrl)
    ? RENDER_COLD_START_TIMEOUT_MS
    : PUBLIC_API_TIMEOUT_MS;
}

async function publicApiRequest<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const candidateUrls = alphastarApiBaseUrlCandidates;
  if (!candidateUrls.length) {
    throw new Error("The clinic backend is not configured for this app. Please contact the clinic.");
  }
  let lastError: unknown;

  for (const baseUrl of candidateUrls) {
    try {
      return await jsonRequest<T>(apiUrl(path, baseUrl), {
        body: JSON.stringify(body),
        method: "POST",
      }, clinicApiTimeout(baseUrl));
    } catch (error) {
      lastError = error;
      if (!isNetworkRequestError(error)) throw error;
    }
  }

  const error = new Error(
    "Cannot reach the Alphastar backend. Make sure the backend is running and your phone is on the same Wi-Fi as this computer.",
  ) as RequestError;
  error.code = lastError instanceof Error ? lastError.message : "NETWORK_ERROR";
  throw error;
}

async function authenticatedApiRequest<T>(
  path: string,
  session: Session,
  body: Record<string, unknown>,
): Promise<T> {
  const candidateUrls = alphastarApiBaseUrlCandidates;
  if (!candidateUrls.length) {
    throw new Error("The clinic backend is not configured for this app. Please contact the clinic.");
  }
  let lastError: unknown;

  for (const baseUrl of candidateUrls) {
    try {
      return await jsonRequest<T>(apiUrl(path, baseUrl), {
        body: JSON.stringify(body),
        headers: { Authorization: `Bearer ${session.idToken}` },
        method: "POST",
      }, clinicApiTimeout(baseUrl));
    } catch (error) {
      lastError = error;
      if (!isNetworkRequestError(error)) throw error;
    }
  }

  const error = new Error(
    "Cannot reach the Alphastar backend. Make sure the backend is running and your phone is on the same Wi-Fi as this computer.",
  ) as RequestError;
  error.code = lastError instanceof Error ? lastError.message : "NETWORK_ERROR";
  throw error;
}

export async function submitPatientMedicalRecord(
  session: Session,
  input: PatientMedicalRecordInput,
): Promise<MedicalRecord> {
  const examinationType = input.examinationType || "smape";
  if (examinationType === "smape" && !input.schoolIdPhoto) {
    throw new Error("Attach your school ID as proof of student status before submitting.");
  }

  for (const baseUrl of alphastarApiBaseUrlCandidates) {
    const timeout = clinicApiTimeout(baseUrl);
    let ready: { medicalFormAttachments?: string[]; medicalRecordTypes?: string[] };
    try {
      ready = await jsonRequest(apiUrl("/ready", baseUrl), {}, timeout);
    } catch (error) {
      if (isNetworkRequestError(error) || ((error as RequestError)?.status ?? 0) >= 500) continue;
      throw error;
    }

    if (examinationType === "smape" &&
        (!Array.isArray(ready?.medicalFormAttachments) || !ready.medicalFormAttachments.includes("school-id"))) {
      throw new Error("The clinic backend needs an update for school-ID attachments. Your draft has not been submitted.");
    }
    if (examinationType === "mape" &&
        (!Array.isArray(ready?.medicalRecordTypes) || !ready.medicalRecordTypes.includes("mape"))) {
      throw new Error("The clinic backend needs an update for MAPE. Your draft has not been submitted.");
    }

    let result: { record?: MedicalRecord };
    try {
      // Submit to the same server that confirmed support for this form.
      result = await jsonRequest(apiUrl("/patient/medical-records", baseUrl), {
        body: JSON.stringify(input),
        headers: { Authorization: `Bearer ${session.idToken}` },
        method: "POST",
      }, timeout);
    } catch (error) {
      // A lost response can follow a successful write. Let the patient check before retrying.
      if (isNetworkRequestError(error) || ((error as RequestError)?.status ?? 0) >= 500) {
        throw new Error("The clinic server did not confirm your submission. Your draft is still here. Check Medical Form History before trying again.");
      }
      throw error;
    }

    if (!result?.record?.id || result.record.userId !== session.uid) {
      throw new Error("The clinic could not confirm your medical record. Keep your draft and try again.");
    }
    if ((result.record.examinationType === "mape" ? "mape" : "smape") !== examinationType) {
      throw new Error("The server returned a different examination type. Keep your draft and contact the clinic before submitting again.");
    }
    return result.record;
  }

  throw new Error("The clinic server is unavailable. Your medical form draft is still here. Check your internet connection and try again.");
}

export function isAuthSessionError(error: unknown) {
  if (!(error instanceof Error)) return false;

  const requestError = error as RequestError;
  const message = error.message.toUpperCase();
  return (
    requestError.status === 401 ||
    requestError.code === "SESSION_INACTIVE" ||
    message.includes("AUTH TOKEN") ||
    message.includes("TOKEN EXPIRED") ||
    message.includes("INVALID REFRESH") ||
    message.includes("INVALID GRANT") ||
    message.includes("MISSING REFRESH") ||
    message.includes("ID TOKEN") ||
    message.includes("INVALID CREDENTIALS") ||
    message.includes("LOGIN AGAIN") ||
    message.includes("USER DISABLED") ||
    message.includes("USER NOT FOUND")
  );
}

export async function refreshFirebaseSession(session: Session): Promise<Session> {
  if (!firebaseConfig.apiKey || !session.refreshToken) {
    const error = new Error("Please login again to refresh your secure session.") as RequestError;
    error.status = 401;
    throw error;
  }

  const form = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: session.refreshToken,
  });
  const result = await jsonRequest<RefreshTokenResult>(
    `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      body: form.toString(),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      method: "POST",
    },
    PUBLIC_API_TIMEOUT_MS,
  );

  if (!result.id_token) {
    const error = new Error("Please login again to refresh your secure session.") as RequestError;
    error.status = 401;
    throw error;
  }

  return {
    ...session,
    email: session.email,
    idToken: result.id_token,
    refreshToken: result.refresh_token || session.refreshToken,
    uid: result.user_id || session.uid,
  };
}

async function firestoreRequest<T>(
  path: string,
  idToken: string,
  options: RequestInit = {},
  timeoutMs = PUBLIC_API_TIMEOUT_MS,
): Promise<T> {
  return jsonRequest<T>(firestoreBaseUrl(path), {
    ...options,
    headers: {
      Authorization: `Bearer ${idToken}`,
      ...(options.headers || {}),
    },
  }, timeoutMs);
}

function rows<T extends { id: string }>(value: CollectionValue<T>): T[] {
  return Object.entries(value || {}).map(([recordKey, row]) => {
    const sourceId = String((row as unknown as { id?: unknown })?.id || "").trim();
    return {
      ...(row || {}),
      id: recordKey,
      recordKey,
      ...(sourceId && sourceId !== recordKey ? { sourceId } : {}),
    } as unknown as T;
  });
}

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  return Array.from(new Map(items.map((item) => [String(item.id), item])).values());
}

function normalizeEmail(value?: string) {
  return String(value || "").trim().toLowerCase();
}

function cleanIdPart(value: string) {
  return (
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "") || "clinic"
  );
}

function slotIdFor(date: string, startTime: string, endTime: string, providerId = "clinic_team") {
  return `${date}_${cleanIdPart(providerId)}_${startTime.replace(":", "")}_${endTime.replace(
    ":",
    "",
  )}`;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function normalizeTime(value = "") {
  const direct = String(value || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})$/);
  if (!direct) return "";
  const hour = Number(direct[1]);
  const minute = Number(direct[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return "";
  return `${pad(hour)}:${pad(minute)}`;
}

function addMinutes(value: string, minutes: number) {
  const normalized = normalizeTime(value);
  if (!normalized) return "";
  const [hour, minute] = normalized.split(":").map(Number);
  const total = hour * 60 + minute + minutes;
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
}

function timeToMinutes(value: string) {
  const normalized = normalizeTime(value);
  if (!normalized) return 0;
  const [hour, minute] = normalized.split(":").map(Number);
  return hour * 60 + minute;
}

function formatTime(value: string) {
  const normalized = normalizeTime(value);
  if (!normalized) return "";
  const [hour, minute] = normalized.split(":").map(Number);
  const displayHour = hour % 12 || 12;
  const period = hour >= 12 ? "PM" : "AM";
  return `${displayHour}:${pad(minute)} ${period}`;
}

function dateKeyInClinic(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
    month: "2-digit",
    timeZone: CLINIC_TIME_ZONE,
    year: "numeric",
  }).formatToParts(value);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const hour = Number(byType.hour === "24" ? "0" : byType.hour);

  return {
    date: `${byType.year}-${byType.month}-${byType.day}`,
    minutes: hour * 60 + Number(byType.minute || 0),
  };
}

function appointmentDateParts(scheduledAt: string) {
  const parsed = new Date(scheduledAt);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Choose a valid appointment date and time.");
  }

  const date = `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
  const startTime = `${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
  const endTime = addMinutes(startTime, DEFAULT_SLOT_MINUTES);
  const label = `${formatTime(startTime)} - ${formatTime(endTime)}`;

  return {
    appointmentDate: date,
    endTime,
    label,
    startTime,
    timeSlotId: slotIdFor(date, startTime, endTime),
  };
}

function assertFutureSlot(appointmentDate: string, endTime: string) {
  const now = dateKeyInClinic();
  if (appointmentDate < now.date || (appointmentDate === now.date && timeToMinutes(endTime) <= now.minutes)) {
    throw new Error("This appointment time has already passed. Please select another time.");
  }
}

function mobileAppointmentId(uid: string) {
  return `mobile_${cleanIdPart(uid).slice(0, 18)}_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function firestoreDocumentId(name = "") {
  return name.split("/").pop() || "";
}

function toFirestoreValue(value: unknown, key = ""): FirestoreValue | null {
  if (value === undefined) return null;
  if (value === null) return { nullValue: "NULL_VALUE" };
  if (
    typeof value === "string" &&
    FIRESTORE_TIMESTAMP_FIELDS.has(key) &&
    !Number.isNaN(new Date(value).getTime())
  ) {
    return { timestampValue: new Date(value).toISOString() };
  }
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value
          .map((item) => toFirestoreValue(item))
          .filter((item): item is FirestoreValue => Boolean(item)),
      },
    };
  }
  if (typeof value === "object") {
    return { mapValue: { fields: toFirestoreFields(value as Record<string, unknown>) } };
  }
  return { stringValue: String(value) };
}

function toFirestoreFields(value: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(value)
      .map(([key, item]) => [key, toFirestoreValue(item, key)] as const)
      .filter((entry): entry is readonly [string, FirestoreValue] => Boolean(entry[1])),
  );
}

function fromFirestoreValue(value?: FirestoreValue): unknown {
  if (!value) return undefined;
  if ("stringValue" in value) return value.stringValue || "";
  if ("timestampValue" in value) return value.timestampValue || "";
  if ("booleanValue" in value) return Boolean(value.booleanValue);
  if ("integerValue" in value) return Number(value.integerValue || 0);
  if ("doubleValue" in value) return Number(value.doubleValue || 0);
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) {
    return (value.arrayValue?.values || []).map((item) => fromFirestoreValue(item));
  }
  if ("mapValue" in value) {
    return fromFirestoreFields(value.mapValue?.fields || {});
  }
  return undefined;
}

function fromFirestoreFields(fields: Record<string, FirestoreValue>) {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, fromFirestoreValue(value)]),
  );
}

function firestoreRecord<T extends { id: string }>(document: FirestoreDocument): T {
  return {
    id: firestoreDocumentId(document.name),
    ...(fromFirestoreFields(document.fields || {}) as Record<string, unknown>),
  } as T;
}

async function patchFirestoreDocument<T extends { id?: string }>(
  path: string,
  idToken: string,
  value: Record<string, unknown>,
): Promise<T> {
  const mask = new URLSearchParams();
  Object.keys(value).forEach((field) => mask.append("updateMask.fieldPaths", field));
  const document = await firestoreRequest<FirestoreDocument>(`${path}?${mask}`, idToken, {
    body: JSON.stringify({ fields: toFirestoreFields(value) }),
    method: "PATCH",
  });
  return firestoreRecord<T & { id: string }>(document);
}

async function getFirestoreDocument<T extends { id: string }>(
  path: string,
  idToken: string,
  timeoutMs = PUBLIC_API_TIMEOUT_MS,
): Promise<T | null> {
  try {
    const document = await firestoreRequest<FirestoreDocument>(path, idToken, {}, timeoutMs);
    return firestoreRecord<T>(document);
  } catch (error) {
    if ((error as RequestError).status === 404) return null;
    throw error;
  }
}

async function beginFirestoreTransaction(idToken: string) {
  const result = await firestoreRequest<{ transaction: string }>(":beginTransaction", idToken, {
    body: JSON.stringify({ options: { readWrite: {} } }),
    method: "POST",
  });
  return result.transaction;
}

async function rollbackFirestoreTransaction(idToken: string, transaction: string) {
  await firestoreRequest(":rollback", idToken, {
    body: JSON.stringify({ transaction }),
    method: "POST",
  }).catch(() => undefined);
}

async function batchGetFirestoreDocuments(
  paths: string[],
  idToken: string,
  transaction: string,
) {
  const results = await firestoreRequest<FirestoreBatchGetResult[]>(":batchGet", idToken, {
    body: JSON.stringify({
      documents: paths.map(firestoreDocumentName),
      transaction,
    }),
    method: "POST",
  });
  const byPath = new Map<string, Record<string, unknown> | null>();

  results.forEach((result) => {
    const documentName = result.found?.name || result.missing || "";
    const path = documentName.split(`/documents/`).pop() || documentName;
    byPath.set(path, result.found ? fromFirestoreFields(result.found.fields || {}) : null);
  });

  return byPath;
}

async function commitFirestoreWrites(
  idToken: string,
  transaction: string,
  writes: Array<{ update: { fields: Record<string, FirestoreValue>; name: string } }>,
) {
  return firestoreRequest(":commit", idToken, {
    body: JSON.stringify({ transaction, writes }),
    method: "POST",
  });
}

async function runFirestoreQuery<T extends { id: string }>(
  collectionId: string,
  fieldPath: string,
  value: string,
  idToken: string,
  timeoutMs = PUBLIC_API_TIMEOUT_MS,
) {
  const results = await firestoreRequest<FirestoreRunQueryResult[]>(":runQuery", idToken, {
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        limit: 100,
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: "EQUAL",
            value: { stringValue: value },
          },
        },
      },
    }),
    method: "POST",
  }, timeoutMs);

  return results
    .map((result) => result.document)
    .filter((document): document is FirestoreDocument => Boolean(document))
    .map((document) => firestoreRecord<T>(document));
}

async function readLegacyFirestore<T>(
  read: () => Promise<T>,
  previous: LegacyReadSnapshot<T> | undefined,
  empty: T,
): Promise<LegacyReadSnapshot<T>> {
  const now = Date.now();
  if (previous?.retryAt && previous.retryAt > now && previous.retryAt <= now + LEGACY_RETRY_MAX_MS) {
    return previous;
  }
  try {
    // A successful empty response replaces cached results, including deletions.
    return { value: await read() };
  } catch (error) {
    // Let the existing session recovery refresh expired tokens.
    if (isAuthSessionError(error)) throw error;
    if (isPermissionDeniedError(error)) {
      // Do not retain records after access is revoked. Some installations only
      // use Realtime Database, so retry optional Firestore access less often.
      return { value: empty, retryAt: Date.now() + LEGACY_RETRY_MAX_MS, stale: true };
    }
    const requestError = error as RequestError;
    const networkFailure = error instanceof Error && (
      error.name === "AbortError" || /fetch failed|network request failed|failed to fetch|load failed/i.test(error.message)
    );
    const transient = requestError?.code === "REQUEST_TIMEOUT" ||
      networkFailure || requestError?.status === 408 ||
      requestError?.status === 429 || (requestError?.status || 0) >= 500;
    if (!transient) throw error;

    const failures = Math.min((previous?.failures || 0) + 1, 5);
    return {
      value: previous?.value ?? empty,
      failures,
      retryAt: Date.now() + Math.min(LEGACY_RETRY_BASE_MS * 2 ** (failures - 1), LEGACY_RETRY_MAX_MS),
      stale: true,
    };
  }
}

async function readFirestorePatientProfile(session: Session): Promise<PatientProfile | null> {
  const document = await getFirestoreDocument<PatientProfile & { id: string }>(
    `patientProfiles/${session.uid}`,
    session.idToken,
    LEGACY_FIRESTORE_TIMEOUT_MS,
  );
  if (!document) return null;

  const { id: _id, ...profile } = document;
  return { ...profile, userId: session.uid };
}

async function loadFirestorePatientProfile(session: Session): Promise<PatientProfile | null> {
  return (await readLegacyFirestore(() => readFirestorePatientProfile(session), undefined, null)).value;
}

async function loadLegacyFirestoreData(session: Session): Promise<LegacyFirestoreSnapshot> {
  const cached = await loadCachedPatientData(session);
  const previous = cached?.legacyFirestore?.uid === session.uid ? cached.legacyFirestore : undefined;
  // Handle each query separately: a timeout in one must not discard the other.
  const [byUserId, byPatientUserId, profile] = await Promise.all([
    readLegacyFirestore(
      () => runFirestoreQuery<Appointment>("appointments", "userId", session.uid, session.idToken, LEGACY_FIRESTORE_TIMEOUT_MS),
      previous?.byUserId, [],
    ),
    readLegacyFirestore(
      () => runFirestoreQuery<Appointment>("appointments", "patientUserId", session.uid, session.idToken, LEGACY_FIRESTORE_TIMEOUT_MS),
      previous?.byPatientUserId, [],
    ),
    readLegacyFirestore(() => readFirestorePatientProfile(session), previous?.profile, null),
  ]);
  return { uid: session.uid, byUserId, byPatientUserId, profile };
}

function mergePatientProfiles(
  session: Session,
  databaseProfile?: PatientProfile | null,
  firestoreProfile?: PatientProfile | null,
) {
  if (!databaseProfile && !firestoreProfile) return null;
  return {
    ...(firestoreProfile || {}),
    ...(databaseProfile || {}),
    userId: session.uid,
  };
}

async function loadOwnPatientProfile(session: Session) {
  const databaseProfile = await get<PatientProfile>(
    `patientProfiles/${session.uid}`,
    session.idToken,
  ).catch(() => null);

  return mergePatientProfiles(session, databaseProfile);
}

async function saveFirestoreAppointment(
  session: Session,
  appointmentId: string,
  appointment: Appointment,
  maxBookingsPerSlot = DEFAULT_MAX_BOOKINGS_PER_SLOT,
) {
  const transaction = await beginFirestoreTransaction(session.idToken);
  const settingsPath = "appointmentSettings/main";
  const fallbackSettingsPath = "appointmentSettings/default";
  const slotPath = `appointmentSlots/${appointment.timeSlotId}`;
  const appointmentPath = `appointments/${appointmentId}`;

  try {
    const docs = await batchGetFirestoreDocuments(
      [settingsPath, fallbackSettingsPath, slotPath],
      session.idToken,
      transaction,
    );
    const settings = (docs.get(settingsPath) || docs.get(fallbackSettingsPath) || {}) as Record<
      string,
      unknown
    >;
    const slot = (docs.get(slotPath) || {}) as {
      appointmentIds?: unknown[];
      bookedCount?: number;
      maxBookingsPerSlot?: number;
    };
    const configuredMax =
      Number(slot.maxBookingsPerSlot || settings.maxBookingsPerSlot || settings.slotsPerHour) ||
      maxBookingsPerSlot;
    const safeMax = Math.max(1, Math.min(50, configuredMax));
    const currentIds = Array.isArray(slot.appointmentIds)
      ? slot.appointmentIds.map(String).filter(Boolean)
      : [];
    const currentCount = Math.max(Number(slot.bookedCount || 0), currentIds.length);

    if (currentCount >= safeMax) {
      throw new Error("Sorry, this time slot is already full. Please select another available time.");
    }

    const nextAppointmentIds = [...new Set([...currentIds, appointmentId])];
    const nextCount = Math.min(currentCount + 1, safeMax);
    const now = new Date().toISOString();
    const writes = [
      {
        update: {
          fields: toFirestoreFields(appointment as Record<string, unknown>),
          name: firestoreDocumentName(appointmentPath),
        },
      },
      {
        update: {
          fields: toFirestoreFields({
            appointmentIds: nextAppointmentIds,
            bookedCount: nextCount,
            createdAt: now,
            date: appointment.appointmentDate,
            endTime: appointment.endTime,
            label: `${formatTime(appointment.startTime || "")} - ${formatTime(
              appointment.endTime || "",
            )}`,
            maxBookingsPerSlot: safeMax,
            slotMinutes: DEFAULT_SLOT_MINUTES,
            startTime: appointment.startTime,
            status: nextCount >= safeMax ? "full" : "available",
            updatedAt: now,
          }),
          name: firestoreDocumentName(slotPath),
        },
      },
    ];

    await commitFirestoreWrites(session.idToken, transaction, writes);
  } catch (error) {
    await rollbackFirestoreTransaction(session.idToken, transaction);
    throw error;
  }
}

function hasPatientAccountStaffAccess(user: Record<string, unknown> | null) {
  const staffRoles = new Set(["admin", "staff", "doctor", "nurse", "receptionist"]);
  return Boolean(user?.admin === true || user?.staff === true ||
    [user?.role, user?.accountRole, user?.userRole].some((role) =>
      staffRoles.has(String(role || "").trim().toLowerCase())));
}

async function finishPatientSignIn(session: Session): Promise<Session> {
  const user = await get<Record<string, unknown>>(`users/${session.uid}`, session.idToken).catch(
    () => null,
  );
  if (hasPatientAccountStaffAccess(user)) {
    throw Object.assign(new Error("This account has clinic staff access. Please use a patient account."), {
      status: 403, code: "SESSION_INACTIVE",
    });
  }
  const now = new Date().toISOString();

  // Trusted backend routes record successful authentication once. Do not
  // duplicate the event in Realtime Database and Firestore from the client.
  await Promise.allSettled([
    patch(`users/${session.uid}`, session.idToken, {
      lastActivityAt: now,
      lastLoginAt: now,
      normalizedEmail: normalizeEmail(session.email),
      // Roles belong to the backend. Logging in must never overwrite staff access.
      updatedAt: now,
    }),
  ]);

  return session;
}

export async function markPatientAppActivity(session: Session): Promise<string> {
  const lastActivityAt = new Date().toISOString();
  await patch(`users/${session.uid}`, session.idToken, { lastActivityAt }, 8_000);
  return lastActivityAt;
}

export async function recordPatientSignOut(session: Session): Promise<void> {
  await authenticatedApiRequest("/patient-auth/logout", session, {
    ...(session.authProviderId ? { authProviderId: session.authProviderId } : {}),
  });
}

export async function signIn(email: string, password: string): Promise<Session> {
  const result = await publicApiRequest<{
    email: string;
    mfaRequired?: boolean; challengeToken?: string;
    expiresIn?: string;
    idToken: string;
    localId: string;
    ok?: boolean;
    refreshToken: string;
  }>("/auth/login", {
    audience: "patient",
    email: normalizeEmail(email),
    password,
  });
  checkAuthenticatorChallenge(result, "password", normalizeEmail(email));
  if (!result.localId || !result.idToken || !result.refreshToken) throw new Error("Unable to finish signing in. Please try again.");
  return finishPatientSignIn({
    authProviderId: "password",
    email: normalizeEmail(result.email || email),
    idToken: result.idToken,
    refreshToken: result.refreshToken,
    uid: result.localId,
  });
}

export async function signInPatientWithGoogleCredential(
  googleIdToken: string,
): Promise<GooglePatientSignInResult> {
  const result = await publicApiRequest<{
    email: string;
    fullName?: string;
    mfaRequired?: boolean; challengeToken?: string; expiresIn?: number;
    idToken: string;
    localId: string;
    phone?: string;
    refreshToken: string;
    requiresProfile?: boolean;
  }>("/patient-auth/google/sign-in", { googleIdToken });
  checkAuthenticatorChallenge(result, "google.com");
  const session: Session = {
    authProviderId: "google.com",
    email: normalizeEmail(result.email),
    idToken: result.idToken,
    refreshToken: result.refreshToken,
    uid: result.localId,
  };

  if (!session.email || !session.idToken || !session.refreshToken || !session.uid) {
    throw new Error("Google could not finish signing in. Please try again.");
  }

  return {
    fullName: String(result.fullName || "").trim(),
    phone: String(result.phone || "").trim(),
    requiresProfile: Boolean(result.requiresProfile),
    session: result.requiresProfile ? session : await finishPatientSignIn(session),
  };
}

export async function completeGooglePatientProfile(
  session: Session,
  input: { fullName: string; phone: string },
): Promise<Session> {
  const phoneError = registrationPhoneError(input.phone);
  if (phoneError) throw new Error(phoneError);
  await authenticatedApiRequest<{ ok?: boolean }>("/patient-auth/google/complete", session, {
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
  });
  return finishPatientSignIn(session);
}

function assertStrongPassword(password: string) {
  const strong =
    password.length >= 8 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password);

  if (!strong) {
    throw new Error(
      "Use at least 8 characters with uppercase, lowercase, number, and special character.",
    );
  }
}

export type PatientPasswordChangeProof = { challengeToken: string; code: string };
export type PatientPasswordChangeChallenge = { challengeToken: string; expiresAt: string; expiresIn: number; serverNow: string; maskedEmail: string; resendAfterSeconds: number };

function validatePatientPasswordChange(session: Session, currentPassword: string, password: string, confirmPassword: string) {
  if (session.authProviderId === "google.com") throw new Error("Google manages this account's password. Use Google Account settings.");
  if (!currentPassword) throw new Error("Enter your current password.");
  if (currentPassword.length > 128 || password.length > 128) throw new Error("Passwords must be 128 characters or fewer.");
  assertStrongPassword(password);
  if (password !== confirmPassword) throw new Error("Your new passwords do not match.");
  if (password === currentPassword) throw new Error("Choose a different password from your current password.");
}

async function patientPasswordChangeRequest<T>(session: Session, action: "send" | "confirm", body: Record<string, unknown>): Promise<T> {
  const path = `/patient-auth/password-change/otp/${action}`;
  const input = { ...body, authProviderId: session.authProviderId || "password" };
  try { return await authenticatedApiRequest<T>(path, session, input); }
  catch (cause) {
    if ((cause as RequestError)?.status === 401) {
      const refreshed = await refreshFirebaseSession(session);
      if (refreshed.uid !== session.uid) throw new Error("Please sign in again with your original patient account.");
      return authenticatedApiRequest<T>(path, refreshed, input);
    }
    if ((cause as RequestError)?.status === 404) throw new Error("Password verification is temporarily unavailable. Please try again later or contact the clinic.");
    throw cause;
  }
}

export async function beginPatientPasswordChange(session: Session, currentPassword: string, password: string, confirmPassword: string): Promise<PatientPasswordChangeChallenge> {
  validatePatientPasswordChange(session, currentPassword, password, confirmPassword);
  const result = await patientPasswordChangeRequest<PatientPasswordChangeChallenge>(session, "send", { currentPassword, password, confirmPassword });
  if (!result?.challengeToken || !Number.isFinite(result.expiresIn) || result.expiresIn <= 0 || !result.maskedEmail) throw new Error("Unable to send your email verification code. Please try again.");
  return result;
}

export async function changePatientPassword(session: Session, currentPassword: string, password: string, confirmPassword: string, verification?: PatientPasswordChangeProof): Promise<Session> {
  validatePatientPasswordChange(session, currentPassword, password, confirmPassword);
  if (!verification?.challengeToken || !/^\d{6}$/.test(verification.code)) throw new Error("Verify the 6-digit code sent to your email before changing your password.");
  let result: { localId: string; idToken: string; refreshToken: string };
  try {
    result = await patientPasswordChangeRequest<typeof result>(session, "confirm", { currentPassword, password, confirmPassword, ...verification });
  } catch (cause) {
    if (!isNetworkRequestError(cause) && (cause as RequestError)?.code !== "PATIENT_PASSWORD_CHANGE_UNCONFIRMED") throw cause;
    // A timed-out response can follow a committed password change. Confirm the
    // new credential on the server; do not repeat a mutation with an old token.
    try {
      result = await publicApiRequest<typeof result>("/auth/login", {
        audience: "patient", email: normalizeEmail(session.email), password,
      });
    } catch {
      throw new Error("Unable to confirm the password change. Your password may have changed. Please sign in again using your new password, or use Forgot password.");
    }
  }
  if (result.localId !== session.uid || !result.idToken || !result.refreshToken) {
    throw new Error("Your password may have changed. Please sign in again using your new password.");
  }
  return { ...session, idToken: result.idToken, refreshToken: result.refreshToken };
}

export async function requestPatientSignupCode(input: {
  email: string;
  fullName: string;
  phone: string;
}): Promise<SignupCodeStartResult> {
  const phoneError = registrationPhoneError(input.phone);
  if (phoneError) throw new Error(phoneError);
  const result = await publicApiRequest<SignupCodeStartResult>("/patient-auth/signup-code/start", {
    email: input.email.trim().toLowerCase(),
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
  });

  if (!result?.challengeToken) {
    throw new Error("Unable to start OTP verification. Please try again.");
  }

  return result;
}

export async function verifyPatientSignupCode(input: {
  challengeToken: string;
  code: string;
  email: string;
}): Promise<SignupCodeVerifyResult> {
  const result = await publicApiRequest<SignupCodeVerifyResult>("/patient-auth/signup-code/verify", {
    challengeToken: input.challengeToken,
    code: input.code.trim(),
    email: input.email.trim().toLowerCase(),
  });

  if (!result?.registrationToken) {
    throw new Error("Unable to verify the OTP. Please request a new OTP.");
  }

  return result;
}

export async function requestPatientPasswordResetCode(email: string): Promise<PasswordResetCodeStartResult> {
  const result = await publicApiRequest<PasswordResetCodeStartResult>(
    "/patient-auth/password-reset/otp/send",
    { email: email.trim().toLowerCase() },
  );
  if (!result?.challengeToken) throw new Error("Unable to send the security code. Please try again.");
  return result;
}

export async function verifyPatientPasswordResetCode(input: {
  challengeToken: string;
  code: string;
  email: string;
}): Promise<PasswordResetCodeVerifyResult> {
  const result = await publicApiRequest<PasswordResetCodeVerifyResult>(
    "/patient-auth/password-reset/otp/verify",
    {
      challengeToken: input.challengeToken,
      code: input.code.trim(),
      email: input.email.trim().toLowerCase(),
    },
  );
  if (!result?.resetToken) throw new Error("Unable to verify the security code. Please try again.");
  return result;
}

export async function confirmPatientPasswordReset(input: {
  confirmPassword: string;
  email: string;
  password: string;
  resetToken: string;
}): Promise<void> {
  await publicApiRequest<{ ok: boolean }>("/patient-auth/password-reset/otp/confirm", {
    confirmPassword: input.confirmPassword,
    email: input.email.trim().toLowerCase(),
    password: input.password,
    resetToken: input.resetToken,
  });
}

async function patientPinRecoveryRequest<T>(path: string, body: Record<string, unknown>, session?: Session): Promise<T> {
  try {
    return session ? await authenticatedApiRequest<T>(path, session, body) : await publicApiRequest<T>(path, body);
  } catch (cause) {
    if ((cause as RequestError)?.status === 404 && cause instanceof Error && /^No Alphastar endpoint for POST /i.test(cause.message)) {
      const error = new Error("PIN recovery is temporarily unavailable. Please try again later or contact the clinic.") as RequestError;
      error.code = "PIN_RECOVERY_UNAVAILABLE";
      error.status = 503;
      throw error;
    }
    throw cause;
  }
}

export async function requestPatientPinRecoveryCode(email: string, authProviderId: Session["authProviderId"] = "password", patientUid?: string): Promise<PatientPinRecoveryCodeStartResult> {
  const result = await patientPinRecoveryRequest<PatientPinRecoveryCodeStartResult>(
    "/patient-auth/pin-reset/otp/send",
    { email: email.trim().toLowerCase(), authProviderId, ...(patientUid ? { patientUid } : {}) },
  );
  if (!result?.challengeToken) throw new Error("Unable to send the verification code. Please try again.");
  return result;
}

export async function verifyPatientPinRecoveryCode(input: {
  session?: Session;
  patientUid?: string;
  authProviderId?: Session["authProviderId"];
  challengeToken: string;
  code: string;
  email: string;
}): Promise<PatientPinRecoverySession> {
  let approvedSession = input.session;
  const request = (owner?: Session) => patientPinRecoveryRequest<{
    email: string;
    idToken: string;
    localId: string;
    refreshToken: string;
    pinResetToken?: string;
    reuseSession?: boolean;
  }>("/patient-auth/pin-reset/otp/verify", {
    ...(input.patientUid ? { patientUid: input.patientUid } : {}),
    authProviderId: input.authProviderId || "password",
    challengeToken: input.challengeToken,
    code: input.code.trim(),
    email: input.email.trim().toLowerCase(),
  }, owner);
  let result: Awaited<ReturnType<typeof request>>;
  try { result = await request(approvedSession); }
  catch (cause) {
    // An expired bearer token is rejected before the email OTP is consumed.
    // Do not retry incorrect email codes or an unsatisfied authenticator.
    if (!approvedSession || (cause as RequestError)?.status !== 401 || !(cause instanceof Error) || !/Your sign-in expired/i.test(cause.message)) throw cause;
    const refreshed = await refreshFirebaseSession(approvedSession);
    if (refreshed.uid !== approvedSession.uid) throw new Error("Sign in again with your original patient account.");
    approvedSession = refreshed; result = await request(approvedSession);
  }
  const session: Session = {
    authProviderId: input.authProviderId || "password",
    email: normalizeEmail(result.email || input.email),
    idToken: result.idToken,
    refreshToken: result.reuseSession === true && approvedSession?.uid === result.localId ? approvedSession.refreshToken : result.refreshToken,
    uid: result.localId,
  };
  if (!session.email || !session.idToken || !session.refreshToken || !session.uid) {
    throw new Error("Unable to verify the code. Please request a new code and try again.");
  }
  if (input.patientUid && session.uid !== input.patientUid) {
    throw new Error("This code belongs to a different patient account. Sign in with your original account and try again.");
  }
  return { ...session, ...(result.pinResetToken ? { pinResetToken: result.pinResetToken } : {}) };
}

export async function signUp(
  fullName: string,
  email: string,
  password: string,
  phone = "",
  registrationToken = "",
): Promise<Session> {
  assertStrongPassword(password);
  const phoneError = registrationPhoneError(phone);
  if (phoneError) throw new Error(phoneError);
  const contactNumber = phone.trim();
  const normalizedEmail = normalizeEmail(email);
  const result = await publicApiRequest<{
    email: string;
    emailVerified?: boolean;
    idToken: string;
    localId: string;
    ok?: boolean;
    refreshToken: string;
  }>("/patient-auth/signup", {
    email: normalizedEmail,
    fullName,
    password,
    phone: contactNumber,
    registrationToken,
  });
  const now = new Date().toISOString();
  const phoneDigits = contactNumber.replace(/\D/g, "");
  const session: Session = {
    authProviderId: "password",
    email: result.email,
    idToken: result.idToken,
    refreshToken: result.refreshToken,
    uid: result.localId,
  };
  // The backend already writes the user and patient profile. These client
  // mirrors are best-effort fallbacks; bound and parallelize them so a stalled
  // Realtime Database request cannot strand the patient on PIN confirmation.
  await Promise.allSettled([patch(`users/${session.uid}`, session.idToken, {
    accountStatus: "active",
    authProviderId: "password",
    email: session.email,
    emailVerified: Boolean(result.emailVerified),
    fullName,
    lastLoginAt: now,
    contactNumber,
    contactPhone: contactNumber,
    mobileNumber: contactNumber,
    normalizedEmail: normalizeEmail(session.email),
    phone: contactNumber,
    phoneDigits,
    role: "patient",
    updatedAt: now,
  }, SIGNUP_MIRROR_TIMEOUT_MS), patch(`patientProfiles/${session.uid}`, session.idToken, {
    contactNumber,
    contactPhone: contactNumber,
    email: session.email,
    fullName,
    mobileNumber: contactNumber,
    normalizedEmail: normalizeEmail(session.email),
    phone: contactNumber,
    phoneDigits,
    updatedAt: now,
    userId: session.uid,
  }, SIGNUP_MIRROR_TIMEOUT_MS)]);

  return session;
}

export async function get<T>(
  path: string,
  idToken: string,
  query?: Record<string, string | number | boolean>,
): Promise<T | null> {
  return jsonRequest<T | null>(databaseUrl(path, idToken, query), {}, PUBLIC_API_TIMEOUT_MS);
}

export async function queryByUserId<T extends { id: string }>(
  path: string,
  idToken: string,
  uid: string,
): Promise<T[]> {
  const result = await get<CollectionValue<T>>(path, idToken, {
    equalTo: uid,
    orderBy: "userId",
  });
  return rows<T>(result);
}

async function queryByPatientUserId<T extends { id: string }>(
  path: string,
  idToken: string,
  uid: string,
): Promise<T[]> {
  const result = await get<CollectionValue<T>>(path, idToken, {
    equalTo: uid,
    orderBy: "patientUserId",
  });
  return rows<T>(result);
}

async function queryPatientAppointments(session: Session): Promise<Appointment[]> {
  const appointments = await queryByUserId<Appointment>(
    "appointments",
    session.idToken,
    session.uid,
  );

  // Older RTDB records were saved with patientUserId only. Query it only when
  // necessary so current deployments continue using their existing userId index.
  if (appointments.length > 0) return appointments;

  try {
    return await queryByPatientUserId<Appointment>(
      "appointments",
      session.idToken,
      session.uid,
    );
  } catch {
    return appointments;
  }
}

export async function put<T>(path: string, idToken: string, value: T): Promise<T> {
  return jsonRequest<T>(databaseUrl(path, idToken), {
    body: JSON.stringify(value),
    method: "PUT",
  });
}

export async function patch<T>(
  path: string,
  idToken: string,
  value: Partial<T>,
  timeoutMs = 0,
): Promise<T> {
  return jsonRequest<T>(databaseUrl(path, idToken), {
    body: JSON.stringify(value),
    method: "PATCH",
  }, timeoutMs);
}

export async function removePath(path: string, idToken: string): Promise<null> {
  return jsonRequest<null>(databaseUrl(path, idToken), {
    method: "DELETE",
  });
}

export async function post<T>(
  path: string,
  idToken: string,
  value: Partial<T>,
  timeoutMs = 0,
): Promise<{ name: string }> {
  return jsonRequest<{ name: string }>(databaseUrl(path, idToken), {
    body: JSON.stringify(value),
    method: "POST",
  }, timeoutMs);
}

export async function loadCachedPatientData(session: Session): Promise<PatientData | null> {
  const cached = await readCache<PatientData>(patientDataCacheKey(session.uid));
  if (!cached || ![cached.appointments, cached.notifications, cached.payments,
    cached.queue, cached.records].every(Array.isArray)) return null;
  if (cached.profile?.userId && cached.profile.userId !== session.uid) return null;
  return { ...cached, isCached: true };
}

export async function loadPatientData(
  session: Session,
  isCurrent: () => boolean = () => true,
): Promise<PatientData> {
  const [
    user,
    databaseProfile,
    appointments,
    queue,
    records,
    notifications,
    payments,
  ] =
    await Promise.all([
      get<Record<string, unknown>>(`users/${session.uid}`, session.idToken),
      get<PatientProfile>(`patientProfiles/${session.uid}`, session.idToken),
      queryPatientAppointments(session),
      queryByUserId<QueueEntry>("queueEntries", session.idToken, session.uid),
      queryByUserId<MedicalRecord>("medicalRecords", session.idToken, session.uid),
      queryByUserId<NotificationItem>("notifications", session.idToken, session.uid),
      queryByUserId<Payment>("payments", session.idToken, session.uid),
    ]);
  if (!user || hasPatientAccountStaffAccess(user) || String(user.role || "").toLowerCase() !== "patient" || user.active === false || user.disabled || user.deletedAt || [user.status, user.accountStatus].some((status) => ["inactive", "disabled", "blocked", "suspended"].includes(String(status || "").toLowerCase()))) {
    throw Object.assign(new Error("This patient account is inactive or no longer registered."), { status: 403, code: "SESSION_INACTIVE" });
  }
  const savedProfile = mergePatientProfiles(session, databaseProfile);
  const accountFullName = String(user.fullName || "").trim();
  const accountEmail = String(user.email || session.email).trim();
  const accountContact = String(
    user.contactNumber || user.contactPhone || user.mobileNumber || user.phone || "",
  ).trim();
  const profile: PatientProfile = {
    ...(accountEmail ? { email: accountEmail } : {}),
    ...(accountFullName ? { fullName: accountFullName } : {}),
    ...(accountContact ? { contactNumber: accountContact } : {}),
    ...(savedProfile || {}),
    // Do not let an empty/incomplete profile mirror erase identity fields that
    // are already saved on the patient's canonical users/{uid} record.
    email: String(savedProfile?.email || accountEmail || session.email),
    fullName: String(savedProfile?.fullName || "").trim() || accountFullName,
    contactNumber: String(
      savedProfile?.contactNumber || savedProfile?.contactPhone || savedProfile?.mobileNumber ||
        savedProfile?.phone || accountContact,
    ).trim(),
    userId: session.uid,
  };

  const userEmail = normalizeEmail(session.email);
  const belongsToUser = <T extends {
    contactEmail?: string;
    email?: string;
    guestEmail?: string;
    patientEmail?: string;
    patientId?: string | null;
    patientUserId?: string;
    userId?: string;
  }>(item: T) => {
    const ids = [item.userId, item.patientUserId, item.patientId].filter(Boolean).map(String);
    const emails = [item.email, item.contactEmail, item.guestEmail, item.patientEmail].map(
      normalizeEmail,
    );
    return ids.includes(session.uid) || emails.includes(userEmail);
  };
  // Realtime Database is the sole canonical source for appointments. Legacy
  // Firestore documents can have a different document ID and caused mobile
  // cancel/reschedule actions to report a false "Appointment not found".
  const mergedAppointments = uniqueById(appointments)
    .filter(belongsToUser)
    .sort((a, b) =>
      String(b.createdAt || b.scheduledAt || "").localeCompare(
        String(a.createdAt || a.scheduledAt || ""),
      ),
    );
  const patientData: PatientData = {
    appointments: mergedAppointments,
    sharedAppointmentsStale: false,
    cachedAt: new Date().toISOString(),
    notifications: notifications.sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
    ),
    payments,
    profile,
    queue,
    records: records.sort((a, b) =>
      String(b.recordedAt || "").localeCompare(String(a.recordedAt || "")),
    ),
    user,
  };

  if (isCurrent()) await writeCache(patientDataCacheKey(session.uid), patientData);
  return patientData;
}

export async function markPatientNotificationsRead(
  session: Session,
  notifications: NotificationItem[],
) {
  const now = new Date().toISOString();
  const unreadNotifications = notifications.filter(
    (notification) =>
      notification.id &&
      notification.userId === session.uid &&
      !notification.isRead &&
      !notification.read,
  );

  return Promise.allSettled(
    unreadNotifications.map(async (notification) => {
      await patch<NotificationItem>(`notifications/${notification.id}`, session.idToken, {
        isRead: true,
        read: true,
        readAt: now,
        updatedAt: now,
      }, PUBLIC_API_TIMEOUT_MS);
      return { id: notification.id, readAt: now };
    }),
  );
}

export async function removePatientNotifications(
  session: Session,
  notifications: NotificationItem[],
) {
  const ownNotifications = notifications.filter(
    (notification) => notification.id && notification.userId === session.uid,
  );

  await Promise.all(
    ownNotifications.map((notification) =>
      removePath(`notifications/${notification.id}`, session.idToken),
    ),
  );
}

export async function createAppointment(
  session: Session,
  input: { contactNumber?: string; email?: string; notes: string; patientName?: string; scheduledAt: string; serviceName: string; serviceIds?: string[] },
) {
  const id = mobileAppointmentId(session.uid);
  await bookingRequest(session, "/booking/appointments", { ...input, id });
  return { name: id };
}

async function savePatientProfileFields(
  session: Session,
  profile: Partial<PatientProfile>,
) {
  const nextProfile = {
    ...profile,
    updatedAt: new Date().toISOString(),
    userId: session.uid,
  };
  const databaseProfile = await patch<PatientProfile>(`patientProfiles/${session.uid}`, session.idToken, nextProfile, PUBLIC_API_TIMEOUT_MS);
  // RTDB is the committed shared profile. Keep the legacy mirror best effort.
  await patchFirestoreDocument<PatientProfile & { id: string }>(
      `patientProfiles/${session.uid}`,
      session.idToken,
      nextProfile,
    ).catch(() => undefined);

  return {
    ...databaseProfile,
    userId: session.uid,
  };
}

async function uploadStorageObject(
  session: Session,
  objectPath: string,
  mimeType: string,
  uri: string,
  downloadToken: string,
) {
  const localResponse = await fetch(uri);
  if (!localResponse.ok) {
    throw new Error("Unable to read the selected profile picture. Please choose another image.");
  }

  const blob = await localResponse.blob();
  if (blob.size > PROFILE_PICTURE_MAX_BYTES) {
    throw new Error(`Please choose an image smaller than ${PROFILE_PICTURE_MAX_MB} MB.`);
  }

  return jsonRequest<FirebaseStorageObject>(
    `${storageObjectUrl()}?uploadType=media&name=${encodeURIComponent(objectPath)}`,
    {
      body: blob as unknown as BodyInit,
      headers: {
        Authorization: `Bearer ${session.idToken}`,
        "Content-Type": mimeType,
        "x-goog-meta-firebaseStorageDownloadTokens": downloadToken,
      },
      method: "POST",
    },
    PUBLIC_API_TIMEOUT_MS,
  );
}

async function deleteStorageObject(session: Session, objectPath?: string) {
  const cleanPath = String(objectPath || "").trim();
  if (!cleanPath) return;

  await jsonRequest<Record<string, unknown>>(
    storageObjectUrl(cleanPath),
    {
      headers: {
        Authorization: `Bearer ${session.idToken}`,
      },
      method: "DELETE",
    },
    PUBLIC_API_TIMEOUT_MS,
  ).catch((error) => {
    if ((error as RequestError).status === 404) return;
    throw error;
  });
}

export async function updateProfile(
  session: Session,
  profile: Partial<PatientProfile>,
) {
  return savePatientProfileFields(session, profile);
}

export async function uploadPatientProfilePicture(
  session: Session,
  input: PatientProfilePictureInput,
): Promise<PatientProfilePictureResult> {
  const mimeType = assertProfilePictureInput(input);
  const previousProfile = await loadOwnPatientProfile(session);
  const objectPath = profilePhotoObjectPath(session.uid, mimeType);
  const downloadToken = storageDownloadToken();
  const storageObject = await uploadStorageObject(
    session,
    objectPath,
    mimeType,
    input.uri,
    downloadToken,
  );
  const savedObjectPath = storageObject.name || objectPath;
  const profilePhotoUrl = downloadUrlForStorageObject(storageObject, objectPath, downloadToken);
  const previousPath =
    previousProfile?.profilePhotoPath || previousProfile?.profilePicturePath || "";

  try {
    await savePatientProfileFields(session, {
      avatarUrl: profilePhotoUrl,
      email: session.email,
      photoURL: profilePhotoUrl,
      profilePhotoPath: savedObjectPath,
      profilePhotoUrl,
      profilePicturePath: savedObjectPath,
      profilePictureUrl: profilePhotoUrl,
    });
  } catch (error) {
    await deleteStorageObject(session, savedObjectPath).catch(() => undefined);
    throw error;
  }

  if (previousPath && previousPath !== savedObjectPath) {
    await deleteStorageObject(session, previousPath).catch((error) => {
      console.warn("Unable to remove previous profile picture.", error);
    });
  }

  return { profilePhotoPath: savedObjectPath, profilePhotoUrl };
}

export async function deletePatientProfilePicture(session: Session) {
  const previousProfile = await loadOwnPatientProfile(session);
  const previousPath =
    previousProfile?.profilePhotoPath || previousProfile?.profilePicturePath || "";

  if (previousPath) {
    await deleteStorageObject(session, previousPath);
  }

  await savePatientProfileFields(session, {
    avatarUrl: "",
    photoURL: "",
    profilePhotoPath: "",
    profilePhotoUrl: "",
    profilePicturePath: "",
    profilePictureUrl: "",
  });
}

export async function requestReschedule(
  session: Session,
  appointmentId: string,
  requestedScheduledAt: string,
) {
  const recordKey = await resolveLiveAppointmentRecordKey(session, appointmentId);
  try {
    await bookingRequest<{ appointment: Appointment }>(
      session,
      `/booking/appointments/${encodeURIComponent(recordKey)}/reschedule`,
      { requestedScheduledAt },
    );
  } catch (error) {
    throw staleAppointmentErrorIfMissing(error);
  }
}

export async function cancelAppointment(session: Session, appointmentId: string, reason: string) {
  const recordKey = await resolveLiveAppointmentRecordKey(session, appointmentId);
  try {
    await bookingRequest(
      session,
      "/booking/appointments/" + encodeURIComponent(recordKey) + "/cancel",
      { reason },
    );
  } catch (error) {
    throw staleAppointmentErrorIfMissing(error);
  }
}

type AppointmentActionError = Error & { code?: string; status?: number };

function appointmentReferences(appointment: Appointment) {
  return [
    appointment.recordKey,
    appointment.id,
    appointment.sourceId,
    appointment.appointmentId,
    appointment.appointmentNumber,
    appointment.ref,
    appointment.referenceId,
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
}

function staleAppointmentError(): AppointmentActionError {
  return Object.assign(
    new Error(
      "This appointment is no longer in your live schedule. Your schedule has been refreshed.",
    ),
    { code: "APPOINTMENT_STALE", status: 404 },
  );
}

function staleAppointmentErrorIfMissing(error: unknown): unknown {
  const requestError = error as AppointmentActionError | null;
  if (
    requestError?.code === "APPOINTMENT_NOT_FOUND" ||
    (requestError?.status === 404 && /appointment not found/i.test(requestError.message || ""))
  ) {
    return staleAppointmentError();
  }
  return error;
}

export function isStaleAppointmentError(error: unknown) {
  return (error as AppointmentActionError | null)?.code === "APPOINTMENT_STALE";
}

async function resolveLiveAppointmentRecordKey(session: Session, appointmentReference: string) {
  const reference = String(appointmentReference || "").trim();
  if (!reference) throw staleAppointmentError();

  const liveAppointments = await queryPatientAppointments(session);
  const appointment = liveAppointments.find((candidate) =>
    appointmentReferences(candidate).includes(reference),
  );
  const recordKey = String(appointment?.recordKey || appointment?.id || "").trim();
  if (!recordKey) throw staleAppointmentError();
  return recordKey;
}
