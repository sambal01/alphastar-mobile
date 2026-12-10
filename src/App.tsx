import { bookingRequest } from "./lib/booking";
import { examinationType, examinationForms, examinationPersonalFields, examinationContactFields, examinationDraftName, examinationReference, examinationApplicationStatus, schoolIdImage, type ExaminationType } from "./lib/examinations";
import { examinationPrintData, type ExaminationPrintData } from "./lib/examinationPrint";
import { downloadMedicalPdf } from "./lib/medicalPdfDownload";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import ExaminationKindSelector from "./components/ExaminationKindSelector";
import ConnectedSelect from "./components/ConnectedSelect";
import LoadingLine from "./components/LoadingLine";
import ExaminationFormPreview from "./components/ExaminationFormPreview";
import SchoolIdPreview from "./components/SchoolIdPreview";
import ServiceTimeSlots from "./components/ServiceTimeSlots";
import BookingDatePicker from "./components/BookingDatePicker";
import PatientBirthDateCalendar from "./components/PatientBirthDateCalendar";
import { isBookingDate } from "./lib/bookingDate";
import LiveQueue from "./components/LiveQueue";
import ScheduleHistory from "./components/ScheduleHistory";
import RescheduleAppointment from "./components/RescheduleAppointment";
import CancelAppointmentDialog from "./components/CancelAppointmentDialog";
import PatientAlertHost from "./components/PatientAlertHost";
import { Alert } from "./lib/patientAlerts";
import { popup } from "./theme/popup";
import { typography } from "./theme/typography";
import { cardSurface, colors, headerDividerShadow, layout } from "./theme/layout";
import AppIcon, { type AppIconName } from "./components/AppIcon";
import { passwordChecks, passwordRules } from "./lib/passwordRules";
import WorkspaceIcon from "./components/WorkspaceIcon";
import ChatLauncherIcon from "./components/ChatLauncherIcon";
import ChatTranslationIcon from "./components/ChatTranslationIcon";
import ChatTypingIndicator from "./components/ChatTypingIndicator";
import SupportMessageForm from "./components/SupportMessageForm";
import { blankSupportMessage, type SupportMessageDraft } from "./lib/supportMessage";
import { usePatientChatHistory } from "./lib/usePatientChatHistory";
import * as Clipboard from "expo-clipboard";
import { assistantFeedbackTopic, assistantRecoveryActions, assistantSimplerExplanation } from "./lib/chatFeedback";
import { privacyPolicyNotice, termsAndConditionsNotice, type PatientLegalNotice } from "./lib/legalNotices";
import { createHelpPromptCycle } from "./lib/helpPromptCycle";
import {
  assistantActionLabel, assistantActiveMessageId, assistantCopyText, assistantFeedbackCopy, assistantMessageText,
  assistantNavigates, assistantRelativeTime, assistantRequestedLanguage, assistantSentTime,
  assistantWelcomeCopy, CHAT_INTRO_DELAY_MS, CHAT_TIMESTAMP_INTERVAL_MS, CHAT_TOPIC_DELAY_MS,
  type AssistantLocalizedCopy, type ChatFeedback,
} from "./lib/chatPresentation";
import { useKeyboardFormScroll } from "./lib/useKeyboardFormScroll";
import { supportChatLayout } from "./lib/supportChatLayout";
import { usePatientDraft } from "./lib/usePatientDraft";
import { useAppointmentPush } from "./lib/useAppointmentPush";
import { useAuthenticatorNotice } from "./lib/useAuthenticatorNotice";
import { patientDrafts } from "./lib/patientDrafts";
import { patientNavigation, type PatientNavigation, type PatientScreen } from "./lib/patientNavigation";
import PatientPrivacyBoundary, { PatientModal as Modal } from "./components/PatientPrivacyBoundary";
import StaffChat from "./components/StaffChat";
import ClinicalHistory from "./components/ClinicalHistory";
import { clinicDate } from "./lib/booking";
import { StatusBar } from "expo-status-bar";
import { Asset } from "expo-asset";
import * as FileSystem from "expo-file-system/legacy";
import { Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold } from "@expo-google-fonts/poppins";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  BackHandler,
  Dimensions,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  LogBox,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import type { AppStateStatus, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, TextInputProps, ViewStyle } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import {
  Appointment,
  MedicalRecord,
  PatientMedicalRecordInput,
  NotificationItem,
  PROFILE_PICTURE_MAX_BYTES,
  PROFILE_PICTURE_MAX_MB,
  PatientProfile,
  Payment,
  QueueEntry,
  Session,
  type PatientPinRecoverySession,
  type PatientPasswordChangeProof,
  PatientAuthenticatorRequired,
  type AuthenticatorChallenge,
  type AuthenticatorChange,
  type TawkPatientIdentity,
  cancelAppointment,
  completeGooglePatientProfile,
  confirmPatientPasswordReset,
  changePatientPassword,
  createAppointment,
  createPatientAccountPin,
  loadPatientAccountPinStatus,
  verifyPatientAccountPin,
  resetPatientAccountPin,
  deletePatientProfilePicture,
  isAuthSessionError,
  isStaleAppointmentError,
  loadCachedPatientData,
  loadTawkPatientIdentity,
  loadPatientData,
  markPatientNotificationsRead,
  markPatientAppActivity,
  recordPatientSignOut,
  refreshFirebaseSession,
  removePatientNotifications,
  requestPatientPasswordResetCode,
  requestPatientSignupCode,
  requestReschedule,
  resolveProfilePictureMimeType,
  signIn,
  signInPatientWithGoogleCredential,
  signUp,
  submitPatientMedicalRecord,
  subscribeToPatientDataChanges,
  updateProfile,
  uploadPatientProfilePicture,
  verifyPatientPasswordResetCode,
  verifyPatientSignupCode,
} from "./lib/api";
import { patientDataCacheKey, readCache, removeCache, writeCache } from "./lib/cache";
import { googleSignInConfig } from "./lib/firebase";
import { getNativeGoogleSignIn, googleSignInBuildRequiredMessage } from "./lib/nativeGoogleSignIn";
import { registrationPhoneError } from "./lib/registrationPhone";
import * as SecureStore from "expo-secure-store";
import { patientPin, privateStoreOptions } from "./lib/patientPin";
import { createAccountPinAccess } from "./lib/accountPinAccess";
import { pinNeedsLock, shouldRequirePinOnResume } from "./lib/pinVault";

const accountPinAccess = createAccountPinAccess({
  status: loadPatientAccountPinStatus,
  create: createPatientAccountPin,
  verify: verifyPatientAccountPin,
  reset: resetPatientAccountPin,
  local: patientPin,
});
import PatientPinScreen from "./components/PatientPinScreen";
import PatientPinRecoveryScreen from "./components/PatientPinRecoveryScreen";
import SecuritySettings from "./components/SecuritySettings";
import AuthenticatorLoginScreen from "./components/AuthenticatorLoginScreen";
import { createRefreshCoordinator } from "./lib/patientSync";
import { assistantAppointmentReply, assistantSecurityGuides, clinicWebsiteUrl, containsAssistantSecret, publishedClinicServices, resolveClinicAssistantTopic, type ClinicAssistantTopic } from "./lib/clinicAssistant";
import {
  getBarangays,
  getCitiesAndMunicipalities,
  getPhilippineProvinces,
  normalizeLocationName,
  resolvePhilippinePostalCode,
  type PhilippineLocation,
} from "./lib/philippineAddress";

const REFERENCE_WIDTH = 908;
const REFERENCE_HEIGHT = 2048;
const SCREEN = Dimensions.get("window");
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
const scaleX = SCREEN.width / REFERENCE_WIDTH;
const scaleY = SCREEN.height / REFERENCE_HEIGHT;
const scale = Math.min(scaleX, scaleY);
const sx = (value: number) => Math.round(value * scaleX);
const sy = (value: number) => Math.round(value * scaleY);
const sf = (value: number) => Math.round(value * scale);
const HOME_REFERENCE_WIDTH = 1080;
const HOME_REFERENCE_HEIGHT = 2436;
const homeScaleX = SCREEN.width / HOME_REFERENCE_WIDTH;
const homeScaleY = SCREEN.height / HOME_REFERENCE_HEIGHT;
const homeScale = Math.min(homeScaleX, homeScaleY);
const hsx = (value: number) => Math.round(value * homeScaleX);
const hsy = (value: number) => Math.round(value * homeScaleY);
const hsf = (value: number) => Math.round(value * homeScale);
const homeSideMargin = Math.round(clamp(SCREEN.width * 0.04, 14, 24));
const homeCardWidth = Math.round(Math.min(560, SCREEN.width - homeSideMargin * 2));
const homeGreetingArtworkSize = Math.round(clamp(homeCardWidth * 0.44, 128, 170));
const homeTopPadding = 12;
const homeBottomPadding = 8;
const offerAspectRatio = 1122 / 1402;
const offerCardGap = Math.round(clamp(homeCardWidth * 0.035, 12, 22));
const offerCardWidth = Math.round(homeCardWidth * 0.98);
const offerCardHeight = Math.round(offerCardWidth / offerAspectRatio);
const helpCardGap = Math.round(clamp(homeCardWidth * 0.045, 14, 24));
const helpCardWidth = Math.round(clamp(homeCardWidth * 0.58, 180, 270));
const tawkNavSize = 54;
const tawkNavSideInset = 16;
const tawkHeaderHeight = 44;
const tawkBubbleSideInset = 12;
const tawkBubbleMaxWidth = 380;
const tawkBubbleMaxHeight = 520;
const tawkBubbleWidth = Math.round(Math.max(0, Math.min(tawkBubbleMaxWidth, SCREEN.width - tawkBubbleSideInset * 2)));
const homeHeaderLogoWidth = Math.round(clamp(homeCardWidth * 0.56, 162, 240));
const homeHeaderLogoHeight = Math.round(homeHeaderLogoWidth / 4.25);
const homeHeaderButtonSize = Math.round(clamp(SCREEN.width * 0.13, 44, 54));
const homeHeaderHelpWidth = Math.round(clamp(SCREEN.width * 0.27, 92, 116));
const homeHeaderBellIconSize = Math.round(clamp(SCREEN.width * 0.064, 22, 26));
const homeHeaderHelpIconSize = Math.round(clamp(SCREEN.width * 0.052, 18, 22));
const homeCareIconSize = Math.round(clamp(homeCardWidth * 0.17, 56, 72));
const homeAvatarSize = 64;
const homeHelpGhostIconSize = Math.round(clamp(homeCardWidth * 0.25, 82, 130));
const homeCareFeatherSize = Math.round(clamp(homeCareIconSize * 0.46, 25, 32));
const homeHelpCardHeight = Math.round(clamp(SCREEN.height * 0.18, 145, 190));
const homeHelpCardIconSize = Math.round(clamp(homeCardWidth * 0.13, 46, 62));
const tawkPromptFirstDelayMs = 10_000;
const tawkPromptRepeatMs = 60_000;
const tawkPromptVisibleMs = 5_000;
const tawkPromptWidth = Math.max(140, Math.min(174, SCREEN.width - tawkNavSize - tawkNavSideInset - 56));
const profileAvatarSize = Math.round(clamp(SCREEN.width * 0.29, 108, 136));
const profileCameraSize = Math.round(clamp(profileAvatarSize * 0.32, 34, 42));
const bottomNavBaseHeight = Math.round(Math.min(66, Math.max(60, hsy(124) - 16)));
const bottomNavSafePadding = Math.max(6, hsy(12));
const bottomNavIconSize = Math.round(Math.min(28, Math.max(23, hsf(40))));
const bottomNavPrimaryIconSize = Math.round(Math.min(31, bottomNavIconSize + 3));

const bottomNavLabelSize = Math.round(Math.min(14, Math.max(12, hsf(20))));
const OFFER_SLIDE_INTERVAL_MS = 5000;
const SAVED_SESSION_KEY = "alphastar-mobile:v1:auth-session";
const REMEMBERED_LOGIN_KEY = "alphastar-mobile:v1:remembered-login";
const MIN_OTP_RESEND_SECONDS = 60;
const SMART_SYNC_POLL_MS = 45000;
const REALTIME_REFRESH_DEBOUNCE_MS = 650;

LogBox.ignoreLogs(["Cannot connect to Expo CLI"]);

const emptyLoginForm = () => ({
  email: "",
  password: "",
});

const emptySignupForm = () => ({
  confirmPassword: "",
  email: "",
  fullName: "",
  password: "",
  phone: "",
});

function signupFullNameError(value: string) {
  return value.trim() ? "" : "This field is required.";
}

function signupEmailError(value: string) {
  const email = value.trim();
  if (!email) return "This field is required.";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "" : "Enter a valid email address.";
}

const emptyResetForm = () => ({
  code: "",
  confirmPassword: "",
  email: "",
  password: "",
});

const emptyOtpForm = () => ({
  otp: "",
});

type Screen = PatientScreen;

type FeatherIconName = AppIconName;

type PatientData = Awaited<ReturnType<typeof loadPatientData>>;

type RememberedLogin = {
  email: string;
  enabled: boolean;
};


type SignupOtpSession = {
  challengeToken: string;
  email: string;
  expiresAt?: string;
  message?: string;
  purpose: "signup";
};

type PasswordResetStep = "email" | "code" | "password";

type SyncStatus = "idle" | "syncing" | "live" | "cached" | "offline";

type TawkChatConfig = {
  directUrl: string;
  embedUrl: string;
  propertyId: string;
  widgetId: string;
};

type AssistantLanguage = "english" | "tagalog" | "taglish";

type AssistantRole = "assistant" | "patient" | "system";

type AssistantAction =
  | {
      id: string;
      kind: "quick";
      label: string;
    }
  | {
      id: string;
      kind: "service" | "copy";
      label: string;
      value: string;
    }
  | {
      date?: string;
      id: string;
      kind: "time";
      label: string;
      value: string;
    }
  | {
      id: string;
      kind: "confirm" | "edit" | "staff" | "status";
      label: string;
    };

type AssistantMessage = {
  greetingName?: string;
  actions?: AssistantAction[];
  createdAt: number;
  id: string;
  role: AssistantRole;
  text: string;
  localizedCopy?: AssistantLocalizedCopy;
  feedbackEligible?: boolean;
  feedbackTopic?: ClinicAssistantTopic;
};

type AssistantBookingStep =
  | "idle"
  | "fullName"
  | "contactNumber"
  | "email"
  | "serviceName"
  | "preferredDate"
  | "timeSlot"
  | "summary";

type AssistantBookingDraft = {
  contactNumber: string;
  email: string;
  fullName: string;
  preferredDate: string;
  serviceName: string;
  timeSlot: string;
};

export type AssistantConversationState = {
  assistantLanguage: AssistantLanguage;
  languagePinned?: boolean;
  feedback?: Record<string, ChatFeedback>;
  bookingDraft: AssistantBookingDraft;
  bookingStep: AssistantBookingStep;
  composerText: string;
  latestAppointment: string;
  lastClinicTopic?: ClinicAssistantTopic;
  messages: AssistantMessage[];
  pendingHandoffSummary: string;
  welcomeTopicsReady: boolean;
  supportDraft?: SupportMessageDraft;
  supportFormOpen?: boolean;
};

type AssistantAppointmentRequest = {
  contactNumber: string;
  email: string;
  fullName: string;
  preferredDate: string;
  scheduledAt: string;
  serviceName: string;
  timeSlot: string;
};

const DEFAULT_TAWK_PROPERTY_ID = "69c333b43508461c3360e229";
const DEFAULT_TAWK_WIDGET_ID = "1jkh83uep";

function isSavedSession(value: Session | null): value is Session {
  return Boolean(
    value &&
      typeof value.email === "string" &&
      typeof value.idToken === "string" &&
      typeof value.refreshToken === "string" &&
      typeof value.uid === "string" &&
      value.email &&
      value.idToken &&
      value.refreshToken &&
      value.uid,
  );
}

function stringField(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function profilePhotoUrlFrom(profile?: Partial<PatientProfile> | null, user?: Record<string, unknown> | null) {
  return (
    stringField(profile?.profilePhotoUrl) ||
    stringField(profile?.profilePictureUrl) ||
    stringField(profile?.photoURL) ||
    stringField(profile?.avatarUrl) ||
    stringField(user?.profilePhotoUrl) ||
    stringField(user?.profilePictureUrl) ||
    stringField(user?.photoURL) ||
    stringField(user?.avatarUrl)
  );
}

function profilePhotoPathFrom(profile?: Partial<PatientProfile> | null, user?: Record<string, unknown> | null) {
  return (
    stringField(profile?.profilePhotoPath) ||
    stringField(profile?.profilePicturePath) ||
    stringField(user?.profilePhotoPath) ||
    stringField(user?.profilePicturePath)
  );
}

function cleanTawkDirectChatLink(value?: string) {
  const link = String(value || "").trim();
  if (!link) return "";
  return /^https?:\/\//i.test(link) ? link : `https://${link}`;
}

function getTawkIdsFromDirectChatLink(value?: string) {
  const link = cleanTawkDirectChatLink(value);
  const match = link.match(/\/chat\/([^/?#]+)\/([^/?#]+)/i);

  if (!match) return null;

  return {
    propertyId: decodeURIComponent(match[1]),
    widgetId: decodeURIComponent(match[2]),
  };
}

function getTawkChatConfig(): TawkChatConfig {
  const directLink = cleanTawkDirectChatLink(process.env.EXPO_PUBLIC_TAWK_DIRECT_CHAT_LINK);
  const parsedDirectLink = getTawkIdsFromDirectChatLink(directLink);

  const propertyId =
    String(process.env.EXPO_PUBLIC_TAWK_PROPERTY_ID || "").trim() ||
    parsedDirectLink?.propertyId ||
    DEFAULT_TAWK_PROPERTY_ID;
  const widgetId =
    String(process.env.EXPO_PUBLIC_TAWK_WIDGET_ID || "").trim() ||
    parsedDirectLink?.widgetId ||
    DEFAULT_TAWK_WIDGET_ID;

  return {
    directUrl:
      directLink ||
      `https://tawk.to/chat/${encodeURIComponent(propertyId)}/${encodeURIComponent(widgetId)}`,
    embedUrl: `https://embed.tawk.to/${encodeURIComponent(propertyId)}/${encodeURIComponent(widgetId)}`,
    propertyId,
    widgetId,
  };
}

function getDashboardGreeting(now: Date) {
  const hour = now.getHours();

  if (hour < 12) return "Magandang umaga,";
  if (hour < 18) return "Magandang hapon,";
  return "Magandang gabi,";
}

function getDashboardFirstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0] || "Patient";
}

function getClinicOpenStatus(now: Date) {
  // Philippine time is UTC+8, independent of the phone's time zone.
  const clinicNow = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const currentMinutes = clinicNow.getUTCHours() * 60 + clinicNow.getUTCMinutes();
  const openMinutes = 7 * 60;
  const closeMinutes = 17 * 60;
  const isOpen = currentMinutes >= openMinutes && currentMinutes < closeMinutes;

  return {
    isOpen,
    label: isOpen
      ? "Open now · 7:00 AM–5:00 PM"
      : currentMinutes < openMinutes
        ? "Closed now · Opens today at 7:00 AM"
        : "Closed now · Opens tomorrow at 7:00 AM",
  };
}

function safeJsonForHtml(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function buildTawkChatHtml(
  config: TawkChatConfig,
  patientId: string,
  patientIdentity: TawkPatientIdentity,
) {
  const supportPatientId = patientId.trim().slice(0, 255) || patientIdentity.userId;
  const tawkIdentity = {
    hash: patientIdentity.hash,
    name: patientIdentity.name?.trim().slice(0, 255) || supportPatientId,
    ...(patientIdentity.email ? { email: patientIdentity.email.trim().slice(0, 255) } : {}),
    userId: patientIdentity.userId,
  };
  const handoffAttributes = {
    "patient-id": supportPatientId,
  };

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
    />
    <style>
      html,
      body {
        background: transparent;
        height: 100%;
        margin: 0;
        overflow: hidden;
        padding: 0;
        width: 100%;
      }

      body {
        color: #0f302c;
        font-family: Arial, Helvetica, sans-serif;
      }
    </style>
  </head>
  <body>
    <script>
      window.Tawk_API = window.Tawk_API || {};
      // Hold off on Tawk's anonymous browser session until the signed-in
      // patient's secure identity has been accepted. This prevents a prior
      // account's guest conversation from briefly appearing on this device.
      window.Tawk_API.autoStart = false;
      window.Tawk_LoadStart = new Date();
      var patientLoginAttempted = false;
      var patientLoginReady = false;
      var connectionStarted = false;
      var widgetLoaded = false;
      var chatWasOpened = false;
      var chatReadyNotified = false;
      var startupFailed = false;
      var handoffAttempted = false;

      function notifyApp(message) {
        try {
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(message);
          }
        } catch (error) {}
      }

      function failStartup(message) {
        if (startupFailed) return;
        startupFailed = true;
        notifyApp(message);
      }

      function notifyPatientEvent(message) {
        // Never forward message contents, names, credentials, or raw errors.
        if (patientLoginReady && !startupFailed) notifyApp(message);
      }

      function reportStatus(status) {
        if (status === "online" || status === "away" || status === "offline") {
          notifyPatientEvent("tawk-status-" + status);
        }
      }

      function shareHandoffContext() {
        if (handoffAttempted || !patientLoginReady || !widgetLoaded || startupFailed) return;
        handoffAttempted = true;

        function handoffResult(error) {
          if (error) notifyPatientEvent("tawk-handoff-error");
        }

        try {
          if (typeof window.Tawk_API.setAttributes === "function") {
            window.Tawk_API.setAttributes(${safeJsonForHtml(handoffAttributes)}, handoffResult);
          } else handoffResult(true);
        } catch (error) { handoffResult(true); }

        try {
          if (typeof window.Tawk_API.addEvent === "function") {
            window.Tawk_API.addEvent("alpha-star-mobile-support-opened", ${safeJsonForHtml(handoffAttributes)}, handoffResult);
          } else handoffResult(true);
        } catch (error) { handoffResult(true); }
      }

      function confirmConversationVisible() {
        if (!patientLoginReady || !widgetLoaded || startupFailed) return false;
        try {
          if (typeof window.Tawk_API.isChatMaximized === "function" && window.Tawk_API.isChatMaximized()) {
            chatWasOpened = true;
          }
        } catch (error) {}
        if (!chatWasOpened) return false;

        if (!chatReadyNotified) {
          chatReadyNotified = true;
          notifyApp("tawk-ready");
          shareHandoffContext();
          try {
            if (typeof window.Tawk_API.getStatus === "function") reportStatus(window.Tawk_API.getStatus());
          } catch (error) {}
        }
        return true;
      }

      function showConversation() {
        if (!patientLoginReady || !connectionStarted || !widgetLoaded || startupFailed) return false;

        try {
          if (typeof window.Tawk_API.showWidget === "function") {
            window.Tawk_API.showWidget();
          }
          if (typeof window.Tawk_API.maximize === "function") {
            window.Tawk_API.maximize();
          }
        } catch (error) { failStartup("tawk-error"); }
        // Calling maximize is not proof that the widget rendered successfully.
        return confirmConversationVisible();
      }

      function loginPatient() {
        if (patientLoginAttempted || startupFailed) return;
        // If login is not exposed yet, allow another attempt from onLoad.
        if (!window.Tawk_API || typeof window.Tawk_API.login !== "function") return;

        try {
          patientLoginAttempted = true;
          window.Tawk_API.login(${safeJsonForHtml(tawkIdentity)}, function (error) {
            if (startupFailed) return;
            if (error) {
              failStartup("tawk-auth-error");
              return;
            }
            patientLoginReady = true;
            // autoStart is disabled so an unsigned browser session cannot open.
            // Begin the socket connection only after the signed login succeeds.
            try {
              if (typeof window.Tawk_API.start !== "function") {
                failStartup("tawk-error");
                return;
              }
              connectionStarted = true;
              window.Tawk_API.start({ showWidget: true });
            } catch (error) {
              failStartup("tawk-error");
              return;
            }
            showConversation();
          });
        } catch (error) {
          failStartup("tawk-auth-error");
        }
      }

      window.Tawk_API.onBeforeLoad = loginPatient;

      window.Tawk_API.onLoad = function () {
        widgetLoaded = true;
        loginPatient();
        showConversation();
      };

      window.Tawk_API.onChatMaximized = function () {
        if (!patientLoginReady || startupFailed) return;
        chatWasOpened = true;
        confirmConversationVisible();
      };
      function closeSupportWindow() {
        if (chatReadyNotified) notifyPatientEvent("tawk-close");
      }
      window.Tawk_API.onChatMinimized = closeSupportWindow;
      window.Tawk_API.onChatHidden = closeSupportWindow;
      window.Tawk_API.onStatusChange = reportStatus;
      window.Tawk_API.onChatMessageVisitor = function () { notifyPatientEvent("tawk-message-sent"); };
      window.Tawk_API.onChatMessageAgent = function () { notifyPatientEvent("tawk-agent-replied"); };
      window.Tawk_API.onAgentJoinChat = function () { notifyPatientEvent("tawk-agent-joined"); };
      window.Tawk_API.onOfflineSubmit = function () { notifyPatientEvent("tawk-offline-submitted"); };

      var script = document.createElement("script");
      script.async = true;
      script.charset = "UTF-8";
      script.crossOrigin = "*";
      script.src = ${safeJsonForHtml(config.embedUrl)};
      script.onerror = function () {
        failStartup("tawk-error");
      };
      document.head.appendChild(script);

      function waitForConversation() {
        if (chatReadyNotified || startupFailed) return;
        showConversation();
        window.setTimeout(waitForConversation, 1000);
      }
      window.setTimeout(waitForConversation, 1000);
      window.setTimeout(function () {
        if (!chatReadyNotified && !startupFailed) failStartup("tawk-timeout");
      }, 30000);
    </script>
  </body>
</html>`;
}

const patientBookingServices = [
  { id: "vaccination_services", name: "Vaccination Services" },
  { id: "check_up_bata_matanda", name: "Check-Up Bata-Matanda" },
  { id: "anti_rabies_vaccine", name: "Anti-Rabies Vaccine" },
  { id: "anti_tetanus_toxoid", name: "Anti-Tetanus Toxoid" },
] as const;
const services = patientBookingServices.map(({ name }) => name);

const offer1Image = require("../assets/offers/offer1.jpg");
const offer2Image = require("../assets/offers/offer2.jpg");
const offer3Image = require("../assets/offers/offer3.jpg");
const logoImage = require("../assets/Logo.png");
const profileLogoImage = require("../assets/alphastarlogo.png");
const homeGreetingImage = require("../assets/homeicon.png");
const recordSafetyImage = require("../assets/safeicon.jpg");
const medicalHistoryImage = require("../assets/medical history.png");
const approvedFormImage = require("../assets/Approved.png");
const googleIconImage = require("../assets/google-g.png");

const clinicOffers = [
  { id: "offer1", image: offer1Image, title: "Laboratory Promo Package" },
  { id: "offer2", image: offer2Image, title: "Painless Tuli" },
  { id: "offer3", image: offer3Image, title: "Student Packages" },
] as const;

const timeSlots = [
  ["07:00", "7:00 AM"],
  ["09:00", "9:00 AM"],
  ["13:00", "1:00 PM"],
] as const;

const assistantWelcomeMessage =
  "Welcome to Alphastar Clinic.\n\nBrowse a topic below or type your question. You may also contact clinic staff when needed.";

const assistantQuickActions: AssistantAction[] = [
  { id: "about", kind: "quick", label: "About Alphastar" },
  { id: "app", kind: "quick", label: "About the App" },
  { id: "privacy-policy", kind: "quick", label: "Privacy Policy" },
  { id: "terms-and-conditions", kind: "quick", label: "Terms and Conditions" },
  { id: "security-help", kind: "quick", label: "Security Settings" },
  { id: "staff", kind: "staff", label: "Talk to Staff Support" },
];

const assistantAppActions: AssistantAction[] = [
  { id: "about-records", kind: "quick", label: "About Medical Records" },
  { id: "security-help", kind: "quick", label: "Security Settings" },
  { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
];

const assistantAboutActions: AssistantAction[] = [
  { id: "hours", kind: "quick", label: "Clinic Schedule" },
  { id: "services", kind: "quick", label: "All Services Offered" },
  { id: "clinic-website", kind: "quick", label: "Visit Clinic Website" },
  { id: "parking", kind: "quick", label: "Vehicle Parking" },
  { id: "license", kind: "quick", label: "Is Alphastar Licensed?" },
  { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
];

const blankAssistantBookingDraft = (): AssistantBookingDraft => ({
  contactNumber: "",
  email: "",
  fullName: "",
  preferredDate: "",
  serviceName: "",
  timeSlot: "",
});

function assistantMessageId() {
  return `assistant_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeAssistantMessage(
  role: AssistantRole,
  text: string,
  actions?: AssistantAction[],
): AssistantMessage {
  return {
    actions,
    createdAt: Date.now(),
    id: assistantMessageId(),
    role,
    text,
  };
}

function detectAssistantLanguage(input: string): AssistantLanguage {
  const text = input.toLowerCase();
  const tagalogWords = [
    "ako",
    "ano",
    "ba",
    "bakit",
    "gusto",
    "hindi",
    "kailangan",
    "kailan",
    "kamusta",
    "kumusta",
    "magkano",
    "magpa",
    "may",
    "meron",
    "pa",
    "paano",
    "pano",
    "po",
    "pwede",
    "puwede",
    "saan",
    "nasaan",
    "salamat",
    "sched",
    "ulit",
  ];
  const englishWords = [
    "appointment",
    "book",
    "check",
    "email",
    "help",
    "hours",
    "location",
    "record",
    "requirements",
    "reset",
    "schedule",
    "service",
    "status",
  ];
  const hasTagalog = tagalogWords.some((word) => new RegExp(`\\b${word}\\b`, "i").test(text));
  const hasEnglish = englishWords.some((word) => new RegExp(`\\b${word}\\b`, "i").test(text));

  if (hasTagalog && hasEnglish) return "taglish";
  if (hasTagalog) return "tagalog";
  return "english";
}

function replyForLanguage(language: AssistantLanguage, english: string, tagalog: string, taglish = tagalog) {
  if (language === "tagalog") return tagalog;
  if (language === "taglish") return taglish;
  return english;
}

function isMedicalAdviceRequest(text: string) {
  // "Diagnostic services" is a clinic FAQ, not a request for a diagnosis.
  if (/\b(stop|change|start|take|taking|tigil|itigil|inumin)\b.*\b(medicines?|medications?|gamot)\b/i.test(text)) return true;
  return /\b(diagnos(?:e|is|es|ing|ed)|prescriptions?|gamot|reseta|symptoms?|sakit|lagnat|ubo|pain|masakit|treatments?|doses?|dosage|inom)\b/i.test(
    text,
  );
}

function isUrgentMedicalConcern(text: string) {
  return /(emergency|urgent|hirap huminga|can(?:not|['’]t)\s+breathe|chest pain|severe bleeding|stroke|seizure|unconscious|matinding sakit)/i.test(
    text,
  );
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function isValidContactNumber(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

function addDateDays(date: Date, days: number) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function isoDateOnly(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function normalizeAssistantDate(value: string) {
  const text = value.trim().toLowerCase();
  const today = new Date();

  if (["today", "ngayon"].includes(text)) return isoDateOnly(today);
  if (["tomorrow", "bukas"].includes(text)) return isoDateOnly(addDateDays(today, 1));

  const match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return "";

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);

  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return "";
  }

  return isoDateOnly(parsed);
}

function displayTimeFromValue(value: string) {
  const match = value.match(/^(\d{2}):(\d{2})$/);
  if (!match) return value;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const displayHour = hour % 12 || 12;
  const period = hour >= 12 ? "PM" : "AM";
  return `${displayHour}:${String(minute).padStart(2, "0")} ${period}`;
}

function oneHourSlotLabel(value: string) {
  const [hour = 0, minute = 0] = value.split(":").map(Number);
  const endHour = (hour + 2) % 24;
  const endValue = `${String(endHour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return `${displayTimeFromValue(value)} - ${displayTimeFromValue(endValue)}`;
}

function assistantServiceActions(): AssistantAction[] {
  return services.map((service) => ({
    id: `service:${service}`,
    kind: "service",
    label: service,
    value: service,
  }));
}

function assistantTimeActions(date?: string, startAfter?: string): AssistantAction[] {
  const startIndex = Math.max(
    0,
    startAfter ? timeSlots.findIndex(([value]) => value === startAfter) + 1 : 0,
  );
  const sameDay = timeSlots.slice(startIndex, startIndex + 4).map(([value]) => ({
    date,
    id: `time:${date || ""}:${value}`,
    kind: "time" as const,
    label: oneHourSlotLabel(value),
    value,
  }));

  if (sameDay.length >= 3 || !date) return sameDay;

  const nextDate = isoDateOnly(addDateDays(new Date(`${date}T00:00:00`), 1));
  return [
    ...sameDay,
    ...timeSlots.slice(0, 3 - sameDay.length).map(([value]) => ({
      date: nextDate,
      id: `time:${nextDate}:${value}`,
      kind: "time" as const,
      label: `${nextDate}, ${oneHourSlotLabel(value)}`,
      value,
    })),
  ];
}

function assistantBookingSummary(draft: AssistantBookingDraft) {
  return [
    "Please review your appointment request:",
    `Full name: ${draft.fullName}`,
    `Contact number: ${draft.contactNumber}`,
    `Email address: ${draft.email}`,
    `Service: ${draft.serviceName}`,
    `Date: ${draft.preferredDate}`,
    `Time: ${oneHourSlotLabel(draft.timeSlot)}`,
  ].join("\n");
}

function summarizeAppointmentForAssistant(appointment?: Appointment) {
  if (!appointment) {
    return "You do not have an active appointment request yet.";
  }

  return [
    `Appointment: ${appointment.serviceName || "Clinic visit"}`,
    `Schedule: ${formatDate(appointment.scheduledAt)}`,
    `Status: ${labelStatus(appointment.status || appointment.appointmentStatus)}`,
    appointment.decisionReason ? `Note: ${appointment.decisionReason}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const screenTitles: Record<Screen, string> = {
  schedule: "Appointment Schedule",
  appointments: "Appointments",
  reschedule: "Reschedule appointment",
  chat: "Alphastar Assistant",
  dashboard: "Dashboard",
  humanSupport: "Staff Support",
  notifications: "Notifications",
  payments: "Payments",
  profile: "Profile",
  securitySettings: "Security Settings",
  privacyPolicy: "Privacy Policy",
  termsAndConditions: "Terms and Conditions",
  queue: "Live Queue",
  records: "Medical Form",
  clinicalHistory: "Medical Records",
};

const navLabels: Partial<Record<Screen, string>> = {
  schedule: "Schedule",
  dashboard: "Home",
  profile: "Profile",
  queue: "Queue",
  records: "Form",
  clinicalHistory: "Records",
};

const navIcons: Partial<Record<Screen, FeatherIconName>> = {
  schedule: "calendar",
  dashboard: "home",
  profile: "user",
  queue: "clock",
  records: "file-text",
  clinicalHistory: "folder",
};

const patientNavItems = ["dashboard", "clinicalHistory", "records", "profile"] as const;

const helpIcons: Partial<Record<Screen, FeatherIconName>> = {
  appointments: "calendar",
  payments: "credit-card",
  queue: "clock",
  records: "file-text",
};

type PinGate = {
  kind: "emailSignup" | "googleSignup" | "setup" | "unlock" | "pinRecovery";
  email: string;
  session?: Session;
  registrationToken?: string;
};
const PRIVATE_SESSION_KEY = "alphastar.auth.session.v1";
const PRIVATE_LAST_ACTIVE_KEY = "alphastar.auth.last-active.v1";
const ACTIVITY_PERSIST_INTERVAL_MS = 30_000;
const REMOTE_ACTIVITY_INTERVAL_MS = 5 * 60_000;

export default function App() {
  const insets = useSafeAreaInsets();
  const { height: viewportHeight, width: viewportWidth } = useWindowDimensions();
  const [fontsLoaded, fontError] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [showIntro, setShowIntro] = useState(true);
  const introOpacity = useRef(new Animated.Value(0)).current;
  const introScale = useRef(new Animated.Value(0.96)).current;
  const authEntryProgress = useRef(new Animated.Value(0)).current;
  const [authMode, setAuthMode] = useState<"login" | "signup" | "reset" | "otp" | "googleProfile">("login");
  const [session, setSession] = useState<Session | null>(null);
  const [pendingAuthenticator, setPendingAuthenticator] = useState<AuthenticatorChallenge | null>(null);
  const [sessionRestoreLoaded, setSessionRestoreLoaded] = useState(false);
  const authStorageQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [pinGate, setPinGate] = useState<PinGate | null>(null);
  const pinGateRef = useRef<PinGate | null>(null);
  const [pinRecoveryOpen, setPinRecoveryOpen] = useState(false);
  const [pinRecoveryEmail, setPinRecoveryEmail] = useState("");
  const [pinRecoveryProvider, setPinRecoveryProvider] = useState<Session["authProviderId"]>("password");
  const pinCreatedSessionRef = useRef<Session | null>(null);
  const pinResetTokenRef = useRef("");
  const pinSubmissionRef = useRef(false);
  const pinUnlockAttemptRef = useRef(0);
  const [pinSuccess, setPinSuccess] = useState("");
  const [privacyCovered, setPrivacyCovered] = useState(AppState.currentState !== "active");
  useAppointmentPush(session, () => { if (pinGate || privacyCovered) return; openScreen("notifications"); if (session) void refreshData(session, true); });
  const lastPatientActivityRef = useRef(Date.now());
  const lastPatientActivityPersistedRef = useRef(0);
  const lastRemoteActivityRef = useRef<{ at: number; uid: string }>({ at: 0, uid: "" });
  const authGenerationRef = useRef(0);
  const [screen, setScreen] = useState<Screen>("dashboard");
  // Security is an overlay above Profile, not a replacement root. Keep the
  // profile view, native scroll position and keyboard hook mounted underneath.
  const mainScreen = screen === "securitySettings" ? "profile" : screen;
  const profileScreen = mainScreen === "profile";
  const profileScrollOffsetRef = useRef(0);
  const profileScrollPatientRef = useRef(session?.uid);
  const [profileDetailsOpen, setProfileDetailsOpen] = useState(false);
  const profileDetailsBackRequestRef = useRef<(() => void) | null>(null);
  const mainKeyboard = useKeyboardFormScroll(`main:${mainScreen}:${profileDetailsOpen}:${session?.uid || ""}`);
  const mainScreenScrollRef = mainKeyboard.scrollRef;
  // Apply the saved menu offset during native layout, before Profile is shown.
  // Freeze it for this visit so background data updates cannot move the page.
  const profileInitialContentOffset = useMemo(() => ({
    x: 0,
    y: !profileDetailsOpen && profileScrollPatientRef.current === session?.uid
      ? profileScrollOffsetRef.current
      : 0,
  }), [mainScreen, profileDetailsOpen, session?.uid]);
  const [recordsFormOpen, setRecordsFormOpen] = useState(false);
  const [clinicalRecordDetailUid, setClinicalRecordDetailUid] = useState<string | null>(null);
  const clinicalRecordDetailOpen = screen === "clinicalHistory" && clinicalRecordDetailUid === session?.uid;
  const [recordsExaminationType, setRecordsExaminationType] = useState<ExaminationType>("smape");
  const [recordsSavedFormOpen, setRecordsSavedFormOpen] = useState(false);
  const [openLatestRecordForEdit, setOpenLatestRecordForEdit] = useState(false);
  const [recordsResumeStep, setRecordsResumeStep] = useState(0);
  const recordsStepRef = useRef(0);
  const recordsLeaveRequestRef = useRef<((leave: () => void) => void) | null>(null);
  const [bookingResumeStep, setBookingResumeStep] = useState(0);
  const bookingStepRef = useRef(0);
  const restoredPatientUidRef = useRef<string | null>(null);
  const [scheduleHistoryOpen, setScheduleHistoryOpen] = useState(false);
  const scheduleNotificationReturnRef = useRef<{ patientId: string; returnScreen: Screen } | null>(null);
  const medicalHistoryReturnRef = useRef<"profile" | "notifications" | "clinicalHistory" | "records" | null>(null);
  const medicalHistoryNotificationsReturnRef = useRef<Screen>("dashboard");
  const medicalHistoryRecordIdRef = useRef<string | null>(null);
  const medicalHistoryDetailBackRef = useRef<(() => void) | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [tawkModalViewportHeight, setTawkModalViewportHeight] = useState(SCREEN.height);
  const [tawkModalViewportWidth, setTawkModalViewportWidth] = useState(SCREEN.width);
  const tawkModalInitialHeightRef = useRef(0);
  const previousScreenRef = useRef<Screen>("dashboard");
  const assistantPrivacyReturnRef = useRef<{
    conversation: AssistantConversationState;
    patientId: string;
    presentation: "bubble" | "screen";
    screen: Screen;
  } | null>(null);
  const assistantMedicalRecordReturnRef = useRef<{
    patientId: string;
    presentation: "bubble" | "screen";
    screen: Screen;
  } | null>(null);
  const assistantConversationResumeRef = useRef<AssistantConversationState | null>(null);
  const [loading, setLoading] = useState(false);
  const [authAction, setAuthAction] = useState<"submit" | "resend" | null>(null);
  const authActionRef = useRef(false);
  const [notificationsAction, setNotificationsAction] = useState<"read" | "remove" | null>(null);
  const notificationsActionRef = useRef(false);
  const notificationReadsRef = useRef(new Set<string>());
  const [readingNotificationIds, setReadingNotificationIds] = useState<string[]>([]);
  const bookingSubmissionRef = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [rememberCacheLoaded, setRememberCacheLoaded] = useState(false);
  const [rememberedEmail, setRememberedEmail] = useState("");
  const [data, setData] = useState<PatientData | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState("");
  const [syncMessage, setSyncMessage] = useState("Realtime ready");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [tawkBubbleOpen, setTawkBubbleOpen] = useState(false);
  const [tawkPromptVisible, setTawkPromptVisible] = useState(false);
  const [tawkPromptMounted, setTawkPromptMounted] = useState(false);
  const [humanSupportBubbleOpen, setHumanSupportBubbleOpen] = useState(false);
  const humanSupportBackRequestRef = useRef<(() => void) | null>(null);
  const humanSupportOriginRef = useRef<"assistant" | "profile">("assistant");
  const [staffChatMenuFor, setStaffChatMenuFor] = useState("");
  const [staffChatReturnTo, setStaffChatReturnTo] = useState<"menu" | "staff">("menu");
  const [authError, setAuthError] = useState("");
  const [authNoticesAccepted, setAuthNoticesAccepted] = useState(false);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  const [googlePickerOpen, setGooglePickerOpen] = useState(false);
  const [pendingGoogleSession, setPendingGoogleSession] = useState<Session | null>(null);
  const [googleProfileCompletedSession, setGoogleProfileCompletedSession] = useState<Session | null>(null);
  const [googleProfileForm, setGoogleProfileForm] = useState({ email: "", fullName: "", phone: "" });
  const [googleProfileErrors, setGoogleProfileErrors] = useState<{ fullName?: string; phone?: string }>({});
  const [resetSuccessMessage, setResetSuccessMessage] = useState("");
  const [otpSentMessage, setOtpSentMessage] = useState("");
  const [signupSuccessMessage, setSignupSuccessMessage] = useState("");
  const [appointmentSuccessVisible, setAppointmentSuccessVisible] = useState(false);
  const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);
  useEffect(() => {
    if (session?.uid && restoredPatientUidRef.current === session.uid) return;
    setAppointmentSuccessVisible(false);
    setStaffChatMenuFor("");
    medicalHistoryReturnRef.current = null;
    medicalHistoryRecordIdRef.current = null;
    assistantPrivacyReturnRef.current = null;
    assistantMedicalRecordReturnRef.current = null;
    assistantConversationResumeRef.current = null;
    setOpenLatestRecordForEdit(false);
  }, [session?.uid]);
  useEffect(() => {
    const showKeyboard = (event: { endCoordinates: { height: number } }) => {
      setKeyboardVisible(true);
      setKeyboardHeight(Math.max(0, event.endCoordinates.height));
    };
    const hideKeyboard = () => {
      setKeyboardVisible(false);
      setKeyboardHeight(0);
    };
    const keyboardWillShow = Keyboard.addListener("keyboardWillShow", showKeyboard);
    const keyboardDidShow = Keyboard.addListener("keyboardDidShow", showKeyboard);
    const keyboardWillHide = Keyboard.addListener("keyboardWillHide", hideKeyboard);
    const keyboardDidHide = Keyboard.addListener("keyboardDidHide", hideKeyboard);
    return () => {
      keyboardWillShow.remove();
      keyboardDidShow.remove();
      keyboardWillHide.remove();
      keyboardDidHide.remove();
    };
  }, []);
  useEffect(() => {
    if (tawkBubbleOpen || humanSupportBubbleOpen) return;
    tawkModalInitialHeightRef.current = 0;
    setTawkModalViewportHeight(SCREEN.height);
  }, [humanSupportBubbleOpen, tawkBubbleOpen]);
  const [loginForm, setLoginForm] = useState(emptyLoginForm);
  const [signupForm, setSignupForm] = useState(emptySignupForm);
  const [signupFullNameTouched, setSignupFullNameTouched] = useState(false);
  const [signupEmailTouched, setSignupEmailTouched] = useState(false);
  const [signupPhoneTouched, setSignupPhoneTouched] = useState(false);
  const [resetForm, setResetForm] = useState(emptyResetForm);
  const [resetStep, setResetStep] = useState<PasswordResetStep>("email");
  const resetActionLabels = {
    email: ["Send OTP", "Sending OTP…"],
    code: ["Verify OTP", "Verifying OTP…"],
    password: ["Save Password", "Saving password…"],
  } as const;
  const authKeyboard = useKeyboardFormScroll(`auth:${authMode}:${resetStep}`);
  const [resetChallengeToken, setResetChallengeToken] = useState("");
  const [resetVerifiedToken, setResetVerifiedToken] = useState("");
  const [resetExpirySeconds, setResetExpirySeconds] = useState(0);
  const resetExpiryRef = useRef(0);
  const [otpForm, setOtpForm] = useState(emptyOtpForm);
  const [otpSession, setOtpSession] = useState<SignupOtpSession | null>(null);
  const [otpSeconds, setOtpSeconds] = useState(0);
  const otpExpiryRef = useRef(0);
  const otpResendAtRef = useRef(0);
  const [resumeVersion, setResumeVersion] = useState(0);
  const [otpResendSeconds, setOtpResendSeconds] = useState(0);
  const tabContentOpacity = useRef(new Animated.Value(1)).current;
  const tawkBubbleProgress = useRef(new Animated.Value(0)).current;
  const tawkPromptProgress = useRef(new Animated.Value(0)).current;

  const tawkPromptEligibleRef = useRef(false);
  tawkPromptEligibleRef.current = Boolean(
    session && screen === "dashboard" && !tawkBubbleOpen && !humanSupportBubbleOpen && !keyboardVisible && !pinGate && !privacyCovered,
  );
  const bottomNavInset = Math.max(insets.bottom, bottomNavSafePadding);
  const bottomNavHeight = bottomNavBaseHeight + bottomNavInset;
  const [homeViewportHeight, setHomeViewportHeight] = useState(
    Math.max(1, SCREEN.height - insets.top - bottomNavHeight),
  );
  const contentBottomPadding = bottomNavHeight + hsy(36);
  const tawkBubbleIdleBottom = bottomNavHeight + hsy(24);
  const tawkAvailableHeight = Math.max(0, (tawkModalViewportHeight || viewportHeight) - insets.top - tawkBubbleIdleBottom - 12);
  // Android uses adjustResize, so track the reduced app window while the keyboard is open.
  const fullChatAvailableHeight = Math.max(294, viewportHeight - insets.top - insets.bottom);
  const tawkBubbleHeight = Math.round(
    Math.min(tawkBubbleMaxHeight, tawkAvailableHeight),
  );
  const tawkBubbleKeyboardOpen = keyboardVisible && keyboardHeight > 0;
  const tawkBubbleKeyboardInset = tawkBubbleKeyboardOpen
    ? Math.max(0, keyboardHeight - Math.max(0, tawkModalInitialHeightRef.current - tawkModalViewportHeight))
    : 0;
  const tawkBubbleAvailableAboveKeyboard = Math.max(
    0,
    tawkModalViewportHeight - tawkBubbleKeyboardInset - insets.top - hsy(24),
  );
  const tawkBubblePanelHeight = tawkBubbleKeyboardOpen
    ? Math.min(
        tawkBubbleAvailableAboveKeyboard,
        tawkBubbleHeight,
        Math.max(tawkHeaderHeight + 180, Math.round(tawkBubbleAvailableAboveKeyboard * 0.84)),
      )
    : tawkBubbleHeight;
  const tawkBubblePanelBottom = tawkBubbleKeyboardOpen
    ? tawkBubbleKeyboardInset + hsy(12)
    : tawkBubbleIdleBottom;
  const humanSupportPanelLayout = supportChatLayout({
    viewportWidth: tawkModalViewportWidth || viewportWidth,
    viewportHeight: tawkModalViewportHeight,
    initialViewportHeight: tawkModalInitialHeightRef.current,
    safeTop: insets.top,
    safeBottom: insets.bottom,
    bottomNavHeight,
    keyboardHeight,
    keyboardVisible,
  });
  const tawkBubbleScale = tawkBubbleProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1],
  });
  const tawkBubbleTranslateY = tawkBubbleProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [hsy(52), 0],
  });
  const [appointmentForm, setAppointmentForm, clearAppointmentDraft] = usePatientDraft<{date:string;notes:string;serviceName:string;time:string;serviceIds?:string[]}>(session?.uid || pinGate?.session?.uid || "", "booking", {
    date: clinicDate(),
    notes: "",
    serviceName: "",
    time: "",
  });
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  useEffect(() => {
    if (session?.uid && restoredPatientUidRef.current === session.uid) return;
    setRescheduleTarget(null);
    scheduleNotificationReturnRef.current = null;
  }, [session?.uid]);
  useEffect(() => {
    const cycle = createHelpPromptCycle({
      firstDelay: tawkPromptFirstDelayMs,
      repeatDelay: tawkPromptRepeatMs,
      visibleDuration: tawkPromptVisibleMs,
      onShow: () => setTawkPromptVisible(true),
      onHide: (immediate) => {
        setTawkPromptVisible(false);
        if (!immediate) return;
        tawkPromptProgress.stopAnimation();
        tawkPromptProgress.setValue(0);
        setTawkPromptMounted(false);
      },
    });
    const syncPrompt = (state: AppStateStatus) => cycle.setActive(state === "active" && tawkPromptEligibleRef.current);
    syncPrompt(AppState.currentState);
    const subscription = AppState.addEventListener("change", syncPrompt);
    return () => {
      cycle.dispose();
      subscription.remove();
    };
  }, [session?.uid, screen, tawkBubbleOpen, humanSupportBubbleOpen, keyboardVisible, pinGate, privacyCovered, tawkPromptProgress]);
  useEffect(() => {
    let current = true;
    tawkPromptProgress.stopAnimation();
    if (!tawkPromptEligibleRef.current || AppState.currentState !== "active") {
      tawkPromptProgress.setValue(0);
      setTawkPromptMounted(false);
      return;
    }
    if (tawkPromptVisible) {
      tawkPromptProgress.setValue(0);
      setTawkPromptMounted(true);
      Animated.timing(tawkPromptProgress, {
        duration: 240,
        easing: Easing.out(Easing.cubic),
        toValue: 1,
        useNativeDriver: true,
      }).start();
      return () => { current = false; tawkPromptProgress.stopAnimation(); };
    }

    Animated.timing(tawkPromptProgress, {
      duration: 180,
      easing: Easing.in(Easing.cubic),
      toValue: 0,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && current) setTawkPromptMounted(false);
    });
    return () => { current = false; tawkPromptProgress.stopAnimation(); };
  }, [tawkPromptProgress, tawkPromptVisible, screen, humanSupportBubbleOpen, tawkBubbleOpen, keyboardVisible, pinGate, privacyCovered]);
  const [profileForm, setProfileForm] = useState<PatientProfile>({
    address: "",
    allergies: "",
    barangay: "",
    barangayCode: "",
    birthDate: "",
    bloodType: "",
    city: "",
    cityCode: "",
    conditions: "",
    gender: "",
    houseNumber: "",
    landmark: "",
    patientNumber: "",
    phone: "",
    province: "",
    provinceCode: "",
    profilePhotoPath: "",
    profilePhotoUrl: "",
    street: "",
    village: "",
    zipCode: "",
    userId: "",
  });
  const profileAttentionReady = Boolean(session?.uid && data?.profile?.userId === session.uid && profileForm.userId === session.uid);
  const profileDetailsNeedAttention = Boolean(profileAttentionReady && data?.profile && missingHomeAddressFields(data.profile).length > 0);
  const { hasUnread: authenticatorNoticeUnread, markSeen: markAuthenticatorNoticeSeen } = useAuthenticatorNotice(
    session?.uid, data?.profile?.userId === session?.uid && data?.profile?.authenticatorNoticeSeen === true, profileAttentionReady,
  );
  const otpInputRef = useRef<TextInput | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const refreshCoordinator = useRef(createRefreshCoordinator()).current;
  const sessionRef = useRef<Session | null>(null);
  const logoutPendingRef = useRef(false);
  const passwordChangePendingRef = useRef(false);
  const googleSignInPendingRef = useRef(false);
  const googlePickerOpenRef = useRef(false);
  const patientNavigationRef = useRef<PatientNavigation>(patientNavigation(null));
  patientNavigationRef.current = patientNavigation({
    screen, previousScreen: previousScreenRef.current, profileDetailsOpen,
    recordsFormOpen, recordsSavedFormOpen, examinationType: recordsExaminationType, smpeStep: recordsStepRef.current, bookingStep: bookingStepRef.current,
    scheduleHistoryOpen, rescheduleAppointmentId: rescheduleTarget?.id,
    medicalHistoryReturn: medicalHistoryReturnRef.current,
    medicalHistoryNotificationsReturn: medicalHistoryNotificationsReturnRef.current,
    medicalHistoryRecordId: medicalHistoryRecordIdRef.current,
    scheduleNotificationReturn: scheduleNotificationReturnRef.current?.returnScreen,
  });

  function persistPatientNavigation() {
    const active = sessionRef.current;
    if (Platform.OS === "web" || !active || pinGateRef.current || logoutPendingRef.current) return;
    patientDrafts.save(active.uid, "navigation", patientNavigationRef.current);
  }

  useEffect(() => {
    persistPatientNavigation();
  }, [session?.uid, screen, profileDetailsOpen, recordsFormOpen, recordsSavedFormOpen, recordsExaminationType, scheduleHistoryOpen, rescheduleTarget?.id]);

  function restorePatientNavigation(saved: unknown, cachedData: PatientData | null, uid: string) {
    const next = patientNavigation(saved);
    const appointment = next.rescheduleAppointmentId
      ? cachedData?.appointments.find(item => item.id === next.rescheduleAppointmentId) || null : null;
    // A removed appointment cannot be edited; show its schedule, not a blank
    // rescheduling form or Home. Live data will still revalidate availability.
    if (next.screen === "reschedule" && !appointment) next.screen = "schedule";
    restoredPatientUidRef.current = uid;
    previousScreenRef.current = next.previousScreen;
    medicalHistoryReturnRef.current = next.medicalHistoryReturn;
    medicalHistoryNotificationsReturnRef.current = next.medicalHistoryNotificationsReturn;
    medicalHistoryRecordIdRef.current = next.medicalHistoryRecordId;
    scheduleNotificationReturnRef.current = next.scheduleNotificationReturn
      ? { patientId: uid, returnScreen: next.scheduleNotificationReturn } : null;
    recordsStepRef.current = next.smpeStep;
    setRecordsExaminationType(next.examinationType);
    setRecordsResumeStep(next.smpeStep);
    bookingStepRef.current = next.bookingStep;
    setBookingResumeStep(next.bookingStep);
    setProfileDetailsOpen(next.profileDetailsOpen);
    setRecordsFormOpen(next.recordsFormOpen);
    setRecordsSavedFormOpen(next.recordsSavedFormOpen);
    setScheduleHistoryOpen(next.scheduleHistoryOpen);
    setRescheduleTarget(appointment);
    setScreen(next.screen);
  }

  async function resumeSavedPatientSession(savedSession: Session, lastActivity: number | null, isCurrent: () => boolean) {
    function requirePin() {
      if (Platform.OS === "web" || !shouldRequirePinOnResume(lastActivity, Date.now())) return false;
      lastPatientActivityRef.current = lastActivity ?? 0;
      lastPatientActivityPersistedRef.current = lastActivity ?? 0;
      showPinGate({ kind: "unlock", email: savedSession.email, session: savedSession });
      setShowIntro(false);
      return true;
    }
    if (!isCurrent() || requirePin()) return;
    const [cachedData, navigation] = await Promise.all([
      loadCachedPatientData(savedSession).catch(() => null),
      Platform.OS === "web" ? Promise.resolve(undefined) : patientDrafts.read(savedSession.uid, "navigation"),
    ]);
    if (!isCurrent() || requirePin()) return;
    if (Platform.OS !== "web") {
      const next = patientNavigation(navigation);
      // Prime the encrypted draft before mounting the restored editor, so its
      // first frame already has the patient's text instead of blank defaults.
      if (next.screen === "appointments") await patientDrafts.read(savedSession.uid, "booking");
      else if (next.screen === "records" && next.recordsFormOpen && !next.medicalHistoryReturn) await patientDrafts.read(savedSession.uid, examinationDraftName(next.examinationType));
      else if (next.screen === "profile" && next.profileDetailsOpen) await patientDrafts.read(savedSession.uid, "profile");
      else if (next.rescheduleAppointmentId) await patientDrafts.read(savedSession.uid, `reschedule.${next.rescheduleAppointmentId}`);
    }
    // Disk reads must not let a now-expired session bypass the ten-minute PIN.
    if (!isCurrent() || requirePin()) return;
    if (Platform.OS !== "web" && lastActivity !== null) {
      lastPatientActivityRef.current = lastActivity;
      lastPatientActivityPersistedRef.current = lastActivity;
    }
    if (cachedData) {
      setData(cachedData);
      setLastSyncedAt(cachedData.cachedAt || "");
      setSyncMessage("Showing saved mobile data");
      setSyncStatus("cached");
    }
    sessionRef.current = savedSession;
    restorePatientNavigation(navigation, cachedData, savedSession.uid);
    setSession(savedSession);
    setShowIntro(false);
  }

  function setGooglePickerSuppressed(open: boolean) {
    googlePickerOpenRef.current = open;
    setGooglePickerOpen(open);
  }

  async function saveAuthSession(nextSession: Session) {
    if (Platform.OS === "web") return writeCache<Session>(SAVED_SESSION_KEY, nextSession);
    await SecureStore.setItemAsync(PRIVATE_SESSION_KEY, JSON.stringify(nextSession), privateStoreOptions);
    await removeCache(SAVED_SESSION_KEY);
  }

  async function clearAuthSession() {
    if (Platform.OS !== "web") {
      await SecureStore.deleteItemAsync(PRIVATE_SESSION_KEY, privateStoreOptions);
      await SecureStore.deleteItemAsync(PRIVATE_LAST_ACTIVE_KEY, privateStoreOptions);
    }
    await removeCache(SAVED_SESSION_KEY);
  }

  function enqueueAuthStorage(task: () => Promise<void>) {
    const operation = authStorageQueueRef.current.then(task, task);
    authStorageQueueRef.current = operation.catch(() => undefined);
    return operation;
  }

  function persistPatientActivity(timestamp: number, force = false) {
    if (Platform.OS === "web" || !sessionRef.current || pinGateRef.current) return;
    const previouslyPersisted = lastPatientActivityPersistedRef.current;
    if (!force && previouslyPersisted > 0 && timestamp >= previouslyPersisted &&
      timestamp - previouslyPersisted < ACTIVITY_PERSIST_INTERVAL_MS) return;
    lastPatientActivityPersistedRef.current = timestamp;
    void enqueueAuthStorage(async () => {
      if (!sessionRef.current || pinGateRef.current) return;
      await SecureStore.setItemAsync(PRIVATE_LAST_ACTIVE_KEY, String(timestamp), privateStoreOptions);
    }).catch((error) => {
      console.warn("Unable to save patient activity securely.", error);
    });
  }

  function showPinGate(next: PinGate | null) {
    // A refresh that began before the device locked must not log the patient
    // out from behind the PIN screen when it eventually returns (for example,
    // after the app was offline long enough for an access token to expire).
    if (next?.kind === "unlock") refreshCoordinator.invalidate();
    pinGateRef.current = next;
    setPinGate(next);
    Keyboard.dismiss();
  }

  function lockPatientIfIdle() {
    const active = sessionRef.current;
    if (Platform.OS === "web" || !active || pinGateRef.current) return;
    if (pinNeedsLock(lastPatientActivityRef.current, Date.now())) {
      showPinGate({ kind: "unlock", email: active.email, session: active });
    }
  }

  function recordPatientActivity() {
    // Check expiry first: the first touch after a suspended timer must not unlock.
    lockPatientIfIdle();
    if (!pinGateRef.current) {
      const now = Date.now();
      lastPatientActivityRef.current = now;
      persistPatientActivity(now);
    }
  }

  function recordRemotePatientActivity() {
    const active = sessionRef.current;
    if (!active || pinGateRef.current || logoutPendingRef.current || appStateRef.current !== "active") return;
    const now = Date.now();
    const previous = lastRemoteActivityRef.current;
    if (previous.uid === active.uid && now - previous.at < REMOTE_ACTIVITY_INTERVAL_MS) return;
    lastRemoteActivityRef.current = { at: now, uid: active.uid };
    void markPatientAppActivity(active).catch(() => {
      if (lastRemoteActivityRef.current.uid === active.uid) {
        lastRemoteActivityRef.current = { at: 0, uid: active.uid };
      }
    });
  }

  useEffect(() => {
    if (!session || Platform.OS === "web") return;
    const timer = setInterval(lockPatientIfIdle, 1000);
    return () => clearInterval(timer);
  }, [session?.uid]);

  async function clearGoogleSignInSession() {
    try {
      const googleSignInModule = getNativeGoogleSignIn();
      if (!googleSignInModule || !googleSignInConfig.webClientId) return;
      const { webClientId, iosClientId } = googleSignInConfig;
      googleSignInModule.GoogleSignin.configure({
        webClientId,
        ...(iosClientId ? { iosClientId } : {}),
      });
      await googleSignInModule.GoogleSignin.signOut();
    } catch {
      // Local logout must finish even if Google is unavailable. The next
      // explicit Google sign-in retries signOut before opening the account picker.
    }
  }

  function sendToLoginForExpiredSession() {
    setPendingAuthenticator(null);
    authGenerationRef.current += 1;
    notificationsActionRef.current = false;
    notificationReadsRef.current.clear();
    setNotificationsAction(null);
    setReadingNotificationIds([]);
    showPinGate(null);
    refreshCoordinator.invalidate();
    restoredPatientUidRef.current = null;
    sessionRef.current = null;
    setSession(null);
    setData(null);
    resetPatientWorkspace();
    setPendingGoogleSession(null);
    setAuthNoticesAccepted(false);
    setAuthMode("login");
    setAuthError("Your login session expired. Please login again.");
  }

  function requestPatientLogout() {
    if (logoutPendingRef.current) return;
    // A PIN check already in flight must not unlock Home and dismiss the
    // confirmation while the patient is deciding whether to log out.
    if (pinGateRef.current?.kind === "unlock") pinUnlockAttemptRef.current += 1;
    Keyboard.dismiss();
    setLogoutConfirmVisible(true);
  }

  function cancelPatientLogout() {
    setLogoutConfirmVisible(false);
  }

  function confirmPatientLogout() {
    if (logoutPendingRef.current) return;
    setLogoutConfirmVisible(false);
    void logoutPatient();
  }

  async function logoutPatient() {
    setPendingAuthenticator(null);
    if (logoutPendingRef.current) return;
    logoutPendingRef.current = true;
    setLogoutConfirmVisible(false);
    authGenerationRef.current += 1;
    notificationsActionRef.current = false;
    notificationReadsRef.current.clear();
    setNotificationsAction(null);
    setReadingNotificationIds([]);
    restoredPatientUidRef.current = null;
    const draftUid = sessionRef.current?.uid || pinGateRef.current?.session?.uid;
    // Explicit logout discards unfinished local drafts, not saved clinic data.
    // The idle PIN lock does not clear drafts.
    const clearDrafts = draftUid ? patientDrafts.clearAccount(draftUid) : Promise.resolve();
    showPinGate(null);
    pinCreatedSessionRef.current = null;
    pinResetTokenRef.current = "";
    setPinSuccess("");
    const previousSession = sessionRef.current;
    // Best effort: offline/expired sign-out must still clear this device.
    if (previousSession) void recordPatientSignOut(previousSession).catch(() => undefined);
    refreshCoordinator.invalidate();
    sessionRef.current = null;
    setSession(null);
    setData(null);
    Keyboard.dismiss();
    setLoading(false);
    setRefreshing(false);
    setShowIntro(false);
    setAppointmentForm({ date: clinicDate(), notes: "", serviceName: "", time: "" });
    setProfileForm({ userId: "" });
    setSignupSuccessMessage("");
    setResetSuccessMessage("");
    setOtpSentMessage("");
    resetPatientWorkspace();
    switchAuthMode("login");
    try {
      await Promise.all([
        clearDrafts,
        enqueueAuthStorage(clearAuthSession),
        previousSession ? removeCache(patientDataCacheKey(previousSession.uid)) : Promise.resolve(),
        clearGoogleSignInSession(),
      ]);
    } catch {
      setAuthError("You are logged out, but saved data could not be cleared. Please try restarting the app.");
    } finally {
      logoutPendingRef.current = false;
    }
  }

  function openTawkAssistant() {
    if (screen === "chat" || screen === "humanSupport" || tawkBubbleOpen) return;

    assistantPrivacyReturnRef.current = null;
    showTawkAssistant();
  }

  function showTawkAssistant() {
    setTawkPromptVisible(false);
    setTawkBubbleOpen(true);
    tawkBubbleProgress.stopAnimation();
    tawkBubbleProgress.setValue(0);
    Animated.spring(tawkBubbleProgress, {
      damping: 18,
      mass: 0.82,
      stiffness: 210,
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }

  function closeTawkAssistant() {
    Keyboard.dismiss();
    tawkBubbleProgress.stopAnimation();
    Animated.timing(tawkBubbleProgress, {
      duration: 190,
      easing: Easing.in(Easing.cubic),
      toValue: 0,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        assistantPrivacyReturnRef.current = null;
        assistantMedicalRecordReturnRef.current = null;
        assistantConversationResumeRef.current = null;
        setTawkBubbleOpen(false);
      }
    });
  }

  function openAssistantPrivacyPolicy(conversation: AssistantConversationState, page: "privacyPolicy" | "termsAndConditions" = "privacyPolicy") {
    if (!session) return;
    Keyboard.dismiss();
    setTawkPromptVisible(false);
    tawkBubbleProgress.stopAnimation();
    tawkBubbleProgress.setValue(0);
    setTawkBubbleOpen(false);
    openScreen(page);
    // Keep this in memory only, scoped to the patient who opened the policy.
    assistantPrivacyReturnRef.current = {
      conversation,
      patientId: session.uid,
      presentation: screen === "chat" ? "screen" : "bubble",
      screen,
    };
  }

  function openAssistantPage(nextScreen: "appointments" | "records" | "queue" | "schedule" | "securitySettings" | "medical-history") {
    if (!session) return;
    Keyboard.dismiss();
    setTawkPromptVisible(false);
    tawkBubbleProgress.stopAnimation();
    tawkBubbleProgress.setValue(0);
    setTawkBubbleOpen(false);
    setHumanSupportBubbleOpen(false);
    assistantPrivacyReturnRef.current = null;
    assistantMedicalRecordReturnRef.current = null;
    assistantConversationResumeRef.current = null;
    medicalHistoryReturnRef.current = null;
    medicalHistoryRecordIdRef.current = null;
    if (nextScreen === "appointments") {
      setRescheduleTarget(null);
    }
    if (nextScreen === "records") closeMedicalForm();
    if (nextScreen === "medical-history") openMedicalHistory();
    else openScreen(nextScreen);
  }

  function openAssistantMedicalRecordEditor(conversation: AssistantConversationState) {
    if (!session) return;
    const latest = [...(data?.records || [])].filter(isPatientSubmittedSmpeRecord).sort((a,b) => Date.parse(b.submittedAt || b.recordedAt || "") - Date.parse(a.submittedAt || a.recordedAt || ""))[0];
    setRecordsExaminationType(examinationType(latest));
    Keyboard.dismiss();
    setTawkPromptVisible(false);
    tawkBubbleProgress.stopAnimation();
    tawkBubbleProgress.setValue(0);
    setTawkBubbleOpen(false);
    setHumanSupportBubbleOpen(false);
    assistantPrivacyReturnRef.current = null;
    medicalHistoryReturnRef.current = null;
    medicalHistoryRecordIdRef.current = null;
    assistantConversationResumeRef.current = conversation;
    assistantMedicalRecordReturnRef.current = {
      patientId: session.uid,
      presentation: screen === "chat" ? "screen" : "bubble",
      screen,
    };
    setOpenLatestRecordForEdit(true);
    setRecordsFormOpen(true);
    openScreen("records");
  }

  function returnFromAssistantMedicalRecord() {
    const chatReturn = assistantMedicalRecordReturnRef.current;
    closeMedicalForm();
    assistantMedicalRecordReturnRef.current = null;
    if (!chatReturn || chatReturn.patientId !== session?.uid) {
      assistantConversationResumeRef.current = null;
      openScreen("dashboard");
      return;
    }
    if (chatReturn.presentation === "screen") {
      openScreen("chat");
      return;
    }
    const conversation = assistantConversationResumeRef.current;
    openScreen(chatReturn.screen);
    assistantConversationResumeRef.current = conversation;
    showTawkAssistant();
  }

  function openAssistantBooking() {
    openScreen("schedule");
  }

  function returnFromPrivacyPolicy() {
    const chatReturn = assistantPrivacyReturnRef.current;
    if (chatReturn && chatReturn.patientId === session?.uid) {
      openScreen(chatReturn.screen);
      if (chatReturn.presentation === "bubble") showTawkAssistant();
      return;
    }
    openScreen(previousScreenRef.current === "records" ? "records" : "profile");
  }

  useEffect(() => {
    if (screen !== "privacyPolicy" && screen !== "termsAndConditions") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (screen === "termsAndConditions" && assistantPrivacyReturnRef.current?.patientId !== session?.uid) openScreen("profile");
      else returnFromPrivacyPolicy();
      return true;
    });
    return () => subscription.remove();
  }, [screen, session?.uid]);

  function openHumanSupport(origin: "assistant" | "profile" = "assistant") {
    humanSupportOriginRef.current = origin;
    setTawkPromptVisible(false);
    tawkPromptProgress.stopAnimation();
    tawkPromptProgress.setValue(0);
    setTawkPromptMounted(false);
    setTawkBubbleOpen(false);
    previousScreenRef.current = screen === "humanSupport" ? previousScreenRef.current : screen;
    setHumanSupportBubbleOpen(true);
  }

  function closeHumanSupport() {
    if (humanSupportBackRequestRef.current) { humanSupportBackRequestRef.current(); return; }
    returnToAssistantMenu("staff");
  }

  function dismissHumanSupport() {
    Keyboard.dismiss();
    setHumanSupportBubbleOpen(false);
    const previousScreen =
      previousScreenRef.current && previousScreenRef.current !== "humanSupport"
        ? previousScreenRef.current
        : "dashboard";
    setScreen(previousScreen);
  }

  function returnToAssistantMenu(target: "menu" | "staff" = "menu") {
    const fromProfile = humanSupportOriginRef.current === "profile";
    setStaffChatReturnTo(target);
    setStaffChatMenuFor(session?.uid || "");
    dismissHumanSupport();
    if (fromProfile) {
      humanSupportOriginRef.current = "assistant";
      setTawkBubbleOpen(false);
      return;
    }
    if (previousScreenRef.current !== "chat") showTawkAssistant();
  }

  useEffect(() => {
    let mounted = true;

    const restoreSavedSession = async () => {
      try {
        // Old unencrypted sessions require a fresh login when upgrading.
        const savedSession = Platform.OS === "web"
          ? await readCache<Session>(SAVED_SESSION_KEY)
          : JSON.parse(await SecureStore.getItemAsync(PRIVATE_SESSION_KEY, privateStoreOptions) || "null");
        let lastActivity: number | null = null;
        if (Platform.OS !== "web") {
          try {
            const storedActivity = await SecureStore.getItemAsync(PRIVATE_LAST_ACTIVE_KEY, privateStoreOptions);
            const parsedActivity = storedActivity === null ? null : Number(storedActivity);
            if (typeof parsedActivity === "number" && Number.isSafeInteger(parsedActivity)) {
              lastActivity = parsedActivity;
            }
          } catch {
            // Missing/unreadable activity state fails closed and requires the PIN.
          }
        }
        if (Platform.OS !== "web") await removeCache(SAVED_SESSION_KEY);
        if (!mounted) return;

        if (!isSavedSession(savedSession)) {
          if (savedSession) await enqueueAuthStorage(clearAuthSession);
          return;
        }

        const generation = authGenerationRef.current;
        await resumeSavedPatientSession(savedSession, lastActivity,
          () => mounted && generation === authGenerationRef.current && !logoutPendingRef.current);
      } catch {
        if (mounted) setAuthError("Please sign in again to unlock your account on this device.");
      } finally {
        if (mounted) setSessionRestoreLoaded(true);
      }
    };

    void restoreSavedSession();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    readCache<RememberedLogin>(REMEMBERED_LOGIN_KEY)
      .then((rememberedLogin) => {
        if (!mounted) return;

        const enabled = Boolean(rememberedLogin?.enabled);
        const savedEmail =
          enabled && typeof rememberedLogin?.email === "string"
            ? rememberedLogin.email.trim().toLowerCase()
            : "";

        setRememberMe(enabled);
        setRememberedEmail(savedEmail);
        if (savedEmail) {
          setLoginForm((current) => ({
            ...current,
            email: current.email || savedEmail,
          }));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setRememberCacheLoaded(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!rememberCacheLoaded || !rememberMe || authMode !== "login") return;

    const email = loginForm.email.trim().toLowerCase();
    setRememberedEmail((current) => (current === email ? current : email));
    void writeCache<RememberedLogin>(REMEMBERED_LOGIN_KEY, {
      email,
      enabled: true,
    });
  }, [authMode, loginForm.email, rememberCacheLoaded, rememberMe]);

  useEffect(() => {
    tabContentOpacity.stopAnimation();
    if (screen === "profile") {
      tabContentOpacity.setValue(1);
      return;
    }
    tabContentOpacity.setValue(0.92);
    const transition = Animated.timing(tabContentOpacity, {
      duration: 150,
      easing: Easing.out(Easing.cubic),
      toValue: 1,
      useNativeDriver: true,
    });
    transition.start();
    return () => transition.stop();
  }, [screen, tabContentOpacity]);

  useEffect(() => {
    let mounted = true;
    const introAnimation = Animated.sequence([
      Animated.parallel([
        Animated.timing(introOpacity, {
          duration: 700,
          easing: Easing.out(Easing.cubic),
          toValue: 1,
          useNativeDriver: true,
        }),
        Animated.timing(introScale, {
          duration: 700,
          easing: Easing.out(Easing.cubic),
          toValue: 1,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(1050),
      Animated.parallel([
        Animated.timing(introOpacity, {
          duration: 420,
          easing: Easing.in(Easing.cubic),
          toValue: 0,
          useNativeDriver: true,
        }),
        Animated.timing(introScale, {
          duration: 420,
          easing: Easing.in(Easing.cubic),
          toValue: 1.03,
          useNativeDriver: true,
        }),
      ]),
    ]);

    introAnimation.start(({ finished }) => {
      if (mounted && finished) setShowIntro(false);
    });

    return () => {
      mounted = false;
      introAnimation.stop();
    };
  }, [introOpacity, introScale]);

  useEffect(() => {
    if (session || showIntro || !sessionRestoreLoaded || (!fontsLoaded && !fontError)) return;

    authEntryProgress.setValue(0);
    const transition = Animated.timing(authEntryProgress, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
      toValue: 1,
      useNativeDriver: true,
    });
    transition.start();
    return () => transition.stop();
  }, [authEntryProgress, fontError, fontsLoaded, session, sessionRestoreLoaded, showIntro]);

  useEffect(() => () => refreshCoordinator.invalidate(), [refreshCoordinator]);

  useEffect(() => { setCancelTarget(null); }, [session?.uid]);

  useEffect(() => {
    sessionRef.current = session;
    if (session) {
      if (!pinGate) recordRemotePatientActivity();
      return;
    }

    lastRemoteActivityRef.current = { at: 0, uid: "" };

    refreshCoordinator.invalidate();
    setLoading(false);
    setRefreshing(false);
    setLastSyncedAt("");
    setSyncMessage("Realtime ready");
    setSyncStatus("idle");
  }, [session, pinGate]);

  useEffect(() => {
    if (!session || pinGate || /inactive|background/.test(appStateRef.current)) return;

    let mounted = true;
    let realtimeRefreshTimer: ReturnType<typeof setTimeout> | null = null;
    const refreshFromRealtime = () => {
      if (realtimeRefreshTimer) return;
      realtimeRefreshTimer = setTimeout(() => {
        realtimeRefreshTimer = null;
        const activeSession = sessionRef.current;
        if (mounted && activeSession?.uid === session.uid) void refreshData(activeSession, true);
      }, REALTIME_REFRESH_DEBOUNCE_MS);
    };

    void refreshData(session, true);
    const unsubscribe = subscribeToPatientDataChanges(session, refreshFromRealtime, (error) => {
      if (!mounted || pinGateRef.current || sessionRef.current?.uid !== session.uid) return;
      if (error.status === 403) {
        sendToLoginForExpiredSession();
        void enqueueAuthStorage(clearAuthSession);
        void removeCache(patientDataCacheKey(session.uid));
      } else if (error.status === 401) {
        void refreshData(sessionRef.current, true, true);
      } else {
        setSyncStatus("cached");
        setSyncMessage("Live connection interrupted - retrying");
      }
    });
    const fallbackTimer = setInterval(() => {
      const activeSession = sessionRef.current;
      if (mounted && activeSession?.uid === session.uid) void refreshData(activeSession, true);
    }, SMART_SYNC_POLL_MS);

    return () => {
      mounted = false;
      if (realtimeRefreshTimer) clearTimeout(realtimeRefreshTimer);
      unsubscribe();
      clearInterval(fallbackTimer);
    };
  }, [session, resumeVersion, pinGate]);

  function handlePatientAppStateChange(nextState: AppStateStatus) {
    const previousState = appStateRef.current;
    appStateRef.current = nextState;
    if (Platform.OS !== "web") {
      if (nextState === "active") {
        lockPatientIfIdle();
        recordRemotePatientActivity();
        // Reveal the same mounted form. Only an expired PIN unlock navigates
        // to Home; background/foreground transitions never change screens.
        if (googlePickerOpenRef.current) setGooglePickerSuppressed(false);
        setPrivacyCovered(false);
      } else {
        setPrivacyCovered(true);
        if (previousState === "active") {
          persistPatientNavigation();
          persistPatientActivity(lastPatientActivityRef.current, true);
        }
        void patientDrafts.flush();
      }
    }
    if (previousState !== nextState) {
      setResumeVersion((current) => current + 1);
    }
  }

  useEffect(() => {
    const subscription = AppState.addEventListener("change", handlePatientAppStateChange);

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (authMode !== "otp" && !(authMode === "reset" && resetStep === "code")) return undefined;

    const updateCountdowns = () => {
      if (authMode === "otp") {
        setOtpSeconds(Math.max(0, Math.ceil((otpExpiryRef.current - Date.now()) / 1000)));
      }
      setOtpResendSeconds(Math.max(0, Math.ceil((otpResendAtRef.current - Date.now()) / 1000)));
    };
    updateCountdowns();
    const timer = setInterval(updateCountdowns, 1000);
    return () => clearInterval(timer);
  }, [authMode, resetStep, resumeVersion]);

  useEffect(() => {
    if (authMode !== "reset" || resetStep === "email") return undefined;

    const updateCountdown = () => {
      setResetExpirySeconds(Math.max(0, Math.ceil((resetExpiryRef.current - Date.now()) / 1000)));
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [authMode, resetStep, resumeVersion]);


  useEffect(() => {
    setAuthError("");
  }, [
    authMode,
    loginForm.email,
    loginForm.password,
    signupForm.confirmPassword,
    signupForm.email,
    signupForm.fullName,
    signupForm.password,
    signupForm.phone,
    resetForm.email,
    otpForm.otp,
  ]);

  useEffect(() => {
    if (!data?.profile || !session) return;
    setProfileForm({
      address: data.profile.address || "",
      allergies: data.profile.allergies || "",
      barangay: data.profile.barangay || "",
      barangayCode: data.profile.barangayCode || "",
      birthDate: data.profile.birthDate || "",
      bloodType: data.profile.bloodType || "",
      city: data.profile.city || "",
      cityCode: data.profile.cityCode || "",
      conditions: data.profile.conditions || "",
      contactNumber: data.profile.contactNumber || "",
      contactPhone: data.profile.contactPhone || "",
      email: data.profile.email || session.email,
      fullName: data.profile.fullName || "",
      gender: data.profile.gender || "",
      houseNumber: data.profile.houseNumber || "",
      landmark: data.profile.landmark || "",
      mobileNumber: data.profile.mobileNumber || "",
      normalizedEmail: data.profile.normalizedEmail || session.email.trim().toLowerCase(),
      patientNumber: data.profile.patientNumber || "",
      phone: data.profile.phone || "",
      phoneDigits: data.profile.phoneDigits || "",
      province: data.profile.province || "",
      provinceCode: data.profile.provinceCode || "",
      profilePhotoPath: profilePhotoPathFrom(data.profile, data.user),
      profilePhotoUrl: profilePhotoUrlFrom(data.profile, data.user),
      profilePicturePath: data.profile.profilePicturePath || data.profile.profilePhotoPath || "",
      profilePictureUrl:
        data.profile.profilePictureUrl ||
        data.profile.profilePhotoUrl ||
        data.profile.photoURL ||
        data.profile.avatarUrl ||
        "",
      street: data.profile.street || "",
      village: data.profile.village || "",
      userId: session.uid,
      zipCode: data.profile.zipCode || "",
    });
  }, [data?.profile, data?.user, session]);

  const patientName = useMemo(() => {
    const savedName = [data?.profile?.fullName, data?.user?.fullName]
      .find((name) => typeof name === "string" && name.trim());
    return typeof savedName === "string" ? savedName.trim() : "Patient";
  }, [data?.profile?.fullName, data?.user?.fullName]);
  const currentProfilePhotoUrl = useMemo(
    () => profilePhotoUrlFrom(profileForm, data?.user),
    [data?.user, profileForm],
  );
  const tawkChatConfig = useMemo(() => getTawkChatConfig(), []);

  const nextAppointment = useMemo(
    () =>
      (data?.appointments || []).find((appointment) =>
        ["pending", "confirmed", "reschedule_requested"].includes(
          appointment.status || "pending",
        ),
      ),
    [data?.appointments],
  );
  const activeQueue = useMemo(
    () =>
      (data?.queue || []).find((entry) =>
        ["waiting", "called", "in_service"].includes(entry.status || "waiting"),
      ),
    [data?.queue],
  );

  function closeMedicalForm() {
    recordsStepRef.current = 0;
    recordsLeaveRequestRef.current = null;
    medicalHistoryDetailBackRef.current = null;
    medicalHistoryReturnRef.current = null;
    medicalHistoryRecordIdRef.current = null;
    setRecordsResumeStep(0);
    setRecordsFormOpen(false);
    setRecordsSavedFormOpen(false);
    setOpenLatestRecordForEdit(false);
  }

  function openScreen(nextScreen: Screen, draftConfirmed = false) {
    if (!draftConfirmed && screen === "records" && nextScreen !== "records" && recordsLeaveRequestRef.current) {
      recordsLeaveRequestRef.current(() => openScreen(nextScreen, true));
      return;
    }
    // Keep old shortcuts and notification links useful, but never reopen the
    // removed booking or rescheduling editors.
    if (["appointments", "reschedule", "schedule", "queue"].includes(nextScreen)) nextScreen = "dashboard";
    setProfileDetailsOpen(false);
    if (nextScreen !== "reschedule") setRescheduleTarget(null);
    // Keep the notification's return path through the schedule/reschedule flow.
    if (nextScreen !== "schedule" && nextScreen !== "reschedule") {
      scheduleNotificationReturnRef.current = null;
    }
    if (nextScreen === "privacyPolicy" || nextScreen === "termsAndConditions" || (nextScreen === "chat" && screen !== "privacyPolicy" && screen !== "termsAndConditions")) {
      assistantPrivacyReturnRef.current = null;
    }
    if (nextScreen !== screen) {
      previousScreenRef.current = screen;
    }
    if (nextScreen !== "records") closeMedicalForm();
    if (nextScreen !== "appointments") {
      bookingStepRef.current = 0;
      setBookingResumeStep(0);
    }
    if (nextScreen !== "records" && nextScreen !== "chat") {
      assistantMedicalRecordReturnRef.current = null;
      assistantConversationResumeRef.current = null;
    }
    setScheduleHistoryOpen(false);
    setScreen(nextScreen);
  }

  function handleProfileDetailsVisibleChange(visible: boolean) {
    if (!visible) Keyboard.dismiss();
    setProfileDetailsOpen(visible);
  }

  function requestProfileDetailsBack() {
    if (profileDetailsBackRequestRef.current) profileDetailsBackRequestRef.current();
    else handleProfileDetailsVisibleChange(false);
  }

  useEffect(() => {
    profileScrollPatientRef.current = session?.uid;
    profileScrollOffsetRef.current = 0;
  }, [session?.uid]);

  function openMedicalHistory() {
    recordsStepRef.current = 0;
    setRecordsResumeStep(0);
    setOpenLatestRecordForEdit(false);
    setRecordsSavedFormOpen(false);
    if (screen === "notifications") {
      medicalHistoryNotificationsReturnRef.current = previousScreenRef.current === "notifications"
        ? "dashboard"
        : previousScreenRef.current;
    }
    medicalHistoryReturnRef.current = screen === "records" ? medicalHistoryReturnRef.current || "records" : screen === "notifications" ? "notifications" : "profile";
    medicalHistoryRecordIdRef.current = null;
    setRecordsFormOpen(true);
    openScreen("records");
  }

  function returnFromMedicalHistory() {
    // The same top arrow and Android Back first leave the record, not History.
    if (medicalHistoryDetailBackRef.current) {
      medicalHistoryDetailBackRef.current();
      return;
    }
    const returnScreen = medicalHistoryReturnRef.current || "profile";
    closeMedicalForm();
    if (returnScreen === "notifications") {
      previousScreenRef.current = medicalHistoryNotificationsReturnRef.current;
    }
    setScreen(returnScreen);
  }

  function openMedicalRecordsFromHistory() {
    Keyboard.dismiss();
    closeMedicalForm();
    medicalHistoryNotificationsReturnRef.current = "dashboard";
    openScreen("records");
  }

  useEffect(() => {
    if (screen !== "records" || !medicalHistoryReturnRef.current) return undefined;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      returnFromMedicalHistory();
      return true;
    });
    return () => subscription.remove();
  }, [screen, recordsFormOpen]);

  function closeNotificationScreen() {
    const previousScreen =
      previousScreenRef.current && previousScreenRef.current !== "notifications"
        ? previousScreenRef.current
        : "dashboard";
    setScreen(previousScreen);
  }

  function closeSchedule() {
    const notificationReturn = scheduleNotificationReturnRef.current;
    if (notificationReturn && notificationReturn.patientId === session?.uid) {
      openScreen("notifications");
      // Preserve where Notifications was opened so its own Back cannot loop.
      previousScreenRef.current = notificationReturn.returnScreen;
      return;
    }
    if (scheduleHistoryOpen) {
      setScheduleHistoryOpen(false);
      return;
    }
    openScreen(["dashboard", "profile"].includes(previousScreenRef.current) ? previousScreenRef.current : "dashboard");
  }

  const signupPasswordChecks = useMemo(
    () => passwordChecks(signupForm.password, signupForm.confirmPassword),
    [signupForm.password, signupForm.confirmPassword],
  );
  const resetPasswordChecks = useMemo(
    () => passwordChecks(resetForm.password, resetForm.confirmPassword),
    [resetForm.password, resetForm.confirmPassword],
  );

  async function loadFreshPatientData(activeSession: Session, isCurrent: () => boolean) {
    try {
      return {
        patientData: await loadPatientData(activeSession, isCurrent),
        session: activeSession,
      };
    } catch (error) {
      if (!isAuthSessionError(error) || !isCurrent()) throw error;

      const refreshedSession = await refreshFirebaseSession(activeSession);
      return {
        patientData: await loadPatientData(refreshedSession, isCurrent),
        session: refreshedSession,
      };
    }
  }

  async function refreshData(activeSession = session, silent = false, forceTokenRefresh = false) {
    if (!activeSession || sessionRef.current?.uid !== activeSession.uid || passwordChangePendingRef.current) return;
    return refreshCoordinator.request(async (requestIsCurrent) => {
      const isCurrent = () => requestIsCurrent() && !passwordChangePendingRef.current && sessionRef.current?.uid === activeSession.uid &&
        (Platform.OS === "web" || !pinGateRef.current);
      if (!isCurrent()) return;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setSyncStatus("syncing");
      setSyncMessage("Updating live data...");
      try {
        const currentSession = sessionRef.current || activeSession;
        const sessionToRead = forceTokenRefresh ? await refreshFirebaseSession(currentSession) : currentSession;
        if (!isCurrent()) return;
        const { patientData, session: nextSession } = await loadFreshPatientData(sessionToRead, isCurrent);
        if (!isCurrent()) return;
        if (nextSession.idToken !== sessionRef.current?.idToken || nextSession.refreshToken !== sessionRef.current?.refreshToken) {
          sessionRef.current = nextSession;
          setSession((current) => (current?.uid === nextSession.uid ? nextSession : current));
          await enqueueAuthStorage(() => saveAuthSession(nextSession));
          if (!isCurrent()) return;
        }
        setData(patientData);
        setLastSyncedAt(patientData.cachedAt || new Date().toISOString());
        setSyncMessage("Connected to clinic data");
        setSyncStatus("live");
      } catch (error) {
        if (!isCurrent()) return;
        if (isAuthSessionError(error)) {
          sendToLoginForExpiredSession();
          await enqueueAuthStorage(clearAuthSession);
          await removeCache(patientDataCacheKey(activeSession.uid));
          return;
        }
        const cachedData = await loadCachedPatientData(activeSession);
        if (!isCurrent()) return;
        if (cachedData) {
          setData((current) => current && String(current.cachedAt || "") >= String(cachedData.cachedAt || "") ? current : cachedData);
          setLastSyncedAt(cachedData.cachedAt || "");
          setSyncMessage("Showing saved mobile data - reconnecting");
          setSyncStatus("cached");
        } else {
          setSyncMessage("Waiting for connection");
          setSyncStatus("offline");
          if (!silent) showError(error);
        }
      } finally {
        if (isCurrent()) { setRefreshing(false); setLoading(false); }
      }
    });
  }

  async function saveProfileDetails(profile: Partial<PatientProfile>) {
    const activeSession = sessionRef.current;
    if (!activeSession) throw new Error("Please sign in again before saving your profile.");
    const generation = authGenerationRef.current;
    const isCurrent = () => generation === authGenerationRef.current && sessionRef.current?.uid === activeSession.uid;

    const savedFields: PatientProfile = {
      ...profile,
      email: activeSession.email,
      normalizedEmail: activeSession.email.trim().toLowerCase(),
      userId: activeSession.uid,
    };
    await updateProfile(activeSession, savedFields);
    if (!isCurrent()) {
      throw new Error("Your session has changed. Please sign in again to view your profile.");
    }
    refreshCoordinator.invalidate();
    setProfileForm((current) => isCurrent() ? { ...current, ...savedFields } : current);
    setData((current) => current && isCurrent()
      ? {
        ...current,
        profile: { ...(current.profile || { userId: activeSession.uid }), ...savedFields },
      }
      : current);
    void refreshData(activeSession, true);
  }

  function acknowledgeAuthenticatorNotice() {
    markAuthenticatorNoticeSeen();
    const activeSession = sessionRef.current;
    if (!activeSession || activeSession.uid !== session?.uid) return;
    const generation = authGenerationRef.current;
    // This partial write acknowledges a feature notice only. It must never
    // toggle MFA or overwrite the patient's saved personal/address fields.
    void updateProfile(activeSession, { authenticatorNoticeSeen: true }).then(() => {
      if (generation !== authGenerationRef.current || sessionRef.current?.uid !== activeSession.uid) return;
      setProfileForm(current => current.userId === activeSession.uid ? { ...current, authenticatorNoticeSeen: true } : current);
      setData(current => current?.profile?.userId === activeSession.uid
        ? { ...current, profile: { ...current.profile, authenticatorNoticeSeen: true } } : current);
    }).catch(() => undefined); // The existing local acknowledgment is retained offline.
  }

  async function toggleRememberMe() {
    const nextRememberMe = !rememberMe;
    const email = loginForm.email.trim().toLowerCase();
    setRememberMe(nextRememberMe);
    setRememberedEmail(nextRememberMe ? email : "");

    await writeCache<RememberedLogin>(REMEMBERED_LOGIN_KEY, {
      email: nextRememberMe ? email : "",
      enabled: nextRememberMe,
    });
  }

  function resetOtpState() {
    setOtpForm(emptyOtpForm());
    setOtpSession(null);
    setOtpSeconds(0);
    otpResendAtRef.current = 0;
    setOtpResendSeconds(0);
  }

  function finishSignupSuccess() {
    setSignupSuccessMessage("");
    switchAuthMode("login", signupForm.email);
  }

  function switchAuthMode(nextMode: "login" | "signup" | "reset", loginEmail = "") {
    Keyboard.dismiss();
    const emailToPrefill = loginEmail.trim().toLowerCase() ||
      (rememberMe ? rememberedEmail || loginForm.email.trim().toLowerCase() : "");
    const nextLoginForm = nextMode === "login"
      ? { ...emptyLoginForm(), email: emailToPrefill }
      : emptyLoginForm();

    setAuthError("");
    setAuthNoticesAccepted(false);
    setLoginForm(nextLoginForm);
    setSignupForm(emptySignupForm());
    setSignupFullNameTouched(false);
    setSignupEmailTouched(false);
    setSignupPhoneTouched(false);
    // Keep password recovery separate from login input; the reset flow should
    // only advance after the patient enters an email there and taps Send OTP.
    setResetForm(emptyResetForm());
    setResetStep("email");
    setResetChallengeToken("");
    setResetVerifiedToken("");
    resetExpiryRef.current = 0;
    setResetExpirySeconds(0);
    resetOtpState();
    setPendingGoogleSession(null);
    setGoogleProfileForm({ email: "", fullName: "", phone: "" });
    setGoogleProfileErrors({});
    setAuthMode(nextMode);
  }

  async function finishPatientSignIn(nextSession: Session) {
    if (Platform.OS !== "web") {
      // This is a returning, authenticated patient, not a new registration.
      // Account-linked PINs survive uninstall/clear-data. Never interpret a
      // missing device cache as permission to replace an existing account PIN.
      // Persist the authenticated session before showing the PIN gate so an
      // Android process killed from Recents can restore directly to this gate.
      // The zero activity marker prevents a cold start from skipping this PIN.
      await enqueueAuthStorage(async () => {
        await saveAuthSession(nextSession);
        await SecureStore.setItemAsync(PRIVATE_LAST_ACTIVE_KEY, "0", privateStoreOptions);
      });
      lastPatientActivityPersistedRef.current = 0;
      showPinGate({ kind: "unlock", email: nextSession.email, session: nextSession });
      setLoginForm(current => ({ ...current, password: "" }));
      return;
    }
    await activatePatientSession(nextSession);
  }

  async function activatePatientSession(nextSession: Session) {
    const generation = authGenerationRef.current;
    restoredPatientUidRef.current = null;
    if (Platform.OS !== "web") {
      const previousUid = sessionRef.current?.uid;
      const unlockedAt = Date.now();
      sessionRef.current = nextSession;
      lastPatientActivityRef.current = unlockedAt;
      lastPatientActivityPersistedRef.current = unlockedAt;
      if (previousUid !== nextSession.uid) setData(null);
      setSession(nextSession);
      resetPatientWorkspace();
      // Open Home as soon as the PIN is verified. Keep persistence and cache
      // reads ordered in the background so logout can still clear the session
      // after any pending write finishes.
      void enqueueAuthStorage(async () => {
        await saveAuthSession(nextSession);
        await SecureStore.setItemAsync(PRIVATE_LAST_ACTIVE_KEY, String(unlockedAt), privateStoreOptions);
      }).catch((error) => {
        console.warn("Unable to save the patient session on this device.", error);
      });
      void loadCachedPatientData(nextSession).then((cachedData) => {
        if (generation !== authGenerationRef.current || sessionRef.current?.uid !== nextSession.uid || !cachedData) return;
        setData(cachedData);
        setLastSyncedAt(cachedData.cachedAt || "");
        setSyncMessage("Showing saved mobile data");
        setSyncStatus("cached");
      }).catch(() => undefined);
      return;
    }

    await enqueueAuthStorage(() => saveAuthSession(nextSession));
    const cachedData = await loadCachedPatientData(nextSession);
    if (generation !== authGenerationRef.current) return;
    if (cachedData) {
      setData(cachedData);
      setLastSyncedAt(cachedData.cachedAt || "");
      setSyncMessage("Showing saved mobile data");
      setSyncStatus("cached");
    }
    sessionRef.current = nextSession;
    lastPatientActivityRef.current = Date.now();
    setSession(nextSession);
    resetPatientWorkspace();
  }

  async function submitPatientPin(pin: string) {
    if (pinSubmissionRef.current) throw new Error("Please wait. Your previous PIN request is still finishing.");
    pinSubmissionRef.current = true;
    try {
      await completePatientPin(pin);
    } finally {
      pinSubmissionRef.current = false;
    }
  }

  function resetPatientWorkspace() {
    // Session transitions bypass the form's leave prompt. Its draft lifecycle
    // is handled independently by the caller.
    openScreen("dashboard", true);
    previousScreenRef.current = "dashboard";
    medicalHistoryNotificationsReturnRef.current = "dashboard";
    assistantPrivacyReturnRef.current = null;
    setRecordsExaminationType("smape");
    setClinicalRecordDetailUid(null);
    setAppointmentSuccessVisible(false);
    setLogoutConfirmVisible(false);
    setCancelTarget(null);
    setTawkBubbleOpen(false);
    setHumanSupportBubbleOpen(false);
    setTawkPromptVisible(false);
    tawkBubbleProgress.stopAnimation();
    tawkBubbleProgress.setValue(0);
  }

  async function completePatientPin(pin: string) {
    const gate = pinGateRef.current;
    if (!gate) return;
    const generation = authGenerationRef.current;
    if (gate.kind === "unlock") {
      if (!gate.session) throw new Error("Please log in again.");
      const unlockAttempt = pinUnlockAttemptRef.current;
      await accountPinAccess.unlock(gate.session, pin);
      if (generation !== authGenerationRef.current || unlockAttempt !== pinUnlockAttemptRef.current) return;
      const active = sessionRef.current;
      if (active?.uid === gate.session.uid) {
        // This is the normal idle-lock path: the patient is already signed in,
        // so reveal Home after the account PIN check succeeds.
        const unlockedAt = Date.now();
        lastPatientActivityRef.current = unlockedAt;
        resetPatientWorkspace();
        showPinGate(null);
        persistPatientActivity(unlockedAt, true);
        return;
      }
      await activatePatientSession(gate.session);
      if (generation === authGenerationRef.current) showPinGate(null);
      return;
    }

    // Remember successful account creation in memory if secure storage fails,
    // so retrying the PIN does not create a second account or resend email.
    let created = pinCreatedSessionRef.current || gate.session;
    if (gate.kind === "emailSignup" && !created) {
      try {
        created = await signUp(signupForm.fullName.trim(), signupForm.email.trim(), signupForm.password,
          signupForm.phone.trim(), gate.registrationToken);
      } catch (error) {
        const nextStep = patientSignupLoginMessage(error);
        if (!nextStep) throw error;
        if (generation !== authGenerationRef.current) return;
        showPinGate(null);
        switchAuthMode("login", gate.email);
        setAuthError(nextStep);
        return;
      }
      if (generation !== authGenerationRef.current) return;
      pinCreatedSessionRef.current = created;
    } else if (gate.kind === "googleSignup" && !pinCreatedSessionRef.current) {
      if (!gate.session) throw new Error("Please sign in with Google again.");
      created = await completeGooglePatientProfile(gate.session, {
        fullName: googleProfileForm.fullName.trim(), phone: googleProfileForm.phone.trim(),
      });
      if (generation !== authGenerationRef.current) return;
      pinCreatedSessionRef.current = created;
    }
    if (!created || generation !== authGenerationRef.current) return;
    if (gate.kind === "pinRecovery") {
      await accountPinAccess.recover(created, pin, pinResetTokenRef.current);
    } else {
      await accountPinAccess.enroll(created, pin);
    }
    if (generation !== authGenerationRef.current) return;
    if (gate.kind === "emailSignup" || gate.kind === "googleSignup") {
      if (gate.kind === "googleSignup") await enqueueAuthStorage(() => saveAuthSession(created));
      setPinSuccess("Your account was created successfully. Your 6-digit PIN is ready.");
      setSignupForm(current => ({ ...current, password: "", confirmPassword: "" }));
    } else if (gate.kind === "pinRecovery") {
      // Keep the OTP-verified account for PIN login, including after a cold
      // restart. Mark it locked before saving the new session so a partial
      // storage failure cannot reuse the previous Home activity timestamp.
      await enqueueAuthStorage(async () => {
        if (generation !== authGenerationRef.current) return;
        if (Platform.OS !== "web") {
          await SecureStore.setItemAsync(PRIVATE_LAST_ACTIVE_KEY, "0", privateStoreOptions);
        }
        if (generation !== authGenerationRef.current) return;
        await saveAuthSession(created);
      });
      if (generation !== authGenerationRef.current) return;
      // Replace any idle-locked session only after the new PIN is entered;
      // unlock must use the fresh tokens returned by email verification.
      refreshCoordinator.invalidate();
      sessionRef.current = null;
      setSession(null);
      setData(null);
      lastPatientActivityRef.current = 0;
      lastPatientActivityPersistedRef.current = 0;
      pinCreatedSessionRef.current = created;
      pinResetTokenRef.current = "";
      setPinSuccess("Your PIN was successfully changed.");
    } else {
      // Setup follows a fresh password/Google sign-in. The matching confirmation
      // has already proved this PIN; do not ask the patient to enter it again.
      await activatePatientSession(created);
      if (generation === authGenerationRef.current) showPinGate(null);
    }
  }

  function finishPinAccountSuccess() {
    const gate = pinGateRef.current;
    const created = pinCreatedSessionRef.current;
    setPinSuccess("");
    pinCreatedSessionRef.current = null;
    setPendingGoogleSession(null);
    resetOtpState();
    if (gate?.kind === "pinRecovery" && created) {
      showPinGate({ kind: "unlock", email: created.email, session: created });
    } else if (gate?.kind === "googleSignup" && created) {
      showPinGate({ kind: "unlock", email: created.email, session: created });
      setAuthNoticesAccepted(false);
      setGoogleProfileForm({ email: "", fullName: "", phone: "" });
    } else {
      showPinGate(null);
      switchAuthMode("login", gate?.email || "");
    }
  }

  async function recoverPatientPin() {
    const gate = pinGateRef.current;
    setPinRecoveryProvider(gate?.session?.authProviderId || sessionRef.current?.authProviderId || "password");
    setPinRecoveryEmail(gate?.email || gate?.session?.email || sessionRef.current?.email || "");
    setPinRecoveryOpen(true);
  }

  async function changeSignedInPassword(current: string, next: string, confirm: string, verification: PatientPasswordChangeProof) {
    const active = sessionRef.current;
    if (!active || logoutPendingRef.current || passwordChangePendingRef.current) throw new Error("Please sign in again before changing your password.");
    const generation = authGenerationRef.current;
    passwordChangePendingRef.current = true;
    refreshCoordinator.invalidate();
    setLoading(false); setRefreshing(false);
    try {
      const updated = await changePatientPassword(active, current, next, confirm, verification);
      if (generation !== authGenerationRef.current) throw new Error("Your password was changed. Please sign in again using your new password.");
      await acceptChangedPassword(updated);
    } finally { passwordChangePendingRef.current = false; }
  }

  async function changeAuthenticatorSettings(work: (active: Session) => Promise<AuthenticatorChange>): Promise<AuthenticatorChange> {
    const active = sessionRef.current;
    if (!active || logoutPendingRef.current || passwordChangePendingRef.current) throw new Error("Sign in again before changing your security settings.");
    const generation = authGenerationRef.current;
    passwordChangePendingRef.current = true;
    refreshCoordinator.invalidate(); setLoading(false); setRefreshing(false);
    try {
      const result = await work(active);
      if (generation !== authGenerationRef.current || sessionRef.current?.uid !== active.uid || logoutPendingRef.current) throw new Error("Your security settings changed. Sign in again to continue.");
      if (result.session.uid !== active.uid || result.session.authProviderId !== (active.authProviderId || "password")) throw new Error("The security update belongs to a different account. Sign in again.");
      refreshCoordinator.invalidate(); sessionRef.current = result.session; setSession(result.session);
      if (pinGateRef.current?.session?.uid === active.uid) showPinGate({ ...pinGateRef.current, session: result.session });
      try {
        await enqueueAuthStorage(async () => {
          if (generation === authGenerationRef.current && !logoutPendingRef.current && sessionRef.current?.uid === active.uid) await saveAuthSession(result.session);
        });
      } catch { result.warning = "Your security setting is saved, but this phone could not save its new sign-in. Keep your recovery codes and sign in again."; }
      return result;
    } finally { passwordChangePendingRef.current = false; }
  }

  async function acceptChangedPassword(nextSession: Session) {
    if (sessionRef.current?.uid !== nextSession.uid || logoutPendingRef.current) {
      throw new Error("Your password was changed. Please sign in again using your new password.");
    }
    // An old in-flight refresh must not overwrite the replacement tokens or
    // sign out this account after its previous refresh token was revoked.
    refreshCoordinator.invalidate();
    setLoading(false); setRefreshing(false);
    sessionRef.current = nextSession;
    setSession(nextSession);
    if (pinGateRef.current?.session?.uid === nextSession.uid) {
      showPinGate({ ...pinGateRef.current, session: nextSession });
    }
    try {
      await enqueueAuthStorage(async () => {
        if (sessionRef.current?.uid !== nextSession.uid || logoutPendingRef.current) return;
        await saveAuthSession(nextSession);
      });
    } catch {
      throw new Error("Your password was changed, but this phone could not save the updated login. Please sign in again using your new password.");
    }
  }

  function completePatientPinRecoveryVerification(result: PatientPinRecoverySession) {
    // Email OTP proves control of this registered patient account. Keep the
    // one-use reset grant in memory only, never in persisted session storage.
    const { pinResetToken, ...nextSession } = result;
    pinResetTokenRef.current = pinResetToken || "";
    pinCreatedSessionRef.current = nextSession;
    setPinRecoveryEmail("");
    setPinRecoveryOpen(false);
    showPinGate({ kind: "pinRecovery", email: nextSession.email, session: nextSession });
  }

  async function continueAfterGoogleProfileSuccess() {
    if (!googleProfileCompletedSession || loading) return;
    setLoading(true);
    setAuthError("");
    try {
      await finishPatientSignIn(googleProfileCompletedSession);
      setGoogleProfileCompletedSession(null);
      setGoogleProfileForm({ email: "", fullName: "", phone: "" });
    } catch (error) {
      setAuthError(friendlyErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function startGoogleSignIn() {
    if (loading || authActionRef.current || googleAuthLoading || googleSignInPendingRef.current || logoutPendingRef.current) return;
    setAuthError("");

    if (Platform.OS === "web") {
      setAuthError("Google sign-in is available in the Alphastar mobile app. Use your email and password on web.");
      return;
    }

    const { webClientId, iosClientId } = googleSignInConfig;
    if (!webClientId) {
      setAuthError("Google sign-in is unavailable in this version of the app. Please use email and password for now.");
      return;
    }

    Keyboard.dismiss();
    const generation = authGenerationRef.current;
    googleSignInPendingRef.current = true;
    setLoading(true);
    setGoogleAuthLoading(true);
    let googleSignInModule: typeof import("@react-native-google-signin/google-signin") | null = null;
    try {
      googleSignInModule = getNativeGoogleSignIn();
      if (!googleSignInModule) {
        setAuthError(googleSignInBuildRequiredMessage);
        return;
      }
      const { GoogleSignin } = googleSignInModule;
      GoogleSignin.configure({
        webClientId,
        ...(iosClientId ? { iosClientId } : {}),
      });
      if (Platform.OS === "android") {
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      }
      // Always let the patient choose an account, including after a cancelled
      // profile setup or a rejected login that left Google's selection cached.
      await GoogleSignin.signOut();
      // This opens Google's external account chooser from the public login
      // screen. Don't flash the app's privacy/logo cover over that screen when
      // Android reports the chooser transition as inactive/background.
      setGooglePickerSuppressed(true);
      const response = await GoogleSignin.signIn();
      if (response.type === "cancelled") return;

      const googleIdToken = response.data.idToken || (await GoogleSignin.getTokens()).idToken;
      const email = response.data.user.email.trim();
      if (!googleIdToken || !email) {
        throw new Error("Google did not return a secure sign-in token. Please try again.");
      }

      if (generation !== authGenerationRef.current) return;
      const result = await signInPatientWithGoogleCredential(googleIdToken);
      if (generation !== authGenerationRef.current) return;
      setAuthNoticesAccepted(false);
      if (result.requiresProfile) {
        setPendingGoogleSession(result.session);
        setGoogleProfileForm({ email: result.session.email, fullName: "", phone: result.phone });
        setGoogleProfileErrors({});
        setAuthMode("googleProfile");
      } else {
        await finishPatientSignIn(result.session);
      }
    } catch (error) {
      if (generation !== authGenerationRef.current) return;
      if (error instanceof PatientAuthenticatorRequired) {
        setLoginForm(current => ({ ...current, password: "" }));
        setPendingAuthenticator(error.challenge);
        return;
      }
      if (googleSignInModule?.isErrorWithCode(error) && error.code === googleSignInModule.statusCodes.SIGN_IN_CANCELLED) return;
      if (googleSignInModule?.isErrorWithCode(error) && error.code === googleSignInModule.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        setAuthError("Google Play Services is unavailable. Update it or sign in with email and password.");
      } else {
        const errorText = error instanceof Error ? error.message.toUpperCase() : String(error).toUpperCase();
        if (errorText.includes("RNGOOGLESIGNIN") || errorText.includes("TURBOMODULEREGISTRY") || errorText.includes("NATIVE MODULE") || errorText.includes("RUNTIME NOT READY")) {
          setAuthError(googleSignInBuildRequiredMessage);
        } else if (errorText.includes("DEVELOPER_ERROR")) {
          setAuthError("Google sign-in setup is incomplete. Check the OAuth client IDs and Android signing certificate in Firebase.");
        } else {
          setAuthError(friendlyErrorMessage(error));
        }
      }
    } finally {
      // Release the cover immediately only if the chooser did not take the
      // app out of the foreground. Otherwise AppState clears both covers
      // together when Android returns to Alphastar.
      if (appStateRef.current === "active") {
        setGooglePickerSuppressed(false);
        setPrivacyCovered(false);
      }
      googleSignInPendingRef.current = false;
      setGoogleAuthLoading(false);
      setLoading(false);
    }
  }

  function cancelGoogleProfileCompletion() {
    if (loading || authActionRef.current) return;
    setPendingGoogleSession(null);
    setGoogleProfileForm({ email: "", fullName: "", phone: "" });
    setGoogleProfileErrors({});
    setAuthNoticesAccepted(false);
    setAuthError("");
    setAuthMode("login");
  }

  useEffect(() => {
    if (authMode !== "googleProfile" || pinGate || session) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      cancelGoogleProfileCompletion();
      return true;
    });
    return () => subscription.remove();
  }, [authMode, loading, pinGate, session]);

  async function submitGoogleProfileCompletion() {
    if (loading) return;
    if (!authNoticesAccepted) {
      setAuthError("Agree to the Terms and Conditions and acknowledge the Privacy Policy to continue.");
      return;
    }
    const fullName = googleProfileForm.fullName.trim();
    const phone = googleProfileForm.phone.trim();
    const phoneError = registrationPhoneError(phone);
    const errors: { fullName?: string; phone?: string } = {};

    if (!fullName) errors.fullName = "This field is required.";
    else if (fullName.toLowerCase() === "patient") errors.fullName = "Enter your full name.";
    if (phoneError) errors.phone = phoneError;

    setGoogleProfileErrors(errors);
    setAuthError("");
    if (Object.keys(errors).length) return;
    if (!pendingGoogleSession) {
      setAuthMode("login");
      setAuthError("Your Google sign-in expired. Please try again.");
      return;
    }

    if (Platform.OS !== "web") {
      pinCreatedSessionRef.current = null;
      showPinGate({ kind: "googleSignup", email: pendingGoogleSession.email, session: pendingGoogleSession });
      return;
    }

    setLoading(true);
    try {
      const completedSession = await completeGooglePatientProfile(pendingGoogleSession, { fullName, phone });
      setPendingGoogleSession(null);
      setGoogleProfileErrors({});
      setAuthNoticesAccepted(false);
      setGoogleProfileCompletedSession(completedSession);
    } catch (error) {
      setAuthError(friendlyErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function openSignupOtp(showAlert = false) {
    if (!authNoticesAccepted) {
      setAuthError("Agree to the Terms and Conditions and acknowledge the Privacy Policy to continue.");
      return;
    }

    const email = signupForm.email.trim();
    const fullName = signupForm.fullName.trim();
    const phone = signupForm.phone.trim();
    setSignupFullNameTouched(true);
    setSignupEmailTouched(true);
    setSignupPhoneTouched(true);
    if (signupFullNameError(fullName) || signupEmailError(email) || registrationPhoneError(phone)) return;

    setAuthError("");
    setLoading(true);
    try {
      const result = await requestPatientSignupCode({ email, fullName, phone });
      const expiresAtTime = result.expiresAt ? new Date(result.expiresAt).getTime() : NaN;
      setOtpForm({ otp: "" });
      setOtpSession({
        challengeToken: result.challengeToken,
        email,
        expiresAt: result.expiresAt,
        message: result.message,
        purpose: "signup",
      });
      otpExpiryRef.current = Number.isFinite(expiresAtTime) ? expiresAtTime : Date.now() + 600000;
      otpResendAtRef.current = Date.now() + Math.max(
        MIN_OTP_RESEND_SECONDS,
        Math.ceil(Number(result.resendAfterSeconds) || MIN_OTP_RESEND_SECONDS),
      ) * 1000;
      setOtpSeconds(Math.max(0, Math.ceil((otpExpiryRef.current - Date.now()) / 1000)));
      setOtpResendSeconds(Math.max(0, Math.ceil((otpResendAtRef.current - Date.now()) / 1000)));
      setAuthMode("otp");
      if (showAlert) setOtpSentMessage(`A 6-digit OTP has been sent to ${email}. Check your inbox or spam folder, then enter the code to continue.`);
    } catch (error) {
      setAuthError(patientSignupLoginMessage(error) || friendlyErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function resendPatientPasswordResetOtp() {
    if (loading || otpResendSeconds > 0 || resetStep !== "code") return;

    const email = resetForm.email.trim().toLowerCase();
    if (!email) {
      setAuthError("Enter your patient account email to request a new code.");
      return;
    }

    setAuthError("");
    setLoading(true);
    try {
      const requestedAt = Date.now();
      const result = await requestPatientPasswordResetCode(email);
      const expiresAt = expiryTimestamp(result.expiresAt, result.expiresIn, requestedAt);
      const resendAfterSeconds = Math.max(
        MIN_OTP_RESEND_SECONDS,
        Math.ceil(Number(result.resendAfterSeconds) || MIN_OTP_RESEND_SECONDS),
      );
      resetExpiryRef.current = expiresAt;
      setResetExpirySeconds(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
      setResetChallengeToken(result.challengeToken);
      setResetVerifiedToken("");
      setResetForm((current) => ({ ...current, code: "" }));
      otpResendAtRef.current = Date.now() + resendAfterSeconds * 1000;
      setOtpResendSeconds(resendAfterSeconds);
      setOtpSentMessage(`A new 6-digit OTP has been sent to ${email}. Check your inbox or spam folder, then enter the code to continue.`);
    } catch (error) {
      setAuthError(friendlyErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function runAuthAction(action: "submit" | "resend", run: () => Promise<void>) {
    if (loading || authActionRef.current || googleSignInPendingRef.current || logoutPendingRef.current) return;
    authActionRef.current = true;
    setAuthAction(action);
    try {
      await run();
    } finally {
      authActionRef.current = false;
      setAuthAction(null);
    }
  }

  async function submitAuth() {
    setAuthError("");

    if (authMode === "reset") {
      const email = resetForm.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setAuthError("Enter your registered patient email.");
        return;
      }

      if (resetStep !== "email" && resetExpiryRef.current > 0 && Date.now() >= resetExpiryRef.current) {
        setAuthError(resetStep === "code"
          ? "This OTP expired. Request a new code to continue."
          : "Your password reset session expired. Request a new code to continue.");
        return;
      }

      if (resetStep === "code" && !/^\d{6}$/.test(resetForm.code)) {
        setAuthError("Enter the complete 6-digit code from your email.");
        return;
      }

      if (resetStep === "password") {
        if (resetForm.password.length > 128 || !passwordRules.every((rule) => rule.test(resetForm.password))) {
          setAuthError("Use 8–128 characters with uppercase, lowercase, a number, and a special character.");
          return;
        }
        if (resetForm.password !== resetForm.confirmPassword) {
          setAuthError("Passwords do not match.");
          return;
        }
      }

      setLoading(true);
      try {
        if (resetStep === "email") {
          const requestedAt = Date.now();
          const result = await requestPatientPasswordResetCode(email);
          const expiresAt = expiryTimestamp(result.expiresAt, result.expiresIn, requestedAt);
          const resendAfterSeconds = Math.max(
            MIN_OTP_RESEND_SECONDS,
            Math.ceil(Number(result.resendAfterSeconds) || MIN_OTP_RESEND_SECONDS),
          );
          resetExpiryRef.current = expiresAt;
          setResetExpirySeconds(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
          setResetChallengeToken(result.challengeToken);
          setResetForm((current) => ({ ...current, code: "", email }));
          otpResendAtRef.current = Date.now() + resendAfterSeconds * 1000;
          setOtpResendSeconds(resendAfterSeconds);
          setResetStep("code");
          setOtpSentMessage(`OTP sent successfully to ${email}. Please check your email or spam folder, then enter the 6-digit code here.`);
        } else if (resetStep === "code") {
          const result = await verifyPatientPasswordResetCode({
            challengeToken: resetChallengeToken,
            code: resetForm.code,
            email,
          });
          const expiresAt = expiryTimestamp(result.resetTokenExpiresAt);
          resetExpiryRef.current = expiresAt;
          setResetExpirySeconds(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
          setResetVerifiedToken(result.resetToken);
          setResetStep("password");
        } else {
          await confirmPatientPasswordReset({
            confirmPassword: resetForm.confirmPassword,
            email,
            password: resetForm.password,
            resetToken: resetVerifiedToken,
          });
          switchAuthMode("login");
          setResetSuccessMessage("Password updated. Sign in with your new password.");
        }
      } catch (error) {
        setAuthError(friendlyErrorMessage(error));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (authMode === "otp") {
      const code = otpForm.otp.trim();
      const phoneError = registrationPhoneError(signupForm.phone);
      if (phoneError) {
        setSignupPhoneTouched(true);
        setAuthMode("signup");
        return;
      }

      if (!otpSession?.challengeToken) {
        setAuthError("Please request a new OTP before continuing.");
        return;
      }

      if (otpSeconds <= 0) {
        setAuthError("This OTP expired. Please request a new OTP.");
        return;
      }

      if (!/^\d{6}$/.test(code)) {
        setAuthError("Enter the complete 6-digit OTP.");
        return;
      }

      setLoading(true);
      try {
        const verification = await verifyPatientSignupCode({
          challengeToken: otpSession.challengeToken,
          code,
          email: signupForm.email,
        });
        if (Platform.OS !== "web") {
          pinCreatedSessionRef.current = null;
          showPinGate({ kind: "emailSignup", email: signupForm.email.trim(), registrationToken: verification.registrationToken });
          return;
        }
        await signUp(
          signupForm.fullName.trim() || "Alphastar Patient",
          signupForm.email.trim(),
          signupForm.password,
          signupForm.phone.trim(),
          verification.registrationToken,
        );
        setSignupSuccessMessage("Your account was created successfully. Please sign in to continue.");
      } catch (error) {
        const nextStep = patientSignupLoginMessage(error);
        if (nextStep) switchAuthMode("login", signupForm.email);
        setAuthError(nextStep || friendlyErrorMessage(error));
      } finally {
        setLoading(false);
      }
      return;
    }

    const email =
      authMode === "signup" ? signupForm.email.trim() : loginForm.email.trim();
    // Passwords are exact values. Trimming here breaks accounts whose password
    // starts or ends with a space, even though signup saves those spaces.
    const password =
      authMode === "signup" ? signupForm.password : loginForm.password;
    const fullName = signupForm.fullName.trim();
    const phone = signupForm.phone.trim();

    if (authMode === "signup") {
      setSignupFullNameTouched(true);
      setSignupEmailTouched(true);
      setSignupPhoneTouched(true);
      if (signupFullNameError(fullName) || signupEmailError(email) || registrationPhoneError(phone)) return;
    }

    if (!email || !password) {
      setAuthError("Enter your email and password.");
      return;
    }

    if (authMode === "signup") {
      if (!fullName) {
        setAuthError("Enter your full name, phone number, email, and password.");
        return;
      }

      if (password !== signupForm.confirmPassword) {
        setAuthError("Password and confirm password must match.");
        return;
      }

      if (!passwordRules.every((rule) => rule.test(password))) {
        setAuthError("Use at least 8 characters with uppercase, lowercase, number, and special character.");
        return;
      }

      await openSignupOtp();
      return;
    }

    setLoading(true);
    try {
      const nextSession = await signIn(email, password);

      if (authMode === "login") {
        setRememberedEmail(rememberMe ? email : "");
        await writeCache<RememberedLogin>(REMEMBERED_LOGIN_KEY, {
          email: rememberMe ? email : "",
          enabled: rememberMe,
        });
      }

      await finishPatientSignIn(nextSession);
    } catch (error) {
      if (error instanceof PatientAuthenticatorRequired) { setLoginForm(current => ({ ...current, password: "" })); setPendingAuthenticator(error.challenge); return; }
      setAuthError(friendlyErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function submitAppointment() {
    Alert.alert("Appointment booking unavailable", "Open Schedule to view existing records or contact clinic staff.");
  }

  async function submitAssistantAppointment(request: AssistantAppointmentRequest) {
    void request;
    throw new Error("Appointment booking is unavailable. Open Schedule to view existing records or contact clinic staff.");
  }

  async function submitMedicalRecord(input: PatientMedicalRecordInput) {
    const activeSession = sessionRef.current;
    if (!activeSession) throw new Error("Please sign in again before submitting your medical record.");
    const generation = authGenerationRef.current;
    const isCurrent = () => generation === authGenerationRef.current && sessionRef.current?.uid === activeSession.uid;
    const record = await submitPatientMedicalRecord(activeSession, input);
    if (!isCurrent()) {
      throw new Error("Your session has changed. Please sign in again to view your medical record.");
    }

    refreshCoordinator.invalidate();
    setData(current => current && isCurrent() ? {
      ...current, records: [record, ...current.records.filter(row => row.id !== record.id)],
    } : current);
    void refreshData(activeSession, true);
    return record;
  }

  async function submitReschedule(appointment: Appointment, date: string, time: string) {
    void appointment; void date; void time;
    Alert.alert("Schedule changes unavailable", "Existing appointment records are read-only. Contact clinic staff for help.");
  }

  function beginReschedule(appointment: Appointment) {
    void appointment;
    Alert.alert("Schedule changes unavailable", "Existing appointment records are read-only. Contact clinic staff for help.");
  }

  function closeReschedule() {
    if (loading) return;
    Keyboard.dismiss();
    setRescheduleTarget(null);
    const notificationReturn = scheduleNotificationReturnRef.current;
    openScreen((notificationReturn && notificationReturn.patientId === session?.uid) || previousScreenRef.current === "appointments" ? "schedule" : "profile");
  }

  useEffect(() => {
    if (screen !== "reschedule" && screen !== "schedule") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (screen === "reschedule") closeReschedule();
      else closeSchedule();
      return true;
    });
    return () => subscription.remove();
  }, [screen, loading, scheduleHistoryOpen, session?.uid]);

  async function saveNotificationReads(notifications: NotificationItem[], markAll = false) {
    const activeSession = sessionRef.current;
    if (!activeSession || (markAll && notificationsActionRef.current)) return;
    const pending = notificationReadsRef.current;
    const changes = notifications.filter((notice) => notice.id && notice.userId === activeSession.uid
      && !isNotificationRead(notice) && !pending.has(notice.id));
    if (!changes.length) return;
    for (const notice of changes) pending.add(notice.id);
    if (markAll) {
      notificationsActionRef.current = true;
      setNotificationsAction("read");
    } else setReadingNotificationIds([...pending]);

    const generation = authGenerationRef.current;
    const isCurrent = () => generation === authGenerationRef.current && sessionRef.current?.uid === activeSession.uid;
    try {
      const results = await markPatientNotificationsRead(activeSession, changes);
      if (!isCurrent()) return;
      const saved = new Map(results.flatMap(result => result.status === "fulfilled"
        ? [[result.value.id, result.value.readAt] as const] : []));
      if (saved.size) {
        refreshCoordinator.invalidate();
        setData(current => current && isCurrent() ? {
          ...current,
          notifications: current.notifications.map(notice => {
            const readAt = saved.get(notice.id);
            return notice.userId === activeSession.uid && readAt
              ? { ...notice, isRead: true, read: true, readAt: notice.readAt || readAt }
              : notice;
          }),
        } : current);
      }
      const failure = results.find(result => result.status === "rejected");
      if (failure) showError(failure.reason);
    } catch (error) {
      if (isCurrent()) showError(error);
    } finally {
      if (isCurrent()) {
        for (const notice of changes) pending.delete(notice.id);
        setReadingNotificationIds([...pending]);
        if (markAll) {
          notificationsActionRef.current = false;
          setNotificationsAction(null);
        }
        void refreshData(activeSession, true);
      }
    }
  }

  function readAllNotifications() {
    void saveNotificationReads((data?.notifications || []).filter(isCurrentPatientNotification), true);
  }

  function openNotification(notification: NotificationItem) {
    if (!session || notification.userId && notification.userId !== session.uid) return;
    const targetScreen = notificationTargetScreen(notification);
    const targetLabel = targetScreen ? navLabels[targetScreen] || screenTitles[targetScreen] : "";
    const noticeKind = `${notification.type || ""} ${notification.referenceType || ""} ${notification.title || ""}`.toLowerCase();
    const isHumanChatNotice = notification.type === "human_chat" && notification.referenceType === "humanChats";
    const isClinicalVisitNotice = notification.referenceType === "clinicalVisits" || notification.type === "clinical_result_released";
    const isMedicalFormNotice = /medical_record|medical record|student medical|medical history|smpe|smape|mape/.test(noticeKind);
    const hasOpenTarget = isHumanChatNotice || isClinicalVisitNotice || Boolean(targetScreen);
    const openLabel = isHumanChatNotice ? "Open Staff Support"
      : isClinicalVisitNotice ? "Open Medical Records"
      : targetScreen === "records" && isMedicalFormNotice ? "Open Medical Form History"
      : targetScreen ? `Open ${targetLabel}` : "";

    if (!isNotificationRead(notification)) void saveNotificationReads([notification]);

    const openNoticeTarget = () => {
      if (isHumanChatNotice) { openHumanSupport(); return; }
      if (isClinicalVisitNotice) { openScreen("clinicalHistory"); return; }
      if (targetScreen === "schedule") {
        scheduleNotificationReturnRef.current = session && screen === "notifications"
          ? { patientId: session.uid, returnScreen: previousScreenRef.current === "notifications" ? "dashboard" : previousScreenRef.current }
          : null;
        openScreen("schedule");
        if (notificationOpensAppointmentHistory(notification, data?.appointments || [])) setScheduleHistoryOpen(true);
        return;
      }
      if (targetScreen === "records" && isMedicalFormNotice) { openMedicalHistory(); return; }
      if (targetScreen) openScreen(targetScreen);
    };
    const homeServiceUpdate = targetScreen === "schedule" && (
      String(notification.id || "").startsWith("home_update_") ||
      /^home[-\s]+service appointment update$/i.test(String(notification.title || "").trim().replace(/\s+/g, " "))
    );

    Alert.alert(
      homeServiceUpdate ? "Appointment update" : notification.title || "Clinic update",
      `${notification.message || "You have a clinic update."}${
        notification.createdAt ? `\n\n${formatDate(notification.createdAt)}` : ""
      }`,
      [
        { style: "cancel", text: "Close" },
        ...(hasOpenTarget ? [{ onPress: openNoticeTarget, text: openLabel }] : []),
      ],
    );
  }

  async function removeAllNotifications() {
    if (!session || !data || data.notifications.length === 0 || notificationsActionRef.current) return;

    notificationsActionRef.current = true;
    setNotificationsAction("remove");
    setData((current) => (current ? { ...current, notifications: [] } : current));

    try {
      await removePatientNotifications(session, data.notifications);
      await refreshData(session, true);
    } catch (error) {
      showError(error);
      await refreshData(session, true);
    } finally {
      notificationsActionRef.current = false;
      setNotificationsAction(null);
    }
  }

  function confirmRemoveAllNotifications() {
    if (!data?.notifications.length) return;

    Alert.alert(
      "Remove all notifications?",
      "",
      [
        { style: "cancel", text: "Cancel" },
        {
          onPress: () => {
            void removeAllNotifications();
          },
          style: "destructive",
          text: "Remove all",
        },
      ],
    );
  }

  function confirmCancel(appointment: Appointment) {
    void appointment;
    Alert.alert("Appointment records are read-only", "Contact clinic staff if you need help with a saved record.");
  }

  if ((!fontsLoaded && !fontError) || (!session && (showIntro || !sessionRestoreLoaded))) {
    const keepIntroVisible = (!fontsLoaded || !sessionRestoreLoaded) && !showIntro;

    return (
      <SafeAreaView style={styles.introPage}>
        <StatusBar style="dark" />
        {(!sessionRestoreLoaded || (!fontsLoaded && !fontError)) && <View style={[styles.topLoadingLine, { top: insets.top }]}>
          <LoadingLine label="Opening AlphaStar Clinic" />
        </View>}
        <View style={styles.introStage}>
          <Animated.Image
            source={logoImage}
            resizeMode="contain"
            style={[
              styles.introLogoImage,
              {
                opacity: keepIntroVisible ? 1 : introOpacity,
                transform: [{ scale: keepIntroVisible ? 1 : introScale }],
              },
            ]}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (pinRecoveryOpen) {
    // Checking Gmail backgrounds the Activity. Cover the recovery screen rather
    // than replacing it, so its in-memory challenge, OTP step and deadlines
    // survive the round trip. Never persist the OTP or recovery grant to disk.
    const recoveryCovered = privacyCovered && Platform.OS !== "web";
    return (
      <View style={{ flex: 1 }}>
        <View
          style={{ flex: 1 }}
          pointerEvents={recoveryCovered ? "none" : "auto"}
          importantForAccessibility={recoveryCovered ? "no-hide-descendants" : "auto"}
          accessibilityElementsHidden={recoveryCovered}
        >
          <PatientPinRecoveryScreen
            session={pinGate?.session || session || undefined}
            initialEmail={pinRecoveryEmail}
            patientUid={pinGate?.session?.uid || session?.uid}
            authProviderId={pinRecoveryProvider}
            onBack={() => setPinRecoveryOpen(false)}
            onVerified={completePatientPinRecoveryVerification}
          />
        </View>
        {recoveryCovered && (
          <View accessibilityLabel="Patient privacy cover" style={[StyleSheet.absoluteFill, { backgroundColor: "#c2ece3", zIndex: 1 }]} />
        )}
      </View>
    );
  }

  // Cover private screens without unmounting their text inputs and form steps.
  // Public login/autofill remains mounted during Android's password picker.
  const patientCovered = Boolean(privacyCovered && Platform.OS !== "web" && (session || pinGate || pinRecoveryOpen));

  if (pendingAuthenticator) {
    return <PatientPrivacyBoundary covered={privacyCovered && Platform.OS !== "web"}>
      <PatientAlertHost scope={pendingAuthenticator.challengeToken} />
      <AuthenticatorLoginScreen key={pendingAuthenticator.challengeToken} challenge={pendingAuthenticator}
        onCancel={() => { authGenerationRef.current += 1; setPendingAuthenticator(null); setAuthError(""); }}
        onVerified={async next => {
          if (pendingAuthenticator.authProviderId === "password") {
            setRememberedEmail(rememberMe ? next.email : "");
            await writeCache<RememberedLogin>(REMEMBERED_LOGIN_KEY, { email: rememberMe ? next.email : "", enabled: rememberMe });
          }
          await finishPatientSignIn(next); setPendingAuthenticator(null);
        }} />
    </PatientPrivacyBoundary>;
  }

  if (pinGate) {
    const pinBusyMessage = pinGate.kind === "unlock" ? "Checking your PIN…"
      : pinGate.kind === "emailSignup" ? "Creating your account and saving your PIN…"
        : pinGate.kind === "googleSignup" ? "Finishing sign-in and saving your PIN…"
          : pinGate.kind === "pinRecovery" ? "Updating your PIN…"
            : "Saving your PIN…";
    return <PatientPrivacyBoundary covered={patientCovered}><PatientPinScreen key={`${pinGate.kind}:${pinGate.session?.uid || pinGate.email}:${pinGate.session?.authProviderId || pinGate.kind}`}
      mode={pinGate.kind === "unlock" ? "unlock" : "create"} email={pinGate.email}
      recoveryFlow={pinGate.kind === "pinRecovery"}
      busyMessage={pinBusyMessage} onSubmit={submitPatientPin} onExit={pinGate.kind === "unlock" ? requestPatientLogout : () => { void logoutPatient(); }}
      onForgot={() => void recoverPatientPin()} successMessage={pinSuccess} onSuccess={finishPinAccountSuccess} />
      <PatientLogoutConfirmation visible={logoutConfirmVisible} onCancel={cancelPatientLogout} onConfirm={confirmPatientLogout} />
      <PatientAlertHost scope={`pin:${pinGate.session?.uid || pinGate.email}`} />
    </PatientPrivacyBoundary>;
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.authPage}>
        <PatientAlertHost scope="signed-out" />
        <StatusBar style="dark" />
        {(loading || googleAuthLoading) && <View style={[styles.topLoadingLine, { top: insets.top }]}>
          <LoadingLine label="Loading account" />
        </View>}
        <Animated.View style={[styles.flex, {
          opacity: authEntryProgress,
          transform: [{ scale: authEntryProgress.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] }) }],
        }]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.flex}
        >
          <ScrollView
            key={authMode === "reset" ? `${authMode}-${resetStep}` : authMode}
            ref={authKeyboard.scrollRef}
            style={styles.flex}
            onFocus={authKeyboard.onFocus}
            onBlur={authKeyboard.onBlur}
            onLayout={authKeyboard.keepFocusedVisible}
            onContentSizeChange={authKeyboard.keepFocusedVisible}
            onScroll={authKeyboard.onScroll}
            scrollEventThrottle={16}
            keyboardDismissMode="on-drag"
            bounces={false}
            overScrollMode="never"
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.authContent,
              authMode === "login" && styles.authContentLogin,
              authMode === "signup" && styles.authContentSignup,
              authMode === "login" && keyboardVisible && { justifyContent: "flex-start" },
              authMode === "otp" && styles.authContentOtp,
              { paddingBottom: sy(80) + authKeyboard.bottomInset },
            ]}
          >
            {authMode === "login" && (
              <>
                <Text
                  allowFontScaling={false}
                  style={[styles.authWelcome]}
                >
                  Welcome to
                </Text>
                <Image source={logoImage} style={styles.authLogoImage} resizeMode="contain" />
                <Text
                  allowFontScaling={false}
                  style={[styles.authSubtitle]}
                >
                  Sign in to manage your profile, medical forms, and clinic updates.
                </Text>
                <AuthField
                  accessibilityLabel="Login email address"
                  autoCapitalize="none"
                  autoComplete="username"
                  featherIcon="mail"
                  icon="âœ‰"
                  keyboardType="email-address"
                  onChangeText={(email) => setLoginForm((current) => ({ ...current, email }))}
                  placeholder="Email Address"
                  importantForAutofill="yes"
                  variant="login"
                  value={loginForm.email}
                />
                <AuthField
                  featherIcon="lock"
                  icon="â–£"
                  autoComplete="current-password"
                  accessibilityLabel="Login password"
                  importantForAutofill="yes"
                  onChangeText={(password) => setLoginForm((current) => ({ ...current, password }))}
                  placeholder="Password"
                  secureTextEntry
                  variant="login"
                  value={loginForm.password}
                />
                <View style={styles.loginMeta}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: rememberMe }}
                    hitSlop={8}
                    onPress={toggleRememberMe}
                    style={styles.rememberRow}
                  >
                    <View style={[styles.rememberBox, rememberMe && styles.rememberBoxActive]}>
                      {rememberMe && <AppIcon name="check" size={sf(27)} color="#ffffff" />}
                    </View>
                    <Text
                      allowFontScaling={false}
                      style={[styles.rememberText]}
                    >
                      Remember me
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={googleAuthLoading}
                    onPress={() => {
                      switchAuthMode("reset");
                    }}
                  >
                    <Text
                      allowFontScaling={false}
                      style={[styles.forgotText]}
                    >
                      Forgot password?
                    </Text>
                  </Pressable>
                </View>
                <PrimaryButton
                  busy={authAction === "submit"}
                  disabled={loading || Boolean(authAction)}
                  label={authAction === "submit" ? "Signing in…" : "Login"}
                  onPress={() => void runAuthAction("submit", submitAuth)}
                  variant="login"
                />
                {authError ? (
                  <Text
                    allowFontScaling={false}
                    style={[styles.authInlineError]}
                  >
                    {authError}
                  </Text>
                ) : null}
                <Pressable disabled={googleAuthLoading} onPress={() => switchAuthMode("signup")}>
                  <Text
                    allowFontScaling={false}
                    style={[
                      styles.authSwitchLine,
                      styles.loginSwitchLine,
                    ]}
                  >
                    Don't have an account?{" "}
                    <Text
                      style={[
                        styles.authSwitchStrong,
                      ]}
                    >
                      Create an account
                    </Text>
                  </Text>
                </Pressable>
                <View style={styles.googleSignInDivider}>
                  <View style={styles.googleSignInDividerLine} />
                  <Text allowFontScaling={false} style={styles.googleSignInDividerText}>or</Text>
                  <View style={styles.googleSignInDividerLine} />
                </View>
                <Pressable
                  accessibilityLabel="Continue with Google"
                  accessibilityRole="button"
                  accessibilityState={{ busy: googleAuthLoading, disabled: loading || Boolean(authAction) }}
                  disabled={loading || Boolean(authAction)}
                  onPress={startGoogleSignIn}
                  style={({ pressed }) => [
                    styles.googleSignInButton,
                    pressed && !loading && styles.googleSignInPressed,
                  ]}
                >
                  <Image source={googleIconImage} style={styles.googleSignInIcon} resizeMode="contain" />
                  <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.googleSignInText}>
                    {googleAuthLoading ? "Connecting to Google..." : "Continue with Google"}
                  </Text>
                </Pressable>
              </>
            )}

            {authMode === "googleProfile" && (
              <>
                <Image accessibilityLabel="Alphastar logo" source={profileLogoImage} style={styles.signupLogoImage} resizeMode="contain" />
                <Text accessibilityRole="header" allowFontScaling={false} style={[styles.createTitle, styles.googleProfileTitle]}>Complete your patient details</Text>
                <Text allowFontScaling={false} style={styles.googleProfileEmailLabel}>Google account</Text>
                <Text allowFontScaling={false} numberOfLines={2} style={styles.googleProfileEmail}>{googleProfileForm.email}</Text>
                <Text allowFontScaling={false} style={styles.googleProfileHint}>
                  Add your full name and phone number to finish setting up your patient account.
                </Text>
                <AuthField
                  autoCapitalize="words"
                  error={googleProfileErrors.fullName}
                  featherIcon="user"
                  icon=""
                  onChangeText={(fullName) => {
                    setGoogleProfileForm((current) => ({ ...current, fullName }));
                    if (googleProfileErrors.fullName) setGoogleProfileErrors((current) => ({ ...current, fullName: undefined }));
                  }}
                  placeholder="Full Name"
                  variant="login"
                  value={googleProfileForm.fullName}
                />
                <AuthField
                  error={googleProfileErrors.phone}
                  accessibilityLabel="Phone number, required, 11 digits starting with 09"
                  featherIcon="phone"
                  icon=""
                  keyboardType="phone-pad"
                  onBlur={() => setGoogleProfileErrors((current) => ({ ...current, phone: registrationPhoneError(googleProfileForm.phone) || undefined }))}
                  onChangeText={(phone) => {
                    setGoogleProfileForm((current) => ({ ...current, phone }));
                    if (googleProfileErrors.phone) setGoogleProfileErrors((current) => ({ ...current, phone: registrationPhoneError(phone) || undefined }));
                  }}
                  placeholder="Phone Number"
                  variant="login"
                  value={googleProfileForm.phone}
                />
                <AuthNoticeAgreement
                  accepted={authNoticesAccepted}
                  disabled={loading || Boolean(authAction)}
                  onChange={setAuthNoticesAccepted}
                />
                <PrimaryButton
                  busy={authAction === "submit"}
                  disabled={!authNoticesAccepted || loading || Boolean(authAction)}
                  label={authAction === "submit" ? "Saving your details…" : "Continue"}
                  onPress={() => void runAuthAction("submit", submitGoogleProfileCompletion)}
                  variant="login"
                />
                {authError ? <Text accessibilityRole="alert" allowFontScaling={false} style={styles.authInlineError}>{authError}</Text> : null}
                <Pressable accessibilityRole="button" disabled={loading} onPress={cancelGoogleProfileCompletion}>
                  <Text allowFontScaling={false} style={[styles.authSwitchLine, styles.authFormSwitchLine]}>
                    Do you want to cancel?{" "}
                    <Text style={styles.authSwitchStrong}>Go back to login</Text>
                  </Text>
                </Pressable>
              </>
            )}

            {authMode === "signup" && (
              <>
                <Image accessibilityLabel="Alphastar logo" source={profileLogoImage} style={styles.signupLogoImage} resizeMode="contain" />
                <Text
                  allowFontScaling={false}
                  style={[styles.createTitle, styles.createAccountTitle]}
                >
                  Create your account
                </Text>
                {authError ? (
                  <Text accessibilityRole="alert" allowFontScaling={false} style={styles.googleProfileFieldError}>
                    {authError}
                  </Text>
                ) : null}
                <AuthField
                  featherIcon="user"
                  icon="â—Ž"
                  accessibilityLabel="Full name, required"
                  error={signupFullNameTouched ? signupFullNameError(signupForm.fullName) : undefined}
                  onBlur={() => setSignupFullNameTouched(true)}
                  onChangeText={(fullName) => setSignupForm((current) => ({ ...current, fullName }))}
                  placeholder="Full Name"
                  variant="login"
                  value={signupForm.fullName}
                />
                <AuthField
                  autoCapitalize="none"
                  featherIcon="mail"
                  icon="âœ‰"
                  keyboardType="email-address"
                  accessibilityLabel="Email address, required"
                  error={signupEmailTouched ? signupEmailError(signupForm.email) : undefined}
                  onBlur={() => setSignupEmailTouched(true)}
                  onChangeText={(email) => setSignupForm((current) => ({ ...current, email }))}
                  placeholder="Email Address"
                  variant="login"
                  value={signupForm.email}
                />
                <AuthField
                  featherIcon="phone"
                  icon="â˜Ž"
                  keyboardType="phone-pad"
                  accessibilityLabel="Phone number, required, 11 digits starting with 09"
                  error={signupPhoneTouched ? registrationPhoneError(signupForm.phone) : undefined}
                  onBlur={() => setSignupPhoneTouched(true)}
                  onChangeText={(phone) => setSignupForm((current) => ({ ...current, phone }))}
                  placeholder="Phone Number"
                  variant="login"
                  value={signupForm.phone}
                />
                <AuthField
                  featherIcon="lock"
                  icon="â–£"
                  onChangeText={(password) => setSignupForm((current) => ({ ...current, password }))}
                  placeholder="Password"
                  secureTextEntry
                  variant="login"
                  value={signupForm.password}
                />
                <AuthField
                  featherIcon="lock"
                  icon="â˜‘"
                  onChangeText={(confirmPassword) => setSignupForm((current) => ({ ...current, confirmPassword }))}
                  placeholder="Confirm Password"
                  revealWhileFocused
                  secureTextEntry
                  variant="login"
                  value={signupForm.confirmPassword}
                />
                <View style={[styles.passwordRuleList, styles.signupPasswordRuleList]}>
                  {[signupPasswordChecks.slice(0, 3), signupPasswordChecks.slice(3)].map((column) => (
                    <View key={column[0].id} style={styles.signupPasswordRuleColumn}>
                      {column.map((rule) => (
                        <View key={rule.id} style={styles.passwordRuleRow} accessible accessibilityLabel={`${rule.label}, ${rule.met ? "met" : "not met"}`}>
                          <View style={[styles.passwordRuleDot, rule.met && styles.passwordRuleDotMet]}>
                            {rule.met && <AppIcon name="check" size={sf(15)} color="#ffffff" />}
                          </View>
                          <Text
                            allowFontScaling={false}
                            style={[styles.passwordRuleText, styles.signupPasswordRuleText, rule.met && styles.passwordRuleTextMet]}
                          >
                            {rule.label}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
                <AuthNoticeAgreement
                  accepted={authNoticesAccepted}
                  disabled={loading || Boolean(authAction)}
                  onChange={setAuthNoticesAccepted}
                />
                <PrimaryButton
                  busy={authAction === "submit"}
                  disabled={!authNoticesAccepted || loading || Boolean(authAction)}
                  label={authAction === "submit" ? "Sending OTP…" : "Send OTP"}
                  onPress={() => void runAuthAction("submit", submitAuth)}
                  variant="login"
                />
                <Pressable onPress={() => switchAuthMode("login", signupForm.email)}>
                  <Text
                    allowFontScaling={false}
                    style={[
                      styles.authSwitchLine,
                      styles.signupFooterText,
                    ]}
                  >
                    Already have an account?{" "}
                    <Text style={[styles.authSwitchStrong]}>
                      Login instead
                    </Text>
                  </Text>
                </Pressable>
              </>
            )}

            {authMode === "reset" && (
              <>
                <Image accessibilityLabel="Alphastar logo" source={profileLogoImage} style={styles.resetLogoImage} resizeMode="contain" />
                <Text
                  allowFontScaling={false}
                  style={[styles.recoveryKicker]}
                >
                  ACCOUNT RECOVERY
                </Text>
                <Text
                  allowFontScaling={false}
                  style={[styles.resetTitleLarge]}
                >
                  Reset your password
                </Text>
                <Text allowFontScaling={false} style={styles.resetStepCount}>
                  STEP {resetStep === "email" ? 1 : resetStep === "code" ? 2 : 3} OF 3
                </Text>
                <View style={styles.resetSteps}>
                  <View style={[styles.resetStepBar, styles.resetStepBarActive]} />
                  <View style={[styles.resetStepBar, resetStep !== "email" && styles.resetStepBarActive]} />
                  <View style={[styles.resetStepBar, resetStep === "password" && styles.resetStepBarActive]} />
                </View>
                <Text
                  allowFontScaling={false}
                  style={[styles.resetSubtitle]}
                >
                  {resetStep === "email"
                    ? "Enter your patient account email to receive a one-time code."
                    : resetStep === "code"
                      ? "Enter the 6-digit code from your email. If it expires, request a new one."
                      : "Create a strong password, then confirm it below."}
                </Text>
                <View style={styles.resetInfoCard}>
                  <View style={styles.resetInfoIcon}>
                    <AppIcon name="mail" size={sf(44)} color="#0f8f82" />
                  </View>
                  <View style={styles.resetInfoCopy}>
                    <Text
                      allowFontScaling={false}
                      style={[styles.resetInfoTitle]}
                    >
                      {resetStep === "email" ? "Secure email code" : "Account email"}
                    </Text>
                    <Text
                      allowFontScaling={false}
                      style={[styles.resetInfoText]}
                    >
                      {resetStep === "email"
                        ? "We will email your code from Alphastar Laboratory. You can finish the reset here in the app."
                        : resetForm.email.trim().toLowerCase()}
                    </Text>
                  </View>
                </View>
                {resetStep === "email" ? (
                <AuthField
                  autoCapitalize="none"
                  featherIcon="mail"
                  icon="âœ‰"
                  keyboardType="email-address"
                  onChangeText={(email) => {
                    setAuthError("");
                    setResetForm((current) => ({ ...current, email }));
                  }}
                  placeholder="Email Address"
                  variant="login"
                  value={resetForm.email}
                />
                ) : resetStep === "code" ? (
                  <AuthField
                    featherIcon="lock"
                    icon="code"
                    keyboardType="phone-pad"
                    maxLength={6}
                    onChangeText={(code) => {
                      setAuthError("");
                      setResetForm((current) => ({ ...current, code: code.replace(/\D/g, "").slice(0, 6) }));
                    }}
                    placeholder="6-digit verification code"
                    variant="login"
                    value={resetForm.code}
                  />
                ) : (
                  <>
                    <AuthField
                      autoCapitalize="none"
                      featherIcon="lock"
                      icon="password"
                      onChangeText={(password) => {
                        setAuthError("");
                        setResetForm((current) => ({ ...current, password }));
                      }}
                      placeholder="New Password"
                      secureTextEntry
                      variant="login"
                      value={resetForm.password}
                    />
                    <AuthField
                      autoCapitalize="none"
                      featherIcon="lock"
                      icon="password"
                      onChangeText={(confirmPassword) => {
                        setAuthError("");
                        setResetForm((current) => ({ ...current, confirmPassword }));
                      }}
                      placeholder="Confirm Password"
                      secureTextEntry
                      variant="login"
                      value={resetForm.confirmPassword}
                    />
                    <View style={styles.passwordRuleList}>
                      {resetPasswordChecks.map((rule) => (
                        <View key={rule.id} style={styles.passwordRuleRow} accessible accessibilityLabel={`${rule.label}, ${rule.met ? "met" : "not met"}`}>
                          <View style={[styles.passwordRuleDot, rule.met && styles.passwordRuleDotMet]}>
                            {rule.met && <AppIcon name="check" size={sf(15)} color="#ffffff" />}
                          </View>
                          <Text
                            allowFontScaling={false}
                            style={[styles.passwordRuleText, rule.met && styles.passwordRuleTextMet]}
                          >
                            {rule.label}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </>
                )}
                {resetStep === "code" ? (
                  <Text allowFontScaling={false} style={styles.otpExpires}>
                    {resetExpirySeconds > 0 ? `OTP expires in ${formatTimer(resetExpirySeconds)}` : "OTP expired"}
                  </Text>
                ) : null}
                <PrimaryButton
                  busy={authAction === "submit"}
                  disabled={loading || Boolean(authAction)}
                  label={resetActionLabels[resetStep][authAction === "submit" ? 1 : 0]}
                  onPress={() => void runAuthAction("submit", submitAuth)}
                  variant="login"
                />
                {authError ? (
                  <Text
                    allowFontScaling={false}
                    style={[styles.authInlineError]}
                  >
                    {authError}
                  </Text>
                ) : null}
                {resetStep === "code" ? (
                  <Pressable
                    disabled={loading || Boolean(authAction) || otpResendSeconds > 0}
                    onPress={() => void runAuthAction("resend", resendPatientPasswordResetOtp)}
                    accessibilityRole="button"
                    accessibilityState={{ busy: authAction === "resend", disabled: loading || Boolean(authAction) || otpResendSeconds > 0 }}
                    style={[
                      styles.primaryButton,
                      styles.loginButton,
                      styles.resetResendButton,
                      styles.resetResendActive,
                      (loading || otpResendSeconds > 0) && styles.resetResendCooldown,
                      authAction === "resend" && styles.pendingAction,
                    ]}
                  >
                    {authAction === "resend" && <ActivityIndicator size="small" color="#0f766e" />}
                    <Text
                      allowFontScaling={false}
                      style={[
                        styles.primaryText,
                        styles.loginButtonText,
                        styles.resetResendActiveText,
                        (loading || otpResendSeconds > 0) && styles.resetResendCooldownText,
                      ]}
                    >
                      {authAction === "resend"
                        ? "Sending OTP…"
                        : otpResendSeconds > 0
                          ? `Resend OTP (${formatTimer(otpResendSeconds)})`
                          : "Resend OTP"}
                    </Text>
                  </Pressable>
                ) : null}
                {resetStep !== "email" ? (
                  <Pressable
                    accessibilityHint="Returns to the email entry step so you can update the address."
                    accessibilityLabel={resetStep === "code" ? "Need to change your email?" : "Start over with another code"}
                    accessibilityRole="button"
                    disabled={loading}
                    hitSlop={10}
                    onPress={() => {
                      setResetChallengeToken("");
                      setResetVerifiedToken("");
                      resetExpiryRef.current = 0;
                      setResetExpirySeconds(0);
                      otpResendAtRef.current = 0;
                      setOtpResendSeconds(0);
                      setResetStep("email");
                      setResetForm((current) => ({ ...current, code: "", confirmPassword: "", password: "" }));
                      setAuthError("");
                    }}
                    style={({ pressed }) => [styles.resetChangeEmailButton, pressed && !loading && styles.resetChangeEmailPressed]}
                  >
                    <Text allowFontScaling={false} style={styles.resetChangeEmail}>
                      {resetStep === "code" ? "Need to change your email?" : "Start over with another code"}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => switchAuthMode("login")}>
                  <Text
                    allowFontScaling={false}
                    style={[
                      styles.authSwitchLine,
                      styles.authFormSwitchLine,
                    ]}
                  >
                    Remembered your password?{" "}
                    <Text style={[styles.authSwitchStrong]}>
                      Back to Login
                    </Text>
                  </Text>
                </Pressable>
              </>
            )}

            {authMode === "otp" && (
              <View style={styles.otpCard}>
                <Image source={logoImage} style={styles.otpLogoImage} resizeMode="contain" />
                <Text
                  allowFontScaling={false}
                  style={[styles.otpInstruction]}
                >
                  Enter the 6-digit OTP sent to
                </Text>
                <Text
                  allowFontScaling={false}
                  style={[styles.otpEmail]}
                >
                  {otpSession?.email || signupForm.email}
                </Text>
                <Text
                  allowFontScaling={false}
                  style={[styles.otpSender]}
                >
                  {otpSession?.message || "OTP sent to your email."}
                </Text>
                <Pressable style={styles.otpBoxRow} onPress={() => otpInputRef.current?.focus()}>
                  {Array.from({ length: 6 }).map((_, index) => {
                    const digit = otpForm.otp[index] || "";
                    const active = otpForm.otp.length === index;
                    return (
                      <View key={index} style={[styles.otpBox, active && styles.otpBoxActive]}>
                        <Text
                          allowFontScaling={false}
                          style={[styles.otpBoxText]}
                        >
                          {digit}
                        </Text>
                      </View>
                    );
                  })}
                </Pressable>
                <TextInput
                  ref={otpInputRef}
                  keyboardType="number-pad"
                  maxLength={6}
                  onChangeText={(otp) =>
                    setOtpForm({
                      otp: otp.replace(/\D/g, "").slice(0, 6),
                    })
                  }
                  style={styles.otpHiddenInput}
                  value={otpForm.otp}
                />
                <Text
                  allowFontScaling={false}
                  style={[styles.otpExpires]}
                >
                  {otpSeconds > 0 ? `OTP expires in ${formatTimer(otpSeconds)}` : "OTP expired"}
                </Text>
                <Text
                  allowFontScaling={false}
                  style={[styles.otpSuccess]}
                >
                  {otpSession?.message || "OTP sent."}
                </Text>
                <PrimaryButton
                  busy={authAction === "submit"}
                  disabled={loading || Boolean(authAction)}
                  label={authAction === "submit" ? "Verifying OTP…" : "Verify OTP"}
                  onPress={() => void runAuthAction("submit", submitAuth)}
                  buttonStyle={styles.otpButton}
                  variant="login"
                />
                {authError ? (
                  <Text
                    allowFontScaling={false}
                    style={[styles.authInlineError]}
                  >
                    {authError}
                  </Text>
                ) : null}
                <Pressable
                  disabled={loading || Boolean(authAction) || otpResendSeconds > 0}
                  onPress={() => void runAuthAction("resend", () => openSignupOtp(true))}
                  accessibilityRole="button"
                  accessibilityState={{ busy: authAction === "resend", disabled: loading || Boolean(authAction) || otpResendSeconds > 0 }}
                  style={({ pressed }) => [
                    styles.resendDisabled,
                    !loading && otpResendSeconds <= 0 && styles.resendReady,
                    pressed && !loading && otpResendSeconds <= 0 && styles.resendReadyPressed,
                    authAction === "resend" && styles.pendingAction,
                  ]}
                >
                  {authAction === "resend" && <ActivityIndicator size="small" color="#0f766e" />}
                  <Text
                    allowFontScaling={false}
                    style={[
                      styles.resendDisabledText,
                      !loading && otpResendSeconds <= 0 && styles.resendReadyText,
                    ]}
                  >
                    {authAction === "resend" ? "Sending OTP…" : otpResendSeconds > 0
                      ? `Resend OTP (${formatTimer(otpResendSeconds)})`
                      : "Resend OTP"}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    switchAuthMode("login");
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Return to Login"
                >
                  <Text
                    allowFontScaling={false}
                    style={[styles.returnLogin]}
                  >
                    ← Return to Login
                  </Text>
                </Pressable>
                <Text
                  allowFontScaling={false}
                  style={[styles.otpFooter]}
                >
                  ⓘ Sender: alphastar.laboratory1@gmail.com
                </Text>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
        </Animated.View>
        <Modal
          animationType="fade"
          onRequestClose={() => { setResetSuccessMessage(""); setOtpSentMessage(""); }}
          transparent
          visible={Boolean(resetSuccessMessage || otpSentMessage)}
        >
          <View style={styles.resetSuccessBackdrop}>
            <View style={styles.resetSuccessCard}>
              <Text
                allowFontScaling={false}
                style={[styles.resetSuccessTitle]}
              >
                {otpSentMessage ? "OTP sent" : "Password updated"}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => { setResetSuccessMessage(""); setOtpSentMessage(""); }}
                style={styles.resetSuccessButton}
              >
                <Text
                  allowFontScaling={false}
                  style={[styles.resetSuccessButtonText]}
                >
                  OK
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>
        <Modal
          animationType="fade"
          onRequestClose={finishSignupSuccess}
          transparent
          visible={Boolean(signupSuccessMessage)}
        >
          <View style={styles.resetSuccessBackdrop}>
            <View style={styles.resetSuccessCard}>
              <Text
                allowFontScaling={false}
                style={[styles.resetSuccessTitle]}
              >
                Account created
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={finishSignupSuccess}
                style={styles.resetSuccessButton}
              >
                <Text
                  allowFontScaling={false}
                  style={[styles.resetSuccessButtonText]}
                >
                  OK
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>
        <Modal
          animationType="fade"
          onRequestClose={() => void runAuthAction("submit", continueAfterGoogleProfileSuccess)}
          transparent
          visible={Boolean(googleProfileCompletedSession)}
        >
          <View style={styles.resetSuccessBackdrop}>
            <View style={styles.resetSuccessCard}>
              <Text allowFontScaling={false} style={styles.resetSuccessTitle}>
                Account ready
              </Text>
              {authError ? (
                <Text accessibilityRole="alert" allowFontScaling={false} style={styles.authInlineError}>
                  {authError}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ busy: authAction === "submit", disabled: loading || Boolean(authAction) }}
                disabled={loading || Boolean(authAction)}
                onPress={() => void runAuthAction("submit", continueAfterGoogleProfileSuccess)}
                style={[styles.resetSuccessButton, loading && { opacity: 0.65 }, authAction === "submit" && styles.pendingAction]}
              >
                {authAction === "submit" && <ActivityIndicator accessibilityLabel="Opening your account" size="small" color="#ffffff" />}
                <Text allowFontScaling={false} style={styles.resetSuccessButtonText}>
                  {loading ? "Please wait..." : "Continue"}
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  const assistantPrivacyReturn = assistantPrivacyReturnRef.current?.patientId === session.uid
    ? assistantPrivacyReturnRef.current
    : null;
  const medicalHistoryReturnScreen = medicalHistoryReturnRef.current;
  const medicalHistoryDetailOpen = Boolean(medicalHistoryReturnScreen) && recordsResumeStep === 6;
  const scheduleReturnsToNotifications = scheduleNotificationReturnRef.current?.patientId === session.uid;
  const scheduleReturnsToBooking = previousScreenRef.current === "appointments";
  const patientDataLoading = !data && (loading || refreshing);

  return (
    <PatientPrivacyBoundary covered={patientCovered}>
      <PatientAlertHost scope={session.uid} />
    <View style={styles.flex} onTouchStart={recordPatientActivity} onTouchMove={recordPatientActivity}
      onStartShouldSetResponderCapture={() => { recordPatientActivity(); return Boolean(pinGateRef.current); }}>
    <SafeAreaView
      pointerEvents={screen === "securitySettings" ? "none" : "auto"}
      importantForAccessibility={screen === "securitySettings" ? "no-hide-descendants" : "auto"}
      accessibilityElementsHidden={screen === "securitySettings"}
      onStartShouldSetResponderCapture={() => {
        recordPatientActivity();
        return Boolean(pinGateRef.current);
      }}
      onTouchStart={recordPatientActivity}
      onTouchMove={recordPatientActivity}
      edges={["top", "left", "right"]}
      style={[
        styles.appPage,
        screen === "appointments" && styles.bookingAppPage,
        profileScreen && styles.profileAppPage,
        screen === "notifications" && styles.notificationAppPage,
        screen === "records" && styles.recordsAppPage,
        (screen === "privacyPolicy" || screen === "termsAndConditions") && styles.privacyPolicyAppPage,
      ]}
    >
      <StatusBar style="dark" />
      {patientDataLoading && <View style={[styles.topLoadingLine, { top: insets.top }]}>
        <LoadingLine label="Loading clinic information" />
      </View>}
      {(screen === "privacyPolicy" || screen === "termsAndConditions") && (
        <View style={[styles.notificationHeader, styles.patientSectionHeader, styles.privacyPolicyFixedHeader]}>
          <Pressable
            accessibilityLabel={assistantPrivacyReturn ? "Back to Chat With Us" : screen === "termsAndConditions" ? "Back to Profile" : previousScreenRef.current === "records" ? "Back to Medical Form" : "Back to Profile"}
            accessibilityRole="button"
            hitSlop={8}
            onPress={screen === "termsAndConditions" && !assistantPrivacyReturn ? () => openScreen("profile") : returnFromPrivacyPolicy}
            style={({ pressed }) => [styles.notificationBackButton, pressed && styles.notificationBackButtonPressed]}
          >
            <AppIcon name="chevron-left" size={24} color="#111827" />
          </Pressable>
          <Text
            accessibilityRole="header"
            allowFontScaling={false}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            numberOfLines={2}
            style={[styles.notificationTitle, styles.privacyPolicyHeaderTitle]}
          >
            {screen === "termsAndConditions" ? "Terms and Conditions" : "Privacy Policy"}
          </Text>
        </View>
      )}
      {profileScreen && profileDetailsOpen && (
        <View style={[styles.notificationHeader, styles.mintSectionHeader, styles.profileDetailsFixedHeader]}>
          <Pressable
            accessibilityLabel="Back from Profile details"
            accessibilityRole="button"
            hitSlop={8}
            onPress={requestProfileDetailsBack}
            style={({ pressed }) => [styles.notificationBackButton, pressed && styles.notificationBackButtonPressed]}
          >
            <AppIcon name="chevron-left" size={24} color="#111827" />
          </Pressable>
          <Text
            accessibilityRole="header"
            allowFontScaling={false}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            numberOfLines={1}
            style={[styles.notificationTitle, styles.profileDetailsFixedTitle]}
          >
            Profile details
          </Text>
        </View>
      )}
      {(screen === "appointments" || screen === "reschedule" || screen === "records" || screen === "queue" || screen === "schedule") && (
        <View style={[styles.notificationHeader, screen === "appointments" || screen === "reschedule" || screen === "records" || screen === "schedule" ? styles.mintSectionHeader : styles.patientSectionHeader, screen === "schedule" && styles.appointmentScheduleHeader, screen === "appointments" && styles.bookAppointmentHeader, screen === "records" && recordsFormOpen && !medicalHistoryReturnScreen && styles.smpeFormHeader, screen === "records" && !recordsFormOpen && !medicalHistoryReturnScreen && styles.recordLandingHeader, screen === "records" && medicalHistoryReturnScreen && styles.medicalHistoryHeader]}>
          {screen !== "appointments" && !(screen === "records" && !recordsFormOpen && !medicalHistoryReturnScreen) && <Pressable
            accessibilityLabel={screen === "reschedule" ? scheduleReturnsToNotifications || scheduleReturnsToBooking ? "Back to Appointment Schedule" : "Back to Profile" : screen === "records" && medicalHistoryDetailOpen ? "Back to Medical History" : screen === "records" && assistantMedicalRecordReturnRef.current?.patientId === session.uid ? "Back to Chat With Us" : screen === "records" && medicalHistoryReturnScreen ? `Back to ${medicalHistoryReturnScreen === "records" ? "Medical Form" : medicalHistoryReturnScreen === "clinicalHistory" ? "Medical Records" : medicalHistoryReturnScreen === "profile" ? "Profile" : "Notifications"}` : screen === "records" && recordsFormOpen ? "Back to Medical Form" : screen === "schedule" ? scheduleReturnsToNotifications ? "Back to Notifications" : scheduleHistoryOpen ? "Back to Appointment Schedule" : scheduleReturnsToBooking ? "Back to Book Appointment" : "Back to Profile" : "Back to Home"}
            accessibilityRole="button"
            accessibilityState={{ disabled: screen === "reschedule" && loading }}
            disabled={screen === "reschedule" && loading}
            onPress={() => {
              if (screen === "reschedule") {
                closeReschedule();
                return;
              }
              if (screen === "records" && medicalHistoryReturnScreen) {
                returnFromMedicalHistory();
                return;
              }
              if (screen === "records" && assistantMedicalRecordReturnRef.current?.patientId === session.uid) {
                if (recordsLeaveRequestRef.current) recordsLeaveRequestRef.current(returnFromAssistantMedicalRecord);
                else returnFromAssistantMedicalRecord();
                return;
              }
              if (screen === "records" && recordsFormOpen) {
                if (recordsLeaveRequestRef.current) recordsLeaveRequestRef.current(closeMedicalForm);
                else closeMedicalForm();
                return;
              }
              if (screen === "schedule") {
                closeSchedule();
                return;
              }
              openScreen("dashboard");
            }}
            style={({ pressed }) => [styles.notificationBackButton, screen === "records" && medicalHistoryReturnScreen && styles.medicalHistoryHeaderBack, pressed && styles.notificationBackButtonPressed]}
          >
            <AppIcon name="chevron-left" size={24} color={screen === "records" ? "#0f766e" : "#111827"} />
          </Pressable>}
          {screen === "appointments" ? <View style={styles.bookAppointmentHeaderCopy}>
            <Text accessibilityRole="header" adjustsFontSizeToFit minimumFontScale={0.8} numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1.2} style={[styles.notificationTitle, styles.bookAppointmentHeaderTitle]}>Book Appointment</Text>
          </View> : screen === "records" && medicalHistoryReturnScreen ? <View style={styles.medicalHistoryHeaderCopy}>
            <Text accessibilityRole="header" adjustsFontSizeToFit minimumFontScale={0.8} numberOfLines={1} style={[styles.notificationTitle, styles.medicalHistoryHeaderTitle]}>{medicalHistoryDetailOpen ? "Your Medical Form" : "Medical Form History"}</Text>
          </View> : <Text
            accessibilityRole="header"
            adjustsFontSizeToFit={screen === "schedule" || screen === "reschedule" || (screen === "records" && !medicalHistoryReturnScreen)}
            ellipsizeMode="tail"
            minimumFontScale={screen === "records" && recordsFormOpen ? 0.82 : 0.76}
            numberOfLines={screen === "records" && recordsFormOpen && !medicalHistoryReturnScreen && recordsResumeStep === 1 ? 2 : 1}
            style={[styles.notificationTitle, (screen === "schedule" || screen === "reschedule") && styles.appointmentScheduleHeaderTitle, screen === "records" && recordsFormOpen && !medicalHistoryReturnScreen && styles.smpeHeaderTitle, screen === "records" && !recordsFormOpen && !medicalHistoryReturnScreen && styles.recordLandingHeaderTitle]}
          >
            {screen === "reschedule" ? "Reschedule appointment" : screen === "schedule" ? scheduleHistoryOpen ? "Appointment History" : "Appointment Schedule" : screen === "records" ? medicalHistoryReturnScreen ? "Medical Form History" : recordsFormOpen ? recordsResumeStep === 2 ? "Medical History" : recordsResumeStep === 4 ? "Review & Submit" : "PERSONAL INFORMATION" : "Medical Form" : "Queue"}
          </Text>}
        </View>
      )}
      {screen === "payments" && <View style={styles.topBar}>
        <View>
          <Text style={styles.eyebrow}>Alphastar Clinic Mobile</Text>
          <Text style={styles.topTitle}>{screenTitles[screen]}</Text>
        </View>
      </View>}

      <Modal animationType="fade" transparent visible={screen === "appointments" && appointmentSuccessVisible} onRequestClose={() => setAppointmentSuccessVisible(false)}>
        <View style={styles.resetSuccessBackdrop}>
          <View style={styles.resetSuccessCard}>
            <Text allowFontScaling={false} style={styles.resetSuccessTitle}>Appointment request sent</Text>
            <View style={styles.logoutConfirmActions}>
              <Pressable accessibilityRole="button" onPress={() => setAppointmentSuccessVisible(false)} style={styles.logoutConfirmNoButton}>
                <Text style={styles.logoutConfirmNoText}>Done</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setAppointmentSuccessVisible(false); openScreen("notifications"); }} style={styles.logoutConfirmYesButton}>
                <Text style={styles.logoutConfirmYesText}>Notifications</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <PatientLogoutConfirmation visible={logoutConfirmVisible} onCancel={cancelPatientLogout} onConfirm={confirmPatientLogout} />
      {cancelTarget && (
        <CancelAppointmentDialog
          key={`${session.uid}:${cancelTarget.id}`}
          onClose={() => setCancelTarget(null)}
          onConfirm={async reason => {
            try {
              await cancelAppointment(
                session,
                cancelTarget.recordKey || cancelTarget.id,
                reason,
              );
              await refreshData(session);
            } catch (error) {
              if (isStaleAppointmentError(error)) {
                await refreshData(session, true);
                setCancelTarget(null);
                Alert.alert("Schedule updated", "This appointment is no longer active in your live schedule.");
                return;
              }
              throw error;
            }
          }}
        />
      )}
      {screen === "clinicalHistory" ? <ClinicalHistory key={session.uid} session={session} bottomInset={clinicalRecordDetailOpen ? insets.bottom : bottomNavHeight} onDetailPatientChange={setClinicalRecordDetailUid} onOpenForm={() => { medicalHistoryReturnRef.current = null; setRecordsFormOpen(false); setRecordsSavedFormOpen(false); setOpenLatestRecordForEdit(false); openScreen("records"); }} onBack={() => openScreen(previousScreenRef.current === "notifications" ? "notifications" : "dashboard")} /> : screen === "records" ? (
        <Animated.View style={[styles.recordsHost, { opacity: tabContentOpacity, paddingBottom: keyboardVisible || recordsFormOpen ? 0 : bottomNavHeight }]}>
          {!data && (
            <View accessibilityLiveRegion="polite" style={[styles.loadingBar, styles.moduleLoading]}>
              <Text style={styles.muted}>{patientDataLoading ? "Checking for submitted forms…" : "Could not load submitted forms."}</Text>
              {!patientDataLoading && <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { void refreshData(session, true); }}>
                <Text style={styles.medicalHistoryEmptyLink}>Retry</Text>
              </Pressable>}
            </View>
          )}
          {(data || !medicalHistoryReturnScreen) && <Records
            key={session.uid + ":" + recordsExaminationType}
            patientUid={session.uid}
            formType={recordsExaminationType}
            onChooseForm={(type) => {
              setRecordsExaminationType(type);
              setRecordsSavedFormOpen(false);
              setRecordsResumeStep(1);
              recordsStepRef.current = 1;
              setRecordsFormOpen(true);
            }}
            busy={loading}
            profile={data?.profile || null}
            records={data?.records || []}
            recordsReady={Boolean(data)}
            formOpen={recordsFormOpen}
            initialStep={recordsResumeStep}
            onStepChange={(step) => {
              recordsStepRef.current = step;
              setRecordsResumeStep(step);
              patientNavigationRef.current = patientNavigation({ ...patientNavigationRef.current, smpeStep: step });
              persistPatientNavigation();
            }}
            historyBackRequestRef={medicalHistoryDetailBackRef}
            leaveRequestRef={recordsLeaveRequestRef}
            onHistoryRecordChange={(recordId) => {
              medicalHistoryRecordIdRef.current = recordId;
              patientNavigationRef.current = patientNavigation({ ...patientNavigationRef.current,
                medicalHistoryRecordId: recordId, smpeStep: recordId ? 6 : 0 });
              persistPatientNavigation();
            }}
            openLatestRecordForEdit={openLatestRecordForEdit}
            onFormOpenChange={(open) => {
              if (open) setRecordsFormOpen(true);
              else closeMedicalForm();
            }}
            onSavedRecordOpenChange={setRecordsSavedFormOpen}
            onOpenNotifications={() => openScreen("notifications")}
            onOpenPrivacyPolicy={() => openScreen("privacyPolicy")}
            onOpenMedicalRecords={openMedicalRecordsFromHistory}
            onOpenFormHistory={openMedicalHistory}
            statusOnly={Boolean(medicalHistoryReturnScreen)}
            statusRecordId={medicalHistoryRecordIdRef.current}
            onSubmit={submitMedicalRecord}
          />}
        </Animated.View>
      ) : (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined} enabled={profileScreen || screen === "payments"}>
      <Animated.ScrollView
        ref={mainScreenScrollRef}
        key={profileScreen ? `${session.uid}:profile:${profileDetailsOpen ? "details" : "menu"}` : screen === "schedule" ? scheduleHistoryOpen ? "schedule-history" : "schedule-current" : screen === "appointments" ? "booking" : screen === "reschedule" ? "reschedule" : screen === "privacyPolicy" ? "privacy-policy" : screen === "termsAndConditions" ? "terms-and-conditions" : "main"}
        contentOffset={profileScreen ? profileInitialContentOffset : undefined}
        contentContainerStyle={[
          styles.content,
          screen === "dashboard" && styles.homeContent,
          profileScreen && styles.profileContent,
          screen === "notifications" && styles.notificationContent,
        (screen === "privacyPolicy" || screen === "termsAndConditions") && styles.privacyPolicyContent,
          screen === "chat" && styles.tawkContent,
          screen === "humanSupport" && styles.tawkContent,
          {
            paddingBottom:
              (screen === "chat" || screen === "humanSupport"
                ? 0
                : profileScreen && profileDetailsOpen
                  ? 24
                : screen === "schedule"
                  ? bottomNavHeight + 24
                : screen === "privacyPolicy" || screen === "termsAndConditions"
                  ? 24
                : screen === "dashboard"
                  ? homeBottomPadding
                  : contentBottomPadding) + mainKeyboard.bottomInset,
          },
          screen === "appointments" && { flex: 1, backgroundColor: "#c9f7e9", paddingTop: 0, paddingHorizontal: 0, paddingBottom: keyboardVisible ? 12 : bottomNavHeight + 8 },
          screen === "reschedule" && { flex: 1, paddingTop: 8, paddingHorizontal: 12, paddingBottom: Math.max(insets.bottom, 12) },
        ]}
        onLayout={(event) => {
          mainKeyboard.keepFocusedVisible();
          if (screen !== "dashboard" || tawkBubbleOpen || humanSupportBubbleOpen) return;
          const height = Math.round(event.nativeEvent.layout.height);
          setHomeViewportHeight((current) => Math.abs(current - height) > 1 ? height : current);
        }}
        onScroll={(event) => {
          mainKeyboard.onScroll(event);
          if (profileScreen && !profileDetailsOpen) {
            profileScrollOffsetRef.current = Math.max(0, event.nativeEvent.contentOffset.y);
          }
        }}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onFocus={screen !== "dashboard" && screen !== "chat" && screen !== "humanSupport" && screen !== "appointments" && screen !== "reschedule" ? mainKeyboard.onFocus : undefined}
        onBlur={mainKeyboard.onBlur}
        onContentSizeChange={mainKeyboard.keepFocusedVisible}
        scrollEnabled={screen !== "dashboard" && screen !== "chat" && screen !== "humanSupport" && screen !== "appointments" && screen !== "reschedule"}
        showsVerticalScrollIndicator={false}
        style={{ opacity: profileScreen ? 1 : tabContentOpacity, flex: 1 }}
      >
        {patientDataLoading && (profileScreen || screen === "dashboard" || screen === "schedule" || screen === "payments") && (
          <View accessibilityLiveRegion="polite" style={[styles.loadingBar, styles.moduleLoading]}>
            <Text style={styles.muted}>{syncMessage || "Connecting to live data..."}</Text>
          </View>
        )}
        {screen === "dashboard" && !patientDataLoading && (
          <Dashboard
            activeQueue={activeQueue}
            pauseHomeMotion={tawkBubbleOpen || humanSupportBubbleOpen || keyboardVisible}
            viewportHeight={homeViewportHeight}
            nextAppointment={nextAppointment}
            onOpen={openScreen}
            onOpenAssistant={openTawkAssistant}
            patientName={patientName}
            patientId={data?.profile?.patientNumber || ""}
            profilePhotoUrl={currentProfilePhotoUrl}
            totals={{
              appointments: data?.appointments.length || 0,
              notifications: (data?.notifications || []).filter((item) => isCurrentPatientNotification(item) && !isNotificationRead(item)).length,
              records: data?.records.length || 0,
            }}
          />
        )}
        {screen === "appointments" && (
          <Appointments
            session={session}
            busy={loading}
            appointments={data?.appointments || []}
            form={appointmentForm}
            initialStep={bookingResumeStep}
            onStepChange={(step) => {
              bookingStepRef.current = step;
              patientNavigationRef.current = patientNavigation({ ...patientNavigationRef.current, bookingStep: step });
              persistPatientNavigation();
            }}
            profile={profileForm}
            onChange={setAppointmentForm}
            onSaveProfile={saveProfileDetails}
            onSubmit={submitAppointment}
            onViewSchedule={() => openScreen("schedule")}
          />
        )}
        {screen === "reschedule" && rescheduleTarget && (
          <RescheduleAppointment
            key={`${session.uid}:${rescheduleTarget.id}`}
            session={session}
            appointment={rescheduleTarget}
            appointments={data?.appointments || []}
            busy={loading}
            onCancel={closeReschedule}
            onSubmit={(date, time) => submitReschedule(rescheduleTarget, date, time)}
          />
        )}
        {screen === "schedule" && !patientDataLoading && (
          <ScheduleHistory
            session={session}
            appointments={data?.appointments || []}
            queue={data?.queue || []}
            stale={data?.sharedAppointmentsStale}
            historyOpen={scheduleHistoryOpen}
            onHistoryOpenChange={setScheduleHistoryOpen}
          />
        )}
        {screen === "queue" && <LiveQueue session={session} />}
        {screen === "payments" && !patientDataLoading && <Payments payments={data?.payments || []} />}
        {screen === "notifications" && (
          <Notifications
            isBusy={loading || refreshing || Boolean(notificationsAction)}
            isLoading={patientDataLoading}
            isMarkingRead={notificationsAction === "read"}
            notifications={(data?.notifications || []).filter(isCurrentPatientNotification)}
            readingNotificationIds={readingNotificationIds}
            onBack={closeNotificationScreen}
            onOpenNotification={openNotification}
            onReadAll={readAllNotifications}
          />
        )}
        {profileScreen && (
          <Profile
            authenticatorNoticeUnread={authenticatorNoticeUnread}
            profileNeedsAttention={profileDetailsNeedAttention}
            backRequestRef={profileDetailsBackRequestRef}
            detailsOpen={profileDetailsOpen}
            email={session.email}
            onLogout={requestPatientLogout}
            onOpen={openScreen}
            onOpenMedicalHistory={openMedicalHistory}
            onOpenAgentSupport={() => openHumanSupport("profile")}
            patientName={patientName}
            profile={profileForm}
            profilePhotoUrl={currentProfilePhotoUrl}
            onSaveProfile={saveProfileDetails}
            onDetailsVisibleChange={handleProfileDetailsVisibleChange}
            onScrollToRequiredField={(y) => mainScreenScrollRef.current?.scrollTo({ y, animated: true })}
          />
        )}
        {screen === "privacyPolicy" && <PrivacyPolicy />}
        {screen === "termsAndConditions" && <TermsAndConditions />}
        {screen === "chat" && (
        <SavedChat
            key={session.uid}
            patientId={session.uid}
            appointments={data?.appointments || []}
            chatHeight={Math.max(240, fullChatAvailableHeight - tawkHeaderHeight)}
            initialConversation={assistantPrivacyReturn?.conversation || assistantConversationResumeRef.current || undefined}
            onBack={() => { assistantPrivacyReturnRef.current = null; assistantMedicalRecordReturnRef.current = null; assistantConversationResumeRef.current = null; setScreen("dashboard"); }}
            onOpenBooking={openAssistantBooking}
            onOpenAppPage={openAssistantPage}
            onOpenMedicalRecordEditor={openAssistantMedicalRecordEditor}
            hasSubmittedSmpe={Boolean((data?.records || []).some(isPatientSubmittedSmpeRecord))}
            onOpenHumanSupport={openHumanSupport}
            mainMenuRequest={staffChatMenuFor === session.uid ? staffChatReturnTo === "staff" ? "staff" : true : false}
            onMainMenuShown={() => setStaffChatMenuFor("")}
            onOpenPrivacyPolicy={openAssistantPrivacyPolicy}
            onRefreshAppointments={() => refreshData(session)}
            onSubmitAppointment={submitAssistantAppointment}
            patientEmail={session.email}
            patientName={patientName}
            patientPhone={profileForm.phone || profileForm.contactNumber || profileForm.mobileNumber || ""}
          />
        )}
        {screen === "humanSupport" && (
          <HumanSupport
            key={session.uid}
            chatHeight={fullChatAvailableHeight}
            onBack={() => returnToAssistantMenu("staff")}
            onEnded={returnToAssistantMenu}
            requestBackRef={humanSupportBackRequestRef}
            patientId={data?.profile?.patientNumber || session.uid}
            session={session}
            tawkConfig={tawkChatConfig}
          />
        )}
      </Animated.ScrollView>
      </KeyboardAvoidingView>
      )}

      {(humanSupportBubbleOpen || (tawkBubbleOpen && screen !== "chat" && screen !== "humanSupport")) && (
        <Modal
          animationType="none"
          navigationBarTranslucent
          onRequestClose={humanSupportBubbleOpen ? closeHumanSupport : closeTawkAssistant}
          statusBarTranslucent
          transparent
          visible
        >
          <View
            accessibilityViewIsModal
            onLayout={(event) => {
              const height = Math.round(event.nativeEvent.layout.height);
              const width = Math.round(event.nativeEvent.layout.width);
              setTawkModalViewportHeight((current) => current === height ? current : height);
              setTawkModalViewportWidth((current) => current === width ? current : width);
              if (tawkModalInitialHeightRef.current === 0) tawkModalInitialHeightRef.current = height;
            }}
            style={styles.tawkModalRoot}
          >
            <Pressable
              accessibilityLabel="Close chat"
              accessibilityRole="button"
              onPress={humanSupportBubbleOpen ? closeHumanSupport : closeTawkAssistant}
              style={StyleSheet.absoluteFill}
            />
            {humanSupportBubbleOpen ? (
              <View style={[styles.tawkBubblePanel, styles.humanSupportPanel, humanSupportPanelLayout]}>
                <HumanSupport
                  key={session.uid}
                  chatHeight={humanSupportPanelLayout.height}
                  onBack={() => returnToAssistantMenu("staff")}
                  onEnded={returnToAssistantMenu}
                  requestBackRef={humanSupportBackRequestRef}
                  patientId={data?.profile?.patientNumber || session.uid}
                  session={session}
                  tawkConfig={tawkChatConfig}
                />
              </View>
            ) : (
              <Animated.View
                style={[
                  styles.tawkBubblePanel,
                  {
                    bottom: tawkBubblePanelBottom,
                    height: tawkBubblePanelHeight,
                    width: Math.max(0, Math.min(tawkBubbleMaxWidth, (tawkModalViewportWidth || viewportWidth) - tawkBubbleSideInset * 2)),
                    opacity: tawkBubbleProgress,
                    transform: [
                      { translateY: tawkBubbleTranslateY },
                      { scale: tawkBubbleScale },
                    ],
                  },
                ]}
              >
                <SavedChat
                  key={session.uid}
                  patientId={session.uid}
                  appointments={data?.appointments || []}
                  chatHeight={Math.max(0, tawkBubblePanelHeight - tawkHeaderHeight - 2)}
                  compact
                  initialConversation={assistantPrivacyReturn?.conversation || assistantConversationResumeRef.current || undefined}
                  onBack={closeTawkAssistant}
                  onOpenBooking={openAssistantBooking}
                  onOpenAppPage={openAssistantPage}
                  onOpenMedicalRecordEditor={openAssistantMedicalRecordEditor}
                  hasSubmittedSmpe={Boolean((data?.records || []).some(isPatientSubmittedSmpeRecord))}
                  onOpenHumanSupport={openHumanSupport}
                  mainMenuRequest={staffChatMenuFor === session.uid ? staffChatReturnTo === "staff" ? "staff" : true : false}
                  onMainMenuShown={() => setStaffChatMenuFor("")}
                  onOpenPrivacyPolicy={openAssistantPrivacyPolicy}
                  onRefreshAppointments={() => refreshData(session)}
                  onSubmitAppointment={submitAssistantAppointment}
                  patientEmail={session.email}
                  patientName={patientName}
                  patientPhone={profileForm.phone || profileForm.contactNumber || profileForm.mobileNumber || ""}
                />
              </Animated.View>
            )}
          </View>
        </Modal>
      )}

      {screen === "dashboard" && !tawkBubbleOpen && !humanSupportBubbleOpen && (
        <View style={[styles.tawkNavDock, { right: tawkNavSideInset, bottom: bottomNavHeight + 12 }]}>
          {tawkPromptMounted && (
            <Animated.View
              style={{
                opacity: tawkPromptProgress,
                transform: [
                  { translateX: tawkPromptProgress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
                  { scale: tawkPromptProgress.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
                ],
              }}
            >
              <Pressable
                accessibilityLabel="Need help? Tap here to open support chat"
                accessibilityRole="button"
                onPress={openTawkAssistant}
                style={({ pressed }) => [styles.tawkPrompt, pressed && styles.tawkPromptPressed]}
              >
                <Text allowFontScaling={false} adjustsFontSizeToFit minimumFontScale={0.8} numberOfLines={1} style={styles.tawkPromptText}>Need help? Tap this</Text>
                <View pointerEvents="none" style={styles.tawkPromptPointer} />
              </Pressable>
            </Animated.View>
          )}
          <Pressable
            accessibilityLabel="Open Alphastar Assistant"
            accessibilityRole="button"
            hitSlop={6}
            onPress={openTawkAssistant}
            style={({ pressed }) => [
              styles.tawkNavButton,
              pressed && styles.tawkNavPressed,
            ]}
          >
            <ChatLauncherIcon />
          </Pressable>
        </View>
      )}

      {!keyboardVisible && !clinicalRecordDetailOpen && !(screen === "records" && recordsFormOpen) && !(profileScreen && profileDetailsOpen) && screen !== "reschedule" && screen !== "privacyPolicy" && screen !== "termsAndConditions" && screen !== "chat" && screen !== "humanSupport" && (
      <View style={[styles.nav, { height: bottomNavHeight, paddingBottom: bottomNavInset }]}>
        {patientNavItems.map((item) => {
          const selected = mainScreen === item;
          const profileAddressNeedsAttention = item === "profile" && profileDetailsNeedAttention;
          const selectedNavColor = "#109b88";
          const iconColor = selected ? selectedNavColor : "#6f8782";

          return (
          <Pressable
            key={item}
            android_ripple={{ color: "rgba(15, 143, 130, 0.18)", borderless: false }}
            accessibilityRole="button"
            accessibilityLabel={profileAddressNeedsAttention ? "Profile, home address needs completion" : navLabels[item] || screenTitles[item]}
            accessibilityState={{ selected }}
            onPress={() => openScreen(item)}
            style={({ pressed }) => [
              styles.navItem,
              pressed && styles.navItemPressed,
            ]}
          >
            <View style={styles.navIconCircle}>
              {item === "dashboard" ? (
                <WorkspaceIcon
                  name="home"
                  size={bottomNavPrimaryIconSize}
                  color={iconColor}
                />
              ) : item === "profile" ? (
                <AppIcon name="user-circle" size={bottomNavIconSize} color={iconColor} />
              ) : (
                <AppIcon name={navIcons[item] || "circle"} size={bottomNavIconSize} color={iconColor} />
              )}
              {profileAddressNeedsAttention ? <View pointerEvents="none" style={styles.navProfileAttentionDot} /> : null}
            </View>
            <Text
              allowFontScaling={false}
              style={[styles.navText, selected && styles.navTextActive, selected && { color: selectedNavColor }]}
            >
              {navLabels[item] || screenTitles[item].split(" ")[0]}
            </Text>
          </Pressable>
          );
        })}
      </View>
      )}
    </SafeAreaView>
        {screen === "securitySettings" && <View style={[StyleSheet.absoluteFill, { backgroundColor: "#c2ece3", zIndex: 30 }]}>
      <Animated.View style={[styles.flex, { opacity: tabContentOpacity }]}>
        <SecuritySettings key={session.uid} session={session} onBack={() => { Keyboard.dismiss(); openScreen("profile"); }}
          authenticatorNoticeUnread={authenticatorNoticeUnread} onOpenAuthenticator={acknowledgeAuthenticatorNotice}
          onChangePassword={changeSignedInPassword} onAuthenticatorChange={changeAuthenticatorSettings} onSignInAgain={requestPatientLogout} />
      </Animated.View>
    </View>}
    </View>
    </PatientPrivacyBoundary>
  );
}

function PatientLogoutConfirmation({ visible, onCancel, onConfirm }: {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return <Modal animationType="fade" transparent visible={visible} onRequestClose={onCancel}>
    <View style={styles.resetSuccessBackdrop}>
      <View style={styles.resetSuccessCard}>
        <Text accessibilityRole="header" allowFontScaling={false} style={styles.resetSuccessTitle}>Log out?</Text>
        <Text style={styles.resetSuccessText}>Are you sure you want to log out of your Alphastar account?</Text>
        <View style={styles.logoutConfirmActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="No, stay logged in" onPress={onCancel}
            style={({ pressed }) => [styles.logoutConfirmNoButton, pressed && styles.logoutConfirmButtonPressed]}>
            <Text allowFontScaling={false} style={styles.logoutConfirmNoText}>Cancel</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Yes, log out" onPress={onConfirm}
            style={({ pressed }) => [styles.logoutConfirmYesButton, pressed && styles.logoutConfirmButtonPressed]}>
            <Text allowFontScaling={false} style={styles.logoutConfirmYesText}>Log out</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

function Dashboard({
  activeQueue,
  pauseHomeMotion,
  viewportHeight,
  nextAppointment,
  onOpen,
  onOpenAssistant,
  patientName,
  patientId,
  profilePhotoUrl,
  totals,
}: {
  activeQueue?: QueueEntry;
  pauseHomeMotion: boolean;
  viewportHeight: number;
  nextAppointment?: Appointment;
  onOpen: (screen: Screen) => void;
  onOpenAssistant: () => void;
  patientName: string;
  patientId?: string;
  profilePhotoUrl?: string;
  totals: { appointments: number; notifications: number; records: number };
}) {
  const greetingName = getDashboardFirstName(patientName);
  const firstInitial = patientName.slice(0, 1).toUpperCase() || "P";
  const nextVisitLabel = nextAppointment ? formatVisitDate(nextAppointment.scheduledAt) : "Not scheduled";
  const queueLabel = activeQueue?.queueNo || "Available at check-in";
  const offerCarouselRef = useRef<ScrollView | null>(null);
  const [activeOfferIndex, setActiveOfferIndex] = useState(0);
  const [offerTop, setOfferTop] = useState(0);
  const [dashboardNow, setDashboardNow] = useState(() => new Date());
  const greetingText = getDashboardGreeting(dashboardNow);
  const clinicStatus = getClinicOpenStatus(dashboardNow);
  const compactHome = viewportHeight < 560;
  const visibleOfferHeight = Math.max(
    1,
    Math.min(offerCardHeight, viewportHeight - homeTopPadding - homeBottomPadding - offerTop),
  );

  useEffect(() => {
    if (pauseHomeMotion) return;

    const timer = setInterval(() => {
      setActiveOfferIndex((current) => {
        const next = (current + 1) % clinicOffers.length;
        offerCarouselRef.current?.scrollTo({
          animated: true,
          x: next * (offerCardWidth + offerCardGap),
          y: 0,
        });
        return next;
      });
    }, OFFER_SLIDE_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [pauseHomeMotion]);

  useEffect(() => {
    if (pauseHomeMotion) return;

    const timer = setInterval(() => setDashboardNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, [pauseHomeMotion]);

  function handleOfferMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const next = Math.round(event.nativeEvent.contentOffset.x / (offerCardWidth + offerCardGap));
    setActiveOfferIndex(Math.max(0, Math.min(clinicOffers.length - 1, next)));
  }

  return (
    <View style={styles.homeScreen}>
      <View style={[styles.homeHeader, compactHome && styles.homeHeaderCompact]}>
        <Image source={logoImage} style={styles.headerLogoImage} resizeMode="contain" accessibilityLabel="Alphastar Laboratory" />
        <View style={styles.headerActions}>
          <Pressable
            accessibilityLabel={`Notifications, ${totals.notifications} unread`}
            accessibilityRole="button"
            onPress={() => onOpen("notifications")}
            style={styles.headerActionButton}
          >
            <AppIcon name="bell" size={homeHeaderBellIconSize} color="#0f8f82" />
            {totals.notifications > 0 && (
              <View pointerEvents="none" style={styles.notificationDot}>
                <Text allowFontScaling={false} style={styles.notificationBadgeText}>
                  {totals.notifications > 99 ? "99+" : totals.notifications}
                </Text>
              </View>
            )}
          </Pressable>
          <Pressable
            accessibilityLabel="Help"
            accessibilityRole="button"
            onPress={onOpenAssistant}
            style={styles.headerHelpButton}
          >
            <AppIcon name="help-circle" size={homeHeaderHelpIconSize} color="#0f8f82" />
            <Text allowFontScaling={false} style={styles.headerHelpText}>Help</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.greetingRow, compactHome && styles.greetingRowCompact]}>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.homeMedicalDecor, compactHome && styles.homeMedicalDecorCompact]}
        >
          <Image accessible={false} source={homeGreetingImage} resizeMode="contain" style={styles.homeMedicalDecorImage} />
        </View>
        <View style={[styles.avatar, compactHome && styles.homeAvatarCompact]}>
          <Image source={profileLogoImage} style={styles.avatarImage} resizeMode="contain" accessibilityLabel="Alphastar Clinic logo" />
        </View>
        <View style={styles.greetingCopy}>
          <Text allowFontScaling={false} style={styles.greetingMuted}>{greetingText}</Text>
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            ellipsizeMode="tail"
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={styles.greetingName}
          >
            {greetingName}
          </Text>
          <Text selectable style={styles.greetingPatientId}>Patient ID: {patientId || "Not assigned"}</Text>
        </View>
      </View>

      <View style={[styles.openPill, compactHome && styles.openPillCompact, !clinicStatus.isOpen && styles.openPillClosed]}>
        <View style={[styles.greenDot, !clinicStatus.isOpen && styles.closedDot]} />
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[styles.openText, !clinicStatus.isOpen && styles.openTextClosed]}
        >
          {clinicStatus.label}
        </Text>
      </View>

      <View style={styles.offersHeader}>
        <Text allowFontScaling={false} style={[styles.sectionBig, styles.homeOffersTitle]}>Clinic Offers</Text>
        <View accessibilityLabel={`Offer ${activeOfferIndex + 1} of ${clinicOffers.length}`} style={styles.homeOfferPages}>
          {clinicOffers.map((offer, index) => (
            <Pressable
              accessibilityLabel={`Show offer ${index + 1}: ${offer.title}`}
              accessibilityRole="button"
              accessibilityState={{ selected: activeOfferIndex === index }}
              key={offer.id}
              onPress={() => {
                offerCarouselRef.current?.scrollTo({ x: index * (offerCardWidth + offerCardGap), y: 0, animated: true });
                setActiveOfferIndex(index);
              }}
              style={styles.homeOfferPageButton}
            >
              <View style={[styles.homeOfferPageDot, activeOfferIndex === index && styles.homeOfferPageDotActive]} />
            </Pressable>
          ))}
        </View>
      </View>
      <ScrollView
        decelerationRate="fast"
        horizontal
        disableIntervalMomentum
        onLayout={(event) => {
          const top = Math.round(event.nativeEvent.layout.y);
          setOfferTop((current) => current === top ? current : top);
        }}
        onMomentumScrollEnd={handleOfferMomentumEnd}
        ref={offerCarouselRef}
        showsHorizontalScrollIndicator={false}
        snapToInterval={offerCardWidth + offerCardGap}
        snapToAlignment="start"
        style={[styles.offerCarousel, { height: visibleOfferHeight }]}
      >
        {clinicOffers.map((offer, index) => (
          <View
            key={offer.id}
            style={[styles.offerCard, { height: visibleOfferHeight }, index === clinicOffers.length - 1 && styles.offerCardLast]}
          >
            <Image source={offer.image} style={styles.promoImage} resizeMode={offer.id === "offer3" && visibleOfferHeight >= offerCardHeight ? "cover" : "contain"} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
const homeAddressRequirements: Array<{ key: keyof PatientProfile; label: string }> = [
  { key: "houseNumber", label: "House no. / floor / unit" },
  { key: "street", label: "Street" },
  { key: "village", label: "Village / Subdivision" },
  { key: "province", label: "Province / State" },
  { key: "city", label: "City / Municipality" },
  { key: "barangay", label: "Barangay" },
];

function missingHomeAddressFields(profile: PatientProfile) {
  const missing = homeAddressRequirements
    .filter(({ key }) => {
      const value = key === "street" && !profile.city && !profile.province
        ? profile.street || profile.address
        : profile[key];
      return !String(value || "").trim();
    })
    .map(({ label }) => label);
  if (!/^\d{4}$/.test(String(profile.zipCode || "").trim())) missing.push("ZIP code (enter 4 digits)");
  return missing;
}

function Appointments({
  session,
  busy,
  appointments,
  form,
  initialStep = 0,
  onStepChange,
  profile,
  onChange,
  onSaveProfile,
  onSubmit,
  onViewSchedule,
}: {
  session: Session;
  busy: boolean;
  appointments: Appointment[];
  form: { date: string; notes: string; serviceName: string; time: string; serviceIds?: string[] };
  initialStep?: number;
  onStepChange?: (step: number) => void;
  profile: PatientProfile;
  onChange: (form: { date: string; notes: string; serviceName: string; time: string; serviceIds?: string[] }) => void;
  onSaveProfile: (profile: Partial<PatientProfile>) => Promise<void>;
  onSubmit: () => void;
  onViewSchedule?: () => void;
}) {
  const bookingBlocked = hasPendingPatientAppointment(appointments);
  const [catalog, setCatalog] = useState<Array<{service_id:string;service_name:string;description?:string;price?:number|string;status:string}>>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [catalogRetry, setCatalogRetry] = useState(0);
  useEffect(() => {
    if (bookingBlocked) return;
    let live = true;
    let fetching = false;
    let shouldRetry = true;
    const loadCatalog = async () => {
      if (!live || fetching) return;
      fetching = true;
      setCatalogLoading(true);
      setCatalogError("");
      try {
        const result = await bookingRequest<{ services: typeof catalog }>(session, "/services");
        if (!live) return;
        const activeServices = (result.services || []).filter(service => service.status === "active" && service.service_name);
        const normalizeName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
        const allowedServices = patientBookingServices.flatMap(option => {
          const service = activeServices.find(item => item.service_id === option.id)
            || activeServices.find(item => normalizeName(item.service_name) === normalizeName(option.name));
          return service ? [{ ...service, service_name: option.name }] : [];
        });
        setCatalog(allowedServices);
        setCatalogError("");
        shouldRetry = false;
      } catch (error) {
        if (!live) return;
        setCatalogError(error instanceof Error ? error.message : "Unable to load services.");
        shouldRetry = true;
      } finally {
        fetching = false;
        if (live) setCatalogLoading(false);
      }
    };
    void loadCatalog();
    const retryTimer = setInterval(() => {
      if (shouldRetry && AppState.currentState === "active") void loadCatalog();
    }, 10000);
    const appState = AppState.addEventListener("change", state => {
      if (state === "active" && shouldRetry) void loadCatalog();
    });
    return () => { live = false; clearInterval(retryTimer); appState.remove(); };
  }, [session.uid, session.idToken, catalogRetry, bookingBlocked]);
  const [slotValid, setSlotValid] = useState(false);
  const [calendarValid, setCalendarValid] = useState(false);
  const [step, setStep] = useState(initialStep);
  const stepChangeRef = useRef(onStepChange);
  stepChangeRef.current = onStepChange;
  useEffect(() => { stepChangeRef.current?.(step); }, [step]);
  const bookingKeyboard = useKeyboardFormScroll(`booking:${step}`);
  const bookingScrollRef = bookingKeyboard.scrollRef;
  const missingAddress = missingHomeAddressFields(profile);
  const [addressPromptVisible, setAddressPromptVisible] = useState(false);
  const [profileDetailsVisible, setProfileDetailsVisible] = useState(false);
  useEffect(() => {
    if (!bookingBlocked) return;
    setStep(0);
    setSlotValid(false);
    setCalendarValid(false);
    setAddressPromptVisible(false);
    setProfileDetailsVisible(false);
  }, [bookingBlocked]);
  const profileDetailsBackRequestRef = useRef<(() => void) | null>(null);
  const profileDetailsKeyboard = useKeyboardFormScroll(`booking-profile:${profileDetailsVisible}`);
  const profileDetailsScrollRef = profileDetailsKeyboard.scrollRef;
  const steps = ["Service", "Date", "Time", "Notes", "Review"];
  const selectedServiceId = form.serviceIds?.[0];
  const selectedService = catalog.find(service => service.service_id === selectedServiceId);
  const hasSelectedService = form.serviceIds?.length === 1 && selectedService?.service_name === form.serviceName;
  const dateValid = isBookingDate(form.date) && form.date >= clinicDate();
  const canContinue = !bookingBlocked && (step === 0 ? hasSelectedService : step === 1 ? dateValid && calendarValid : step === 2 ? slotValid && Boolean(form.time) : true);
  const canOpenStep = (index: number) => {
    if (busy || bookingBlocked) return false;
    if (index <= step) return true;
    if (!hasSelectedService) return false;
    if (index >= 2 && (!dateValid || step === 1 && !calendarValid)) return false;
    if (index >= 3 && (!form.time || !slotValid)) return false;
    return true;
  };
  const closeAddressPrompt = () => {
    setAddressPromptVisible(false);
  };
  const openProfileDetails = () => {
    Keyboard.dismiss();
    setAddressPromptVisible(false);
    setProfileDetailsVisible(true);
  };
  const closeProfileDetails = () => {
    Keyboard.dismiss();
    setProfileDetailsVisible(false);
  };
  const requestCloseProfileDetails = () => {
    if (profileDetailsBackRequestRef.current) profileDetailsBackRequestRef.current();
    else closeProfileDetails();
  };
  const requestStep = (nextStep: number) => {
    if (!canOpenStep(nextStep)) return;
    if (nextStep > step && missingAddress.length) {
      setAddressPromptVisible(true);
      bookingScrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    Keyboard.dismiss();
    setStep(nextStep);
  };
  const [serviceWidth, setServiceWidth] = useState(0);
  const [serviceTextSizes, setServiceTextSizes] = useState<Record<string, { layout: string; height: number }>>({});
  const { fontScale } = useWindowDimensions();
  const columns = fontScale > 1.3 || (serviceWidth > 0 && serviceWidth < 270) ? 1 : serviceWidth >= 600 ? 3 : 2;
  const serviceCardWidth = serviceWidth ? (serviceWidth - 8 * (columns - 1)) / columns : "48%";
  const serviceLayout = `${serviceCardWidth}:${fontScale}`;
  const serviceCardHeight = Math.ceil(Math.max(58, ...Object.values(serviceTextSizes)
    .filter(size => size.layout === serviceLayout).map(size => size.height + 24)));
  const visibleStep = bookingBlocked ? 0 : step;
  const bookingHeading = <>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.2} style={styles.bookingTitle}>Alphastar Home Service</Text>
        <View style={styles.bookingSteps}>
          {steps.map((label, index) => <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={`Step ${index + 1}: ${label}`}
            accessibilityState={{ selected: index === visibleStep, disabled: !canOpenStep(index) }}
            disabled={!canOpenStep(index)}
            onPress={() => requestStep(index)}
            style={({ pressed }) => [styles.bookingStep, pressed && { opacity: 0.7 }]}
          >
            {index < steps.length - 1 && <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.bookingStepConnector, index < visibleStep && styles.bookingStepConnectorActive]} />}
            <View style={[styles.bookingStepDot, index <= visibleStep && styles.bookingStepActive]}><Text maxFontSizeMultiplier={1.2} style={[styles.bookingStepNumber, index <= visibleStep && styles.bookingStepNumberActive]}>{index + 1}</Text></View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.2} style={[styles.bookingStepLabel, index === visibleStep && styles.bookingStepLabelActive]}>{label}</Text>
          </Pressable>)}
        </View>
        {!bookingBlocked && <>
          <Text accessibilityLiveRegion="polite" style={[styles.bookingIntro, { marginBottom: 8 }]}>Step {step + 1} of 5 · {steps[step]}</Text>
          <Text accessibilityRole="header" style={styles.bookingLabel}>{["Select a service", "Preferred date", "Available time", "Notes (optional)", "Review appointment"][step]}</Text>
        </>}
  </>;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      {bookingBlocked ? <View style={[styles.bookingPanel, { flex: 1, minHeight: 0, paddingTop: 12, paddingBottom: 12 }]}>
        {bookingHeading}
        <ScrollView style={styles.bookingScroll} contentContainerStyle={styles.bookingActiveContent} showsVerticalScrollIndicator={false}>
          <Pressable accessibilityRole="link" accessibilityLabel="Go to your active appointment schedule" onPress={onViewSchedule} style={styles.bookingActiveLink}>
            <Text accessibilityLiveRegion="polite" style={styles.bookingActiveText}>
              <Text>You already have an active home-service appointment.</Text>{" "}
              <Text style={styles.bookingActiveLinkText}>Go to your active appointment schedule.</Text>
            </Text>
          </Pressable>
        </ScrollView>
        <View style={styles.bookingActiveFooter}>
          <Pressable accessibilityRole="button" accessibilityLabel="Next" accessibilityState={{ disabled: true }} disabled style={[styles.bookingNextButton, styles.bookingInactiveNext]}>
            <Text style={styles.bookingInactiveNextText}>Next</Text>
          </Pressable>
        </View>
      </View> : <>
      <View style={[styles.bookingPanel, { flex: 1, minHeight: 0, paddingTop: 12, paddingBottom: 12 }]}>
        {step !== 3 && bookingHeading}
        <ScrollView key={`booking-${step}`} ref={bookingScrollRef} style={styles.bookingScroll} contentContainerStyle={[{ paddingBottom: 24 + (bookingKeyboard.bottomInset ?? 0) }, step === 0 && !catalog.length && styles.bookingServicesScrollContent]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onFocus={bookingKeyboard.onFocus} onBlur={bookingKeyboard.onBlur} onLayout={bookingKeyboard.keepFocusedVisible} onContentSizeChange={bookingKeyboard.keepFocusedVisible} onScroll={bookingKeyboard.onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} bounces={false}>
        {/* Let Notes scroll past its heading when the keyboard leaves little room. */}
        {step === 3 && bookingHeading}
        {step === 0 && <>
        {catalogLoading && !catalog.length ? <View accessibilityLiveRegion="polite" style={[styles.bookingServicesStatus, styles.bookingServicesStatusFill]}>
          <ActivityIndicator accessibilityLabel="Loading services" color="#0f8f82" size="small" />
          <Text style={styles.bookingServicesStatusText}>Loading...</Text>
        </View> : (catalogError || !catalog.length) ? <View accessibilityLiveRegion="polite" style={[styles.bookingServicesStatus, !catalog.length && styles.bookingServicesStatusFill]}>
          <Text style={styles.bookingServicesStatusText}>{catalogError || "Please try loading the services again."}</Text>
          <Pressable accessibilityRole="button" onPress={() => setCatalogRetry(current => current + 1)} style={styles.secondaryButton}><Text style={styles.secondaryText}>Retry services</Text></Pressable>
        </View> : null}
        {catalog.length > 0 && <View style={styles.serviceGrid} onLayout={event => setServiceWidth(event.nativeEvent.layout.width)}>
          {catalog.map((service) => {
            const selected = hasSelectedService && selectedServiceId === service.service_id;
            return <Pressable
                key={service.service_id}
                accessibilityRole="button"
                disabled={busy}
                accessibilityState={{ selected, disabled: busy }}
                onPress={() => {
                  setSlotValid(false);
                  onChange({ ...form, serviceIds: [service.service_id], serviceName: service.service_name, time: "" });
                }}
                style={[styles.serviceButton, { width: serviceCardWidth, minHeight: serviceCardHeight }, selected && styles.serviceActive]}
              >
                <Text
                  onTextLayout={event => {
                    const height = Math.ceil(event.nativeEvent.lines.reduce((total, line) => total + line.height, 0));
                    setServiceTextSizes(current => current[service.service_id]?.layout === serviceLayout && current[service.service_id]?.height === height
                      ? current : { ...current, [service.service_id]: { layout: serviceLayout, height } });
                  }}
                  style={[styles.serviceText, selected && styles.serviceTextActive]}
                >
                  {service.service_name}
                </Text>
              </Pressable>;
          })}
        </View>}
        </>}
        {step === 1 && <>
        <BookingDatePicker session={session} service={form.serviceName} refreshKey={appointments.map(item => `${item.id}:${item.status}:${item.updatedAt}`).join("|")} onValidity={setCalendarValid} value={form.date} onChange={date => { setSlotValid(false); onChange({ ...form, date, time: "" }); }} />
        </>}
        {step >= 2 && <View style={step === 2 ? undefined : { display: "none" }}>
        {Boolean(form.serviceName) && (
        <ServiceTimeSlots
          session={session} service={form.serviceName} date={form.date} selected={form.time}
          refreshKey={appointments.map(item => item.id + ":" + item.status + ":" + item.updatedAt).join("|")}
          onSelect={time => onChange({ ...form, time })} onValidity={setSlotValid}
        />
        )}
        {!form.serviceName && <Text style={styles.muted}>Select a service to see its available times.</Text>}
        </View>}
        {step === 3 && <>
        <TextInput
          accessibilityLabel="Notes (optional)"
          style={[styles.input, styles.textArea, styles.bookingNotesInput]}
          multiline
          scrollEnabled
          onChangeText={(notes) => onChange({ ...form, notes })}
          onContentSizeChange={bookingKeyboard.keepFocusedVisible}
          placeholder="Anything you would like the clinic to know"
          placeholderTextColor="#526e66"
          selectionColor="#0f8f82"
          underlineColorAndroid="transparent"
          value={form.notes}
        />
        </>}
        {step === 4 && <View style={styles.card}>
          <Text style={styles.bookingLabel}>Service</Text><Text style={styles.cardMain}>{form.serviceName}</Text>
          <Text style={styles.bookingLabel}>Schedule</Text><Text style={styles.cardMain}>{formatDate(toIso(form.date, form.time) || undefined)}</Text>
          <Text style={styles.bookingLabel}>Home-service address</Text><Text style={styles.cardMain}>{profile.address || "Profile address"}</Text>
          <Text style={styles.bookingLabel}>Notes</Text><Text style={styles.cardMain}>{form.notes.trim() || "No notes added"}</Text>
          {!slotValid && <Text style={styles.bookingFooter}>Your selected time is being checked or is no longer available. Go back to Time to choose an available slot.</Text>}
        </View>}
        </ScrollView>
        <View style={{ flexDirection: "row", gap: 10, paddingTop: 8, alignItems: "center" }}>
          {step > 0 && <Pressable accessibilityRole="button" disabled={busy} onPress={() => { Keyboard.dismiss(); setStep(current => current - 1); }} style={[styles.secondaryButton, { flex: 1 }]}><Text style={styles.secondaryText}>Back</Text></Pressable>}
          <View style={{ flex: 2 }}>
            {step < 4
              ? <PrimaryButton label="Next" buttonStyle={styles.bookingNextButton} disabled={busy || !canContinue} onPress={() => requestStep(step + 1)} />
              : <PrimaryButton busy={busy} label={busy ? "Submitting appointment…" : "Submit appointment"} buttonStyle={styles.bookingSubmitButton} disabled={busy || !hasSelectedService || !slotValid || !form.time || !dateValid} onPress={onSubmit} />}
          </View>
        </View>
      </View>
      <Modal
        animationType="fade"
        onRequestClose={closeAddressPrompt}
        transparent
        visible={addressPromptVisible}
      >
        <View style={styles.resetSuccessBackdrop}>
          <View style={[styles.resetSuccessCard, styles.bookingAddressPromptCard]}>
            <Text accessibilityRole="header" allowFontScaling={false} style={[styles.resetSuccessTitle, styles.bookingAddressPromptTitle]}>Complete your address</Text>
            {missingAddress.length > 0 ? <ScrollView style={{ flexGrow: 0, alignSelf: "stretch" }} contentContainerStyle={styles.bookingAddressPromptFieldList} showsVerticalScrollIndicator={false}>
              {missingAddress.map((field) => <View key={field} style={styles.bookingAddressMissingRow}>
                <Text allowFontScaling={false} style={styles.bookingAddressPromptBullet}>•</Text>
                <Text allowFontScaling={false} style={styles.bookingAddressPromptFieldText}>{field}</Text>
              </View>)}
            </ScrollView> : null}
            <View style={styles.bookingAddressPromptActions}>
              <Pressable accessibilityRole="button" onPress={closeAddressPrompt} style={styles.bookingAddressLaterButton}>
                <Text allowFontScaling={false} style={styles.bookingAddressLaterText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={openProfileDetails} style={styles.bookingAddressGoButton}>
                <Text allowFontScaling={false} style={styles.bookingAddressGoText}>Edit address</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        animationType="slide"
        onRequestClose={requestCloseProfileDetails}
        visible={profileDetailsVisible}
      >
        <SafeAreaView edges={["top", "left", "right"]} style={styles.profileDetailsModalPage}>
          <View style={[styles.notificationHeader, styles.mintSectionHeader, styles.profileDetailsFixedHeader]}>
            <Pressable
              accessibilityLabel="Back from Profile details"
              accessibilityRole="button"
              hitSlop={8}
              onPress={requestCloseProfileDetails}
              style={({ pressed }) => [styles.notificationBackButton, pressed && styles.notificationBackButtonPressed]}
            >
              <AppIcon name="chevron-left" size={24} color="#111827" />
            </Pressable>
            <Text
              accessibilityRole="header"
              allowFontScaling={false}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              numberOfLines={1}
              style={[styles.notificationTitle, styles.profileDetailsFixedTitle]}
            >
              Profile details
            </Text>
          </View>
          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <ScrollView ref={profileDetailsScrollRef} style={styles.flex} contentContainerStyle={[styles.profileContent, styles.profileDetailsModalContent, { paddingBottom: styles.profileDetailsModalContent.paddingBottom + profileDetailsKeyboard.bottomInset }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onFocus={profileDetailsKeyboard.onFocus} onBlur={profileDetailsKeyboard.onBlur} onLayout={profileDetailsKeyboard.keepFocusedVisible} onContentSizeChange={profileDetailsKeyboard.keepFocusedVisible} onScroll={profileDetailsKeyboard.onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
              <View style={styles.profileScreen}>
                <ProfileDetailsForm
                  backRequestRef={profileDetailsBackRequestRef}
                  email={session.email || profile.email || ""}
                  hideInlineHeader
                  onBack={closeProfileDetails}
                  onScrollToFirstRequiredField={(y) => profileDetailsScrollRef.current?.scrollTo({ y, animated: true })}
                  onSave={onSaveProfile}
                  profile={{ ...profile, email: session.email || profile.email || "", userId: session.uid }}
                />
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
      </>}
    </KeyboardAvoidingView>
  );
}

const medicalHistoryQuestions = [
  ["frequentSevereHeadache", "Frequent or severe headache"],
  ["dizzinessFaintingSpell", "Dizziness or fainting spell"],
  ["eyeVisionTrouble", "Eye or vision trouble"],
  ["noseEarThroatProblem", "Nose, ear or throat problem"],
  ["allergySkinDisease", "Allergy or any skin disease"],
  ["tuberculosis", "Tuberculosis"],
  ["asthmaLungDisease", "Asthma or any lung disease"],
  ["heartDiseaseHeartAttack", "Heart disease or heart attack"],
  ["highLowBloodPressure", "High or low blood pressure"],
  ["stomachLiverIntestinalDisease", "Stomach, liver, intestinal disease"],
  ["kidneyBladderDisease", "Kidney or bladder disease"],
  ["hernia", "Hernia"],
  ["diabetesMellitus", "Diabetes mellitus"],
  ["otherEndocrineDisease", "Other endocrine disease"],
  ["typhoidParatyphoidFever", "Typhoid or paratyphoid fever"],
  ["hepatitisInfectiousDisease", "Hepatitis A, B, C or other infectious disease"],
  ["sexuallyTransmittedDisease", "Sexually transmitted disease"],
  ["cancerTumor", "Cancer or tumor"],
  ["neurologicDisorders", "Neurologic disorders, epilepsy, seizures, stroke"],
  ["mentalDisorderDepressionAnxiety", "Mental disorder of any sort, depression, or anxiety"],
  ["arthritisRheumatismFracture", "Arthritis, rheumatism, broken bone or fracture"],
  ["previousInjuries", "Previous injuries"],
  ["previousOperations", "Previous operations"],
  ["previousHospitalization", "Previous hospitalization"],
  ["delayedMenstruation", "Delayed menstruation"],
] as const;

function isPatientSubmittedSmpeRecord(record: MedicalRecord) {
  return record.patientSubmitted === true && record.recordType === "patient_medical_record" &&
    record.deleted !== true && !record.deletedAt;
}

const personalBackgroundFields = [
  ["lastName", "Last Name"], ["firstName", "First Name"], ["middleName", "Middle Name"], ["sex", "Sex"], ["age", "Age"], ["dateOfBirth", "Date of Birth (YYYY-MM-DD)"], ["placeOfBirth", "Place of Birth"], ["civilStatus", "Civil Status"], ["religion", "Religion"], ["school", "School"], ["emailAddress", "Email Address"], ["contactNumber", "Contact Number"], ["guardianName", "Guardian's Name"], ["relationship", "Guardian's Relationship to You"], ["guardianContactNumber", "Guardian's Contact Number"],
] as const;

const guardianPersonalFieldKeys = new Set<string>(["guardianName", "relationship", "guardianContactNumber"]);

const personalChoiceOptions: Record<string, readonly string[]> = {
  civilStatus: ["Single", "Married", "Engaged", "In a relationship", "Separated", "Divorced", "Widowed", "Prefer not to say"],
  relationship: ["Mother", "Father", "Grandparent", "Sibling", "Aunt / Uncle", "Legal Guardian", "Other"],
  sex: ["Male", "Female", "Intersex", "Prefer not to say"],
};

const keyboardPersonalFieldKeys = personalBackgroundFields
  .map(([key]) => key)
  .filter((key) => key !== "dateOfBirth" && !personalChoiceOptions[key]);

const physicalAssessmentFields = [
  ["height", "Height (cm)"], ["weight", "Weight (kg)"], ["bloodPressure", "Blood Pressure"], ["pulseRate", "Pulse Rate (bpm)"], ["respiratoryRate", "Respiratory Rate (cpm)"], ["temperature", "Temperature (°C)"],
] as const;

const smpeTemplateAssets = { smape: Asset.fromModule(require("../assets/SMAPE.pdf")), mape: Asset.fromModule(require("../assets/MAPE.pdf")) };

async function loadSmpeTemplateBase64(type: ExaminationType = "smape") {
  const smpeTemplateAsset = smpeTemplateAssets[type];
  if (Platform.OS === "web") {
    const response = await fetch(smpeTemplateAsset.uri);
    if (!response.ok) throw new Error("The medical form PDF could not be loaded.");
    const imageBlob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("The medical form PDF could not be read."));
      reader.onload = () => {
        const base64 = String(reader.result || "").split(",")[1] || "";
        if (base64) resolve(base64);
        else reject(new Error("The medical form PDF is empty."));
      };
      reader.readAsDataURL(imageBlob);
    });
  }
  await smpeTemplateAsset.downloadAsync();
  const localUri = smpeTemplateAsset.localUri || smpeTemplateAsset.uri;
  return FileSystem.readAsStringAsync(localUri, { encoding: FileSystem.EncodingType.Base64 });
}

function escapeSmpeHtml(value: unknown) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
}

function getSmpeRemarks(
  medicalHistory: Record<string, string | undefined>,
  medicalHistoryDetails: Record<string, string | undefined>,
  physicalAssessment: Partial<NonNullable<MedicalRecord["physicalAssessment"]>>,
) {
  const historyRemarks = medicalHistoryQuestions.flatMap(([key], index) => {
    const answer = String(medicalHistory[key] || "").trim().toLowerCase();
    const detail = String(medicalHistoryDetails[key] || "").trim();
    return answer === "yes" && detail ? [(index + 1) + ". " + detail] : [];
  });
  // The extra question is no longer part of the form. Keep affirmative answers
  // from older records in printed remarks without recreating question 26.
  // The existing backend defaults an omitted legacy answer to "no"; that must
  // not add an unwanted extra question to newly submitted forms.
  const legacyAnswer = String(medicalHistory.otherMedicalCondition || "").trim().toLowerCase();
  const legacyDetail = String(medicalHistoryDetails.otherMedicalCondition || "").trim();
  const legacyRemarks = legacyAnswer === "yes" ? "Other medical condition: Yes" + (legacyDetail ? " — " + legacyDetail : "") : "";
  return [...historyRemarks, legacyRemarks, String(physicalAssessment.remarks || "").trim()].filter(Boolean).join("; ");
}

async function exportSmpePdf(data: {
  patientPhoto?: string;
  examinationType?: ExaminationType;
  personalBackground: Partial<NonNullable<MedicalRecord["personalBackground"]>>;
  medicalHistory: Record<string, string | undefined>;
  medicalHistoryDetails: Record<string, string | undefined>;
  physicalAssessment: Partial<NonNullable<MedicalRecord["physicalAssessment"]>>;
}) {
  const templateBase64 = await loadSmpeTemplateBase64(data.examinationType);
  const { fillExaminationPdf } = require("../schemas/examination-pdf");
  const base64 = await fillExaminationPdf(templateBase64, examinationPrintData(data), medicalHistoryQuestions);
  return downloadMedicalPdf(base64, data.examinationType || "smape");
}

function SmpeFormPreview(props: ExaminationPrintData & { showForm?: boolean }) {
  return <ExaminationFormPreview {...props} questions={medicalHistoryQuestions} />;
}

function FloatingPatientInput({
  accessibilityLabel,
  autoCapitalize,
  containerStyle,
  editable = true,
  error,
  inputRef,
  keyboardType,
  label,
  onChangeText,
  onFocusChange,
  onFocus,
  onBlur,
  onSubmitEditing,
  returnKeyType,
  value,
}: {
  accessibilityLabel: string;
  autoCapitalize?: TextInputProps["autoCapitalize"];
  containerStyle?: ViewStyle;
  editable?: boolean;
  error?: string;
  inputRef?: (input: TextInput | null) => void;
  keyboardType?: TextInputProps["keyboardType"];
  label: string;
  onChangeText: (value: string) => void;
  onFocusChange?: (focused: boolean) => void;
  onFocus?: TextInputProps["onFocus"];
  onBlur?: TextInputProps["onBlur"];
  onSubmitEditing?: TextInputProps["onSubmitEditing"];
  returnKeyType?: TextInputProps["returnKeyType"];
  value: string;
}) {
  const [focused, setFocused] = useState(false);
  const labelProgress = useRef(new Animated.Value(value.trim() ? 1 : 0)).current;
  const shouldFloat = focused || Boolean(value.trim());

  useEffect(() => {
    const animation = Animated.timing(labelProgress, {
      duration: 170,
      easing: Easing.out(Easing.cubic),
      toValue: shouldFloat ? 1 : 0,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [labelProgress, shouldFloat]);

  return <View style={[styles.recordFloatingField, containerStyle]}>
    <View style={styles.recordInputSurface}>
    <Animated.Text
      allowFontScaling={false}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      numberOfLines={1}
      pointerEvents="none"
      style={[
        styles.recordFloatingLabel,
        {
          fontSize: labelProgress.interpolate({ inputRange: [0, 1], outputRange: [14, 11] }),
          left: 14,
          right: 14,
          top: labelProgress.interpolate({ inputRange: [0, 1], outputRange: [26, 9] }),
        },
        shouldFloat && styles.recordFloatingLabelRaised,
      ]}
    >
      {label}
    </Animated.Text>
    <TextInput
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !editable }}
      editable={editable}
      selectTextOnFocus={editable}
      autoCapitalize={autoCapitalize}
      ref={inputRef}
      keyboardType={keyboardType}
      onBlur={(event) => {
        setFocused(false);
        onFocusChange?.(false);
        onBlur?.(event);
      }}
      onChangeText={onChangeText}
      onFocus={(event) => {
        setFocused(true);
        onFocusChange?.(true);
        onFocus?.(event);
      }}
      onSubmitEditing={onSubmitEditing}
      placeholder=""
      underlineColorAndroid="transparent"
      returnKeyType={returnKeyType}
      style={[styles.recordFieldInput, styles.recordCompactInput, styles.recordFloatingInput, focused && styles.recordFloatingInputActive, error && styles.recordFloatingInputError, !editable && { backgroundColor: "#edf0ef", color: "#61716d" }]}
      value={value}
    />
    </View>
    {error && <Text style={styles.recordFloatingErrorText}>{error}</Text>}
  </View>;
}

function DateOfBirthPicker({
  containerStyle,
  error,
  onChange,
  value,
}: {
  containerStyle?: ViewStyle;
  error?: string;
  onChange: (value: string) => void;
  value: string;
}) {
  const [open, setOpen] = useState(false);
  const selectedLabel = isBookingDate(value)
    ? new Date(`${value}T00:00:00Z`).toLocaleDateString("en-PH", { day: "numeric", month: "short", timeZone: "UTC", year: "numeric" })
    : "Date of Birth";
  const openCalendar = () => {
    Keyboard.dismiss();
    setOpen(true);
  };

  return <View style={[styles.recordDateFieldWrap, containerStyle]}>
    <Pressable
      accessibilityLabel="Date of Birth"
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={openCalendar}
      style={[styles.recordDateField, open && styles.recordDateFieldActive, error && styles.recordFloatingInputError]}
    >
      <View style={styles.recordDateFieldCopy}>
        {isBookingDate(value) && <Text style={styles.recordDateFieldLabel}>Date of Birth</Text>}
        <Text numberOfLines={1} style={[styles.recordDateFieldValue, !isBookingDate(value) && styles.recordDateFieldPlaceholder]}>{selectedLabel}</Text>
      </View>
      <AppIcon name="calendar" size={18} color="#0f8f82" />
    </Pressable>
    {error && <Text style={styles.recordFloatingErrorText}>{error}</Text>}
    <PatientBirthDateCalendar visible={open} value={value} onCancel={() => setOpen(false)}
      onConfirm={date => { onChange(date); setOpen(false); }} />
  </View>;
}

function ChoiceField({
  containerStyle,
  error,
  label,
  onChange,
  options,
  value,
}: {
  containerStyle?: ViewStyle;
  error?: string;
  label: string;
  onChange: (value: string) => void;
  options: readonly string[];
  value: string;
}) {
  return <View style={[styles.recordChoiceFieldWrap, containerStyle]}>
    <ConnectedSelect accessibilityLabel={label} label={label} placeholder={label} value={value}
      options={options.map(option => ({ value: option, label: option }))} onChange={onChange}
      fieldStyle={{ minHeight: 76 }} error={Boolean(error)} />
    {error && <Text style={styles.recordFloatingErrorText}>{error}</Text>}
  </View>;
}

function Records({
  patientUid,
  formType = "smape",
  onChooseForm,
  busy,
  formOpen,
  initialStep = 0,
  onStepChange,
  historyBackRequestRef,
  leaveRequestRef,
  onHistoryRecordChange,
  openLatestRecordForEdit,
  onFormOpenChange,
  onSavedRecordOpenChange,
  onOpenNotifications,
  onOpenPrivacyPolicy,
  onOpenMedicalRecords,
  onOpenFormHistory,
  onSubmit,
  profile,
  records,
  recordsReady = true,
  statusOnly,
  statusRecordId,
}: {
  patientUid: string;
  formType?: ExaminationType;
  onChooseForm?: (type: ExaminationType) => void;
  busy: boolean;
  formOpen: boolean;
  initialStep?: number;
  onStepChange?: (step: number) => void;
  historyBackRequestRef?: { current: (() => void) | null };
  leaveRequestRef?: { current: ((leave: () => void) => void) | null };
  onHistoryRecordChange?: (recordId: string | null) => void;
  openLatestRecordForEdit: boolean;
  onFormOpenChange: (open: boolean) => void;
  onSavedRecordOpenChange: (open: boolean) => void;
  onOpenNotifications: () => void;
  onOpenPrivacyPolicy: () => void;
  onOpenMedicalRecords: () => void;
  onOpenFormHistory?: () => void;
  onSubmit: (input: PatientMedicalRecordInput) => Promise<MedicalRecord | void>;
  profile: PatientProfile | null;
  records: MedicalRecord[];
  recordsReady?: boolean;
  statusOnly: boolean;
  statusRecordId: string | null;
}) {
  const draftName = examinationDraftName(formType);
  const { fontScale: formFontScale } = useWindowDimensions();
  const personalBackgroundFields = examinationPersonalFields(formType);
  const guardianPersonalFieldKeys = examinationContactFields;
  const keyboardPersonalFieldKeys = personalBackgroundFields.map(([key]) => key).filter(key => key !== "dateOfBirth" && !personalChoiceOptions[key]);
  const form = examinationForms[formType];
  const initialPersonal = useMemo(() => ({
    presentAddress: "", requestedBy: "", lastMenstrualPeriod: "", companyOccupation: "", emergencyContactName: "", emergencyContactNumber: "", age: "", civilStatus: "", contactNumber: profile?.phone || profile?.contactNumber || "", dateOfBirth: "", emailAddress: profile?.email || "", firstName: "", guardianContactNumber: "", guardianName: "", lastName: "", middleName: "", placeOfBirth: "", relationship: "", religion: "", school: "", sex: "",
  }), [profile?.contactNumber, profile?.email, profile?.phone]);
  const emptyHistory = useMemo(
    () => Object.fromEntries(medicalHistoryQuestions.map(([key]) => [key, ""])) as Record<string, "" | "yes" | "no">,
    [],
  );
  const [step, setStep] = useState(formOpen ? initialStep === 3 ? 4 : !statusOnly && initialStep === 6 ? 1 : initialStep : 0);
  const stepChangeRef = useRef(onStepChange);
  stepChangeRef.current = onStepChange;
  useEffect(() => { stepChangeRef.current?.(step); }, [step]);
  const recordKeyboard = useKeyboardFormScroll(`${formOpen}:${step}`);
  useEffect(() => {
    if (statusOnly || !formOpen || step < 1 || step > 4) return;
    Keyboard.dismiss();
    recordKeyboard.resetToTop();
  }, [formType, formOpen, statusOnly, step, recordKeyboard.resetToTop]);
  const historyScrollRef = useRef<ScrollView | null>(null);
  const recordInsets = useSafeAreaInsets();
  const recordInputRefs = useRef<Record<string, TextInput | null>>({});
  const formWasOpenRef = useRef(formOpen);
  const [smpeDraft, setSmpeDraft, clearSmpeDraft, smpeDraftReady] = usePatientDraft(patientUid, draftName, () => ({
    patientPhoto: "",
    schoolIdPhoto: "",
    recordId: null as string | null,
    personal: initialPersonal,
    history: emptyHistory,
    details: {} as Record<string, string>,
    physical: { bloodPressure: "", height: "", pulseRate: "", remarks: "", respiratoryRate: "", temperature: "", weight: "" },
  }));
  function setSmpeField<K extends keyof typeof smpeDraft>(field: K, value: React.SetStateAction<(typeof smpeDraft)[K]>) {
    setSmpeDraft(current => ({ ...current, [field]: typeof value === "function" ? (value as (previous: (typeof smpeDraft)[K]) => (typeof smpeDraft)[K])(current[field]) : value }));
  }
  const activeRecordId = smpeDraft.recordId;
  useEffect(() => {
    if (!statusOnly && formOpen && smpeDraftReady) onSavedRecordOpenChange(Boolean(activeRecordId));
  }, [activeRecordId, formOpen, smpeDraftReady, statusOnly, onSavedRecordOpenChange]);
  const [medicalRecordSuccessVisible, setMedicalRecordSuccessVisible] = useState(false);
  const [lastSubmitWasEdit, setLastSubmitWasEdit] = useState(false);
  const [acceptedSubmission, setAcceptedSubmission] = useState<MedicalRecord | null>(null);
  const submitPendingRef = useRef(false);
  const acceptedSubmissionDeleted = Boolean(acceptedSubmission && records.some(record => record.id === acceptedSubmission.id &&
    (record.deleted === true || Boolean(record.deletedAt))));
  const submittedForm = (!acceptedSubmissionDeleted ? acceptedSubmission : null) || records.find(record => isPatientSubmittedSmpeRecord(record)
    && (!record.userId || record.userId === patientUid));
  const submissionLockedRef = useRef(Boolean(submittedForm));
  submissionLockedRef.current = Boolean(submittedForm);
  const [selectedKind, setSelectedKind] = useState<ExaminationType | null>(null);
  const [photoBusy, setPhotoBusy] = useState<"portrait" | "school-id" | null>(null);
  const photoBusyRef = useRef(false);
  const [medicalHistorySearch, setMedicalHistorySearch] = useState("");
  const [selectedStatusRecordId, setSelectedStatusRecordId] = useState<string | null>(null);
  const [printingRecordId, setPrintingRecordId] = useState<string | null>(null);
  const printPendingRef = useRef(false);
  const savedRecordsRef = useRef(records);
  savedRecordsRef.current = records;
  const printContextRef = useRef({ uid: patientUid, active: true });
  const leavePending = useRef(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    const context = { uid: patientUid, active: true };
    printContextRef.current = context;
    return () => { context.active = false; };
  }, [patientUid]);
  const [personalFieldErrors, setPersonalFieldErrors] = useState<Record<string, string>>({});
  const personalInputRefs = useRef<Record<string, TextInput | null>>({});
  const personalBackground = smpeDraft.personal;
  const schoolProof = useMemo(() => schoolIdImage(smpeDraft.schoolIdPhoto), [smpeDraft.schoolIdPhoto]);
  async function attachPatientPhoto() {
    if (photoBusyRef.current) return;
    const context = printContextRef.current;
    photoBusyRef.current = true; setPhotoBusy("portrait");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsEditing:true,aspect:[1,1],quality:1});
      if (result.canceled || !context.active) return;
      const image = result.assets[0], side = Math.min(image.width,image.height);
      const editor = ImageManipulator.manipulate(image.uri);
      editor.crop({originX:Math.floor((image.width-side)/2),originY:Math.floor((image.height-side)/2),width:side,height:side}).resize({width:300,height:300});
      const rendered = await editor.renderAsync();
      const saved = await rendered.saveAsync({format:SaveFormat.JPEG,compress:.7,base64:true});
      try {
        if (!context.active || context.uid !== patientUid) return;
        if (!saved.base64 || saved.base64.length > 179000) throw new Error("Please choose a smaller photo.");
        setSmpeField("patientPhoto", "data:image/jpeg;base64," + saved.base64);
      } finally { await FileSystem.deleteAsync(saved.uri,{idempotent:true}).catch(()=>{}); }
    } catch (error) { if (context.active) Alert.alert("Photo could not be attached", friendlyErrorMessage(error)); }
    finally { photoBusyRef.current = false; if (context.active) setPhotoBusy(null); }
  }
  async function attachSchoolId() {
    if (photoBusyRef.current || formType !== "smape" || submissionLockedRef.current) return;
    const context = printContextRef.current;
    photoBusyRef.current = true; setPhotoBusy("school-id");
    try {
      // Keep the entire ID legible: unlike the portrait, never crop it square.
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: false, quality: 1 });
      if (result.canceled || !context.active) return;
      const image = result.assets[0];
      if (!image?.uri || image.width < 100 || image.height < 60 || image.width * image.height > 40_000_000) throw new Error("Choose a clear school ID image of at least 100 × 60 pixels, up to 40 megapixels.");
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      const editor = ImageManipulator.manipulate(image.uri);
      editor.resize({ width: Math.max(1, Math.round(image.width * scale)), height: Math.max(1, Math.round(image.height * scale)) });
      const rendered = await editor.renderAsync();
      const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: .65, base64: true });
      try {
        if (!context.active || printContextRef.current !== context || submissionLockedRef.current) return;
        if (!saved.base64 || saved.base64.length > 579000) throw new Error("Choose a smaller, clear school ID image.");
        setSmpeField("schoolIdPhoto", "data:image/jpeg;base64," + saved.base64);
        setPersonalFieldErrors(current => { const next = { ...current }; delete next.schoolIdPhoto; return next; });
      } finally { await FileSystem.deleteAsync(saved.uri, { idempotent: true }).catch(() => {}); }
    } catch (error) { if (context.active) Alert.alert("School ID could not be attached", friendlyErrorMessage(error)); }
    finally { photoBusyRef.current = false; if (context.active) setPhotoBusy(null); }
  }
  const setPersonalBackground = (value: React.SetStateAction<typeof initialPersonal>) => setSmpeField("personal", value);
  const medicalHistory = smpeDraft.history;
  const setMedicalHistory = (value: React.SetStateAction<typeof emptyHistory>) => setSmpeField("history", value);
  const [medicalHistoryErrors, setMedicalHistoryErrors] = useState<Record<string, string>>({});
  const medicalHistoryDetails = smpeDraft.details;
  const setMedicalHistoryDetails = (value: React.SetStateAction<Record<string, string>>) => setSmpeField("details", value);
  const draftLeave = useRef<(leave: () => void) => void>(() => {});
  draftLeave.current = leave => {
    if (submitPendingRef.current || photoBusyRef.current || leavePending.current) return;
    if (!smpeDraftReady) { leave(); return; }
    Keyboard.dismiss(); leavePending.current = true;
    const context = printContextRef.current;
    Alert.alert("Save draft before leaving?", undefined, [
      { text: "Keep editing", style: "cancel", onPress: () => { leavePending.current = false; } },
      { text: "Save draft and leave", onPress: () => {
        setSavingDraft(true);
        void patientDrafts.persist(patientUid, draftName, smpeDraft).then(() => {
          if (context.active && printContextRef.current === context) { if (leaveRequestRef) leaveRequestRef.current = null; leave(); }
        }).catch(error => {
          if (context.active && printContextRef.current === context) Alert.alert("Draft could not be saved", "Your answers are still open. " + friendlyErrorMessage(error));
        }).finally(() => { leavePending.current = false; if (context.active) setSavingDraft(false); });
      } },
    ]);
  };
  useEffect(() => {
    if (statusOnly || !formOpen || step < 1 || step > 4) return;
    const request = (leave: () => void) => draftLeave.current(leave);
    if (leaveRequestRef) leaveRequestRef.current = request;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      request(() => { onFormOpenChange(false); onSavedRecordOpenChange(false); setStep(0); }); return true;
    });
    return () => { listener.remove(); if (leaveRequestRef?.current === request) leaveRequestRef.current = null; };
  }, [formOpen, statusOnly, step, leaveRequestRef]);
  const latestRecord = useMemo(() => records.filter(record => isPatientSubmittedSmpeRecord(record) && examinationType(record) === formType).sort((left, right) => Date.parse(right.submittedAt || right.recordedAt || "") - Date.parse(left.submittedAt || left.recordedAt || ""))[0], [records, formType]);
  useEffect(() => {
    // Cover restored editor navigation, chatbot links and submissions arriving
    // from another device. Never overwrite or clear an unfinished draft here.
    if (statusOnly || !submittedForm) return;
    onFormOpenChange(false);
    onSavedRecordOpenChange(false);
    setStep(0);
  }, [statusOnly, submittedForm?.id, formOpen, openLatestRecordForEdit]);
  const medicalHistorySearchQuery = examinationReference(medicalHistorySearch.trim()).toLowerCase();
  const submittedMedicalRecords = useMemo(
    () => records.filter(isPatientSubmittedSmpeRecord).sort((left, right) => Date.parse(right.submittedAt || right.recordedAt || "") - Date.parse(left.submittedAt || left.recordedAt || "")),
    [records],
  );
  const medicalHistorySearchResults = medicalHistorySearchQuery
    ? submittedMedicalRecords.filter((record) => {
        const searchableValues = [
          "student medical & physical examination",
          "student medical and physical examination",
          "smpe",
          examinationReference(record.medicalRecordId),
          record.status || "",
          String(record.status || "").trim().toLowerCase() === "approved" ? "Completed" : record.status || "Pending Review",
          formatDate(record.submittedAt || record.recordedAt),
          record.staffRemarks || "",
          ...examinationPersonalFields(examinationType(record)).map(([key, label]) => `${label} ${record.personalBackground?.[key] || ""}`),
          ...medicalHistoryQuestions.map(([key, label]) => `${label} ${record.medicalHistory?.[key] || ""} ${record.medicalHistoryDetails?.[key] || ""}`),
          ...physicalAssessmentFields.map(([key, label]) => `${label} ${record.physicalAssessment?.[key] || ""}`),
        ];
        return searchableValues.some((value) => value.toLowerCase().includes(medicalHistorySearchQuery));
      })
    : [];
  const effectiveStatusRecordId = selectedStatusRecordId || statusRecordId;
  const statusRecord = effectiveStatusRecordId
    ? records.find((record) => isPatientSubmittedSmpeRecord(record) && (record.id === effectiveStatusRecordId || examinationReference(record.medicalRecordId) === examinationReference(effectiveStatusRecordId))) || null
    : latestRecord;
  const statusSummaryRecords = submittedMedicalRecords;
  const activeRecord = records.find((record) => record.id === activeRecordId) || latestRecord;
  const viewSubmittedRecord = (record: MedicalRecord) => {
    // Viewing an already loaded record needs no network request or Android
    // print service. Keep its read-only preview separate from optional printing
    // and from the patient's unfinished SMAPE draft.
    Keyboard.dismiss();
    setMedicalHistorySearch("");
    setSelectedStatusRecordId(record.id);
    onHistoryRecordChange?.(record.id);
    setStep(6);
    historyScrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const printSubmittedRecord = async (record: MedicalRecord) => {
    const context = printContextRef.current;
    if (printPendingRef.current || !context.active || context.uid !== patientUid) return;
    const saved = savedRecordsRef.current.find(candidate => candidate.id === record.id && isPatientSubmittedSmpeRecord(candidate)
      && String(candidate.status || "").trim().toLowerCase() === "approved"
      && (!candidate.userId || candidate.userId === patientUid));
    if (!saved) return;
    printPendingRef.current = true;
    setPrintingRecordId(saved.id);
    try {
      // Snapshot this exact saved record; live updates and unfinished drafts
      // must not replace its measurements or photo while the PDF is saved.
      const input = JSON.parse(JSON.stringify({ patientPhoto: saved.patientPhoto || "", examinationType: examinationType(saved), personalBackground: saved.personalBackground || {},
        medicalHistory: saved.medicalHistory || {}, medicalHistoryDetails: saved.medicalHistoryDetails || {},
        physicalAssessment: saved.physicalAssessment || {} }));
      const message = await exportSmpePdf(input);
      if (message && context.active && printContextRef.current === context) Alert.alert("PDF downloaded", message);
    } catch (error) {
      if (context.active && printContextRef.current === context) Alert.alert("Unable to export PDF", friendlyErrorMessage(error));
    } finally {
      printPendingRef.current = false;
      if (context.active && printContextRef.current === context) setPrintingRecordId(null);
    }
  };

  useEffect(() => {
    if (!historyBackRequestRef || !statusOnly || step !== 6) return;
    const backToHistory = () => {
      Keyboard.dismiss();
      setMedicalHistorySearch("");
      setSelectedStatusRecordId(null);
      onHistoryRecordChange?.(null);
      setStep(0);
      historyScrollRef.current?.scrollTo({ y: 0, animated: false });
    };
    historyBackRequestRef.current = backToHistory;
    return () => {
      if (historyBackRequestRef.current === backToHistory) historyBackRequestRef.current = null;
    };
  }, [historyBackRequestRef, statusOnly, step, onHistoryRecordChange]);

  useEffect(() => {
    if (!smpeDraftReady) return;
    setSmpeDraft(current => {
      const contactNumber = current.personal.contactNumber || initialPersonal.contactNumber;
      const emailAddress = current.personal.emailAddress || initialPersonal.emailAddress;
      if (contactNumber === current.personal.contactNumber && emailAddress === current.personal.emailAddress) return current;
      return { ...current, personal: { ...current.personal, contactNumber, emailAddress } };
    });
  }, [initialPersonal, smpeDraftReady]);

  useEffect(() => {
    const wasOpen = formWasOpenRef.current;
    formWasOpenRef.current = formOpen;
    if (wasOpen && !formOpen && step > 0) {
      setStep(0);
    }
  }, [formOpen, step]);

  const canContinue = step === 1
    ? personalBackgroundFields.every(([key]) => key === "requestedBy" || String(personalBackground[key] || "").trim()) && (formType !== "smape" || Boolean(schoolProof))
    : step === 2
      ? medicalHistoryQuestions.every(([key]) => medicalHistory[key] === "yes" || medicalHistory[key] === "no")
      : true;

  const focusNextPersonalField = (key: string) => {
    const currentIndex = keyboardPersonalFieldKeys.indexOf(key as (typeof keyboardPersonalFieldKeys)[number]);
    const nextKey = keyboardPersonalFieldKeys[currentIndex + 1];
    if (nextKey) {
      personalInputRefs.current[nextKey]?.focus();
      return;
    }
    Keyboard.dismiss();
  };

  const validatePersonalBackground = () => {
    const errors: Record<string, string> = {};
    personalBackgroundFields.forEach(([key]) => {
      if (key !== "requestedBy" && !String(personalBackground[key] || "").trim()) errors[key] = "This field is required.";
    });
    const age = String(personalBackground.age || "").trim();
    const emailAddress = String(personalBackground.emailAddress || "").trim();
    const mobileNumber = /^(?:\+63|63|0)9\d{9}$/;
    const contactNumber = String(personalBackground.contactNumber || "").replace(/[\s-]/g, "");
    const contactKey = formType === "mape" ? "emergencyContactNumber" : "guardianContactNumber";
    const guardianContactNumber = String(personalBackground[contactKey] || "").replace(/[\s-]/g, "");
    if (age && (!/^\d{1,3}$/.test(age) || Number(age) < 1 || Number(age) > 120)) errors.age = "Enter an age from 1 to 120.";
    if (formType === "smape" && emailAddress && !/^[^\s@]+@gmail\.com$/i.test(emailAddress)) errors.emailAddress = "Use a valid @gmail.com address.";
    if (contactNumber && !mobileNumber.test(contactNumber)) errors.contactNumber = "Enter a valid mobile number.";
    if (formType === "smape" && guardianContactNumber && !mobileNumber.test(guardianContactNumber)) errors[contactKey] = "Enter a valid mobile number.";
    if (formType === "smape" && !schoolProof) errors.schoolIdPhoto = "Attach your school ID to verify that you are a student.";
    setPersonalFieldErrors(errors);
    const firstInvalidField = personalBackgroundFields.map(([key]) => key).find((key) => errors[key]);
    if (firstInvalidField) personalInputRefs.current[firstInvalidField]?.focus();
    return Object.keys(errors).length === 0;
  };

  const advanceFromPersonalBackground = () => {
    if (validatePersonalBackground()) setStep(2);
  };

  const advanceFromMedicalHistory = () => {
    const errors = Object.fromEntries(
      medicalHistoryQuestions
        .filter(([key]) => medicalHistory[key] !== "yes" && medicalHistory[key] !== "no")
        .map(([key]) => [key, "This field is required."]),
    );
    setMedicalHistoryErrors(errors);
    if (Object.keys(errors).length === 0) setStep(4);
  };

  const resetForm = () => {
    onFormOpenChange(false);
    onSavedRecordOpenChange(false);
    setStep(0);
    setPersonalFieldErrors({});
    setMedicalHistoryErrors({});
    clearSmpeDraft({ patientPhoto: "", schoolIdPhoto: "", recordId: null, personal: initialPersonal, history: emptyHistory, details: {},
      physical: { bloodPressure: "", height: "", pulseRate: "", remarks: "", respiratoryRate: "", temperature: "", weight: "" } });
  };

  const submit = async () => {
    if (submissionLockedRef.current || submitPendingRef.current || busy || !recordsReady) return;
    if (photoBusyRef.current) return;
    if (formType === "smape" && !schoolProof) { validatePersonalBackground(); setStep(1); return; }
    submitPendingRef.current = true;
    setSubmitting(true);
    const context = printContextRef.current;
    try {
      const wasEditing = Boolean(activeRecordId);
      const record = await onSubmit({
        patientPhoto: smpeDraft.patientPhoto || "",
        ...(formType === "smape" ? { schoolIdPhoto: schoolProof } : {}),
        examinationType: formType,
        medicalHistory: medicalHistory as Record<string, "yes" | "no">,
        medicalHistoryDetails,
        personalBackground,
        physicalAssessment: { bloodPressure: "", height: "", pulseRate: "", remarks: "", respiratoryRate: "", temperature: "", weight: "" },
        recordId: activeRecordId || undefined,
      });
      if (!record?.id) throw new Error("Medical record was not saved.");
      if (!context.active || printContextRef.current !== context) return;
      submissionLockedRef.current = true;
      setAcceptedSubmission(record);
      setLastSubmitWasEdit(wasEditing);
      resetForm();
      setMedicalRecordSuccessVisible(true);
    } catch (error) {
      if (context.active && printContextRef.current === context) Alert.alert("Unable to submit", friendlyErrorMessage(error));
    } finally {
      submitPendingRef.current = false;
      if (context.active && printContextRef.current === context) setSubmitting(false);
    }
  };

  const renderHistoryCard = (record: MedicalRecord) => {
    const status = String(record.status || "Pending Review").trim();
    const approved = status.toLowerCase() === "approved";
    const rejected = status.toLowerCase() === "rejected";
    const correction = status.toLowerCase() === "needs correction";
    const label = examinationApplicationStatus(record);
    return <View key={record.id} style={[styles.recordStatusCard, styles.recordSubmittedCard]}>
      <Image accessibilityLabel="Alphastar Clinic logo" source={profileLogoImage} resizeMode="contain" style={styles.recordSubmittedDetailLogo} />
      <View style={styles.recordSubmittedHeader}>
        <Text accessibilityRole="header" style={styles.recordSubmittedCardTitle}>{examinationForms[examinationType(record)].title}</Text>
        <View style={[styles.recordSubmittedBadge,
          approved && styles.recordStatusBadgeApproved, rejected && styles.recordStatusBadgeRejected, correction && styles.recordStatusBadgeCorrection]}>
          <Text style={[styles.recordDetailStatus,
            approved && styles.recordStatusTextApproved, rejected && styles.recordStatusTextRejected, correction && styles.recordStatusTextCorrection]}>{label}</Text>
        </View>
      </View>
      <View style={styles.recordSubmittedPanel}>
        <Text style={styles.recordSubmittedPanelTitle}>Submission details</Text>
        <View style={styles.recordSubmittedMetaCopy}>
          <Text style={styles.recordSubmittedMetaLabel}>Submitted on</Text>
          <Text style={styles.recordSubmittedMetaValue}>{formatDate(record.submittedAt || record.recordedAt)}</Text>
        </View>
        {!!record.medicalRecordId && <View style={styles.recordSubmittedMetaCopy}>
          <Text style={styles.recordSubmittedMetaLabel}>Record ID</Text>
          <Text selectable style={styles.recordSubmittedMetaValue}>{examinationReference(record.medicalRecordId)}</Text>
        </View>}
      </View>
      {!!record.staffRemarks && <View style={styles.recordStatusRemarksPanel}>
        <Text style={styles.recordStatusRemarksLabel}>Staff remarks</Text>
        <Text style={styles.recordStatusRemarks}>{record.staffRemarks}</Text>
      </View>}
      <View style={styles.recordSubmittedActions}>
        <Pressable accessibilityRole="button"
          accessibilityLabel={`View ${examinationForms[examinationType(record)].label} Record${record.medicalRecordId ? ` ${examinationReference(record.medicalRecordId)}` : ""}`}
          accessibilityHint="Opens this saved medical record"
          onPress={() => viewSubmittedRecord(record)}
          style={({ pressed }) => [styles.recordSubmittedButton, pressed && styles.medicalHistoryRecordsButtonPressed]}>
          <Text style={styles.medicalHistoryRecordsButtonText}>View record</Text>
        </Pressable>
        {approved && <Pressable accessibilityRole="button"
          accessibilityLabel={`Export ${examinationForms[examinationType(record)].label} PDF${record.medicalRecordId ? ` ${examinationReference(record.medicalRecordId)}` : ""}`}
          accessibilityHint="Downloads this saved form as a PDF, including its attached patient photo."
          accessibilityState={{ busy: printingRecordId === record.id, disabled: printingRecordId !== null }}
          disabled={printingRecordId !== null} onPress={() => printSubmittedRecord(record)}
          style={({ pressed }) => [styles.recordSubmittedButton, pressed && styles.medicalHistoryRecordsButtonPressed, printingRecordId !== null && styles.disabled]}>
          <Text style={styles.medicalHistoryRecordsButtonText}>{printingRecordId === record.id ? "Exporting..." : "Export PDF"}</Text>
          {printingRecordId === record.id && <ActivityIndicator size="small" color="#0f766e" />}
        </Pressable>}
      </View>
    </View>;
  };

  if (statusOnly) {
    const showingSubmittedDetails = step === 6;
    const submittedPersonal: Partial<NonNullable<MedicalRecord["personalBackground"]>> = statusRecord?.personalBackground || {};
    return <>
    <ScrollView
      ref={historyScrollRef}
      contentContainerStyle={[styles.recordStatusContent, !showingSubmittedDetails && submittedMedicalRecords.length > 0 && styles.recordSubmittedContent]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={styles.recordScrollView}
    >
      {!showingSubmittedDetails && <View style={styles.recordSearchBox}>
        <AppIcon name="search" size={21} color="#71827e" />
        <TextInput
          accessibilityLabel="Search medical history"
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setMedicalHistorySearch}
          placeholder="Search medical records"
          placeholderTextColor="#71827e"
          returnKeyType="search"
          style={styles.recordSearchInput}
          value={medicalHistorySearch}
        />
        {!!medicalHistorySearch && <Pressable accessibilityLabel="Clear search" accessibilityRole="button" onPress={() => setMedicalHistorySearch("")} style={styles.recordSearchClear}>
          <AppIcon name="x" size={18} color="#71827e" />
        </Pressable>}
      </View>}
      {showingSubmittedDetails && !statusRecord ? <View style={styles.recordStatusCard}>
        <Text style={styles.recordStatusCardTitle}>Record unavailable</Text>
        <Text style={styles.recordSubmittedDetailValue}>This medical record is not available right now. Use the back arrow to return to Medical History.</Text>
      </View> : medicalHistorySearchQuery ? <>
        <Text style={styles.recordListSectionTitle}>Matching medical history</Text>
        {medicalHistorySearchResults.length ? medicalHistorySearchResults.map(renderHistoryCard) : <View style={styles.recordSearchEmpty}><Text style={styles.recordSearchEmptyText}>No medical history matches that search.</Text></View>}
      </> : statusRecord || submittedMedicalRecords.length ? <>
        {showingSubmittedDetails && statusRecord ? <View style={[styles.recordStatusCard, styles.recordSubmittedDetailsCard]}>
          <Image accessibilityLabel="Alphastar Clinic logo" source={profileLogoImage} resizeMode="contain" style={styles.recordSubmittedDetailLogo} />
          <Text accessibilityRole="header" style={styles.recordSubmittedCardTitle}>{examinationForms[examinationType(statusRecord)].title}</Text>
          {examinationType(statusRecord) === "smape" && !!schoolIdImage(statusRecord.schoolIdPhoto) && <View style={styles.schoolIdCard}><Text style={styles.recordSectionSubtitle}>School ID</Text><Image accessibilityLabel="Submitted school ID" source={{ uri: schoolIdImage(statusRecord.schoolIdPhoto) }} resizeMode="contain" style={styles.schoolIdPreview} /></View>}
          <View>
            <Text style={[styles.recordReviewHeading, styles.recordReviewHeadingFirst]}>Patient Information</Text>
            {examinationPersonalFields(examinationType(statusRecord)).filter(([key]) => !guardianPersonalFieldKeys.has(key)).map(([key, label]) => <View key={key} style={styles.recordSubmittedDetailRow}><Text style={styles.recordSubmittedDetailLabel}>{label}</Text><Text style={styles.recordSubmittedDetailValue}>{submittedPersonal[key] || "Not provided"}</Text></View>)}
            {examinationType(statusRecord) === "smape" && <Text style={styles.recordReviewHeading}>Guardian Information</Text>}
            {examinationPersonalFields(examinationType(statusRecord)).filter(([key]) => guardianPersonalFieldKeys.has(key)).map(([key, label]) => <View key={key} style={styles.recordSubmittedDetailRow}><Text style={styles.recordSubmittedDetailLabel}>{label}</Text><Text style={styles.recordSubmittedDetailValue}>{submittedPersonal[key] || "Not provided"}</Text></View>)}
            <Text style={styles.recordReviewHeading}>Medical History</Text>
            {medicalHistoryQuestions.map(([key, label]) => {
              const answer = statusRecord.medicalHistory?.[key];
              const details = statusRecord.medicalHistoryDetails?.[key];
              return <View key={key} style={styles.recordSubmittedDetailRow}><Text style={styles.recordSubmittedDetailLabel}>{label}</Text><Text style={styles.recordSubmittedDetailValue}>{answer === "yes" ? `Yes${details ? ` — ${details}` : ""}` : answer === "no" ? "No" : "Not provided"}</Text></View>;
            })}
            <View style={styles.recordSubmittedDetailRow}><Text style={styles.recordSubmittedDetailLabel}>{examinationType(statusRecord) === "mape" ? "26. Last Menstrual Period" : "26. Remarks"}</Text><Text style={styles.recordSubmittedDetailValue}>{(examinationType(statusRecord) === "mape" ? submittedPersonal.lastMenstrualPeriod : statusRecord.medicalHistoryDetails?.otherMedicalCondition) || "Not provided"}</Text></View>
            <Text style={styles.recordReviewHeading}>Vital Sign</Text>
            {physicalAssessmentFields.map(([key, label]) => <View key={key} style={styles.recordSubmittedDetailRow}><Text style={styles.recordSubmittedDetailLabel}>{label}</Text><Text style={styles.recordSubmittedDetailValue}>{statusRecord.physicalAssessment?.[key] || "Not provided"}</Text></View>)}
            {!!statusRecord.physicalAssessment?.remarks && <View style={styles.recordSubmittedDetailRow}><Text style={styles.recordSubmittedDetailLabel}>Remarks</Text><Text style={styles.recordSubmittedDetailValue}>{statusRecord.physicalAssessment.remarks}</Text></View>}
          </View>
          <SmpeFormPreview
            patientPhoto={statusRecord.patientPhoto}
            examinationType={examinationType(statusRecord)}
            showForm={false}
            personalBackground={submittedPersonal}
            medicalHistory={statusRecord.medicalHistory || {}}
            medicalHistoryDetails={statusRecord.medicalHistoryDetails || {}}
            physicalAssessment={statusRecord.physicalAssessment || {}}
          />
        </View> : <>
          <Text accessibilityRole="header" style={styles.recordSubmittedTitle}>Submitted Forms ({statusSummaryRecords.length})</Text>
          {statusSummaryRecords.map(renderHistoryCard)}
        </>}
      </> : <>
        <Text accessibilityRole="header" style={styles.medicalHistoryEmptySectionTitle}>Submitted forms (0)</Text>
        <View style={styles.medicalHistoryEmptyCard}>
          <Image accessibilityLabel="Medical history illustration" resizeMode="contain" source={medicalHistoryImage} style={styles.medicalHistoryEmptyIllustration} />
          <Text style={styles.medicalHistoryEmptyTitle}>No records submitted yet</Text>
          <Text style={styles.medicalHistoryEmptyText}>You don’t have any submitted medical forms yet. Open Medical Form to <Text
            accessibilityHint="Opens the available medical forms without changing your saved drafts"
            accessibilityLabel="Go to Medical Form"
            accessibilityRole="link"
            onPress={onOpenMedicalRecords}
            style={styles.medicalHistoryEmptyLink}
          >get started.</Text></Text>
        </View>
      </>}
    </ScrollView>
    </>;
  }

  if (step === 0 || submittedForm) {
    const openForm = () => {
      if (!selectedKind || submittedForm) return;
      if (selectedKind !== formType && onChooseForm) { onChooseForm(selectedKind); return; }
      setPersonalFieldErrors({});
      setMedicalHistoryErrors({});
      onFormOpenChange(true);
      setStep(1);
    };
    return <>
    <ScrollView contentContainerStyle={styles.recordStartContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.recordScrollView}>
      <View style={{gap:16}}>
        {submittedForm ? <View style={styles.recordSubmittedLanding} testID="submitted-medical-form">
          <View style={styles.recordSubmittedIllustrationFrame}>
            <Image accessible={false} source={approvedFormImage} resizeMode="contain" style={styles.recordSubmittedIllustration} />
          </View>
          <Text accessibilityRole="header" adjustsFontSizeToFit={formFontScale <= 1.15} minimumFontScale={0.8} numberOfLines={formFontScale <= 1.15 ? 1 : undefined} style={[styles.medicalHistoryEmptyTitle, styles.recordSubmittedLandingTitle]}>Medical form already submitted</Text>
          <Text style={styles.medicalHistoryEmptyText}>Your medical form has been submitted to the clinic. Open Medical Form History to <Text accessibilityRole="link" accessibilityLabel="View form history" onPress={onOpenFormHistory} style={styles.recordSubmittedHistoryLink}>view form history.</Text></Text>
        </View> : <>
        <View style={{paddingVertical:8,gap:8}}><Text style={styles.recordSectionTitle}>Medical &amp; Physical Examination</Text><Text style={styles.recordSectionSubtitle}>Complete your medical information form. Select your patient type to get started.</Text></View>
        <ExaminationKindSelector value={selectedKind} onChange={setSelectedKind}/>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !selectedKind }} disabled={!selectedKind} onPress={openForm}
          style={[styles.recordLandingNext, !selectedKind && styles.disabled]}>
          <Text style={styles.recordLandingNextText}>Continue</Text>
        </Pressable>
        </>}
        <Pressable accessibilityRole="button" accessibilityLabel="Keep your records safe. Learn more about privacy" onPress={onOpenPrivacyPolicy} style={styles.recordSafetyImageCard}>
          <Image accessible={false} resizeMode="stretch" source={recordSafetyImage} style={styles.recordSafetyBannerImage} />
        </Pressable>
      </View>
    </ScrollView>
    <Modal animationType="fade" transparent visible={medicalRecordSuccessVisible} onRequestClose={() => setMedicalRecordSuccessVisible(false)}>
      <View style={styles.resetSuccessBackdrop}>
        <View style={styles.resetSuccessCard}>
          <Text allowFontScaling={false} style={styles.resetSuccessTitle}>{lastSubmitWasEdit ? "Changes saved" : "Medical record submitted"}</Text>
          <Text style={[styles.recordSectionSubtitle, { textAlign: "center", marginTop: 12 }]}>Your form is pending clinic review. Clinic staff will check your information and enter your vital signs.</Text>
          <View style={styles.logoutConfirmActions}>
            <Pressable accessibilityHint="Closes this message without undoing your submission" accessibilityRole="button" onPress={() => setMedicalRecordSuccessVisible(false)} style={styles.logoutConfirmNoButton}>
              <Text style={styles.logoutConfirmNoText}>Done</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => { setMedicalRecordSuccessVisible(false); onOpenNotifications(); }} style={styles.logoutConfirmYesButton}>
              <Text style={styles.logoutConfirmYesText}>Notifications</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
    </>;
  }

  if (!smpeDraftReady) return <LoadingLine label="Opening saved draft" />;

  return <KeyboardAvoidingView
    behavior={Platform.OS === "ios" ? "padding" : undefined}
    keyboardVerticalOffset={recordInsets.top}
    style={styles.recordFlow}
  >
    <ScrollView
      key={`medical-form-${formType}-${step}`}
      ref={recordKeyboard.scrollRef}
      contentContainerStyle={[styles.recordFlowScrollContent, { paddingBottom: 32 + recordKeyboard.bottomInset }]}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      onLayout={recordKeyboard.keepFocusedVisible}
      onContentSizeChange={recordKeyboard.keepFocusedVisible}
      onScroll={recordKeyboard.onScroll}
      scrollEventThrottle={16}
      scrollEnabled
      showsVerticalScrollIndicator={false}
      style={styles.recordScrollView}
    >
      <View style={styles.recordFlowBody}>
    {savingDraft && <View accessibilityLiveRegion="polite" style={styles.loadingBar}>
      <ActivityIndicator size="small" color="#0f766e" />
      <Text style={styles.muted}>Saving draft…</Text>
    </View>}
    {step === 1 && <View style={[styles.recordFormCard, styles.recordPersonalForm]}>
      <View style={[styles.recordSectionHeader, styles.recordPersonalSectionHeader]}>
        <View style={styles.recordSectionCopy}>
          <Text style={[styles.medicalHistoryPrompt, styles.recordPersonalPrompt]}>YOUR PERSONAL DETAILS</Text>
        </View>
      </View>
      <View style={styles.recordPersonalGrid}>
  {personalBackgroundFields.map(([key, label]) => <View key={key} style={styles.recordPersonalFieldGroup}>
    {key === "guardianName" && <View style={styles.recordGuardianSectionHeader}>
      <Text style={[styles.medicalHistoryPrompt, styles.recordPersonalPrompt]}>{formType === "mape" ? "EMERGENCY CONTACT" : "GUARDIAN INFORMATION"}</Text>
    </View>}
    {key === "dateOfBirth"
    ? <DateOfBirthPicker
      containerStyle={styles.recordPersonalGridItem}
      error={personalFieldErrors[key]}
      onChange={(value) => {
        setPersonalBackground((current) => ({ ...current, dateOfBirth: value }));
        setPersonalFieldErrors((current) => {
          if (!current[key]) return current;
          const next = { ...current };
          delete next[key];
          return next;
        });
      }}
      value={personalBackground.dateOfBirth}
    />
    : personalChoiceOptions[key]
      ? <ChoiceField
        containerStyle={styles.recordPersonalGridItem}
        error={personalFieldErrors[key]}
        label={key === "relationship" ? "Relation to You" : label}
        onChange={(value) => {
          setPersonalBackground((current) => ({ ...current, [key]: value }));
          setPersonalFieldErrors((current) => {
            if (!current[key]) return current;
            const next = { ...current };
            delete next[key];
            return next;
          });
        }}
        options={personalChoiceOptions[key]}
        value={personalBackground[key]}
      />
    : <FloatingPatientInput
      accessibilityLabel={label}
      autoCapitalize={key === "emailAddress" ? "none" : "words"}
      containerStyle={styles.recordPersonalGridItem}
      error={personalFieldErrors[key]}
      inputRef={(input) => { personalInputRefs.current[key] = input; }}
      keyboardType={key === "emailAddress" ? "email-address" : key === "contactNumber" || key === "guardianContactNumber" || key === "emergencyContactNumber" || key === "age" ? "phone-pad" : "default"}
      label={key === "guardianContactNumber" ? "Guardian's Phone" : key === "requestedBy" ? "Requested By (optional)" : label}
      onChangeText={(value) => {
        setPersonalBackground((current) => ({ ...current, [key]: value }));
        setPersonalFieldErrors((current) => {
          if (!current[key]) return current;
          const next = { ...current };
          delete next[key];
          return next;
        });
      }}
      onFocus={() => recordKeyboard.focusInput(personalInputRefs.current[key])}
      onBlur={() => recordKeyboard.blurInput(personalInputRefs.current[key])}
      onSubmitEditing={() => focusNextPersonalField(key)}
      returnKeyType={key === keyboardPersonalFieldKeys[keyboardPersonalFieldKeys.length - 1] ? "done" : "next"}
      value={personalBackground[key]}
    />}
  </View>)}
      </View>
      {formType === "smape" && <View style={[styles.recordPhotoCard, styles.schoolIdCard, personalFieldErrors.schoolIdPhoto && styles.schoolIdCardError]} testID="student-school-id">
        <Text style={styles.recordSectionSubtitle}>School ID (required)</Text>
        <Text style={styles.muted}>Attach a clear photo of your school ID as proof of student status. Clinic personnel will review it with your form. This is separate from your 1×1 patient photo.</Text>
        {!!schoolProof && <Image accessibilityLabel="Attached school ID" source={{ uri: schoolProof }} resizeMode="contain" style={styles.schoolIdPreview} />}
        <Pressable accessibilityRole="button" accessibilityState={{ busy: photoBusy === "school-id", disabled: Boolean(photoBusy) }} disabled={Boolean(photoBusy)} onPress={() => void attachSchoolId()} style={[styles.recordListEditCue, photoBusy === "school-id" && styles.pendingAction]}>
          {photoBusy === "school-id" && <ActivityIndicator size="small" color="#0f766e" />}
          <Text style={styles.recordListEditCueText}>{photoBusy === "school-id" ? "Preparing image…" : smpeDraft.schoolIdPhoto ? "Replace school ID" : "Attach school ID"}</Text>
        </Pressable>
        {!!smpeDraft.schoolIdPhoto && <Pressable accessibilityRole="button" disabled={Boolean(photoBusy)} onPress={() => setSmpeField("schoolIdPhoto", "")} style={styles.schoolIdRemove}><Text style={styles.recordListEditCueText}>Remove school ID</Text></Pressable>}
        {!!personalFieldErrors.schoolIdPhoto && <Text accessibilityRole="alert" style={styles.schoolIdError}>{personalFieldErrors.schoolIdPhoto}</Text>}
      </View>}
      <View style={[styles.recordPhotoCard,{marginTop:14,gap:12}]}>
        <Text style={styles.recordSectionSubtitle}>1×1 patient photo (optional)</Text>
        <Text style={styles.muted}>Attach a clear, square photo. It will appear in the photo box on your medical form.</Text>
        {!!smpeDraft.patientPhoto && <Image accessibilityLabel="Attached patient photo" source={{uri:smpeDraft.patientPhoto}} style={{width:96,height:96,borderRadius:8,alignSelf:"center"}}/>}
        <Pressable accessibilityRole="button" accessibilityState={{ busy: photoBusy === "portrait", disabled: Boolean(photoBusy) }} disabled={Boolean(photoBusy)} onPress={()=>void attachPatientPhoto()} style={[styles.recordListEditCue, photoBusy === "portrait" && styles.pendingAction]}>
          {photoBusy === "portrait" && <ActivityIndicator size="small" color="#0f766e" />}
          <Text style={styles.recordListEditCueText}>{photoBusy === "portrait" ? "Preparing photo…" : smpeDraft.patientPhoto ? "Replace photo" : "Attach photo"}</Text>
        </Pressable>
        {!!smpeDraft.patientPhoto && <Pressable accessibilityRole="button" disabled={Boolean(photoBusy)} onPress={()=>setSmpeField("patientPhoto","")} style={{padding:12,alignItems:"center"}}><Text style={styles.recordListEditCueText}>Remove photo</Text></Pressable>}
      </View>
    </View>}

    {step === 2 && <View style={[styles.recordFormCard, styles.recordPersonalForm]}>
      <Text style={styles.medicalHistoryPrompt}>HAVE YOU EVER BEEN DIAGNOSED WITH, OR DO YOU CURRENTLY HAVE, ANY OF THE FOLLOWING?</Text>
      <Text style={[styles.recordSectionSubtitle, { marginBottom: 14 }]}>Answer every question with Yes or No.</Text>
      {medicalHistoryQuestions.map(([key, label], index) => <View key={key} style={[styles.historyQuestion, medicalHistoryErrors[key] && styles.historyQuestionError]}>
        <Text style={styles.historyQuestionText}>{index + 1}. {label}</Text>
        <View style={styles.historyAnswers}>
          {(["yes", "no"] as const).map((answer) => <Pressable key={answer} accessibilityRole="button" onPress={() => {
            setMedicalHistory((current) => ({ ...current, [key]: answer }));
            if (answer === "no") {
              setMedicalHistoryDetails((current) => {
                const next = { ...current };
                delete next[key];
                return next;
              });
            }
            setMedicalHistoryErrors((current) => {
              if (!current[key]) return current;
              const next = { ...current };
              delete next[key];
              return next;
            });
          }} style={[styles.historyAnswer, medicalHistory[key] === answer && styles.historyAnswerActive]}>
            <Text style={[styles.historyAnswerText, medicalHistory[key] === answer && styles.historyAnswerTextActive]}>{answer === "yes" ? "Yes" : "No"}</Text>
          </Pressable>)}
        </View>
        {medicalHistoryErrors[key] && <Text style={styles.recordFloatingErrorText}>{medicalHistoryErrors[key]}</Text>}
        {medicalHistory[key] === "yes" && <TextInput
          accessibilityLabel={`${label} details`}
          ref={(input) => { recordInputRefs.current[`history-${key}`] = input; }}
          multiline
          onFocus={() => recordKeyboard.focusInput(recordInputRefs.current[`history-${key}`])}
          onBlur={() => recordKeyboard.blurInput(recordInputRefs.current[`history-${key}`])}
          onContentSizeChange={recordKeyboard.keepFocusedVisible}
          onChangeText={(value) => setMedicalHistoryDetails((current) => ({ ...current, [key]: value }))}
          placeholder="Please provide details (optional)"
          placeholderTextColor="#777b80"
          style={[styles.recordFieldInput, styles.recordDetailsInput]}
          value={medicalHistoryDetails[key] || ""}
        />}
      </View>)}
      <View style={styles.historyQuestion}>
        <Text style={styles.historyQuestionText}>{formType === "mape" ? "26. Last Menstrual Period (optional)" : "26. Remarks (optional)"}</Text>
        <TextInput accessibilityLabel={formType === "mape" ? "Last Menstrual Period" : "Remarks"}
          ref={input => { recordInputRefs.current["history-extra"] = input; }} multiline={formType === "smape"} maxLength={formType === "smape" ? 500 : 300}
          onFocus={() => recordKeyboard.focusInput(recordInputRefs.current["history-extra"])}
          onBlur={() => recordKeyboard.blurInput(recordInputRefs.current["history-extra"])}
          onContentSizeChange={recordKeyboard.keepFocusedVisible}
          onChangeText={value => formType === "mape" ? setPersonalBackground(current => ({ ...current, lastMenstrualPeriod: value })) : setMedicalHistoryDetails(current => ({ ...current, otherMedicalCondition: value }))}
          placeholder={formType === "mape" ? "Enter a date, if applicable" : "Add any information you would like the clinic to know"} placeholderTextColor="#777b80"
          style={[styles.recordFieldInput, styles.recordDetailsInput]} value={formType === "mape" ? personalBackground.lastMenstrualPeriod || "" : medicalHistoryDetails.otherMedicalCondition || ""} />
      </View>
    </View>}

    {(step === 4 || step === 6) && <View>
      <View style={[styles.recordSectionHeader, step === 4 && styles.recordReviewSectionHeader]}>
        <View style={styles.recordSectionCopy}>
          {step === 6 && <Text style={styles.recordSectionTitle}>Your Medical Form</Text>}
          <Text style={[styles.medicalHistoryPrompt, step === 4 && styles.recordReviewPrompt]}>{step === 6 ? "View the information you submitted to the clinic." : "Review your medical record before submitting."}</Text>
        </View>
      </View>
      {step === 6 && <SmpeFormPreview
        patientPhoto={activeRecord?.patientPhoto}
        examinationType={formType}
        personalBackground={{ ...initialPersonal, ...(activeRecord?.personalBackground || {}) }}
        medicalHistory={activeRecord?.medicalHistory || {}}
        medicalHistoryDetails={activeRecord?.medicalHistoryDetails || {}}
        physicalAssessment={activeRecord?.physicalAssessment || {}}
      />}
      <View style={[styles.recordFormCard, styles.recordReviewCard]}>
        {step === 6 && <View style={styles.recordDetailSummary}>
          <View style={styles.recordDetailStatusRow}>
            <View style={styles.recordDetailStatusBadge}>
              <Text style={styles.recordDetailStatus}>{examinationApplicationStatus(activeRecord)}</Text>
            </View>
          </View>
          {(activeRecord?.medicalRecordId || activeRecord?.submittedAt) && <View style={styles.recordDetailMetadata}>
            {activeRecord?.medicalRecordId && <Text style={styles.recordDetailMeta}>Record ID: {examinationReference(activeRecord.medicalRecordId)}</Text>}
            {activeRecord?.submittedAt && <Text style={styles.recordDetailMeta}>Submitted: {formatDate(activeRecord.submittedAt)}</Text>}
          </View>}
          {activeRecord?.staffRemarks && <Text style={styles.recordStatusRemarks}>Staff remarks: {activeRecord.staffRemarks}</Text>}
        </View>}
        {step === 4 && <Image
          accessibilityLabel="Alphastar Clinic logo"
          resizeMode="contain"
          source={profileLogoImage}
          style={styles.recordReviewLogo}
        />}
        <Text style={[styles.recordReviewHeading, styles.recordReviewHeadingFirst]}>Patient Information</Text>
        {formType === "smape" && !!(step === 6 ? schoolIdImage(activeRecord?.schoolIdPhoto) : schoolProof) && <View style={[styles.schoolIdCard, styles.schoolIdReviewCard]} testID="review-school-id"><Text style={[styles.recordReviewHeading, styles.schoolIdReviewTitle]}>School ID</Text><SchoolIdPreview uri={step === 6 ? schoolIdImage(activeRecord?.schoolIdPhoto) : schoolProof} /></View>}
        {personalBackgroundFields.filter(([key]) => !guardianPersonalFieldKeys.has(key)).map(([key, label]) => <View key={key} style={styles.recordReviewRow}><Text style={styles.recordReviewLabel}>{label}</Text><Text style={styles.recordReviewValue}>{(step === 6 ? { ...initialPersonal, ...(activeRecord?.personalBackground || {}) }[key] : personalBackground[key]) || "—"}</Text></View>)}
        {formType === "smape" && <Text style={styles.recordReviewHeading}>Guardian Information</Text>}
        {personalBackgroundFields.filter(([key]) => guardianPersonalFieldKeys.has(key)).map(([key, label]) => <View key={key} style={styles.recordReviewRow}><Text style={styles.recordReviewLabel}>{label}</Text><Text style={styles.recordReviewValue}>{(step === 6 ? { ...initialPersonal, ...(activeRecord?.personalBackground || {}) }[key] : personalBackground[key]) || "—"}</Text></View>)}
        <Text style={styles.recordReviewHeading}>Medical History</Text>
        {medicalHistoryQuestions.map(([key, label]) => {
          const answer = step === 6 ? activeRecord?.medicalHistory?.[key] : medicalHistory[key];
          const details = step === 6 ? activeRecord?.medicalHistoryDetails?.[key] : medicalHistoryDetails[key];
          return <View key={key} style={styles.recordReviewRow}><Text style={styles.recordReviewLabel}>{label}</Text><Text style={styles.recordReviewValue}>{answer === "yes" ? `Yes${details ? ` — ${details}` : ""}` : answer === "no" ? "No" : "Not provided"}</Text></View>;
        })}
        <View style={styles.recordReviewRow}><Text style={styles.recordReviewLabel}>{formType === "mape" ? "26. Last Menstrual Period" : "26. Remarks"}</Text><Text style={styles.recordReviewValue}>{(formType === "mape" ? step === 6 ? activeRecord?.personalBackground?.lastMenstrualPeriod : personalBackground.lastMenstrualPeriod : step === 6 ? activeRecord?.medicalHistoryDetails?.otherMedicalCondition : medicalHistoryDetails.otherMedicalCondition) || "Not provided"}</Text></View>
        {step === 6 && <><Text style={styles.recordReviewHeading}>Vital signs · Clinic entry</Text>
        {physicalAssessmentFields.map(([key, label]) => <View key={key} style={styles.recordReviewRow}><Text style={styles.recordReviewLabel}>{label}</Text><Text style={styles.recordReviewValue}>{activeRecord?.physicalAssessment?.[key] || "Not recorded by the clinic"}</Text></View>)}</>}
      </View>
    </View>}

      </View>
    {step >= 1 && step <= 4 && <View style={[styles.recordFlowActions, step === 1 && styles.recordFlowActionsSingle]}>
      {step > 1 && <Pressable
        accessibilityRole="button"
        disabled={submitting || savingDraft}
        onPress={() => setStep((current) => current === 4 ? 2 : current - 1)}
        style={styles.recordFlowBackButton}
      >
        <Text style={styles.recordFlowBackText}>Back</Text>
      </Pressable>}
      {step < 4
        ? <View style={[styles.recordFlowPrimaryWrap, step === 1 && styles.recordFlowPrimaryWrapSingle]}><PrimaryButton buttonStyle={step === 1 ? styles.recordFlowPrimaryButtonSingle : styles.recordFlowPrimaryButton} disabled={Boolean(photoBusy) || savingDraft || (step > 2 && !canContinue)} label="Continue" onPress={step === 1 ? advanceFromPersonalBackground : step === 2 ? advanceFromMedicalHistory : () => setStep((current) => current + 1)} /></View>
        : <View style={styles.recordFlowPrimaryWrapSubmit}><PrimaryButton busy={submitting} buttonStyle={styles.recordFlowPrimaryButton} disabled={busy || submitting || !recordsReady || Boolean(photoBusy) || savingDraft} label={submitting ? "Submitting…" : "Submit"} onPress={submit} /></View>}
    </View>}
    </ScrollView>
  </KeyboardAvoidingView>;
}

function Payments({ payments }: { payments: Payment[] }) {
  if (payments.length === 0) return <Empty text="No receipts or payment records yet." />;
  return (
    <View>
      {payments.map((payment) => (
        <Card key={payment.id} title={payment.receiptNumber || "Payment"}>
          <Text style={styles.cardMain}>
            {payment.currency || "PHP"} {Number(payment.amount || 0).toFixed(2)}
          </Text>
          <Badge text={labelStatus(payment.status)} />
          <Text style={styles.muted}>{formatDate(payment.paidAt)}</Text>
        </Card>
      ))}
    </View>
  );
}

type NotificationCategoryId = "advisories" | "promos" | "transactions" | "support";
type NotificationFilterId = "all" | NotificationCategoryId;

const notificationCategories: Array<{
  color: string;
  description: string;
  icon: FeatherIconName;
  id: NotificationCategoryId;
  label: string;
  softColor: string;
}> = [
  {
    color: colors.muted,
    description: "Clinic notices and reminders",
    icon: "volume-2",
    id: "advisories",
    label: "Advisories",
    softColor: colors.subtle,
  },
  {
    color: colors.muted,
    description: "Patient offers and packages",
    icon: "tag",
    id: "promos",
    label: "Promos",
    softColor: colors.subtle,
  },
  {
    color: colors.muted,
    description: "Receipts and payment updates",
    icon: "credit-card",
    id: "transactions",
    label: "Transactions",
    softColor: colors.subtle,
  },
  {
    color: colors.muted,
    description: "Messages from our clinic team",
    icon: "message-circle",
    id: "support",
    label: "Support",
    softColor: colors.subtle,
  },
];

function notificationCategoryId(notification: NotificationItem): NotificationCategoryId {
  const kind = `${notification.type || ""} ${notification.referenceType || ""} ${notification.title || ""}`.toLowerCase();

  if (kind.includes("payment") || kind.includes("transaction") || kind.includes("receipt")) {
    return "transactions";
  }
  if (
    kind.includes("promo") ||
    kind.includes("offer") ||
    kind.includes("package") ||
    kind.includes("discount")
  ) {
    return "promos";
  }
  if (
    kind.includes("support") ||
    kind.includes("staff") ||
    kind.includes("message") ||
    kind.includes("chat")
  ) {
    return "support";
  }
  if (
    kind.includes("appointment") ||
    kind.includes("queue") ||
    kind.includes("schedule") ||
    kind.includes("reminder")
  ) {
    return "advisories";
  }
  if (kind.includes("record") || kind.includes("result") || kind.includes("laboratory") || kind.includes("medical history")) {
    return "advisories";
  }
  if (
    kind.includes("password") ||
    kind.includes("security") ||
    kind.includes("advisory") ||
    kind.includes("warning")
  ) {
    return "advisories";
  }
  return "support";
}

function notificationIconName(notification: NotificationItem): FeatherIconName {
  const kind = `${notification.type || ""} ${notification.referenceType || ""}`.toLowerCase();

  if (kind.includes("appointment")) return "calendar";
  if (kind.includes("queue")) return "clock";
  if (kind.includes("record") || kind.includes("result")) return "file-text";
  if (kind.includes("payment")) return "credit-card";
  if (kind.includes("promo") || kind.includes("offer") || kind.includes("package")) return "tag";
  if (kind.includes("support") || kind.includes("staff") || kind.includes("message")) return "message-circle";
  if (kind.includes("password") || kind.includes("security")) return "shield";
  return "bell";
}

function notificationTargetScreen(notification: NotificationItem): Screen | null {
  if (notification.referenceType === "clinicalVisits" || notification.type === "clinical_result_released") return "clinicalHistory";
  const kind = `${notification.type || ""} ${notification.referenceType || ""} ${notification.title || ""}`.toLowerCase();

  if (kind.includes("appointment") || kind.includes("schedule") || kind.includes("booking")) {
    return "schedule";
  }
  if (kind.includes("queue")) return "queue";
  if (kind.includes("record") || kind.includes("result") || kind.includes("laboratory")) {
    return "records";
  }
  if (kind.includes("payment") || kind.includes("receipt") || kind.includes("transaction")) {
    return "payments";
  }
  if (kind.includes("account") || kind.includes("profile") || kind.includes("password") || kind.includes("security")) {
    return "profile";
  }
  if (kind.includes("support") || kind.includes("staff") || kind.includes("message") || kind.includes("chat")) {
    return "chat";
  }

  return null;
}

function notificationOpensAppointmentHistory(notification: NotificationItem, appointments: Appointment[]) {
  const reference = String(notification.referenceId || "").trim();
  const appointment = reference ? appointments.find(row => [row.recordKey, row.id, row.sourceId, row.appointmentId, row.appointmentNumber, row.ref, row.referenceId].some(value => value && String(value) === reference)) : undefined;
  // The current owned record wins over an older notification's wording.
  const status = String(appointment?.status || appointment?.appointmentStatus || "").trim().toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");
  if (appointment) return ["complete", "completed", "done", "success", "successful", "cancelled", "canceled", "expired", "rejected", "declined", "deleted", "no_show"].includes(status);
  return /\b(expired|cancelled|canceled|completed|rejected|declined)\b/.test(`${notification.type || ""} ${notification.title || ""}`.toLowerCase().replaceAll("_", " "));
}

function Notifications({
  isBusy,
  isLoading = false,
  isMarkingRead = false,
  notifications,
  readingNotificationIds = [],
  onBack,
  onOpenNotification,
  onReadAll,
}: {
  isBusy: boolean;
  isLoading?: boolean;
  isMarkingRead?: boolean;
  notifications: NotificationItem[];
  readingNotificationIds?: string[];
  onBack: () => void;
  onOpenNotification: (notification: NotificationItem) => void;
  onReadAll: () => void;
}) {
  const hasNotifications = notifications.length > 0;
  const hasUnread = notifications.some((notice) => !isNotificationRead(notice));
  const visibleNotifications = [...notifications].sort((a, b) => {
    const aTime = new Date(a.createdAt || a.updatedAt || 0).getTime();
    const bTime = new Date(b.createdAt || b.updatedAt || 0).getTime();
    return (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime);
  });

  return (
    <View style={styles.notificationScreen}>
      <View style={styles.notificationHeader}>
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          onPress={onBack}
          style={({ pressed }) => [
            styles.notificationBackButton,
            pressed && styles.notificationBackButtonPressed,
          ]}
        >
          <AppIcon name="chevron-left" size={24} color="#111827" />
        </Pressable>

        <Text allowFontScaling={false} numberOfLines={1} style={styles.notificationTitle}>
          Notifications
        </Text>
      </View>

      <View style={styles.notificationSectionRow}>
        <Text allowFontScaling={false} numberOfLines={1} style={styles.notificationSectionTitle}>
          Recent Activities
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: isMarkingRead, disabled: !hasUnread || isBusy }}
          disabled={!hasUnread || isBusy}
          onPress={onReadAll}
          style={({ pressed }) => [
            styles.notificationMarkButton,
            isMarkingRead && styles.pendingAction,
            (!hasUnread || isBusy) && styles.notificationActionDisabled,
            pressed && hasUnread && !isBusy && styles.notificationActionPressed,
          ]}
        >
          {isMarkingRead && <ActivityIndicator size="small" color="#0f766e" />}
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              styles.notificationSectionMeta,
              (!hasUnread || isBusy) && styles.notificationSectionMetaDisabled,
            ]}
          >
            {isMarkingRead ? "Marking as read…" : "Mark as Read"}
          </Text>
        </Pressable>
      </View>
      <View style={styles.notificationSectionDivider} />

      {isLoading && <View style={[styles.loadingBar, styles.moduleLoading]} accessibilityLiveRegion="polite">
        <Text style={styles.muted}>Loading notifications…</Text>
      </View>}

      {!isLoading && visibleNotifications.length === 0 && (
        <View style={styles.notificationEmptyState}>
          <View style={styles.notificationEmptyIcon}>
            <AppIcon name="bell" size={28} color="#8c949b" />
          </View>
          <Text allowFontScaling={false} style={styles.notificationEmptyTitle}>
            No recent activity
          </Text>
          <Text allowFontScaling={false} style={styles.notificationEmptyCopy}>
            Clinic updates and messages will appear here.
          </Text>
        </View>
      )}

      {visibleNotifications.length > 0 && (
        <View style={styles.notificationRecentList}>
          {visibleNotifications.map((notice) => {
            const categoryId = notificationCategoryId(notice);
            const category =
              notificationCategories.find((item) => item.id === categoryId) || notificationCategories[0];
            const isUnread = !isNotificationRead(notice);
            const isReading = readingNotificationIds.includes(notice.id);

            return (
              <Pressable
                key={notice.id}
                accessibilityLabel={notice.title || "Clinic update"}
                accessibilityRole="button"
                accessibilityState={{ busy: isReading }}
                onPress={() => onOpenNotification(notice)}
                style={({ pressed }) => [
                  styles.notificationUpdateRow,
                  isUnread && styles.notificationUpdateRowUnread,
                  pressed && styles.notificationUpdateRowPressed,
                ]}
              >
                <View style={[styles.notificationUpdateIcon, { backgroundColor: category.color + "12" }]}>
                  {isReading ? <ActivityIndicator accessibilityLabel="Saving read status" size="small" color="#0f766e" />
                    : <AppIcon name={notificationIconName(notice)} size={20} color={category.color} />}
                  {isUnread && <View style={styles.notificationUpdateUnreadDot} />}
                </View>
                <View style={styles.notificationUpdateCopy}>
                  <View style={styles.notificationUpdateTitleRow}>
                    <Text
                      allowFontScaling={false}
                      numberOfLines={1}
                      style={[
                        styles.notificationUpdateTitle,
                        isUnread && styles.notificationUpdateTitleUnread,
                      ]}
                    >
                      {notice.title || "Clinic update"}
                    </Text>
                    <Text allowFontScaling={false} numberOfLines={1} style={styles.notificationUpdateTime}>
                      {formatNotificationTime(notice.createdAt || notice.updatedAt)}
                    </Text>
                  </View>
                  <Text allowFontScaling={false} numberOfLines={2} style={styles.notificationUpdateMessage}>
                    {notice.message || "You have a clinic update."}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

function Profile({
  authenticatorNoticeUnread = false,
  profileNeedsAttention = false,
  backRequestRef,
  detailsOpen,
  email,
  onLogout,
  onOpen,
  onOpenMedicalHistory,
  onOpenAgentSupport,
  onDetailsVisibleChange,
  onScrollToRequiredField,
  onSaveProfile,
  patientName,
  profile,
  profilePhotoUrl,
}: {
  authenticatorNoticeUnread?: boolean;
  profileNeedsAttention?: boolean;
  backRequestRef: React.RefObject<(() => void) | null>;
  detailsOpen: boolean;
  email: string;
  onLogout: () => void;
  onOpen: (screen: Screen) => void;
  onOpenMedicalHistory: () => void;
  onOpenAgentSupport: () => void;
  onDetailsVisibleChange: (visible: boolean) => void;
  onScrollToRequiredField: (y: number) => void;
  onSaveProfile: (profile: Partial<PatientProfile>) => Promise<void>;
  patientName: string;
  profile: PatientProfile;
  profilePhotoUrl?: string;
}) {
  const displayName = patientName.trim() || "Patient";
  const profileScreenOffsetRef = useRef(0);

  return (
    <View onLayout={(event) => { profileScreenOffsetRef.current = event.nativeEvent.layout.y; }} style={styles.profileScreen}>
      {detailsOpen ? (
        <ProfileDetailsForm
          backRequestRef={backRequestRef}
          email={email}
          hideInlineHeader
          onBack={() => onDetailsVisibleChange(false)}
          onScrollToFirstRequiredField={(y) => onScrollToRequiredField(profileScreenOffsetRef.current + y)}
          onSave={onSaveProfile}
          profile={{ ...profile, email, fullName: profile.fullName || patientName }}
        />
      ) : <>
      <View style={styles.profileHero}>
        <View style={styles.profileAvatar}>
          <Image
            source={profileLogoImage}
            style={styles.profileAvatarImage}
            resizeMode="contain"
            accessibilityLabel="Alphastar Clinic logo"
          />
        </View>
        <Text allowFontScaling={false} style={[styles.profileName, { textAlign: "center" }]}>{displayName}</Text>
        <Text allowFontScaling={false} style={[styles.profileMobile, { textAlign: "center" }]}>{email}</Text>

      </View>

      <Text allowFontScaling={false} style={styles.profileSection}>Account</Text>
      <View style={styles.profileMenuGroup}>
        <MenuRow attention={profileNeedsAttention} divider onPress={() => onDetailsVisibleChange(true)} text="Profile details" />
        <MenuRow divider onPress={onOpenMedicalHistory} text="Medical Form History" />
        <MenuRow attention={authenticatorNoticeUnread} attentionLabel="New authenticator option" onPress={() => onOpen("securitySettings")} text="Security Settings" />
      </View>

      <Text allowFontScaling={false} style={styles.profileSection}>Need Help?</Text>
      <View style={styles.profileMenuGroup}>
        <MenuRow onPress={onOpenAgentSupport} text="Staff Support" />
      </View>

      <Text allowFontScaling={false} style={styles.profileSection}>Privacy</Text>
      <View style={styles.profileMenuGroup}>
        <MenuRow divider onPress={() => onOpen("privacyPolicy")} text="Privacy Policy" />
        <MenuRow onPress={() => onOpen("termsAndConditions")} text="Terms and Conditions" />
      </View>

      <Text allowFontScaling={false} style={styles.profileSection}>Session</Text>
      <View style={styles.profileMenuGroup}>
        <MenuRow
          onPress={() => {
            void onLogout();
          }}
          text="Logout"
        />
      </View>

      </>}
    </View>
  );
}

function profileDetailsSnapshot(profile: Partial<PatientProfile>) {
  // Compare only editable values, not refreshed metadata or hydrated PSGC IDs.
  return JSON.stringify([
    profile.fullName,
    profile.contactNumber || profile.phone || profile.mobileNumber,
    profile.houseNumber,
    profile.street || (!profile.city && !profile.province ? profile.address : ""),
    profile.village,
    profile.landmark,
    normalizeLocationName(profile.province),
    normalizeLocationName(profile.city),
    normalizeLocationName(profile.barangay),
    profile.zipCode,
  ].map(value => String(value || "").trim()));
}

function ProfileDetailsForm({
  backRequestRef,
  email,
  hideInlineHeader = false,
  onBack,
  onScrollToFirstRequiredField,
  onSave,
  profile,
}: {
  backRequestRef?: React.RefObject<(() => void) | null>;
  email: string;
  hideInlineHeader?: boolean;
  onBack?: () => void;
  onScrollToFirstRequiredField?: (y: number) => void;
  onSave: (profile: Partial<PatientProfile>) => Promise<void>;
  profile: PatientProfile;
}) {
  const [draft, setDraft, clearProfileDraft, profileDraftReady] = usePatientDraft<PatientProfile>(profile.userId, "profile", () => ({
    ...profile,
    // Older accounts only have one free-text address field. Keep it visible
    // as the editable street line until the patient replaces it.
    street: profile.street || (!profile.city && !profile.province ? profile.address || "" : ""),
  }));
  const [provinces, setProvinces] = useState<PhilippineLocation[]>([]);
  const [cities, setCities] = useState<PhilippineLocation[]>([]);
  const [barangays, setBarangays] = useState<PhilippineLocation[]>([]);
  const [citiesProvinceCode, setCitiesProvinceCode] = useState("");
  const [barangaysCityCode, setBarangaysCityCode] = useState("");
  const [loadingProvinces, setLoadingProvinces] = useState(true);
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingBarangays, setLoadingBarangays] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>(() => {
    const errors: Record<string, string> = {};
    homeAddressRequirements.forEach(({ key }) => {
      const value = key === "street" && !profile.city && !profile.province
        ? profile.street || profile.address
        : profile[key];
      if (!String(value || "").trim()) errors[key] = "This field is required.";
    });
    if (!String(profile.zipCode || "").trim()) errors.zipCode = "This field is required.";
    else if (!/^\d{4}$/.test(String(profile.zipCode).trim())) errors.zipCode = "Enter a valid 4-digit ZIP code.";
    return errors;
  });
  const firstInvalidAddressFieldRef = useRef<string | null>(
    homeAddressRequirements.find(({ key }) => fieldErrors[key])?.key || (fieldErrors.zipCode ? "zipCode" : null),
  );
  const [detailsFormLayoutY, setDetailsFormLayoutY] = useState<number | null>(null);
  const [detailsCardLayoutY, setDetailsCardLayoutY] = useState<number | null>(null);
  const [firstInvalidFieldLayoutY, setFirstInvalidFieldLayoutY] = useState<number | null>(null);
  const autoScrollStartedRef = useRef(false);
  const [autoOpenLocation, setAutoOpenLocation] = useState("");
  const [locationOpenRequest, setLocationOpenRequest] = useState(0);
  const detailInputRefs = useRef<Record<string, TextInput | null>>({});
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");
  const [savedProfileSnapshot, setSavedProfileSnapshot] = useState(() => profileDetailsSnapshot(profile));
  const savedProfileRef = useRef<PatientProfile>({ ...profile, street: profile.street || (!profile.city && !profile.province ? profile.address || "" : "") });
  const saveInFlight = useRef(false);
  const leaveInFlight = useRef(false);
  const formMounted = useRef(false);
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);
  const [leaving, setLeaving] = useState<"save" | "discard" | null>(null);
  const hasProfileChanges = profileDetailsSnapshot(draft) !== savedProfileSnapshot;
  const postalMatch = resolvePhilippinePostalCode(draft);
  const previousAutomaticZip = useRef("");
  const zipWasManuallyEdited = useRef(Boolean(draft.zipCode?.trim()));
  const restoredZipChecked = useRef(false);
  useEffect(() => {
    formMounted.current = true;
    return () => { formMounted.current = false; };
  }, []);

  function requestBack() {
    if (!profileDraftReady || saveInFlight.current || leaveInFlight.current) return;
    Keyboard.dismiss();
    if (hasProfileChanges) setLeaveConfirmVisible(true);
    else onBack?.();
  }

  function cancelLeaving() {
    if (!leaveInFlight.current) setLeaveConfirmVisible(false);
  }

  async function leaveProfile(keepDraft: boolean) {
    if (!profileDraftReady || saveInFlight.current || leaveInFlight.current) return;
    leaveInFlight.current = true;
    setLeaving(keepDraft ? "save" : "discard");
    const epoch = patientDrafts.generation(profile.userId);
    // Every edit already queues an encrypted, account-scoped draft. Discard
    // removes only this form, never the saved profile or the booking/SMAPE draft.
    try {
      if (!keepDraft) clearProfileDraft(savedProfileRef.current);
      await patientDrafts.flush();
      if (!formMounted.current || epoch !== patientDrafts.generation(profile.userId)) return;
      setLeaveConfirmVisible(false);
      onBack?.();
    } catch (error) {
      if (formMounted.current && epoch === patientDrafts.generation(profile.userId)) {
        Alert.alert("Draft changes could not be saved", friendlyErrorMessage(error));
      }
    } finally {
      leaveInFlight.current = false;
      if (formMounted.current && epoch === patientDrafts.generation(profile.userId)) setLeaving(null);
    }
  }

  useEffect(() => {
    if (backRequestRef) backRequestRef.current = requestBack;
    const subscription = onBack ? BackHandler.addEventListener("hardwareBackPress", () => {
      requestBack();
      return true;
    }) : undefined;
    return () => {
      if (backRequestRef?.current === requestBack) backRequestRef.current = null;
      subscription?.remove();
    };
  }, [backRequestRef, onBack, profileDraftReady, hasProfileChanges]);
  useEffect(() => {
    if (profileDraftReady && !restoredZipChecked.current) {
      restoredZipChecked.current = true;
      zipWasManuallyEdited.current = Boolean(draft.zipCode?.trim());
    }
  }, [profileDraftReady]);
  const currentCities = citiesProvinceCode === (draft.provinceCode || "") ? cities : [];
  const currentBarangays = barangaysCityCode === (draft.cityCode || "") ? barangays : [];

  useEffect(() => {
    if (
      !onScrollToFirstRequiredField
      || !firstInvalidAddressFieldRef.current
      || detailsFormLayoutY === null
      || detailsCardLayoutY === null
      || firstInvalidFieldLayoutY === null
      || autoScrollStartedRef.current
    ) return;
    const timer = setTimeout(() => {
      if (autoScrollStartedRef.current) return;
      autoScrollStartedRef.current = true;
      onScrollToFirstRequiredField(Math.max(0, detailsFormLayoutY + detailsCardLayoutY + firstInvalidFieldLayoutY - 14));
    }, 120);
    return () => clearTimeout(timer);
  }, [detailsCardLayoutY, detailsFormLayoutY, firstInvalidFieldLayoutY, onScrollToFirstRequiredField]);

  const captureAddressFieldLayout = (event: LayoutChangeEvent) => {
    setFirstInvalidFieldLayoutY(event.nativeEvent.layout.y);
  };

  useEffect(() => {
    let active = true;
    getPhilippineProvinces()
      .then((items) => { if (active) setProvinces(items); })
      .catch((error) => { if (active) setLocationError(error instanceof Error ? error.message : "Location list unavailable."); })
      .finally(() => { if (active) setLoadingProvinces(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    setCities([]);
    setCitiesProvinceCode("");
    if (!draft.provinceCode) {
      setBarangays([]);
      setLoadingCities(false);
      return;
    }
    let active = true;
    setLoadingCities(true);
    setLocationError("");
    getCitiesAndMunicipalities(draft.provinceCode)
      .then((items) => {
        if (active) {
          setCities(items);
          setCitiesProvinceCode(draft.provinceCode!);
        }
      })
      .catch((error) => { if (active) { setCities([]); setLocationError(error instanceof Error ? error.message : "City list unavailable."); } })
      .finally(() => { if (active) setLoadingCities(false); });
    return () => { active = false; };
  }, [draft.provinceCode]);

  useEffect(() => {
    setBarangays([]);
    setBarangaysCityCode("");
    if (!draft.cityCode || !currentCities.some(item => item.code === draft.cityCode)) {
      setLoadingBarangays(false);
      return;
    }
    let active = true;
    setLoadingBarangays(true);
    setLocationError("");
    getBarangays(draft.cityCode)
      .then((items) => {
        if (active) {
          setBarangays(items);
          setBarangaysCityCode(draft.cityCode!);
        }
      })
      .catch((error) => { if (active) { setBarangays([]); setLocationError(error instanceof Error ? error.message : "Barangay list unavailable."); } })
      .finally(() => { if (active) setLoadingBarangays(false); });
    return () => { active = false; };
  }, [draft.cityCode, draft.provinceCode, cities, citiesProvinceCode]);

  useEffect(() => {
    if (leaveInFlight.current || !profileDraftReady || !draft.province || !provinces.length) return;
    const match = provinces.find((item) => normalizeLocationName(item.name) === normalizeLocationName(draft.province));
    if (match && match.code !== draft.provinceCode) setDraft((current) => ({ ...current, provinceCode: match.code }));
  }, [profileDraftReady, draft.province, draft.provinceCode, provinces]);

  useEffect(() => {
    if (leaveInFlight.current || !profileDraftReady || !draft.city || !cities.length || citiesProvinceCode !== draft.provinceCode) return;
    const match = cities.find((item) => normalizeLocationName(item.name) === normalizeLocationName(draft.city));
    if (match && match.code !== draft.cityCode) {
      setDraft((current) => ({ ...current, cityCode: match.code }));
    } else if (!match) {
      setFieldErrors(current => ({ ...current, city: `Choose a city or municipality in ${draft.province}.` }));
    }
  }, [profileDraftReady, cities, citiesProvinceCode, draft.provinceCode, draft.province, draft.city, draft.cityCode]);

  useEffect(() => {
    if (leaveInFlight.current || !profileDraftReady || !draft.barangay || !barangays.length || barangaysCityCode !== draft.cityCode) return;
    const match = barangays.find((item) => normalizeLocationName(item.name) === normalizeLocationName(draft.barangay));
    if (match && match.code !== draft.barangayCode) setDraft((current) => ({ ...current, barangayCode: match.code }));
    else if (!match) setFieldErrors(current => ({ ...current, barangay: `Choose a barangay in ${draft.city}.` }));
  }, [profileDraftReady, barangays, barangaysCityCode, draft.cityCode, draft.city, draft.barangay, draft.barangayCode]);

  useEffect(() => {
    if (leaveInFlight.current || !profileDraftReady) return;
    const suggestedZip = postalMatch.zipCode;
    const oldAutomaticZip = previousAutomaticZip.current;
    previousAutomaticZip.current = suggestedZip;
    if (zipWasManuallyEdited.current) return;
    if (suggestedZip) {
      setDraft(current => current.zipCode === suggestedZip ? current : { ...current, zipCode: suggestedZip });
      setFieldErrors(current => { const next = { ...current }; delete next.zipCode; return next; });
    } else if (oldAutomaticZip) {
      setDraft(current => current.zipCode === oldAutomaticZip ? { ...current, zipCode: "" } : current);
    }
  }, [profileDraftReady, postalMatch.zipCode, draft.province, draft.city, draft.barangay, draft.village]);

  const setField = (field: keyof PatientProfile, value: string) => {
    if (field === "zipCode") zipWasManuallyEdited.current = true;
    if (field === "village" && draft.zipCode === previousAutomaticZip.current) zipWasManuallyEdited.current = false;
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      const next = { ...current };
      const key = String(field);
      if (key === "zipCode") {
        if (/^\d{4}$/.test(value.trim())) delete next[key];
        else next[key] = value.trim() ? "Enter a valid 4-digit ZIP code." : "This field is required.";
      } else if (["fullName", "contactNumber", "houseNumber", "street", "village"].includes(key) && !value.trim()) {
        next[key] = "This field is required.";
      } else if (value.trim()) {
        delete next[key];
      }
      return next;
    });
    setFormError("");
  };

  function chooseProvince(value: PhilippineLocation) {
    const selected = provinces.find(item => item.code === value.code || normalizeLocationName(item.name) === normalizeLocationName(value.name));
    if (provinces.length && !selected) {
      setFieldErrors(current => ({ ...current, province: "Choose a province from the list." }));
      return;
    }
    value = selected || value;
    if (value.code === draft.provinceCode && value.name === draft.province) return;
    zipWasManuallyEdited.current = false;
    previousAutomaticZip.current = "";
    setCities([]);
    setCitiesProvinceCode("");
    setBarangays([]);
    setBarangaysCityCode("");
    setDraft((current) => ({
      ...current,
      province: value.name,
      provinceCode: value.code,
      city: "",
      cityCode: "",
      barangay: "",
      barangayCode: "",
      zipCode: "",
    }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.province;
      next.city = "This field is required.";
      next.barangay = "This field is required.";
      next.zipCode = "This field is required.";
      return next;
    });
    setAutoOpenLocation("");
    setLocationError("");
  }

  function chooseCity(value: PhilippineLocation) {
    const selected = currentCities.find(item => item.code === value.code || normalizeLocationName(item.name) === normalizeLocationName(value.name));
    if (currentCities.length && !selected) {
      setFieldErrors(current => ({ ...current, city: `Choose a city or municipality in ${draft.province}.` }));
      return;
    }
    value = selected || value;
    if (value.code === draft.cityCode && value.name === draft.city) return;
    zipWasManuallyEdited.current = false;
    previousAutomaticZip.current = "";
    setBarangays([]);
    setBarangaysCityCode("");
    setDraft((current) => ({
      ...current,
      city: value.name,
      cityCode: value.code,
      barangay: "",
      barangayCode: "",
      zipCode: "",
    }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.city;
      next.barangay = "This field is required.";
      next.zipCode = "This field is required.";
      return next;
    });
    setAutoOpenLocation("");
    setLocationError("");
  }

  function chooseBarangay(value: PhilippineLocation) {
    const selected = currentBarangays.find(item => item.code === value.code || normalizeLocationName(item.name) === normalizeLocationName(value.name));
    if (currentBarangays.length && !selected) {
      setFieldErrors(current => ({ ...current, barangay: `Choose a barangay in ${draft.city}.` }));
      return;
    }
    value = selected || value;
    if (draft.zipCode === previousAutomaticZip.current) zipWasManuallyEdited.current = false;
    setDraft((current) => ({ ...current, barangay: value.name, barangayCode: value.code }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.barangay;
      return next;
    });
    setAutoOpenLocation("");
  }

  async function handleSave() {
    if (!profileDraftReady || !hasProfileChanges || saveInFlight.current || leaveInFlight.current || saving || loadingProvinces || loadingCities || loadingBarangays) return;
    const contact = (draft.contactNumber || draft.phone || draft.mobileNumber || "").trim();
    const errors: Record<string, string> = {};
    if (!draft.fullName?.trim()) errors.fullName = "This field is required.";
    if (!email.trim()) errors.email = "This field is required.";
    if (!contact) errors.contactNumber = "This field is required.";
    if (!draft.houseNumber?.trim()) errors.houseNumber = "This field is required.";
    if (!draft.street?.trim() && !(draft.address && !draft.city && !draft.province)) errors.street = "This field is required.";
    if (!draft.village?.trim()) errors.village = "This field is required.";
    if (!draft.province?.trim()) errors.province = "This field is required.";
    if (!draft.city?.trim()) errors.city = "This field is required.";
    if (!draft.barangay?.trim()) errors.barangay = "This field is required.";
    if (provinces.length && !provinces.some(item => normalizeLocationName(item.name) === normalizeLocationName(draft.province))) {
      errors.province = "Choose a province from the list.";
    }
    if (currentCities.length && !currentCities.some(item => item.code === draft.cityCode && normalizeLocationName(item.name) === normalizeLocationName(draft.city))) {
      errors.city = `Choose a city or municipality in ${draft.province}.`;
    }
    if (currentBarangays.length && !currentBarangays.some(item => item.code === draft.barangayCode && normalizeLocationName(item.name) === normalizeLocationName(draft.barangay))) {
      errors.barangay = `Choose a barangay in ${draft.city}.`;
    }
    if (!String(draft.zipCode || "").trim()) errors.zipCode = "This field is required.";
    else if (!/^\d{4}$/.test(String(draft.zipCode).trim())) errors.zipCode = "Enter a valid 4-digit ZIP code.";
    setFieldErrors(errors);
    setFormError("");
    if (Object.keys(errors).length) {
      const firstInvalid = ["fullName", "email", "contactNumber", "houseNumber", "street", "village", "province", "city", "barangay", "zipCode"].find((key) => errors[key]);
      if (firstInvalid === "province" || firstInvalid === "city" || firstInvalid === "barangay") {
        setAutoOpenLocation(firstInvalid);
        setLocationOpenRequest((current) => current + 1);
      } else if (firstInvalid && firstInvalid !== "email") {
        setTimeout(() => detailInputRefs.current[firstInvalid]?.focus(), 100);
      }
      return;
    }

    const addressParts = [
      draft.houseNumber?.trim(),
      draft.street?.trim(),
      draft.village?.trim(),
      draft.landmark?.trim() ? `Near ${draft.landmark.trim()}` : "",
      draft.barangay?.trim(),
      draft.city?.trim(),
      draft.province?.trim(),
      draft.zipCode?.trim(),
    ].filter(Boolean);
    const updated: Partial<PatientProfile> = {
      address: addressParts.join(", "),
      barangay: draft.barangay,
      barangayCode: draft.barangayCode || "",
      city: draft.city,
      cityCode: draft.cityCode || "",
      contactNumber: contact,
      contactPhone: contact,
      email,
      fullName: String(draft.fullName || "").trim(),
      houseNumber: draft.houseNumber,
      landmark: draft.landmark || "",
      province: draft.province,
      provinceCode: draft.provinceCode || "",
      street: draft.street || (!draft.city && !draft.province ? draft.address || "" : ""),
      village: String(draft.village || "").trim(),
      zipCode: String(draft.zipCode || "").trim(),
      mobileNumber: contact,
      phone: contact,
    };

    saveInFlight.current = true;
    const epoch = patientDrafts.generation(profile.userId);
    const isCurrent = () => formMounted.current && patientDrafts.generation(profile.userId) === epoch;
    setSaving(true);
    setFormError("");
    try {
      await onSave(updated);
      if (!isCurrent()) return;
      savedProfileRef.current = { ...draft, ...updated };
      clearProfileDraft({ ...draft, ...updated }, draft);
      setSavedProfileSnapshot(profileDetailsSnapshot(updated));
      setSavedMessage("Your profile details have been saved successfully.");
    } catch (error) {
      if (isCurrent()) setFormError(friendlyErrorMessage(error));
    } finally {
      saveInFlight.current = false;
      if (isCurrent()) setSaving(false);
    }
  }

  return (
    <>
    <View onLayout={(event) => setDetailsFormLayoutY(event.nativeEvent.layout.y)} style={[styles.profileDetailsScreen, hideInlineHeader && styles.profileDetailsScreenSticky]}>
      {!hideInlineHeader && (
        <View style={[styles.notificationHeader, styles.profileDetailsHeader]}>
          <Pressable accessibilityLabel="Back from Profile details" accessibilityRole="button" onPress={requestBack} style={({ pressed }) => [styles.notificationBackButton, pressed && styles.notificationBackButtonPressed]}>
            <AppIcon name="chevron-left" size={24} color="#111827" />
          </Pressable>
          <Text allowFontScaling={false} numberOfLines={1} style={[styles.notificationTitle, styles.profileDetailsFixedTitle]}>Profile details</Text>
        </View>
      )}
      <View onLayout={(event) => setDetailsCardLayoutY(event.nativeEvent.layout.y)} style={styles.profileDetailsCard}>
        <Text allowFontScaling={false} style={styles.profileDetailsSectionTitle}>Personal details</Text>
        <Field floatingLabel error={fieldErrors.fullName} inputRef={(input) => { detailInputRefs.current.fullName = input; }} label="Full name" onChangeText={(value) => setField("fullName", value)} autoCapitalize="words" placeholder="Enter your full name" value={draft.fullName || ""} />
        <Field floatingLabel error={fieldErrors.email} editable={false} label="Email address" onChangeText={() => undefined} keyboardType="email-address" autoCapitalize="none" placeholder="Your sign-in email" value={email} />
        <Field floatingLabel error={fieldErrors.contactNumber} inputRef={(input) => { detailInputRefs.current.contactNumber = input; }} label="Contact number" onChangeText={(value) => {
          setDraft((current) => ({ ...current, contactNumber: value, contactPhone: value, mobileNumber: value, phone: value }));
          setFieldErrors((current) => { const next = { ...current }; delete next.contactNumber; return next; });
          setFormError("");
        }} keyboardType="phone-pad" placeholder="09XX XXX XXXX" value={draft.contactNumber || draft.phone || draft.mobileNumber || ""} />

        <Text allowFontScaling={false} style={[styles.profileDetailsSectionTitle, styles.profileDetailsAddressTitle]}>Home address</Text>
        <Field floatingLabel error={fieldErrors.houseNumber} inputRef={(input) => { detailInputRefs.current.houseNumber = input; }} onLayout={firstInvalidAddressFieldRef.current === "houseNumber" ? captureAddressFieldLayout : undefined} label="House no. / floor / unit" onChangeText={(value) => setField("houseNumber", value)} placeholder="e.g. Unit 2, House 15" value={draft.houseNumber || ""} />
        <Field floatingLabel error={fieldErrors.street} inputRef={(input) => { detailInputRefs.current.street = input; }} onLayout={firstInvalidAddressFieldRef.current === "street" ? captureAddressFieldLayout : undefined} label="Street" onChangeText={(value) => setField("street", value)} placeholder="Street name" value={draft.street || (!draft.city && !draft.province ? draft.address : "") || ""} />
        <Field floatingLabel error={fieldErrors.village} inputRef={(input) => { detailInputRefs.current.village = input; }} onLayout={firstInvalidAddressFieldRef.current === "village" ? captureAddressFieldLayout : undefined} label="Village / Subdivision" onChangeText={(value) => setField("village", value)} autoCapitalize="words" placeholder="e.g. Kasiglahan Village" value={draft.village || ""} />
        <Field floatingLabel label="Landmark (optional)" onChangeText={(value) => setField("landmark", value)} placeholder="Nearby landmark" value={draft.landmark || ""} />
        <ProfileLocationField autoOpenRequest={autoOpenLocation === "province" ? locationOpenRequest : 0} disabled={false} error={locationError} fieldError={fieldErrors.province} onLayout={firstInvalidAddressFieldRef.current === "province" ? captureAddressFieldLayout : undefined} label="Province / State" loading={loadingProvinces} onSelect={chooseProvince} options={provinces} value={draft.province || ""} />
        <ProfileLocationField key={`city-${draft.provinceCode}-${draft.province}`} autoOpenRequest={autoOpenLocation === "city" ? locationOpenRequest : 0} disabled={!draft.province || loadingCities} error={locationError} fieldError={fieldErrors.city} onLayout={firstInvalidAddressFieldRef.current === "city" ? captureAddressFieldLayout : undefined} label="City / Municipality" loading={loadingCities} onSelect={chooseCity} options={currentCities} value={draft.city || ""} />
        <ProfileLocationField key={`barangay-${draft.cityCode}-${draft.city}`} autoOpenRequest={autoOpenLocation === "barangay" ? locationOpenRequest : 0} disabled={!draft.city || loadingBarangays} error={locationError} fieldError={fieldErrors.barangay} onLayout={firstInvalidAddressFieldRef.current === "barangay" ? captureAddressFieldLayout : undefined} label="Barangay" loading={loadingBarangays} onSelect={chooseBarangay} options={currentBarangays} value={draft.barangay || ""} />
        <Field floatingLabel error={fieldErrors.zipCode} inputRef={(input) => { detailInputRefs.current.zipCode = input; }} onLayout={firstInvalidAddressFieldRef.current === "zipCode" ? captureAddressFieldLayout : undefined} label="ZIP code" keyboardType="number-pad" maxLength={4} onChangeText={(value) => setField("zipCode", value.replace(/\D/g, ""))} placeholder="4-digit postal code" value={draft.zipCode || ""} />
        {!postalMatch.zipCode && postalMatch.scope === "ambiguous" && <Text style={styles.profileDetailsPostalHint}>
          This city has several postal areas. Add your barangay and village, or enter the ZIP confirmed for your address.
        </Text>}
        {locationError ? <Text allowFontScaling={false} style={styles.profileDetailsLocationError}>{locationError} You can still choose “Enter manually” in a location field.</Text> : null}
        {formError ? <Text accessibilityRole="alert" allowFontScaling={false} style={styles.profileDetailsError}>{formError}</Text> : null}
        <PrimaryButton busy={saving} disabled={!profileDraftReady || !hasProfileChanges || saving || Boolean(leaving) || loadingProvinces || loadingCities || loadingBarangays} label={saving ? "Saving…" : "Save profile details"} onPress={() => { void handleSave(); }} buttonStyle={styles.profileDetailsSaveButton} />
      </View>
    </View>
    <Modal
      animationType="fade"
      onRequestClose={() => setSavedMessage("")}
      transparent
      visible={Boolean(savedMessage)}
    >
      <View style={styles.resetSuccessBackdrop}>
        <View style={styles.resetSuccessCard}>
          <Text allowFontScaling={false} style={styles.resetSuccessTitle}>Profile saved</Text>
          <Pressable accessibilityRole="button" onPress={() => setSavedMessage("")} style={styles.resetSuccessButton}>
            <Text allowFontScaling={false} style={styles.resetSuccessButtonText}>OK</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
    <Modal animationType="fade" transparent visible={leaveConfirmVisible} onRequestClose={cancelLeaving}>
      <View style={styles.resetSuccessBackdrop}>
        <View style={styles.resetSuccessCard}>
          <Text accessibilityRole="header" allowFontScaling={false} style={styles.resetSuccessTitle}>Save draft before leaving?</Text>
          <View style={styles.logoutConfirmActions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Discard profile changes" accessibilityState={{ busy: leaving === "discard", disabled: Boolean(leaving) }} disabled={Boolean(leaving)}
              onPress={() => { void leaveProfile(false); }}
              style={({ pressed }) => [styles.logoutConfirmNoButton, styles.profileDraftConfirmButton, leaving === "discard" && styles.pendingAction, pressed && styles.logoutConfirmButtonPressed]}>
              {leaving === "discard" && <ActivityIndicator size="small" color="#0f766e" />}
              <Text allowFontScaling={false} adjustsFontSizeToFit minimumFontScale={0.85} numberOfLines={2} style={[styles.logoutConfirmNoText, styles.profileDraftConfirmText]}>Discard</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Save profile draft" accessibilityState={{ busy: leaving === "save", disabled: Boolean(leaving) }} disabled={Boolean(leaving)}
              onPress={() => { void leaveProfile(true); }}
              style={({ pressed }) => [styles.logoutConfirmYesButton, styles.profileDraftConfirmButton, leaving === "save" && styles.pendingAction, pressed && styles.logoutConfirmButtonPressed]}>
              {leaving === "save" && <ActivityIndicator size="small" color="#ffffff" />}
              <Text allowFontScaling={false} adjustsFontSizeToFit minimumFontScale={0.85} numberOfLines={2} style={[styles.logoutConfirmYesText, styles.profileDraftConfirmText, leaving === "save" && styles.pendingActionText]}>{leaving === "save" ? "Saving…" : "Save draft"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
    </>
  );
}

function ProfileLocationField({
  autoOpenRequest,
  disabled,
  error,
  fieldError,
  onLayout,
  label,
  loading,
  onSelect,
  options,
  value,
}: {
  autoOpenRequest: number;
  disabled: boolean;
  error: string;
  fieldError?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
  label: string;
  loading: boolean;
  onSelect: (value: PhilippineLocation) => void;
  options: PhilippineLocation[];
  value: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [manualEntry, setManualEntry] = useState(false);
  const handledOpenRequestRef = useRef(0);
  const shouldFloatLabel = open || loading || Boolean(value);
  const labelProgress = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(labelProgress, {
      duration: 170,
      easing: Easing.out(Easing.cubic),
      toValue: shouldFloatLabel ? 1 : 0,
      useNativeDriver: false,
    }).start();
  }, [labelProgress, shouldFloatLabel]);

  useEffect(() => {
    if (autoOpenRequest > 0 && handledOpenRequestRef.current !== autoOpenRequest) {
      handledOpenRequestRef.current = autoOpenRequest;
      setOpen(true);
    }
  }, [autoOpenRequest]);
  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return options
      .filter((option) => !normalizedQuery || option.name.toLocaleLowerCase().includes(normalizedQuery))
      .slice(0, normalizedQuery ? 100 : 60);
  }, [options, query]);

  function close() {
    setOpen(false);
    setQuery("");
    setManualEntry(false);
  }

  function selectManual() {
    const name = query.trim();
    if (!name) return;
    onSelect({ code: "", name });
    close();
  }

  return (
    <View onLayout={onLayout} style={[styles.profileDetailsField, styles.profileDetailsFloatingField]}>
      <Animated.Text
        allowFontScaling={false}
        numberOfLines={1}
        pointerEvents="none"
        style={[
          styles.profileDetailsFloatingLabel,
          {
            fontSize: labelProgress.interpolate({ inputRange: [0, 1], outputRange: [15, 11] }),
            left: labelProgress.interpolate({ inputRange: [0, 1], outputRange: [16, 12] }),
            top: labelProgress.interpolate({ inputRange: [0, 1], outputRange: [20, 6] }),
          },
          shouldFloatLabel && styles.profileDetailsFloatingLabelRaised,
        ]}
      >{label}</Animated.Text>
      <Pressable
        accessibilityLabel={`${label}: ${loading ? "Loading options" : value || (disabled ? "Choose a previous location first" : "Choose location")}`}
        accessibilityRole="button"
        accessibilityState={{ busy: loading, disabled: disabled || loading }}
        disabled={disabled || loading}
        onPress={() => setOpen(true)}
        style={[styles.profileDetailsSelect, styles.profileDetailsSelectWhite, styles.profileDetailsFloatingSelect, disabled && styles.profileDetailsSelectDisabled, fieldError && styles.profileDetailsInputError]}
      >
        <Text allowFontScaling={false} numberOfLines={1} style={styles.profileDetailsSelectText}>
          {loading ? "Loading options…" : value}
        </Text>
        {loading ? <ActivityIndicator size="small" color="#0f766e" /> : <AppIcon name="chevron-down" size={19} color={disabled ? "#a3b8b2" : "#0f8f82"} />}
      </Pressable>
      {fieldError ? <Text accessibilityRole="alert" allowFontScaling={false} style={styles.profileDetailsFieldError}>{fieldError}</Text> : null}
      <Modal animationType="fade" onRequestClose={close} transparent visible={open}>
        <View style={styles.profileLocationBackdrop}>
          <View style={styles.profileLocationModal}>
            <View style={styles.profileLocationHeader}>
              <Text allowFontScaling={false} style={styles.profileLocationTitle}>Choose {label.toLowerCase()}</Text>
              <Pressable accessibilityLabel="Close locations" accessibilityRole="button" onPress={close} style={styles.profileLocationClose}>
                <AppIcon name="x" size={18} color="#526c66" />
              </Pressable>
            </View>
            <TextInput
              autoCapitalize="words"
              autoCorrect={false}
              onChangeText={setQuery}
              placeholder={`Search ${label.toLowerCase()}`}
              placeholderTextColor="#80938e"
              style={styles.profileLocationSearch}
              value={query}
            />
            {manualEntry ? (
              <View style={styles.profileLocationManualWrap}>
                <PrimaryButton label={`Use “${query.trim() || "location"}”`} onPress={selectManual} buttonStyle={styles.profileLocationManualButton} />
              </View>
            ) : (
              <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled showsVerticalScrollIndicator={false} style={styles.profileLocationList}>
                {filteredOptions.map((option) => (
                  <Pressable accessibilityRole="button" key={option.code || option.name} onPress={() => { onSelect(option); close(); }} style={({ pressed }) => [styles.profileLocationOption, pressed && styles.profileLocationOptionPressed]}>
                    <Text allowFontScaling={false} style={styles.profileLocationOptionText}>{option.name}</Text>
                    {option.name === value ? <AppIcon name="check" size={18} color="#0f8f82" /> : null}
                  </Pressable>
                ))}
                {!filteredOptions.length && !loading ? <Text allowFontScaling={false} style={styles.profileLocationEmpty}>No matching location found.</Text> : null}
                {error ? <Text allowFontScaling={false} style={styles.profileLocationLoadError}>{error}</Text> : null}
                {!options.length && !loading && <Pressable accessibilityRole="button" onPress={() => setManualEntry(true)} style={styles.profileLocationManualLink}>
                  <Text allowFontScaling={false} style={styles.profileLocationManualLinkText}>Can’t find it? Enter manually</Text>
                </Pressable>}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function PrivacyPolicy() {
  return <PatientLegalNoticeContent notice={privacyPolicyNotice} />;
}

function TermsAndConditions() {
  return <PatientLegalNoticeContent notice={termsAndConditionsNotice} />;
}

function AuthNoticeAgreement({ accepted, disabled, onChange }: {
  accepted: boolean;
  disabled: boolean;
  onChange: (accepted: boolean) => void;
}) {
  const [notice, setNotice] = useState<PatientLegalNotice | null>(null);
  const closeNotice = () => setNotice(null);
  const openNotice = (item: PatientLegalNotice) => {
    Keyboard.dismiss();
    setNotice(item);
  };

  return (
    <>
      <View style={[styles.authNoticeAgreement, disabled && styles.disabled]}>
        <Pressable
          accessibilityLabel="I agree to the Terms and Conditions and acknowledge the Privacy Policy."
          accessibilityRole="checkbox"
          accessibilityState={{ checked: accepted, disabled }}
          disabled={disabled}
          onPress={() => onChange(!accepted)}
          style={styles.authNoticeCheckbox}
        >
          <View style={[styles.authNoticeBox, accepted && styles.rememberBoxActive]}>
            {accepted && <AppIcon name="check" size={14} color="#ffffff" />}
          </View>
        </Pressable>
        <Text style={styles.authNoticeAgreementText}>
          {"I agree to the "}
          <Text
            accessibilityRole="link"
            accessibilityState={{ disabled }}
            onPress={disabled ? undefined : () => openNotice(termsAndConditionsNotice)}
            style={styles.authNoticeLinkText}
          >
            {termsAndConditionsNotice.title}
          </Text>
          {" and acknowledge the "}
          <Text
            accessibilityRole="link"
            accessibilityState={{ disabled }}
            onPress={disabled ? undefined : () => openNotice(privacyPolicyNotice)}
            style={styles.authNoticeLinkText}
          >
            {privacyPolicyNotice.title}
          </Text>
          {"."}
        </Text>
      </View>
      {notice && (
        <Modal animationType="slide" onRequestClose={closeNotice} visible>
          <SafeAreaView style={[styles.flex, styles.privacyPolicyAppPage]} accessibilityViewIsModal>
            <View style={[styles.notificationHeader, styles.patientSectionHeader, styles.privacyPolicyFixedHeader]}>
              <Pressable
                accessibilityLabel="Back to authentication"
                accessibilityRole="button"
                onPress={closeNotice}
                style={({ pressed }) => [styles.notificationBackButton, pressed && styles.notificationBackButtonPressed]}
              >
                <AppIcon name="chevron-left" size={24} color="#111827" />
              </Pressable>
              <Text accessibilityRole="header" style={[styles.notificationTitle, styles.privacyPolicyHeaderTitle]}>
                {notice.title}
              </Text>
            </View>
            <ScrollView contentContainerStyle={styles.privacyPolicyContent}>
              <PatientLegalNoticeContent notice={notice} />
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}

function PatientLegalNoticeContent({ notice }: { notice: PatientLegalNotice }) {

  return (
    <View style={styles.privacyPolicyPage}>
      <View style={styles.privacyBrandRow}>
        <Image
          accessibilityLabel="Alphastar Laboratory logo"
          resizeMode="contain"
          source={profileLogoImage}
          style={styles.privacyBrandLogo}
        />
        <Text
          accessibilityRole="header"
          allowFontScaling={false}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={styles.privacyPolicyTitle}
        >
          {notice.brandTitle}
        </Text>
      </View>

      <Text allowFontScaling={false} style={styles.privacyPolicyLead}>
        {notice.introduction}
      </Text>
      <Text allowFontScaling={false} style={[styles.privacyUpdated, styles.legalNoticeUpdated]}>Last updated: {notice.updatedAt}</Text>
      <View style={styles.privacyPolicyRule} />

      {notice.sections.map((section) => (
        <View key={section.id} style={styles.privacyPolicySection}>
          <View style={styles.privacySectionHeadingRow}>
            <View style={styles.privacySectionBullet} />
            <Text accessibilityRole="header" allowFontScaling={false} style={styles.privacySectionHeading}>{section.title}</Text>
          </View>
          <Text allowFontScaling={false} style={styles.privacySectionBody}>{section.body}</Text>
          {section.bullets?.map((item) => (
            <View key={item} style={styles.privacyListItem}>
              <View style={styles.privacyListBullet} />
              <Text allowFontScaling={false} style={styles.privacyListText}>{item}</Text>
            </View>
          ))}
          {section.links?.map((link) => (
            <Pressable key={link.url} accessibilityRole="link" accessibilityLabel={link.label}
              accessibilityHint={link.url.startsWith("mailto:") ? "Opens your email app; no message is sent automatically" : "Opens this reference in your browser"}
              onPress={() => { void Linking.openURL(link.url).catch(() => Alert.alert("Unable to open link", "Please try again, or contact Alphastar through Chat With Us > Talk to Staff Support or info@alphastarlabclinic.com.")); }}
              style={({ pressed }) => [styles.legalNoticeLink, pressed && styles.notificationBackButtonPressed]}>
              <Text allowFontScaling={false} style={styles.legalNoticeLinkText}>{link.label}</Text>
            </Pressable>
          ))}
        </View>
      ))}

    </View>
  );
}

function SavedChat({ patientId, ...props }: React.ComponentProps<typeof Chat> & { patientId: string }) {
  const history = usePatientChatHistory(patientId, props.initialConversation);
  const [errorHeight, setErrorHeight] = useState(0);
  const [introFor, setIntroFor] = useState("");
  useEffect(() => {
    setIntroFor("");
    const timer = setTimeout(() => setIntroFor(patientId), CHAT_INTRO_DELAY_MS);
    return () => clearTimeout(timer);
  }, [patientId]);
  return <View style={{ height: props.chatHeight + tawkHeaderHeight, width: "100%" }}>
    {!!history.error && <View style={styles.chatHistoryError} onLayout={event => setErrorHeight(event.nativeEvent.layout.height)}>
      <Text accessibilityRole="alert" style={styles.chatHistoryErrorText}>{history.error}</Text>
      <Pressable accessibilityRole="button" onPress={history.retry} style={styles.chatHistoryControl}><Text style={styles.chatHistoryControlText}>Retry</Text></Pressable>
    </View>}
    {history.ready && introFor === patientId ? <Chat {...props} key={`${patientId}:${history.revision}`} openingComplete chatHeight={Math.max(0, props.chatHeight - (history.error ? errorHeight : 0))}
      initialConversation={history.value} onConversationChange={history.save} />
      : <View style={styles.assistantOpening}>
        {!history.error && <LoadingLine label="Opening saved chat" />}
        {!!history.error && <Pressable accessibilityRole="button" onPress={props.onBack} style={styles.chatHistoryControl}><Text style={styles.chatHistoryControlText}>Close</Text></Pressable>}
      </View>}
  </View>;
}

function Chat({
  appointments,
  chatHeight,
  compact,
  hasSubmittedSmpe,
  initialConversation,
  onBack,
  onOpenBooking,
  onOpenAppPage,
  onOpenMedicalRecordEditor,
  onOpenHumanSupport,
  onOpenPrivacyPolicy,
  onRefreshAppointments,
  onSubmitAppointment,
  onConversationChange,
  mainMenuRequest = false,
  onMainMenuShown,
  openingComplete = false,
  patientEmail,
  patientName,
  patientPhone,
}: {
  appointments: Appointment[];
  chatHeight: number;
  compact?: boolean;
  hasSubmittedSmpe: boolean;
  initialConversation?: AssistantConversationState;
  onBack: () => void;
  onOpenBooking: () => void;
  onOpenAppPage: (page: "appointments" | "records" | "queue" | "schedule" | "securitySettings" | "medical-history") => void;
  onOpenMedicalRecordEditor: (conversation: AssistantConversationState) => void;
  onOpenHumanSupport: () => void;
  onOpenPrivacyPolicy: (conversation: AssistantConversationState, page?: "privacyPolicy" | "termsAndConditions") => void;
  onRefreshAppointments: () => Promise<void>;
  onSubmitAppointment: (request: AssistantAppointmentRequest) => Promise<void>;
  onConversationChange?: (conversation: AssistantConversationState) => void;
  mainMenuRequest?: boolean | "staff";
  onMainMenuShown?: () => void;
  openingComplete?: boolean;
  patientEmail: string;
  patientName: string;
  patientPhone: string;
}) {
  const scrollRef = useRef<ScrollView | null>(null);
  const assistantTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const pendingAssistantMessagesRef = useRef<AssistantMessage[]>([]);
  const supportFormOffsetRef = useRef(0);
  const localizedReplyRef = useRef<{ text: string; copy: AssistantLocalizedCopy } | null>(null);
  const browseReplyDelayRef = useRef(420);
  const languagePinnedRef = useRef(initialConversation?.languagePinned ?? false);
  const feedbackRef = useRef<Record<string, ChatFeedback>>(initialConversation?.feedback ?? {});
  const [feedback, setFeedback] = useState(feedbackRef.current);
  const [timestampNow, setTimestampNow] = useState(Date.now);
  const latestAppointmentRef = useRef(initialConversation?.latestAppointment ?? "");
  const persistedClinicTopic = initialConversation?.lastClinicTopic as string | undefined;
  const lastClinicTopicRef = useRef<ClinicAssistantTopic>(
    persistedClinicTopic === "queue-guide" || persistedClinicTopic === "queue-status"
      ? "unknown"
      : (persistedClinicTopic as ClinicAssistantTopic | undefined) ?? "unknown",
  );
  const [assistantLanguage, setAssistantLanguage] = useState<AssistantLanguage>(initialConversation?.assistantLanguage ?? "english");
  // Do not resume old assistant booking drafts; medical forms
  // remain available in Schedule without being modified.
  const [bookingDraft, setBookingDraft] = useState<AssistantBookingDraft>(blankAssistantBookingDraft);
  const [bookingStep, setBookingStep] = useState<AssistantBookingStep>("idle");
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const pendingHandoffSummary = "";
  const [composerText, setComposerText] = useState(initialConversation?.composerText ?? "");
  const [welcomeTopicsReady, setWelcomeTopicsReady] = useState(openingComplete || (initialConversation?.welcomeTopicsReady ?? false));
  const [supportFormOpen, setSupportFormOpen] = useState(initialConversation?.supportFormOpen ?? false);
  const [supportDraft, setSupportDraft] = useState<SupportMessageDraft>(() => initialConversation?.supportDraft ?? blankSupportMessage());
  const [messages, setMessages] = useState<AssistantMessage[]>(() => {
    if (initialConversation?.messages) return initialConversation.messages
      .filter(message => !(message.role === "assistant" && /\b(home[- ]service|home visits?|appointments?|queue|pila|queueing|queuing|my turn|numero sa pila)\b/i.test(message.text)))
      .map(message => {
        if (message.role !== "assistant" || !message.actions) return message;
        const ids = message.actions.map(action => action.id);
        if (ids.includes("about") && ids.includes("app")) return { ...message, actions: assistantQuickActions };
        if (ids.includes("hours") && ids.includes("services") && ids.includes("parking")) return { ...message, actions: assistantAboutActions };
        return {
          ...message,
          actions: message.actions.filter(action => !["book", "how-to-book", "prepare-schedule", "confirm-booking", "edit-booking", "home-service", "schedule-message", "about-home-service", "open-schedule", "status", "open-queue", "about-queue", "queue-status"].includes(action.id)
            && !["service", "time", "confirm", "edit"].includes(action.kind)),
        };
      });
    return [{
      ...makeAssistantMessage(
        "assistant",
        assistantCopyText(assistantWelcomeCopy, assistantLanguage),
        assistantQuickActions,
      ),
      greetingName: "Patient",
      localizedCopy: assistantWelcomeCopy,
      feedbackEligible: false,
    }];
  });
  const activeActionMessageRef = useRef("");
  const supportFormActiveRef = useRef(supportFormOpen);
  supportFormActiveRef.current = supportFormOpen;
  const activeActionMessageId = supportFormOpen ? "" : assistantActiveMessageId(messages);
  activeActionMessageRef.current = activeActionMessageId;

  useEffect(() => {
    if (welcomeTopicsReady) return;
    const timer = setTimeout(() => setWelcomeTopicsReady(true), CHAT_INTRO_DELAY_MS);
    return () => clearTimeout(timer);
  }, [welcomeTopicsReady]);

  useEffect(() => {
    let clock: ReturnType<typeof setInterval> | undefined;
    function stopClock() { if (clock !== undefined) clearInterval(clock); clock = undefined; }
    function syncClock(state: AppStateStatus) {
      stopClock();
      if (state !== "active") return;
      setTimestampNow(Date.now());
      clock = setInterval(() => setTimestampNow(Date.now()), CHAT_TIMESTAMP_INTERVAL_MS);
    }
    syncClock(AppState.currentState);
    const subscription = AppState.addEventListener("change", syncClock);
    return () => { stopClock(); subscription.remove(); };
  }, []);

  useEffect(
    () => () => {
      assistantTimersRef.current.forEach((timer) => clearTimeout(timer));
    },
    [],
  );

  useEffect(() => {
    // Keep the welcome explanation visible until the patient starts chatting.
    if (!messages.some((message) => message.role === "patient")) return;
    const timer = setTimeout(() => {
      if (supportFormOpen) scrollRef.current?.scrollTo({ y: supportFormOffsetRef.current, animated: true });
      else scrollRef.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(timer);
  }, [messages, isTyping, supportFormOpen]);

  useEffect(() => {
    const latestAppointment = appointments[0];
    if (!latestAppointment) return;

    const nextStatusKey = [
      latestAppointment.id,
      latestAppointment.status || latestAppointment.appointmentStatus || "",
      latestAppointment.scheduledAt || "",
      latestAppointment.decisionReason || "",
    ].join(":");

    if (!latestAppointmentRef.current) {
      latestAppointmentRef.current = nextStatusKey;
      return;
    }

    if (latestAppointmentRef.current !== nextStatusKey) {
      latestAppointmentRef.current = nextStatusKey;
      setMessages((current) => [
        ...current,
        makeAssistantMessage(
          "system",
          `Appointment update:\n${summarizeAppointmentForAssistant(latestAppointment)}`,
        ),
      ]);
    }
  }, [appointments]);

  function captureConversation(extraMessages: AssistantMessage[] = []): AssistantConversationState {
    return {
      assistantLanguage, ...(languagePinnedRef.current ? { languagePinned: true } : {}),
      ...(Object.keys(feedbackRef.current).length ? { feedback: feedbackRef.current } : {}),
      bookingDraft, bookingStep, composerText, latestAppointment: latestAppointmentRef.current,
      ...(lastClinicTopicRef.current !== "unknown" ? { lastClinicTopic: lastClinicTopicRef.current } : {}),
      messages: [...messages, ...extraMessages, ...pendingAssistantMessagesRef.current], pendingHandoffSummary, welcomeTopicsReady,
      ...(supportFormOpen || supportDraft.topic || supportDraft.comments ? { supportFormOpen, supportDraft } : {}),
    };
  }
  useEffect(() => { onConversationChange?.(captureConversation()); },
    [messages, composerText, assistantLanguage, bookingDraft, bookingStep, welcomeTopicsReady, feedback, isTyping, supportFormOpen, supportDraft, onConversationChange]);

  function openSupportForm() { setBookingStep("idle"); supportFormActiveRef.current = true; setSupportFormOpen(true); }
  function changeSupportDraft(value: SupportMessageDraft) { if (supportFormActiveRef.current) setSupportDraft(value); }
  function showMainMenu(language = assistantLanguage) {
    lastClinicTopicRef.current = "unknown";
    queueAssistantMessage(replyForLanguage(language, "What would you like help with? Choose a topic below.", "Saan mo kailangan ng tulong? Pumili ng paksa sa ibaba."), assistantQuickActions, undefined, { feedback: false });
  }
  useEffect(() => {
    if (!mainMenuRequest || !welcomeTopicsReady) return;
    setBookingStep("idle"); supportFormActiveRef.current = false; setSupportFormOpen(false);
    if (mainMenuRequest === "staff") startStaffHandoff(); else showMainMenu();
    onMainMenuShown?.();
  }, [mainMenuRequest, welcomeTopicsReady]);
  function cancelSupportForm() {
    if (!supportFormActiveRef.current || isSubmittingBooking || pendingAssistantMessagesRef.current.length) return;
    supportFormActiveRef.current = false;
    Keyboard.dismiss(); setSupportFormOpen(false); setSupportDraft(blankSupportMessage());
    appendPatientMessage(assistantActionLabel("Cancel", assistantLanguage));
    showMainMenu();
  }
  function prepareSupportComment(message: string) {
    if (!supportFormActiveRef.current || isSubmittingBooking || pendingAssistantMessagesRef.current.length) return;
    supportFormActiveRef.current = false;
    setSupportFormOpen(false); setSupportDraft(blankSupportMessage());
    appendPatientMessage(assistantLanguage === "english" ? "Prepare message" : "Gumawa ng message");
    queueAssistantMessage(`${assistantLanguage === "english" ? "Prepared message (not sent)" : "Handang message (hindi pa naipadala)"}\n\n${message}`, [
      { id: `copy-support:${assistantMessageId()}`, kind: "copy", label: "Copy message", value: message },
      { id: "staff", kind: "staff", label: "Chat with staff" },
      { id: "support-message", kind: "quick", label: "Prepare a Support Message" },
      { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
    ], undefined, { feedback: false });
  }

  // Copies live only in this patient-scoped chat. Keep both language versions so
  // toggling language never rewrites patient text or calls a translation service.
  function replyForLanguage(language: AssistantLanguage, english: string, tagalog: string, taglish = tagalog) {
    const copy = { english, tagalog, taglish };
    const text = assistantCopyText(copy, language);
    localizedReplyRef.current = { text, copy };
    return text;
  }

  function queueAssistantMessage(text: string, actions?: AssistantAction[], delay?: number, options?: { feedback?: boolean; topic?: ClinicAssistantTopic }) {
    const copy = localizedReplyRef.current?.text === text ? localizedReplyRef.current.copy : undefined;
    localizedReplyRef.current = null;
    const greeting = copy?.english === assistantWelcomeCopy.english;
    const message: AssistantMessage = {
      ...makeAssistantMessage("assistant", text, actions),
      ...(copy ? { localizedCopy: copy } : {}),
      ...(greeting ? { greetingName: "Patient" } : {}),
      feedbackEligible: options?.feedback ?? !greeting,
      feedbackTopic: options?.topic ?? assistantFeedbackTopic(actions) ?? lastClinicTopicRef.current,
    };
    pendingAssistantMessagesRef.current.push(message);
    setIsTyping(true);
    const timer = setTimeout(() => {
      pendingAssistantMessagesRef.current = pendingAssistantMessagesRef.current.filter((pending) => pending.id !== message.id);
      setIsTyping(pendingAssistantMessagesRef.current.length > 0);
      setMessages((current) => [...current, message]);
    }, delay ?? browseReplyDelayRef.current);
    assistantTimersRef.current.push(timer);
  }

  function toggleAssistantLanguage() {
    languagePinnedRef.current = true;
    setAssistantLanguage(current => current === "english" ? "tagalog" : "english");
  }

  function handleFeedback(messageId: string, vote: ChatFeedback) {
    if (messageId !== activeActionMessageRef.current || isSubmittingBooking || pendingAssistantMessagesRef.current.length || feedbackRef.current[messageId]) return;
    const message = messages.find(item => item.id === messageId);
    if (!message || message.role !== "assistant" || message.greetingName || message.feedbackEligible === false) return;
    feedbackRef.current = { ...feedbackRef.current, [messageId]: vote };
    setFeedback(feedbackRef.current);
    appendPatientMessage(assistantActionLabel(vote === "helpful" ? "Yes, That Helped" : "No, I Still Need Help", assistantLanguage));
    const actions = vote === "helpful" ? assistantQuickActions : assistantRecoveryActions(message);
    const copy = assistantFeedbackCopy(vote, actions.some(action => action.id.startsWith("feedback-explain:")));
    queueAssistantMessage(replyForLanguage(assistantLanguage, copy.english, copy.tagalog), actions, CHAT_TOPIC_DELAY_MS, { feedback: false });
  }

  function appendPatientMessage(text: string) {
    activeActionMessageRef.current = "";
    const patientMessage = makeAssistantMessage("patient", text);
    setMessages((current) => [...current, patientMessage]);
    return patientMessage;
  }

  function askBookingStep(
    step: AssistantBookingStep,
    nextDraft: AssistantBookingDraft,
    language = assistantLanguage,
  ) {
    setBookingStep(step);
    setBookingDraft(nextDraft);

    if (step === "fullName") {
      queueAssistantMessage(
        replyForLanguage(
          language,
          "Sure. What full name should I use for the appointment?",
          "Sige po. Ano ang buong pangalan para sa appointment?",
          "Sure po. What full name should I use for the appointment?",
        ),
      );
      return;
    }

    if (step === "contactNumber") {
      queueAssistantMessage(
        replyForLanguage(
          language,
          "What contact number should the clinic use?",
          "Anong contact number ang gagamitin ng clinic?",
          "Ano po ang contact number na gagamitin ng clinic?",
        ),
      );
      return;
    }

    if (step === "email") {
      queueAssistantMessage(
        replyForLanguage(
          language,
          "What email address should receive appointment updates?",
          "Anong email address ang tatanggap ng appointment updates?",
          "What email address po ang tatanggap ng appointment updates?",
        ),
      );
      return;
    }

    if (step === "serviceName") {
      queueAssistantMessage(
        replyForLanguage(
          language,
          "Please choose the laboratory service.",
          "Pumili po ng laboratory service.",
          "Please choose po ng laboratory service.",
        ),
        assistantServiceActions(),
      );
      return;
    }

    if (step === "preferredDate") {
      queueAssistantMessage(
        replyForLanguage(
          language,
          "What preferred date? Please use YYYY-MM-DD, or type tomorrow.",
          "Anong preferred date? Gamitin po ang YYYY-MM-DD, o i-type ang bukas.",
          "What preferred date po? Use YYYY-MM-DD, or type bukas/tomorrow.",
        ),
      );
      return;
    }

    if (step === "timeSlot") {
      queueAssistantMessage(
        replyForLanguage(
          language,
          "Please choose an available home-service time slot.",
          "Pumili po ng available na home-service time slot.",
          "Please choose po ng available na home-service time slot.",
        ),
        assistantTimeActions(nextDraft.preferredDate),
      );
      return;
    }

    if (step === "summary") {
      queueAssistantMessage(assistantBookingSummary(nextDraft), [
        { id: "confirm-booking", kind: "confirm", label: "Confirm appointment request" },
        { id: "edit-booking", kind: "edit", label: "Edit details" },
        { id: "staff", kind: "staff", label: "Talk to Staff Support" },
      ]);
    }
  }

  function startBooking(language = assistantLanguage) {
    const nextDraft = {
      ...blankAssistantBookingDraft(),
      contactNumber: patientPhone.trim(),
      email: patientEmail.trim(),
    };
    askBookingStep("fullName", nextDraft, language);
  }

  function showServices(language = assistantLanguage) {
    const list = publishedClinicServices.map(service => `• ${service}`).join("\n");
    queueAssistantMessage(
      replyForLanguage(
        language,
        `Here are the services listed by AlphaStar Kasiglahan.\n\n${list}\n\nAsk clinic staff about availability, prices, and what to bring.`,
        `Narito ang mga serbisyo ng AlphaStar Kasiglahan.\n\n${list}\n\nMagtanong sa staff kung available ang serbisyo, magkano, at ano ang kailangang dalhin.`,
      ),
      [
        { id: "clinic-services", kind: "quick", label: "View All Clinic Services" },
        { id: "clinic-website", kind: "quick", label: "Visit Clinic Website" },
        { id: "staff", kind: "staff", label: "Talk to Staff Support" },
        { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
      ],
    );
  }

  function showRequirements(language = assistantLanguage) {
    queueAssistantMessage(
      replyForLanguage(
        language,
        "Requirements depend on the clinic service or test. Contact clinic staff to confirm what to bring and any preparation instructions.",
        "Depende sa serbisyo o test ang requirements. Itanong sa clinic staff kung ano ang dadalhin at kung paano maghanda.",
      ),
      [
        { id: "staff", kind: "staff", label: "Talk to Staff Support" },
      ],
    );
  }

  function showAppointmentStatus(language = assistantLanguage, _preparedMessage = false) {
    const copy = assistantAppointmentReply(appointments);

    queueAssistantMessage(
      replyForLanguage(
        language,
        copy.english,
        copy.tagalog,
      ),
      [
        { id: "open-schedule", kind: "quick", label: "Open Appointment Schedule" },
        { id: "staff", kind: "staff", label: "Talk to Staff Support" },
        { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
      ],
      undefined, { topic: "appointment-status" },
    );
  }

  function showAboutAlphastar(language = assistantLanguage) {
    queueAssistantMessage(
      replyForLanguage(
        language,
        "Alphastar Laboratory & Multi-Specialty Clinic provides laboratory and diagnostic services. The Kasiglahan branch is at Lot 3-A, Block 9, Phase 1B, Kasiglahan Village, San Jose, Rodriguez, Rizal. I can help with clinic hours, services, parking, or licensing.",
        "Nagbibigay ang Alphastar Laboratory & Multi-Specialty Clinic ng laboratory at diagnostic services. Matatagpuan ang Kasiglahan branch sa Lot 3-A, Block 9, Phase 1B, Kasiglahan Village, San Jose, Rodriguez, Rizal. Makakatulong ako sa oras ng clinic, mga serbisyo, parking, o lisensya.",
        "Nagbibigay po ang Alphastar Laboratory & Multi-Specialty Clinic ng laboratory at diagnostic services. Nasa Lot 3-A, Block 9, Phase 1B, Kasiglahan Village, San Jose, Rodriguez, Rizal ang Kasiglahan branch. Makakatulong po ako sa clinic hours, services, parking, o licensing.",
      ),
      assistantAboutActions,
    );
  }

  function showAboutOurApp(language = assistantLanguage) {
    queueAssistantMessage(
      replyForLanguage(
        language,
        "Need help using the Alphastar app? Choose a guide below for medical records, login, or profile settings. You can also ask clinic staff.",
        "Kailangan ng tulong sa Alphastar app? Pumili ng gabay sa ibaba. Mula roon, maaari ninyong buksan ang page o magtanong sa support agent.",
        "Need help po using the Alphastar app? Choose a guide below. You can open the page or ask our support agent.",
      ),
      assistantAppActions,
    );
  }

  function showBookingGuide(language = assistantLanguage) {
    queueAssistantMessage(
      replyForLanguage(
        language,
        "Contact Staff Support for help with clinic services, medical forms, or your account.",
        "Buksan ang Schedule para makita ang mga dati nang appointment record. Makipag-ugnayan sa clinic staff kung kailangan ng tulong sa saved record o serbisyo ng clinic.",
      ),
      [
        { id: "open-schedule", kind: "quick", label: "View Appointment Records" },
        { id: "staff", kind: "staff", label: "Talk to Staff Support" },
        { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
      ],
    );
  }

  function showMedicalRecordsGuide(language = assistantLanguage) {
    queueAssistantMessage(
      replyForLanguage(
        language,
        "Open Medical Form and choose Student (SMAPE) or Non-student (MAPE). SMAPE asks for school and guardian information; MAPE asks for your present address and who requested the examination. Complete your patient information and medical history, review your answers, and submit. Clinic staff will enter your vital signs. Check the clinic review status in Profile > Account > Medical Form History. A form is not a diagnosis or signed medical clearance.",
        "Sa Medical Form, piliin ang Student (SMAPE) o Non-student (MAPE). May school at guardian information ang SMAPE; may present address at Requested By ang MAPE. Sagutan ang patient information at medical history, suriin, at i-submit. Ang clinic staff ang maglalagay ng vital signs. Tingnan ang clinic review status sa Profile > Account > Medical Form History. Hindi diagnosis o signed medical clearance ang form.",
        "Sa Medical Form, piliin ang Student (SMAPE) o Non-student (MAPE). SMAPE has school and guardian details; MAPE has present address and Requested By details. Complete your patient information and medical history, review, then submit. Clinic staff will enter your vital signs. Check the clinic review status sa Profile > Account > Medical Form History. Hindi diagnosis o signed medical clearance ang form.",
      ),
      [
        { id: "open-records", kind: "quick", label: "Go to Medical Form" },
        ...(hasSubmittedSmpe ? [{ id: "edit-smpe", kind: "quick" as const, label: "Edit your latest form" }] : []),
        { id: "staff", kind: "staff", label: "Ask Staff Support" },
        { id: "app", kind: "quick", label: "Back to About the App" },
      ],
    );
  }

  // Kasiglahan hours/address: https://alphastarlabclinic.com/ (checked 2026-10-04).
  function showHoursAndLocation(language = assistantLanguage) {
    queueAssistantMessage(
      replyForLanguage(
        language,
        "Alphastar Kasiglahan — regular clinic schedule:\nMonday–Saturday: 7:00 AM–5:00 PM\nSunday: 7:00 AM–5:00 PM\n\nLot 3-A, Block 9, Phase 1B, Kasiglahan Village, San Jose, Rodriguez, Rizal (near McDonald's Kasiglahan).\n\nHoliday hours may differ; please confirm with clinic staff before visiting.",
        "Alphastar Kasiglahan — regular na oras ng clinic:\nLunes–Sabado: 7:00 AM–5:00 PM\nLinggo: 7:00 AM–5:00 PM\n\nLot 3-A, Block 9, Phase 1B, Kasiglahan Village, San Jose, Rodriguez, Rizal (malapit sa McDonald's Kasiglahan).\n\nMaaaring mag-iba ang oras kapag holiday; kumpirmahin sa clinic staff bago pumunta.",
        "Open po ang Alphastar Kasiglahan araw-araw mula 7:00 AM hanggang 5:00 PM.\n\nLot 3-A, Block 9, Phase 1B, Kasiglahan Village, San Jose, Rodriguez, Rizal (malapit sa McDonald's Kasiglahan).\n\nMaaaring mag-iba ang oras kapag holiday. Magtanong muna sa clinic staff bago pumunta.",
      ),
      [
        { id: "clinic-website", kind: "quick", label: "Visit Clinic Website" },
        { id: "staff", kind: "staff", label: "Talk to Staff Support" },
        { id: "about", kind: "quick", label: "Back to About Alphastar" },
      ],
    );
  }

  function showParking(language = assistantLanguage) {
    // Branch capacity supplied for this app; not a live space count.
    queueAssistantMessage(
      replyForLanguage(
        language,
        "Parking at Alphastar Kasiglahan:\n• Cars: no car parking available.\n• Motorcycles: limited parking for 1–3 motorcycles, subject to available space.\n\nParking cannot be guaranteed or reserved through this chat. Please ask clinic staff before your visit.",
        "Paradahan sa Alphastar Kasiglahan:\n• Kotse: walang available na paradahan.\n• Motorsiklo: limitadong paradahan para sa 1–3 motorsiklo, depende sa bakanteng espasyo.\n\nHindi garantisado ang slot at hindi ito mare-reserve sa chat. Magtanong muna sa clinic staff bago pumunta.",
        "Parking sa Alphastar Kasiglahan:\n• Cars: walang car parking available.\n• Motorcycles: may limited parking for 1–3 motorcycles, depende sa available space.\n\nHindi guaranteed ang slot at hindi ito mare-reserve through this chat. Please ask clinic staff bago pumunta.",
      ),
      [
        { id: "staff", kind: "staff", label: "Ask About Parking" },
        { id: "about", kind: "quick", label: "Back to About Alphastar" },
      ],
    );
  }

  function showHomeService(language = assistantLanguage) {
    queueAssistantMessage(
      replyForLanguage(
        language,
        "Contact Staff Support for help with clinic services, medical forms, or your account.",
        "Makikita pa rin sa Schedule ang mga dati nang naka-save na appointment record. Makipag-ugnayan sa clinic staff para sa tulong sa record o kasalukuyang serbisyo ng clinic.",
      ),
      [
        { id: "staff", kind: "staff", label: "Talk to Staff Support" },
        { id: "about", kind: "quick", label: "Back to About Alphastar" },
      ],
    );
  }

  function showClinicLicense(language = assistantLanguage) {
    // The provided certificate and clinic article cover the X-ray facility only.
    // Do not automatically claim renewal after the published validity period.
    const validity = "December 18, 2021–December 17, 2026";
    const expired = clinicDate() > "2026-12-17";
    queueAssistantMessage(
      replyForLanguage(
        language,
        expired
          ? `Alphastar's published DOH/FDA License to Operate covers its Kasiglahan X-ray facility (Level One).\n\nListed validity: ${validity}. That period has ended; please ask clinic staff for the current renewal before relying on this document.\n\nThis certificate covers the X-ray facility, not every clinic service.`
          : `Yes—Alphastar's Kasiglahan branch publishes a DOH/FDA License to Operate an X-ray Facility (Level One).\n\nListed validity: ${validity}.\n\nThis certificate specifically covers the X-ray facility. View the published details below, or ask staff for the latest license and information about other services.`,
        expired
          ? `May nakalathalang DOH/FDA License to Operate ang Alphastar para sa X-ray facility ng Kasiglahan branch (Level One).\n\nNakalistang bisa: ${validity}. Tapos na ang panahong ito; hingin muna sa clinic staff ang kasalukuyang renewal bago umasa sa dokumentong ito.\n\nPara lamang sa X-ray facility ang sertipikong ito, hindi sa lahat ng serbisyo.`
          : `Oo—may nakalathalang DOH/FDA License to Operate an X-ray Facility ang Alphastar Kasiglahan (Level One).\n\nNakalistang bisa: ${validity}.\n\nPara sa X-ray facility ang sertipikong ito. Tingnan ang detalye sa ibaba o hingin sa staff ang pinakabagong lisensya at impormasyon tungkol sa ibang serbisyo.`,
        expired
          ? `Alphastar's published DOH/FDA License to Operate covers the Kasiglahan X-ray facility (Level One).\n\nListed validity: ${validity}. Tapos na po ang period na ito; please ask staff for the current renewal bago umasa sa document.\n\nX-ray facility lang po ang sakop nito, hindi lahat ng clinic services.`
          : `Yes po—Alphastar Kasiglahan publishes a DOH/FDA License to Operate an X-ray Facility (Level One).\n\nListed validity: ${validity}.\n\nX-ray facility po ang sakop ng certificate. View the published details below, or ask staff for the latest license at details ng ibang services.`,
      ),
      [
        { id: "license-source", kind: "quick", label: "View Published License" },
        { id: "staff", kind: "staff", label: "Ask About Licensing" },
        { id: "about", kind: "quick", label: "Back to About Alphastar" },
      ],
    );
  }

  function showPrivacyPolicyOverview(language = assistantLanguage) {
    queueAssistantMessage(
      replyForLanguage(
        language,
        "Your privacy matters. The updated Alphastar Privacy Policy explains your account information, SMAPE forms, saved drafts, account security, and chat support.\n\nTap View Privacy Policy to read more, then use Back to return to this chat. Terms and Conditions are also available under Profile > Privacy. Ask clinic staff if you have a privacy question.",
        "Mahalaga ang privacy mo. Ipinaliwanag sa updated Alphastar Privacy Policy ang account details, SMAPE forms, saved drafts, seguridad ng account, at chat support.\n\nPindutin ang Basahin ang Privacy Policy, tapos ang Back para bumalik sa chat. Nasa Profile > Privacy rin ang Terms and Conditions. Magtanong sa clinic staff kung may concern ka tungkol sa privacy.",
        "Mahalaga ang privacy mo. Ipinaliwanag sa updated Alphastar Privacy Policy ang account details, SMAPE forms, saved drafts, seguridad ng account, at chat support.\n\nPindutin ang Basahin ang Privacy Policy, tapos ang Back para bumalik sa chat. Nasa Profile > Privacy rin ang Terms and Conditions. Magtanong sa clinic staff kung may concern ka tungkol sa privacy.",
      ),
      [
        { id: "open-privacy-policy", kind: "quick", label: "View Privacy Policy" },
        { id: "open-terms-and-conditions", kind: "quick", label: "View Terms and Conditions" },
        { id: "staff", kind: "staff", label: "Talk to Staff Support" },
        { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
      ],
    );
  }

  function showTermsOverview(language = assistantLanguage) {
    queueAssistantMessage(replyForLanguage(language,
      "The Terms and Conditions explain responsible use of Alphastar, account security, medical forms and the limits of automated chat. The assistant cannot provide a diagnosis or reset security codes. Tap below to read the full terms; Back returns to this conversation.",
      "Ipinaliliwanag ng Terms and Conditions ang tamang paggamit ng Alphastar, account security, medical forms at limitasyon ng chatbot. Hindi nagbibigay ng diagnosis o nagre-reset ng security codes ang chat. Pindutin sa ibaba para basahin; Back para bumalik sa usapan."), [
      { id: "open-terms-and-conditions", kind: "quick", label: "View Terms and Conditions" },
      { id: "open-privacy-policy", kind: "quick", label: "View Privacy Policy" },
      { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
    ], undefined, { topic: "terms" });
  }

  function showSecurityHelp(topic: "security" | "pin-help" | "authenticator-help" | "authenticator-recovery", language = assistantLanguage) {
    const copy = assistantSecurityGuides[topic];
    queueAssistantMessage(replyForLanguage(language, copy.english, copy.tagalog), [
      { id: "pin-help", kind: "quick", label: "Forgot PIN" },
      { id: "authenticator-help", kind: "quick", label: "Authenticator Setup and Sign-in" },
      { id: "authenticator-recovery", kind: "quick", label: "Lost Authenticator or Recovery Codes" },
      { id: "open-security-settings", kind: "quick", label: "Open Security Settings" },
      { id: "staff", kind: "staff", label: "Talk to Staff Support" },
      { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
    ], undefined, { topic });
  }

  function showMedicalRecordStatus(language = assistantLanguage) {
    queueAssistantMessage(replyForLanguage(language,
      hasSubmittedSmpe ? "A submitted SMAPE or MAPE form is present in your currently loaded account. Open Profile > Account > Medical Form History and choose View record to read its review status and print options. I do not interpret medical findings, and a review label is not a diagnosis or clearance." : "No submitted SMAPE or MAPE form is currently loaded for your account. A saved draft is not a submission. Check Profile > Account > Medical Form History or open Medical Records to complete the appropriate form. If you already submitted it, refresh your account or ask clinic staff before submitting again.",
      hasSubmittedSmpe ? "May submitted SMAPE o MAPE form sa kasalukuyang loaded account mo. Buksan ang Profile > Account > Medical Form History at piliin ang View record para sa review status at print options. Hindi ko sinusuri ang medical findings. Hindi diagnosis o clearance ang review label." : "Walang submitted SMAPE o MAPE form na kasalukuyang loaded sa account mo. Hindi pa submission ang draft. Tingnan ang Profile > Account > Medical Form History o buksan ang Medical Records. Kung na-submit mo na, i-refresh ang account o magtanong muna sa staff bago mag-submit ulit."), [
      { id: "open-medical-history", kind: "quick", label: "Open Medical History" },
      { id: "open-records", kind: "quick", label: "Go to Medical Form" },
      { id: "staff", kind: "staff", label: "Talk to Staff Support" },
    ], undefined, { topic: "records-status" });
  }

  function showFaq(language = assistantLanguage) {
    queueAssistantMessage(
      replyForLanguage(
        language,
        "I can answer questions about Alphastar, clinic hours and location, offered services, medical forms, parking, and SMAPE or MAPE records. For a diagnosis, treatment, exact price, or test-preparation advice, please contact clinic staff; I cannot provide medical advice.",
        "Makakatulong ako sa mga tanong tungkol sa Alphastar, oras at lokasyon ng clinic, mga serbisyo, dati nang appointment record, parking, at SMAPE o MAPE records. Para sa diagnosis, gamutan, eksaktong presyo, o paghahanda sa test, makipag-ugnayan sa clinic staff; hindi ako nagbibigay ng medical advice.",
        "Makakasagot po ako tungkol sa Alphastar, clinic hours at location, services, medical forms, parking, at SMAPE o MAPE records. For diagnosis, treatment, exact price, or test preparation, please ask clinic staff; hindi po ako nagbibigay ng medical advice.",
      ),
      assistantQuickActions,
    );
  }

  function showClinicHelp(topic: ClinicAssistantTopic, language = assistantLanguage) {
    const answers: Partial<Record<ClinicAssistantTopic, [string, string]>> = {
      identity: [
        "I'm AlphaStar's automated clinic assistant, not a staff member or a doctor. I use built-in clinic and app guides, not a generative AI service. I can explain services, app steps, and saved medical forms available in your signed-in account. I cannot diagnose, reveal passwords, or change clinic records.",
        "Ako ang automated clinic assistant ng AlphaStar, hindi staff o doktor. Gumagamit ako ng built-in clinic at app guides, hindi generative AI service. Makakatulong ako sa serbisyo, paggamit ng app, at medical forms sa inyong account. Hindi ako nagbibigay ng diagnosis o password.",
      ],
      "account-help": [
        "For email login, use the email registered to your patient account. If you forgot your password, use Forgot password on the login screen and follow its verification steps.\n\nIf an OTP email is missing, check the email spelling and Spam/Junk folder, then use Resend when the timer allows. Google sign-in uses your selected Google account. Never send your password or OTP in this chat. If it still fails, contact Staff Support; I cannot retrieve or send verification codes.",
        "Para sa email login, gamitin ang email ng inyong patient account. Kung nakalimutan ang password, pindutin ang Forgot password sa login screen at sundin ang verification steps.\n\nKung walang OTP email, tingnan ang spelling ng email at Spam/Junk folder. Gamitin ang Resend kapag puwede na sa timer. Ang Google sign-in ay gumagamit ng napiling Google account. Huwag ipadala sa chat ang password o OTP. Kung hindi pa rin gumana, humingi ng tulong sa Staff Support; hindi ako nakakakuha o nagpapadala ng code.",
      ],
      "profile-help": [
        "Open Profile > Profile details. Enter your house/unit number, street, village or subdivision, province, city/municipality, barangay, and 4-digit ZIP. All address fields are required. Select the province before the city. Check the ZIP for your actual postal area; house numbers alone do not determine it. Tap Save profile details after changing a field. The button stays disabled if nothing changed.",
        "Buksan ang Profile > Profile details. Ilagay ang house/unit number, street, village o subdivision, province, city/municipality, barangay, at 4-digit ZIP. Required ang lahat ng address fields. Piliin muna ang province bago ang city. Tiyakin ang ZIP para sa inyong postal area; hindi ito base sa house number lamang. Pindutin ang Save profile details kapag may binago. Disabled ang button kung walang pagbabago.",
      ],
      reschedule: [
        "Appointment changes are not available through this app. Your saved appointment record remains viewable under Schedule. Contact Staff Support if you need help with the existing record.",
        "Hindi available sa app ang pagbabago ng appointment. Makikita pa rin ang naka-save na record sa Schedule. Makipag-ugnayan sa Staff Support kung kailangan ng tulong.",
      ],
      cancel: [
        "Appointment changes are not available through this app. Your saved appointment record remains viewable under Schedule. Contact Staff Support for help with the record.",
        "Hindi available sa app ang pagbabago ng appointment. Makikita pa rin ang naka-save na record sa Schedule. Makipag-ugnayan sa Staff Support para sa tulong.",
      ],
      prices: [
        "I do not have a verified price quote. Contact clinic staff to confirm the current price and any service requirements. I will not invent a price, discount, or payment requirement.",
        "Wala akong verified na price quote. Makipag-ugnayan sa clinic staff para kumpirmahin ang kasalukuyang presyo at requirements. Hindi ako mag-iimbento ng presyo, discount, o payment requirement.",
      ],
      results: [
        "Result release times depend on the test and the clinic. I cannot confirm that a laboratory result is ready or interpret it here. Contact clinic staff with the service and visit date, without posting sensitive results in this chat. For your SMAPE form and its review status, use Medical Records and Profile > Account > Medical Form History.",
        "Depende sa test at clinic ang oras ng paglabas ng resulta. Hindi ko makukumpirma dito kung ready na ang laboratory result at hindi ko ito i-interpret. Itanong sa staff ang serbisyo at petsa ng visit; huwag ilagay ang sensitibong resulta sa chat. Para sa SMAPE form at review status, gamitin ang Medical Records at Profile > Account > Medical Form History.",
      ],
      preparation: [
        "Preparation depends on the exact service or test. Ask clinic staff for instructions. I cannot safely choose a fasting duration, tell you to stop medicines, or give vaccine or treatment instructions.",
        "Depende sa eksaktong serbisyo o test ang paghahanda. Hingin sa clinic staff ang instructions. Hindi ako pipili ng oras ng fasting, magpapahinto ng gamot, o magbibigay ng vaccine o treatment instructions.",
      ],
    };
    const answer = answers[topic];
    if (!answer) return;
    queueAssistantMessage(replyForLanguage(language, answer[0], answer[1]), [
      ...(topic === "identity" ? [{ id: "about", kind: "quick" as const, label: "About Alphastar" }] : []),
      { id: "staff", kind: "staff", label: "Talk to Staff Support" },
      { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
    ], undefined, { topic });
  }

  function startStaffHandoff() {
    setBookingStep("idle");
    queueAssistantMessage(
      "Chat with clinic staff inside Alphastar. Your account name and email identify your saved conversation. Staff may reply later. Do not send passwords, PINs or verification codes.",
      [
        { id: "support-message", kind: "quick", label: "Prepare a Support Message" },
        { id: "connect-human", kind: "quick", label: "Chat with staff" },
        { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
      ],
      undefined, { feedback: false },
    );
  }

  function handleUnknown(language: AssistantLanguage) {
    queueAssistantMessage(
      replyForLanguage(language,
        "I don't have a reliable answer for that yet. I can help with AlphaStar services, clinic hours, medical forms, medical records, or login and profile steps. Choose a topic or contact clinic staff.",
        "Wala pa akong maaasahang sagot diyan. Makakatulong ako sa AlphaStar services, oras ng clinic, saved medical forms, medical records, login, at profile. Subukang magtanong nang mas tiyak o pumili ng topic. Maaari ring magtanong sa clinic staff."),
      [
        { id: "connect-human", kind: "quick", label: "Chat with staff" },
        { id: "main-menu", kind: "quick", label: "Show Clinic Topics" },
      ],
    );
  }

  function handleGeneralMessage(
    text: string,
    language: AssistantLanguage,
    handoffSeed?: AssistantMessage,
  ) {
    if (isUrgentMedicalConcern(text)) {
      queueAssistantMessage(
        replyForLanguage(
          language,
          "For urgent medical concerns, please contact emergency services or visit the nearest medical facility right away.",
          "Para sa urgent medical concern, tumawag po sa emergency services o pumunta agad sa pinakamalapit na medical facility.",
          "For urgent medical concern po, contact emergency services or visit the nearest medical facility right away.",
        ),
        undefined, undefined, { feedback: false },
      );
      return;
    }

    if (isMedicalAdviceRequest(text)) {
      queueAssistantMessage(
        replyForLanguage(
          language,
          "I cannot provide diagnoses, prescriptions, or medical conclusions. I can help with clinic information or connect you with Alphastar staff.",
          "Hindi po ako nagbibigay ng diagnosis, prescription, o medical conclusion. Pwede kitang tulungan mag-book o i-connect sa Alphastar staff.",
          "I cannot provide diagnosis or prescription po. I can help with appointment booking or connect you with Alphastar staff.",
        ),
        [{ id: "staff", kind: "staff", label: "Talk to Staff Support" }],
        undefined, { feedback: false },
      );
      return;
    }

    const topic = resolveClinicAssistantTopic(text, lastClinicTopicRef.current);
    if (topic === "unknown" || topic === "greeting") lastClinicTopicRef.current = "unknown";
    else if (topic !== "thanks" && topic !== "status-update") lastClinicTopicRef.current = topic;

    if (topic === "privacy-refusal") {
      queueAssistantMessage(
        replyForLanguage(
          language,
          "For privacy, I cannot display passwords, verification codes, private staff information, or another patient's records.",
          "Para sa privacy, hindi ko pwedeng ipakita ang password, verification code, private staff information, o records ng ibang patient.",
          "For privacy po, I cannot show passwords, verification codes, private staff info, or another patient's records.",
        ),
        undefined, undefined, { feedback: false },
      );
      return;
    }


    if (topic === "staff") {
      startStaffHandoff();
      return;
    }
    if (topic === "support-message") { openSupportForm(); return; }
    if (["account-help", "profile-help", "identity", "reschedule", "cancel", "prices", "results", "preparation"].includes(topic)) {
      showClinicHelp(topic, language);
      return;
    }
    if (topic === "privacy") {
      showPrivacyPolicyOverview(language);
      return;
    }
    if (topic === "terms") { showTermsOverview(language); return; }
    if (topic === "security" || topic === "pin-help" || topic === "authenticator-help" || topic === "authenticator-recovery") { showSecurityHelp(topic, language); return; }
    if (topic === "records-status") { showMedicalRecordStatus(language); return; }
    if (topic === "booking-guide") {
      showBookingGuide(language);
      return;
    }
    if (topic === "records-guide") {
      showMedicalRecordsGuide(language);
      return;
    }
    if (topic === "home-service") {
      showHomeService(language);
      return;
    }
    if (topic === "license") {
      showClinicLicense(language);
      return;
    }
    if (topic === "parking") {
      showParking(language);
      return;
    }
    if (topic === "about") {
      showAboutAlphastar(language);
      return;
    }
    if (topic === "app") {
      showAboutOurApp(language);
      return;
    }
    if (topic === "status-update") {
      showAppointmentStatus(language);
      return;
    }
    if (topic === "appointment-status") {
      showAppointmentStatus(language);
      return;
    }
    if (topic === "schedule-message") {
      showAppointmentStatus(language, true);
      return;
    }
    if (topic === "requirements") {
      showRequirements(language);
      return;
    }
    if (topic === "hours") {
      showHoursAndLocation(language);
      return;
    }
    if (topic === "services") {
      showServices(language);
      return;
    }
    if (topic === "website") {
      queueAssistantMessage(replyForLanguage(language, "Open the official clinic website below.", "Buksan ang official website ng clinic sa ibaba."), [
        { id: "clinic-website", kind: "quick", label: "Visit Clinic Website" },
        { id: "main-menu", kind: "quick", label: "Back to Main Menu" },
      ]);
      return;
    }
    if (topic === "book") {
      // Explain first; only the patient's explicit button tap opens the form.
      showBookingGuide(language);
      return;
    }
    if (topic === "greeting") {
      queueAssistantMessage(replyForLanguage(language, assistantWelcomeCopy.english, assistantWelcomeCopy.tagalog), assistantQuickActions);
      return;
    }
    if (topic === "faq") {
      showFaq(language);
      return;
    }
    if (topic === "thanks") {
      queueAssistantMessage(
        replyForLanguage(
          language,
          "You're welcome. I'm here if you need more help.",
          "Walang anuman po. Nandito lang ako kung kailangan ninyo ng tulong.",
          "You're welcome po. I'm here if you need more help.",
        ),
        assistantQuickActions,
      );
      return;
    }

    handleUnknown(language);
  }

  function matchingService(value: string) {
    const lower = value.trim().toLowerCase();
    return (
      services.find((service) => service.toLowerCase() === lower) ||
      services.find((service) => service.toLowerCase().includes(lower) || lower.includes(service.toLowerCase()))
    );
  }

  function matchingTimeSlot(value: string) {
    const lower = value.trim().toLowerCase();
    return timeSlots.find(([slot, label]) => lower === slot || lower === label.toLowerCase())?.[0] || "";
  }

  async function confirmAssistantBooking(language = assistantLanguage) {
    const scheduledAt = toIso(bookingDraft.preferredDate, bookingDraft.timeSlot);

    if (!scheduledAt) {
      queueAssistantMessage("Please choose a valid date and time before confirming.");
      askBookingStep("preferredDate", bookingDraft, language);
      return;
    }

    setIsSubmittingBooking(true);
    setIsTyping(true);
    try {
      await onSubmitAppointment({
        ...bookingDraft,
        scheduledAt,
      });
      setBookingStep("idle");
      setBookingDraft(blankAssistantBookingDraft());
      setMessages((current) => [
        ...current,
        makeAssistantMessage(
          "assistant",
          "Your appointment request has been submitted successfully. Please wait for confirmation from Alphastar Laboratory.",
          [
            { id: "status", kind: "status", label: "Check Appointment Status" },
            { id: "staff", kind: "staff", label: "Talk to Staff Support" },
          ],
        ),
      ]);
    } catch (error) {
      const message = friendlyErrorMessage(error);
      const unavailable = /full|unavailable|passed|select another/i.test(message);
      setBookingStep(unavailable ? "timeSlot" : bookingStep);
      queueAssistantMessage(
        unavailable
          ? `${message}\nPlease try one of these next schedules.`
          : message,
        unavailable ? assistantTimeActions(bookingDraft.preferredDate, bookingDraft.timeSlot) : undefined,
      );
    } finally {
      setIsTyping(false);
      setIsSubmittingBooking(false);
    }
  }

  function handleBookingInput(text: string, language: AssistantLanguage) {
    if (bookingStep === "fullName") {
      if (text.trim().length < 2) {
        queueAssistantMessage("Please enter the patient's full name.");
        return;
      }
      askBookingStep("contactNumber", { ...bookingDraft, fullName: text.trim() }, language);
      return;
    }

    if (bookingStep === "contactNumber") {
      const contactNumber =
        /^same$/i.test(text.trim()) && patientPhone.trim() ? patientPhone.trim() : text.trim();
      if (!isValidContactNumber(contactNumber)) {
        queueAssistantMessage("Please enter a valid contact number.");
        return;
      }
      askBookingStep("email", { ...bookingDraft, contactNumber }, language);
      return;
    }

    if (bookingStep === "email") {
      const email = /^same$/i.test(text.trim()) && patientEmail.trim() ? patientEmail.trim() : text.trim();
      if (!isValidEmail(email)) {
        queueAssistantMessage("Please enter a valid email address.");
        return;
      }
      askBookingStep("serviceName", { ...bookingDraft, email }, language);
      return;
    }

    if (bookingStep === "serviceName") {
      const serviceName = matchingService(text);
      if (!serviceName) {
        queueAssistantMessage("Please choose one of the listed laboratory services.", assistantServiceActions());
        return;
      }
      askBookingStep("preferredDate", { ...bookingDraft, serviceName }, language);
      return;
    }

    if (bookingStep === "preferredDate") {
      const preferredDate = normalizeAssistantDate(text);
      if (!preferredDate) {
        queueAssistantMessage("Please enter the date as YYYY-MM-DD, or type tomorrow.");
        return;
      }
      if (preferredDate < isoDateOnly(new Date())) {
        queueAssistantMessage("Please choose today or a future date.");
        return;
      }
      askBookingStep("timeSlot", { ...bookingDraft, preferredDate }, language);
      return;
    }

    if (bookingStep === "timeSlot") {
      const timeSlot = matchingTimeSlot(text);
      if (!timeSlot) {
        queueAssistantMessage("Please choose one of the available home-service time slots.", assistantTimeActions(bookingDraft.preferredDate));
        return;
      }
      askBookingStep("summary", { ...bookingDraft, timeSlot }, language);
      return;
    }

    if (bookingStep === "summary") {
      if (/confirm|yes|oo|submit/i.test(text)) {
        void confirmAssistantBooking(language);
        return;
      }

      if (/edit|change|palit|ulit/i.test(text)) {
        startBooking(language);
        return;
      }

      queueAssistantMessage("Please confirm the request or choose Edit details.", [
        { id: "confirm-booking", kind: "confirm", label: "Confirm appointment request" },
        { id: "edit-booking", kind: "edit", label: "Edit details" },
      ]);
    }
  }

  function handleSendMessage() {
    const text = composerText.trim();
    if (!text || isSubmittingBooking || !welcomeTopicsReady || pendingAssistantMessagesRef.current.length) return;
    if (supportFormActiveRef.current) { supportFormActiveRef.current = false; setSupportFormOpen(false); }

    const requestedLanguage = assistantRequestedLanguage(text);
    if (requestedLanguage) languagePinnedRef.current = true;
    const language = requestedLanguage || (languagePinnedRef.current ? assistantLanguage : detectAssistantLanguage(text));
    setAssistantLanguage(language);
    const secretInput = containsAssistantSecret(text);
    const patientMessage = appendPatientMessage(secretInput ? language === "english" ? "[Private security code removed]" : "[Inalis ang pribadong security code]" : text);
    setComposerText("");

    if (secretInput && (isUrgentMedicalConcern(text) || isMedicalAdviceRequest(text))) {
      // Redact the pasted value, but never let code handling suppress urgent care guidance.
      handleGeneralMessage(text, language);
      return;
    }
    if (secretInput) {
      queueAssistantMessage(replyForLanguage(language,
        "Please keep security codes, passwords, QR codes and setup keys out of chat. I removed that value from this conversation. Enter it only in the app's matching verification field. If it was a real credential shared elsewhere, use Security Settings or identity-checked clinic support to secure your account.",
        "Huwag ipadala sa chat ang security codes, password, QR o setup key. Inalis ko ang value sa usapang ito. Sa tamang verification field lang ito ilagay. Kung totoong credential ang naibahagi sa ibang lugar, gamitin ang Security Settings o identity-checked clinic support para protektahan ang account."), [
        { id: "security-help", kind: "quick", label: "Security Settings" },
      ], undefined, { feedback: false });
      return;
    }

    if (requestedLanguage) {
      queueAssistantMessage(replyForLanguage(language,
        "I’ll use English. Choose a topic below or type your question.",
        "Tagalog ang gagamitin ko. Pumili sa ibaba o i-type ang tanong mo."), assistantQuickActions, 420, { feedback: false });
      return;
    }

    if (bookingStep !== "idle" && /^(stop|cancel|never mind|nevermind|menu)$/i.test(text)) {
      setBookingStep("idle");
      setBookingDraft(blankAssistantBookingDraft());
      queueAssistantMessage("I've stopped this booking draft. Your existing appointments are unchanged.", assistantQuickActions);
      return;
    }
    if (bookingStep !== "idle" && (/\b(help|human|staff|agent)\b/i.test(text) || isUrgentMedicalConcern(text) || isMedicalAdviceRequest(text))) {
      handleGeneralMessage(text, language, patientMessage);
      return;
    }
    if (bookingStep !== "idle") {
      handleBookingInput(text, language);
      return;
    }

    handleGeneralMessage(text, language, patientMessage);
  }

  function handleActionPress(action: AssistantAction, sourceMessageId?: string) {
    if (sourceMessageId) {
      if (sourceMessageId !== activeActionMessageRef.current) return;
      const offered = messages.find(message => message.id === sourceMessageId)?.actions?.find(item => item.id === action.id && item.kind === action.kind);
      if (!offered) return;
      action = offered;
    }
    if (isSubmittingBooking || !welcomeTopicsReady || (pendingAssistantMessagesRef.current.length && !assistantNavigates(action.id))) return;
    const previousDelay = browseReplyDelayRef.current;
    browseReplyDelayRef.current = CHAT_TOPIC_DELAY_MS;
    try { dispatchAssistantAction(action); }
    finally { browseReplyDelayRef.current = previousDelay; }
  }

  function dispatchAssistantAction(action: AssistantAction) {
    if (isSubmittingBooking) return;

    // Old saved assistant replies may still carry booking buttons. Treat them
    // as disabled so an upgraded client cannot restart the removed flow.
    if (["book", "how-to-book", "prepare-schedule", "confirm-booking", "edit-booking", "home-service", "schedule-message", "about-home-service"].includes(action.id)
      || ["service", "time", "confirm", "edit"].includes(action.kind)) {
      appendPatientMessage(assistantActionLabel(action.label, assistantLanguage));
      showBookingGuide(assistantLanguage);
      return;
    }

    if (action.kind === "copy") {
      void Clipboard.setStringAsync(action.value).then(() => Alert.alert("Message copied", "Not sent. Paste and send it in your chosen support channel."))
        .catch(() => Alert.alert("Unable to copy", "Select the prepared message to copy it manually."));
      return;
    }
    if (action.id === "support-message") { appendPatientMessage(assistantActionLabel(action.label, assistantLanguage)); openSupportForm(); return; }

    if (action.id.startsWith("feedback-explain:")) {
      const messageId = action.id.slice("feedback-explain:".length);
      const original = messages.find(message => message.id === messageId && message.role === "assistant");
      if (!original || original.greetingName || original.feedbackEligible === false || feedbackRef.current[messageId] !== "unhelpful") return;
      const copy = assistantSimplerExplanation(original.feedbackTopic ?? assistantFeedbackTopic(original.actions));
      if (!copy) return;
      appendPatientMessage(assistantActionLabel(action.label, assistantLanguage));
      queueAssistantMessage(replyForLanguage(assistantLanguage, copy.english, copy.tagalog), [
        { id: "staff", kind: "staff", label: "Talk to Staff Support" },
        { id: "main-menu", kind: "quick", label: "Choose Another Topic" },
      ], CHAT_TOPIC_DELAY_MS, { feedback: false });
      return;
    }

    if (action.id === "book") {
      onOpenBooking();
      return;
    }
    if (action.id === "open-records") {
      onOpenAppPage("records");
      return;
    }
    if (action.id === "open-queue" || action.id === "about-queue" || action.id === "queue-status") {
      queueAssistantMessage(replyForLanguage(assistantLanguage,
        "I can help with clinic services, app features, and medical forms. Choose a topic below or contact Staff Support.",
        "Makakatulong ako tungkol sa serbisyo ng clinic, app, at dati nang appointment record. Pumili sa ibaba o makipag-ugnayan sa Staff Support."), assistantQuickActions);
      return;
    }
    if (action.id === "open-schedule") { onOpenAppPage("schedule"); return; }
    if (action.id === "open-security-settings") { onOpenAppPage("securitySettings"); return; }
    if (action.id === "open-medical-history") { onOpenAppPage("medical-history"); return; }

    if (action.id === "open-privacy-policy" || action.id === "open-terms-and-conditions") {
      onOpenPrivacyPolicy({
        assistantLanguage,
        ...(languagePinnedRef.current ? { languagePinned: true } : {}),
        ...(Object.keys(feedbackRef.current).length ? { feedback: feedbackRef.current } : {}),
        bookingDraft,
        bookingStep,
        composerText,
        latestAppointment: latestAppointmentRef.current,
        ...(lastClinicTopicRef.current !== "unknown" ? { lastClinicTopic: lastClinicTopicRef.current } : {}),
        // Replies waiting on the typing animation must not be lost on unmount.
        messages: [...messages, ...pendingAssistantMessagesRef.current],
        pendingHandoffSummary,
        welcomeTopicsReady,
        ...(supportFormOpen || supportDraft.topic || supportDraft.comments ? { supportFormOpen, supportDraft } : {}),
      }, action.id === "open-terms-and-conditions" ? "termsAndConditions" : "privacyPolicy");
      return;
    }

    if (action.id === "clinic-website" || action.id === "clinic-services" || action.id === "license-source") {
      const url = action.id === "license-source"
        ? "https://alphastarlabclinic.com/2025/07/23/alphastar-doh-fda-licensed-yearly-inspected-xray-rizal/"
        : action.id === "clinic-services" ? `${clinicWebsiteUrl}#services` : clinicWebsiteUrl;
      void Linking.openURL(url).catch(() => {
        Alert.alert("Could not open the link", "Try again or contact clinic staff for help.");
      });
      return;
    }

    const language = assistantLanguage;
    const patientMessage = appendPatientMessage(assistantActionLabel(action.label, language));
    if (action.id === "prepare-schedule") { showAppointmentStatus(language, true); return; }
    const actionTopics: Partial<Record<string, ClinicAssistantTopic>> = {
      about: "about", app: "app", "how-to-book": "booking-guide", "about-records": "records-guide",
      "terms-and-conditions": "terms", "security-help": "security", "pin-help": "pin-help", "authenticator-help": "authenticator-help", "authenticator-recovery": "authenticator-recovery",
      hours: "hours", services: "services",
      "account-help": "account-help", "profile-help": "profile-help", requirements: "requirements",
      parking: "parking", "home-service": "home-service", license: "license", "privacy-policy": "privacy",
      status: "appointment-status",
    };
    if (actionTopics[action.id]) lastClinicTopicRef.current = actionTopics[action.id]!;

    if (action.id === "account-help" || action.id === "profile-help") {
      showClinicHelp(action.id, language);
      return;
    }

    if (action.id === "edit-smpe") {
      onOpenMedicalRecordEditor({
        assistantLanguage,
        ...(languagePinnedRef.current ? { languagePinned: true } : {}),
        ...(Object.keys(feedbackRef.current).length ? { feedback: feedbackRef.current } : {}),
        bookingDraft,
        bookingStep,
        composerText,
        latestAppointment: latestAppointmentRef.current,
        ...(lastClinicTopicRef.current !== "unknown" ? { lastClinicTopic: lastClinicTopicRef.current } : {}),
        messages: [...messages, patientMessage, ...pendingAssistantMessagesRef.current],
        pendingHandoffSummary,
        welcomeTopicsReady,
        ...(supportFormOpen || supportDraft.topic || supportDraft.comments ? { supportFormOpen, supportDraft } : {}),
      });
      return;
    }

    if (action.id === "about") {
      showAboutAlphastar(language);
      return;
    }
    if (action.id === "app") {
      showAboutOurApp(language);
      return;
    }
    if (action.id === "how-to-book") {
      showBookingGuide(language);
      return;
    }
    if (action.id === "about-records") {
      showMedicalRecordsGuide(language);
      return;
    }
    if (action.id === "main-menu") {
      showMainMenu(language);
      return;
    }
    if (action.id === "parking") {
      showParking(language);
      return;
    }
    if (action.id === "home-service") {
      showHomeService(language);
      return;
    }
    if (action.id === "license") {
      showClinicLicense(language);
      return;
    }
    if (action.id === "privacy-policy") {
      showPrivacyPolicyOverview(language);
      return;
    }
    if (action.id === "terms-and-conditions") { showTermsOverview(language); return; }
    if (action.id === "security-help" || action.id === "pin-help" || action.id === "authenticator-help" || action.id === "authenticator-recovery") {
      showSecurityHelp(action.id === "security-help" ? "security" : action.id, language); return;
    }


    if (action.id === "connect-human") {
      queueAssistantMessage(
        "Opening staff chat with your account name, email and patient ID. Type and send your concern there. Your Help Bot conversation is not shared. Staff may be offline.",
        undefined,
        180,
        { feedback: false },
      );
      const timer = setTimeout(() => onOpenHumanSupport(), 260);
      assistantTimersRef.current.push(timer);
      return;
    }

    if (action.id === "continue-ai") {
      showMainMenu(language);
      return;
    }

    if (action.kind === "staff") {
      startStaffHandoff();
      return;
    }

    if (action.kind === "service") {
      askBookingStep("preferredDate", { ...bookingDraft, serviceName: action.value }, language);
      return;
    }

    if (action.kind === "time") {
      const nextDraft = {
        ...bookingDraft,
        preferredDate: action.date || bookingDraft.preferredDate,
        timeSlot: action.value,
      };
      askBookingStep("summary", nextDraft, language);
      return;
    }

    if (action.kind === "confirm") {
      void confirmAssistantBooking(language);
      return;
    }

    if (action.kind === "edit") {
      startBooking(language);
      return;
    }

    if (action.kind === "status") {
      void onRefreshAppointments().catch(() => undefined);
      showAppointmentStatus(language);
      return;
    }

    if (action.id === "services") {
      showServices(language);
      return;
    }

    if (action.id === "requirements") {
      showRequirements(language);
      return;
    }

    if (action.id === "status") {
      void onRefreshAppointments().catch(() => undefined);
      showAppointmentStatus(language);
      return;
    }

    if (action.id === "hours") {
      showHoursAndLocation(language);
      return;
    }

    handleUnknown(language);
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.assistantScreen, { height: chatHeight + tawkHeaderHeight }]}
    >
      <View style={styles.assistantHeader}>
        <View style={styles.assistantHeaderCopy}>
          <Text numberOfLines={1} style={styles.assistantHeaderTitle}>CHAT WITH US</Text>
        </View>
        <Pressable accessibilityLabel={assistantLanguage === "english" ? "Switch chat to Tagalog" : "Gawing English ang chat"}
          accessibilityRole="button" onPress={toggleAssistantLanguage}
          style={({ pressed }) => [styles.assistantLanguageButton, pressed && styles.assistantHeaderPressed]}>
          <View pointerEvents="none" style={styles.assistantLanguageFrame}>
            <ChatTranslationIcon />
            <Text numberOfLines={1} allowFontScaling={false} style={styles.assistantLanguageText}>{assistantLanguage === "english" ? "Tagalog" : "English"}</Text>
          </View>
        </Pressable>
        <Pressable accessibilityLabel={assistantLanguage === "english" ? "Close Alphastar Assistant" : "Isara ang Alphastar Help Bot"} accessibilityRole="button"
          onPress={onBack} style={styles.assistantBackButton}>
          <AppIcon name="x" size={18} color="#ffffff" />
        </Pressable>
      </View>

      <View style={[styles.assistantBody, { height: chatHeight }]}>
        {welcomeTopicsReady ? <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator
          style={styles.assistantMessages}
          contentContainerStyle={styles.assistantMessagesContent}
        >
          {messages.map((message) => (
            <AssistantBubble
              key={message.id}
              message={message}
              onActionPress={handleActionPress}
              language={assistantLanguage}
              now={timestampNow}
              isBusy={isTyping || isSubmittingBooking}
              actionsActive={message.id === activeActionMessageId}
              feedback={feedback[message.id]}
              onFeedback={handleFeedback}
            />
          ))}
          {supportFormOpen && <SupportMessageForm draft={supportDraft} language={assistantLanguage}
            disabled={isTyping || isSubmittingBooking} onChange={changeSupportDraft} onPrepare={prepareSupportComment}
            onLayout={offset => { supportFormOffsetRef.current = offset; }}
            onCancel={cancelSupportForm} />}
          {isTyping && <TypingIndicator language={assistantLanguage} />}
        </ScrollView> : <View style={styles.assistantOpening}>
          <LoadingLine label={assistantLanguage === "english" ? "Opening Alphastar Help Bot" : "Binubuksan ang Alphastar Help Bot"} />
        </View>}

        {welcomeTopicsReady && <View style={styles.assistantComposer}>
          <TextInput
            allowFontScaling={false}
            editable={!isSubmittingBooking}
            multiline
            maxLength={600}
            onChangeText={setComposerText}
            onFocus={() => scrollRef.current?.scrollToEnd({ animated: true })}
            placeholder={assistantLanguage === "english" ? "Type your message..." : "I-type ang mensahe mo..."}
            accessibilityLabel={assistantLanguage === "english" ? "Your question about Alphastar" : "Tanong mo tungkol sa Alphastar"}
            placeholderTextColor="#7f9c98"
            style={styles.assistantInput}
            value={composerText}
          />
          <Pressable
            accessibilityLabel={assistantLanguage === "english" ? "Send message" : "Ipadala ang mensahe"}
            accessibilityRole="button"
            disabled={!composerText.trim() || isSubmittingBooking || isTyping}
            onPress={handleSendMessage}
            style={({ pressed }) => [
              styles.assistantSendButton,
              (!composerText.trim() || isSubmittingBooking || isTyping) && styles.assistantSendButtonDisabled,
              pressed && styles.assistantActionPressed,
            ]}
          >
            {isSubmittingBooking ? (
              <ActivityIndicator color="#0d847b" size="small" />
            ) : (
              <AppIcon name="send" size={22} color={composerText.trim() && !isTyping ? "#0d847b" : "#a1adab"} />
            )}
          </Pressable>
        </View>}
      </View>
    </KeyboardAvoidingView>
  );
}

function HumanSupport({ chatHeight, onBack, onEnded, requestBackRef, session }: { chatHeight: number; onBack: () => void; onEnded: () => void; requestBackRef: React.RefObject<(() => void) | null>; patientId: string; session: Session; tawkConfig: TawkChatConfig }) {
  return <StaffChat key={session.uid} session={session} height={chatHeight} onBack={onBack} onEnded={onEnded} requestBackRef={requestBackRef} />;
}

function AssistantBubble({
  message,
  onActionPress,
  language = "english",
  now = Date.now(),
  isBusy = false,
  actionsActive = true,
  feedback,
  onFeedback,
}: {
  message: AssistantMessage;
  onActionPress: (action: AssistantAction, sourceMessageId?: string) => void;
  language?: AssistantLanguage;
  now?: number;
  isBusy?: boolean;
  actionsActive?: boolean;
  feedback?: ChatFeedback;
  onFeedback?: (messageId: string, vote: ChatFeedback) => void;
}) {
  const bubbleProgress = useRef(new Animated.Value(0)).current;
  const isPatient = message.role === "patient";
  const isSystem = message.role === "system";
  const tagalog = language !== "english";
  const timeLabel = assistantRelativeTime(message.createdAt, now, language) + " · " + assistantSentTime(message.createdAt);

  useEffect(() => {
    Animated.timing(bubbleProgress, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [bubbleProgress]);

  return (
    <Animated.View style={[
      styles.assistantMessageWrap,
      !isPatient && !isSystem && styles.assistantBotMessageWrap,
      isPatient && styles.assistantPatientWrap,
      { opacity: bubbleProgress, transform: [{ translateY: bubbleProgress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
    ]}>
      {!isPatient && !isSystem && <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.assistantMessageAvatar}>
        <Image source={profileLogoImage} style={styles.assistantProfileImage} resizeMode="contain" />
      </View>}
      {isPatient && <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.assistantPatientAvatar}>
        <Text allowFontScaling={false} style={styles.assistantPatientAvatarText}>{tagalog ? "Ako" : "Me"}</Text>
      </View>}
      <View style={styles.assistantMessageContent}>
        <View style={[styles.assistantBubble, isPatient && styles.assistantPatientBubble, isSystem && styles.assistantSystemBubble]}>
          <Text selectable={!isPatient && !message.greetingName} allowFontScaling={false} style={[styles.assistantMessageText, isPatient && styles.assistantPatientText, isSystem && styles.assistantSystemText]}>
            {message.greetingName ? <>
              {"Hello, "}<Text style={styles.assistantPatientName}>{tagalog ? "Pasyente" : "Patient"}</Text>
              {tagalog ? "! Ako ang Alphastar Help Bot. Pumili sa ibaba o i-type ang tanong mo. Tutulungan kita sa mga hakbang." : "! I’m the Alphastar Help Bot. Choose a topic below or type your question. I’m here to guide you."}
            </> : assistantMessageText(message, language)}
          </Text>
        </View>
        <Text accessibilityLiveRegion="none" style={[styles.assistantTimestamp, isPatient && styles.assistantPatientTimestamp]}>
          {timeLabel}
        </Text>
        {actionsActive && !isPatient && !isSystem && !message.greetingName && message.feedbackEligible !== false && onFeedback && <View
          accessibilityLabel={tagalog ? "Nakatulong ba ito?" : "Was this helpful?"} style={styles.assistantFeedback}>
          <Text accessibilityLiveRegion="polite" allowFontScaling={false} style={styles.assistantFeedbackText}>
            {feedback ? (feedback === "helpful" ? (tagalog ? "Salamat! Nakatulong ang sagot." : "Thanks! This answer helped.") : (tagalog ? "Salamat. Piliin ang susunod na hakbang sa ibaba." : "Thanks. Choose a next step below.")) : (tagalog ? "Nakatulong ba ito?" : "Did this help?")}
          </Text>
          <View style={styles.assistantFeedbackButtons}>
            {(["helpful", "unhelpful"] as const).map(vote => <Pressable
              key={vote} accessibilityRole="button"
              accessibilityLabel={assistantActionLabel(vote === "helpful" ? "Yes, That Helped" : "No, I Still Need Help", language)}
              accessibilityState={{ selected: feedback === vote, disabled: isBusy || Boolean(feedback) }}
              disabled={isBusy || Boolean(feedback)}
              onPress={() => onFeedback(message.id, vote)}
              style={({ pressed }) => [styles.assistantRatingButton, feedback === vote && styles.assistantRatingSelected,
                (isBusy || Boolean(feedback)) && feedback !== vote && styles.assistantRatingDisabled,
                pressed && styles.assistantActionPressed]}>
              <AppIcon name={vote === "helpful" ? "thumbs-up" : "thumbs-down"} size={20} color="#0d847b" />
              <Text allowFontScaling={false} style={styles.assistantRatingText}>{vote === "helpful" ? (tagalog ? "Oo" : "Yes") : (tagalog ? "Hindi pa" : "Not yet")}</Text>
            </Pressable>)}
          </View>
        </View>}
        {actionsActive && !!message.actions?.length && <View style={styles.assistantActionWrap}>
          {message.actions.map(action => {
            const disabled = isBusy && !assistantNavigates(action.id);
            return <Pressable key={action.id} accessibilityRole="button" disabled={disabled}
              accessibilityState={{ disabled }} onPress={() => onActionPress(action, message.id)}
              style={({ pressed }) => [styles.assistantActionButton, action.kind === "staff" && styles.assistantStaffButton,
                disabled && styles.assistantActionDisabled, pressed && styles.assistantActionPressed]}>
              <Text allowFontScaling={false} style={[styles.assistantActionText, action.kind === "staff" && styles.assistantStaffButtonText]}>
                {assistantActionLabel(action.label, language)}
              </Text>
            </Pressable>;
          })}
        </View>}
      </View>
    </Animated.View>
  );
}

function TypingIndicator({ language = "english" }: { language?: AssistantLanguage }) {
  return <ChatTypingIndicator language={language} logoSource={profileLogoImage} />;
}

function MenuRow({
  attention,
  attentionLabel,
  divider,
  onPress,
  text,
}: {
  attention?: boolean;
  attentionLabel?: string;
  divider?: boolean;
  onPress: () => void;
  text: string;
}) {
  return (
    <Pressable
      accessibilityLabel={attention ? `${text}, ${attentionLabel || "required home address details are missing"}` : text}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        divider && styles.menuRowDivider,
        pressed && styles.menuRowPressed,
      ]}
    >
      <Text allowFontScaling={false} style={styles.menuText}>{text}</Text>
      <View style={styles.menuRowTrailing}>
        {attention ? <View pointerEvents="none" accessible={false} accessibilityLabel={attentionLabel || "Home address required"} style={styles.menuAttentionDot} /> : null}
        <AppIcon name="chevron-right" size={20} color="#6b8f89" />
      </View>
    </Pressable>
  );
}

function BotBubble({ text }: { text: string }) {
  return (
    <View style={styles.botLine}>
      <View style={styles.botAvatar}><Text style={styles.botAvatarText}>S</Text></View>
      <View style={styles.botBubble}><Text style={styles.botText}>{text}</Text></View>
    </View>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <View style={styles.userBubble}><Text style={styles.userText}>{text}</Text></View>
  );
}

function AuthField(props: {
  accessibilityLabel?: string;
  autoComplete?: TextInputProps["autoComplete"];
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  error?: string;
  featherIcon?: AppIconName;
  importantForAutofill?: TextInputProps["importantForAutofill"];
  icon: string;
  keyboardType?: TextInputProps["keyboardType"];
  maxLength?: number;
  onBlur?: TextInputProps["onBlur"];
  onFocus?: TextInputProps["onFocus"];
  onChangeText: (value: string) => void;
  placeholder?: string;
  revealWhileFocused?: boolean;
  secureTextEntry?: boolean;
  value: string;
  variant?: "login";
}) {
  const isLogin = props.variant === "login";
  const featherIcon = props.featherIcon || (props.secureTextEntry ? "lock" : "mail");
  const [passwordHidden, setPasswordHidden] = useState(Boolean(props.secureTextEntry));
  const passwordFocusedRef = useRef(false);
  useEffect(() => {
    if (!props.secureTextEntry || props.value.length > 0 || (props.revealWhileFocused && passwordFocusedRef.current)) return;
    setPasswordHidden(true);
  }, [props.revealWhileFocused, props.secureTextEntry, props.value]);

  function handleChangeText(value: string) {
    props.onChangeText(value);
    if (props.secureTextEntry && !value && !props.revealWhileFocused) setPasswordHidden(true);
  }

  function togglePasswordVisibility() {
    if (!props.value) {
      setPasswordHidden(true);
      return;
    }
    setPasswordHidden((current) => !current);
  }

  return (
    <Fragment>
      <View style={[styles.authInputShell, isLogin && styles.loginInputShell, props.error && styles.authInputShellError]}>
        {isLogin ? (
          <View style={styles.loginInputIconBox}>
            <AppIcon
              name={featherIcon}
              size={props.secureTextEntry ? sf(42) : sf(43)}
              color="#0f8f82"
            />
          </View>
        ) : <AppIcon name={featherIcon} color={colors.muted} />}
        {props.secureTextEntry ? (
          <View style={styles.authPasswordInputWrap}>
            <TextInput
              accessibilityLabel={props.accessibilityLabel}
              allowFontScaling={false}
              autoComplete={props.autoComplete}
              autoCapitalize="none"
              autoCorrect={false}
              caretHidden={false}
              cursorColor="#0f8f82"
              disableFullscreenUI
              importantForAutofill={props.importantForAutofill}
              keyboardType={!passwordHidden && Platform.OS === "android" ? "visible-password" : props.keyboardType}
              maxLength={props.maxLength}
              // The Android privacy mask targets only the hidden field. A
              // distinct ID plus visible-password input type lets the eye
              // button reveal actual text instead of retaining the mask.
              nativeID={passwordHidden ? "alphastar-password" : "alphastar-password-visible"}
              onBlur={(event) => {
                passwordFocusedRef.current = false;
                if (props.revealWhileFocused) setPasswordHidden(true);
                props.onBlur?.(event);
              }}
              onChangeText={handleChangeText}
              onFocus={(event) => {
                passwordFocusedRef.current = true;
                if (props.revealWhileFocused) setPasswordHidden(false);
                props.onFocus?.(event);
              }}
              placeholder={props.placeholder}
              placeholderTextColor={isLogin ? "#78928d" : "#7f9c98"}
              secureTextEntry={passwordHidden}
              selectionColor="#0f8f82"
              selectionHandleColor="#0f8f82"
              spellCheck={false}
              style={[styles.authInput, isLogin && styles.loginInput, styles.authPasswordInput]}
              underlineColorAndroid="transparent"
              value={props.value}
            />
          </View>
        ) : (
          <TextInput
            accessibilityLabel={props.accessibilityLabel}
            allowFontScaling={false}
            autoComplete={props.autoComplete}
            autoCapitalize={props.autoCapitalize}
            cursorColor="#0f8f82"
            importantForAutofill={props.importantForAutofill}
            keyboardType={props.keyboardType}
            maxLength={props.maxLength}
            onBlur={props.onBlur}
            onFocus={props.onFocus}
            onChangeText={handleChangeText}
            placeholder={props.placeholder}
            placeholderTextColor={isLogin ? "#78928d" : "#7f9c98"}
            selectionColor="#0f8f82"
            selectionHandleColor="#0f8f82"
            style={[
              styles.authInput,
              isLogin && styles.loginInput,
            ]}
            underlineColorAndroid="transparent"
            value={props.value}
          />
        )}
        {props.secureTextEntry && (
          <Pressable
            accessibilityLabel={passwordHidden ? "Show password" : "Hide password"}
            accessibilityRole="button"
            hitSlop={8}
            onPress={togglePasswordVisibility}
            style={isLogin ? styles.loginInputEyeBox : styles.authInputIconButton}
          >
            <AppIcon
              name={passwordHidden ? "eye" : "eye-off"}
              size={isLogin ? sf(44) : 24}
              color={isLogin ? "#8fa5a1" : "#95aaa6"}
            />
          </Pressable>
        )}
      </View>
      {props.error ? <Text accessibilityRole="alert" allowFontScaling={false} style={styles.googleProfileFieldError}>{props.error}</Text> : null}
    </Fragment>
  );
}

function Field(props: {
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  editable?: boolean;
  error?: string;
  floatingLabel?: boolean;
  inputRef?: (input: TextInput | null) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  keyboardType?: TextInputProps["keyboardType"];
  maxLength?: number;
  label: string;
  multiline?: boolean;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  value: string;
}) {
  const [focused, setFocused] = useState(false);
  const shouldFloat = focused || Boolean(props.value.trim());
  const labelProgress = useRef(new Animated.Value(props.value.trim() ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(labelProgress, {
      duration: 170,
      easing: Easing.out(Easing.cubic),
      toValue: shouldFloat ? 1 : 0,
      useNativeDriver: false,
    }).start();
  }, [labelProgress, shouldFloat]);

  return (
    <View onLayout={props.onLayout} style={[styles.field, props.floatingLabel && styles.profileDetailsFloatingField]}>
      {props.floatingLabel ? <Animated.Text
        allowFontScaling={false}
        numberOfLines={1}
        pointerEvents="none"
        style={[
          styles.profileDetailsFloatingLabel,
          {
            fontSize: labelProgress.interpolate({ inputRange: [0, 1], outputRange: [15, 11] }),
            left: labelProgress.interpolate({ inputRange: [0, 1], outputRange: [16, 12] }),
            top: labelProgress.interpolate({ inputRange: [0, 1], outputRange: [20, 6] }),
          },
          shouldFloat && styles.profileDetailsFloatingLabelRaised,
        ]}
      >{props.label}</Animated.Text> : <Text style={styles.label}>{props.label}</Text>}
      <TextInput
        autoCapitalize={props.autoCapitalize}
        editable={props.editable !== false}
        keyboardType={props.keyboardType}
        multiline={props.multiline}
        maxLength={props.maxLength}
        onChangeText={props.onChangeText}
        onBlur={() => setFocused(false)}
        onFocus={() => setFocused(true)}
        placeholder={props.floatingLabel ? "" : props.placeholder}
        placeholderTextColor="#94a3b8"
        ref={props.inputRef}
        secureTextEntry={props.secureTextEntry}
        style={[styles.input, props.multiline && styles.textArea, props.editable === false && styles.inputDisabled, props.floatingLabel && styles.profileDetailsFloatingInput, props.error && styles.profileDetailsInputError]}
        value={props.value}
      />
      {props.error ? <Text accessibilityRole="alert" allowFontScaling={false} style={styles.profileDetailsFieldError}>{props.error}</Text> : null}
    </View>
  );
}

function PrimaryButton({
  busy = false,
  buttonStyle,
  disabled,
  label,
  onPress,
  variant,
}: {
  busy?: boolean;
  buttonStyle?: ViewStyle;
  disabled?: boolean;
  label: string;
  onPress: () => void;
  variant?: "login";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: Boolean(disabled || busy) }}
      disabled={disabled || busy}
      onPress={onPress}
      style={[
        styles.primaryButton,
        variant === "login" && styles.loginButton,
        buttonStyle,
        (disabled || busy) && styles.disabled,
        busy && styles.pendingAction,
      ]}
    >
      {busy && <ActivityIndicator size="small" color="#ffffff" />}
      <Text
        allowFontScaling={false}
        style={[
          styles.primaryText,
          variant === "login" && styles.loginButtonText,
          busy && styles.pendingActionText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function Card({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Badge({ text }: { text: string }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{text}</Text>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

function SectionTitle({ text }: { text: string }) {
  return <Text style={styles.sectionTitle}>{text}</Text>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function toIso(date: string, time: string) {
  const parsed = new Date(`${date.trim()}T${time.trim()}:00+08:00`);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

function formatDate(value?: string) {
  if (!value) return "No date yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString([], {
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatNotificationTime(value?: string) {
  if (!value) return "Now";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.max(0, Math.floor(diffMs / 60000));

  if (diffMinutes < 1) return "Now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString([], { day: "numeric", month: "short" });
}

function formatVisitDate(value?: string) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { timeZone: "Asia/Manila", day: "numeric", month: "long", year: "numeric" });
}

function expiryTimestamp(expiresAt?: string, expiresIn?: number, requestedAt = Date.now()) {
  const timestamp = Date.parse(expiresAt || "");
  if (Number.isFinite(timestamp)) return timestamp;
  return typeof expiresIn === "number" && Number.isFinite(expiresIn) && expiresIn > 0
    ? requestedAt + expiresIn * 1000
    : 0;
}

function formatTimer(seconds: number) {
  const safeSeconds = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function formatSyncTime(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function isPatientRescheduleAllowed(appointment: Appointment) {
  const status = String(appointment.status || appointment.appointmentStatus || "pending").toLowerCase();
  return ["pending", "reschedule_requested"].includes(status);
}

function hasPendingPatientAppointment(appointments: Appointment[]) {
  return appointments.some((appointment) => {
    if (appointment.deletedAt || (appointment as Appointment & { deleted?: boolean }).deleted) return false;
    const status = String(appointment.status || appointment.appointmentStatus || "pending").trim().toLowerCase().replace(/[\s-]+/g, "_");
    return !["completed", "complete", "done", "finished", "expired", "cancelled", "canceled", "rejected", "declined", "deleted", "removed", "no_show", "noshow"].includes(status);
  });
}

function labelStatus(value?: string) {
  return String(value || "pending")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function isCurrentPatientNotification(notification: NotificationItem) {
  return !/\b(home[-_ ]?service|appointments?|booking|reschedule|queue|queuing|queueing)\b/i.test(`${notification.type || ""} ${notification.title || ""}`.replaceAll("_", " "));
}

function isNotificationRead(notification: NotificationItem) {
  return Boolean(notification.isRead || notification.read || notification.readAt);
}

function patientSignupLoginMessage(error: unknown) {
  if (!(error instanceof Error)) return "";
  const code = (error as Error & { code?: string }).code;
  if (code === "PATIENT_SIGNUP_USE_GOOGLE") {
    return "This email uses Google sign-in. Open Login and tap Continue with Google to access or finish setting up your account.";
  }
  if (code === "PATIENT_EMAIL_ALREADY_REGISTERED" ||
      /^(?:email is already registered\b|an account already exists for this email\b|email[_ ]exists\b)/i.test(error.message)) {
    return "This email already has an account. Use your original sign-in method, or tap Forgot password if you signed up with email and password.";
  }
  return "";
}

function friendlyErrorMessage(error: unknown) {
  const rawMessage =
    error instanceof Error
      ? error.message
      : String(error || "Something went wrong.");
  const normalized = rawMessage.toUpperCase();

  if (
    normalized.includes("EMAIL_NOT_FOUND") ||
    normalized.includes("USER_NOT_FOUND") ||
    normalized.includes("USER-NOT-FOUND") ||
    normalized.includes("YOUR EMAIL IS NOT REGISTERED") ||
    normalized.includes("THIS EMAIL IS NOT REGISTERED")
  ) {
    return "This email is not registered. Create an account to sign in.";
  }

  if (
    normalized.includes("INVALID_PASSWORD") ||
    normalized.includes("INVALID_LOGIN_CREDENTIALS") ||
    normalized.includes("INVALID CREDENTIALS")
  ) {
    return "Incorrect email or password.";
  }

  if (
    normalized.includes("EMAIL_EXISTS") ||
    normalized.includes("EMAIL IS ALREADY REGISTERED")
  ) {
    return "Email is already registered. Please use a different email or login instead.";
  }

  if (
    normalized.includes("REGISTERED FOR CLINIC STAFF") ||
    normalized.includes("CLINIC STAFF MUST USE") ||
    normalized.includes("THIS ACCOUNT HAS CLINIC STAFF ACCESS")
  ) {
    return "Please use a patient account. If this is your patient email, contact the clinic to correct its account role.";
  }

  if (
    normalized.includes("GMAIL SMTP IS NOT CONFIGURED") ||
    normalized.includes("UNABLE TO SEND THE SECURITY CODE FROM GMAIL") ||
    normalized.includes("UNABLE TO SEND EMAIL FROM GMAIL") ||
    normalized.includes("EMAIL_DELIVERY_UNAVAILABLE") ||
    normalized.includes("EMAIL VERIFICATION IS TEMPORARILY UNAVAILABLE")
  ) {
    return "We couldn't send your verification code. Please try again later or contact the clinic.";
  }

  if (
    normalized.includes("ALPHASTAR RESET EMAIL DESIGN IS NOT READY") ||
    normalized.includes("FIREBASE ADMIN CREDENTIALS")
  ) {
    return "Password reset is temporarily unavailable. Please try again later or contact the clinic.";
  }

  if (
    normalized.includes("PERMISSION_DENIED") ||
    normalized.includes("PERMISSION DENIED") ||
    normalized.includes("REQUEST FAILED (403)")
  ) {
    return "You can only update your own Alphastar profile. Please login again if this keeps happening.";
  }

  if (
    normalized.includes("APPOINTMENT_STALE") ||
    normalized.includes("APPOINTMENT NOT FOUND")
  ) {
    return "This appointment is no longer active in your live schedule. Please refresh Appointment Schedule.";
  }

  if (normalized.includes("CANNOT REACH THE ALPHASTAR BACKEND")) {
    return __DEV__
      ? "Cannot reach Alphastar. Check that the backend is running and your phone and computer are on the same Wi-Fi."
      : "Cannot reach Alphastar right now. Check your internet, wait up to a minute for the server to wake, then try again.";
  }

  if (
    normalized.includes("NETWORK") ||
    normalized.includes("FAILED TO FETCH") ||
    normalized.includes("FETCH FAILED") ||
    normalized.includes("LOAD FAILED") ||
    normalized.includes("CANNOT REACH") ||
    normalized.includes("REQUEST TIMED OUT")
  ) {
    return "Connection failed. Check your internet connection and try again.";
  }

  return rawMessage.replace(/security code/gi, "OTP");
}

function showError(error: unknown) {
  Alert.alert("Alphastar Clinic", friendlyErrorMessage(error));
}

const styles = StyleSheet.create({
  activeAppointmentNotice: {
    backgroundColor: "#e8f7f4",
    borderColor: "#b8ded5",
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
  },
  activeAppointmentNoticeText: { ...typography.bodySmall, color: "#214c44" },
  activeAppointmentNoticeLink: { ...typography.buttonSmall, color: "#0f766e", textDecorationLine: "underline", marginTop: 4 },
  bookingActiveContent: { flexGrow: 1, paddingTop: 24, paddingBottom: 20, gap: 8 },
  bookingActiveText: { ...typography.body, color: "#315c54", textAlign: "center", flexShrink: 1 },
  bookingActiveLink: { alignSelf: "stretch", minHeight: 44, paddingVertical: 10, paddingHorizontal: 4, justifyContent: "center" },
  bookingActiveLinkText: { ...typography.buttonSmall, color: "#0f766e", textAlign: "center", textDecorationLine: "underline" },
  bookingActiveFooter: { flexShrink: 0, alignItems: "flex-end", paddingTop: 8 },
  bookingInactiveNext: { backgroundColor: "#e2e8e5", alignItems: "center", minHeight: 44, height: 44 },
  bookingInactiveNextText: { ...typography.button, color: "#61746d", textAlign: "center" },
  bookingNextButton: {
    alignSelf: "flex-end",
    width: 112,
    maxWidth: "100%",
    minHeight: 40,
    height: 40,
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginTop: 0,
    marginBottom: 0,
    justifyContent: "center",
  },
  bookingAddressPromptFieldList: {
    alignSelf: "stretch",
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  bookingAddressPromptFieldText: {
    ...typography.bodySmall,
    color: "#315c54",
    flex: 1,
    lineHeight: 21,
  },
  bookingAddressPromptBullet: {
    ...typography.button,
    color: "#169b8c",
    lineHeight: 21,
  },
  bookingAddressMissingRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 9,
    marginTop: 6,
  },
  bookingAddressEditButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#e6f7f2",
    borderColor: "#8bcfc0",
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: 11,
    minHeight: 40,
    paddingHorizontal: 14,
  },
  bookingAddressEditText: {
    ...typography.buttonSmall,
    color: "#0f766e",
  },
  bookingAddressPromptCard: {
    ...popup.card,
    paddingBottom: 22,
    paddingHorizontal: 22,
    paddingTop: 26,
    width: "100%",
  },
  bookingAddressPromptTitle: {
    ...popup.title,
    alignSelf: "stretch",
  },
  bookingAddressPromptActions: {
    ...popup.actions,
  },
  bookingAddressLaterButton: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#18b6a8",
    borderRadius: 12,
    borderWidth: 1.5,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 7,
  },
  bookingAddressLaterText: {
    ...typography.buttonSmall,
    color: "#108979",
    textAlign: "center",
  },
  bookingAddressGoButton: {
    alignItems: "center",
    backgroundColor: "#18b6a8",
    borderColor: "#18b6a8",
    borderRadius: 12,
    borderWidth: 1.5,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 7,
  },
  bookingAddressGoText: {
    ...typography.buttonSmall,
    color: "#ffffff",
    textAlign: "center",
  },
  bookingSubmitButton: {
    alignSelf: "flex-end",
    width: 190,
    maxWidth: "100%",
    minHeight: 40,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginTop: 0,
    marginBottom: 0,
    justifyContent: "center",
  },
  bookingAppPage: { backgroundColor: "#c9f7e9" },
  bookingSteps: { flexDirection: "row", flexShrink: 0, paddingHorizontal: 0, paddingTop: 8, paddingBottom: 12 },
  bookingStep: { flex: 1, minWidth: 0, minHeight: 56, position: "relative", alignItems: "center", gap: 6 },
  bookingStepConnector: { position: "absolute", top: 14, left: "50%", right: "-50%", height: 2, backgroundColor: "#e8eeeb" },
  bookingStepConnectorActive: { backgroundColor: "#0f8f82" },
  bookingStepDot: { width: 30, height: 30, borderRadius: 15, zIndex: 1, backgroundColor: "#e8eeeb", alignItems: "center", justifyContent: "center" },
  bookingStepActive: { backgroundColor: "#0f8f82" },
  bookingStepNumber: { ...typography.buttonSmall, color: "#365c52" },
  bookingStepNumberActive: { color: "#ffffff" },
  bookingStepLabel: { ...typography.bodySmall, fontSize: 11, lineHeight: 20, textAlign: "center", color: "#365c52", alignSelf: "stretch" },
  bookingStepLabelActive: { ...typography.semibold, color: "#0f8f82" },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  appPage: {
    backgroundColor: "#c9f7e9",
    flex: 1,
  },
  authCard: {
    backgroundColor: "transparent",
    borderRadius: 0,
    padding: 0,
    shadowColor: "transparent",
    shadowOpacity: 0,
    shadowRadius: 0,
  },
  authContent: {
    // Fill the safe-area viewport without forcing extra off-screen scroll space.
    flexGrow: 1,
    paddingBottom: sy(80),
    paddingHorizontal: sx(40),
    paddingTop: sy(152),
  },
  authContentLogin: {
    justifyContent: "center",
    paddingTop: 24,
  },
  authContentSignup: {
    paddingTop: 12,
  },
  authContentOtp: {
    paddingTop: sy(340),
  },
  authLogoImage: {
    alignSelf: "center",
    height: sy(135),
    marginBottom: sy(70),
    width: sx(538),
  },
  authPage: {
    backgroundColor: "#c3ebe2",
    flex: 1,
  },
  authSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontWeight: "normal",
    alignSelf: "center",
    color: "#6f8782",
    fontSize: sf(30),
    lineHeight: sy(52),
    marginBottom: sy(58),
    textAlign: "center",
    width: sx(790),
  },
  authTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontWeight: "normal",
    color: "#ffffff",
    fontSize: 34,
    marginBottom: 8,
    textAlign: "center",
  },
  authWelcome: {
    ...typography.appBarFont,
    color: "#031311",
    fontSize: sf(40),
    lineHeight: sy(49),
    marginBottom: sy(-5),
    textAlign: "center",
    width: sx(310),
    alignSelf: "center",
  },
  authInputShell: {
    alignItems: "center",
    backgroundColor: "rgba(246, 255, 252, 0.86)",
    borderColor: "rgba(255,255,255,0.95)",
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: "row",
    marginBottom: 16,
    minHeight: 72,
    paddingHorizontal: 20,
  },
  authInputShellError: {
    borderColor: "#d92d20",
    borderWidth: 1.5,
  },
  authInput: {
    fontFamily: "Poppins_600SemiBold",
    fontWeight: "normal",
    color: "#173f3c",
    flex: 1,
    fontSize: 21,
    minHeight: 62,
    paddingHorizontal: 18,
    textAlignVertical: "center",
  },
  authPasswordInputWrap: { flex: 1, minWidth: 0, justifyContent: "center" },
  authPasswordInput: { includeFontPadding: false, lineHeight: sf(48), minWidth: 0, textAlignVertical: "center" },
  authInputIcon: {
    color: "#159b89",
    fontSize: 24,
    fontWeight: "900",
    textAlign: "center",
    width: 30,
  },
  authInputIconButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    width: 34,
  },
  authInputIconMuted: {
    color: "#95aaa6",
    fontSize: 22,
    fontWeight: "900",
  },
  authInlineError: {
    fontFamily: "Poppins_500Medium",
    fontWeight: "normal",
    alignSelf: "center",
    color: "#dc2626",
    fontSize: sf(24),
    lineHeight: sy(32),
    marginBottom: sy(2),
    marginTop: sy(14),
    textAlign: "center",
    width: sx(822),
  },
  authSwitchLine: {
    fontFamily: "Poppins_500Medium",
    fontWeight: "normal",
    color: "#6f8782",
    fontSize: 15,
    marginTop: 24,
    textAlign: "center",
  },
  authSwitchStrong: {
    color: "#0f8f82",
    fontWeight: "700",
  },
  authFormSwitchLine: {
    fontFamily: "Poppins_400Regular",
    fontWeight: "normal",
    fontSize: sf(29),
    lineHeight: sy(36),
    marginTop: sy(40),
  },
  authNoticeAgreement: {
    alignItems: "flex-start",
    alignSelf: "center",
    flexDirection: "row",
    marginBottom: 10,
    marginTop: 10,
    maxWidth: "100%",
    width: sx(780),
  },
  authNoticeCheckbox: {
    alignItems: "center",
    minHeight: 44,
    paddingTop: 2,
    width: 44,
  },
  authNoticeBox: {
    alignItems: "center",
    borderColor: "#547670",
    borderRadius: 4,
    borderWidth: 1,
    height: 20,
    justifyContent: "center",
    width: 20,
  },
  authNoticeAgreementText: {
    ...typography.bodySmall,
    color: "#214c44",
    flex: 1,
    includeFontPadding: false,
    minWidth: 0,
    paddingTop: 2,
  },
  authNoticeLinkText: {
    color: "#115e59",
    textDecorationLine: "underline",
  },
  badge: {
    alignSelf: "center",
    backgroundColor: "#ccfbf1",
    borderRadius: 8,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    ...typography.bodySmall,
    color: "#0f766e",
  },
  bookingLabel: {
    ...typography.bodySmall,
    color: "#214c44",
    marginBottom: 10,
    marginTop: 2,
  },
  bookingPanel: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#d5e9e2",
    marginTop: 12,
    marginHorizontal: 12,
    paddingHorizontal: 16,
    paddingBottom: 24,
    paddingTop: 24,
    shadowColor: "#0f172a",
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.03,
    shadowRadius: 18,
  },
  bookingIntro: {
    ...typography.bodySmall,
    color: "#637b74",
    display: "none",
    marginBottom: 22,
  },
  bookingTitle: { ...typography.sectionLarge, color: "#173f3c", marginBottom: 6 },
  bookingScroll: { flex: 1, minHeight: 0 },
  bookingNotesInput: {
    alignSelf: "stretch",
    backgroundColor: "#f4fbf8",
    borderColor: "#9ccfc3",
    borderRadius: 14,
    color: "#173f3c",
    flexShrink: 0,
    height: 144,
    minHeight: 144,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    textAlignVertical: "top",
  },
  bookingServicesScrollContent: { flexGrow: 1 },
  bookingServicesStatus: {
    alignItems: "center",
    alignSelf: "stretch",
    gap: 12,
    justifyContent: "center",
    minHeight: 120,
    paddingHorizontal: 12,
    paddingVertical: 24,
  },
  bookingServicesStatusFill: { flex: 1 },
  bookingServicesStatusText: { ...typography.bodySmall, color: "#637b74", textAlign: "center" },
  bookingFooter: {
    ...typography.bodySmall,
    color: "#637b74",
    textAlign: "center",
    marginTop: 12,
  },
  bookingTitleSmall: {
    ...typography.section,
    color: "#173f3c",
    marginBottom: 18,
    marginTop: 4,
  },
  card: {
    backgroundColor: "#ffffff",
    borderColor: "#d9eee9",
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 12,
    padding: 16,
    shadowColor: "#0f172a",
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
  },
  cardMain: {
    ...typography.body,
    color: "#0f172a",
  },
  cardTitle: {
    ...typography.section,
    color: "#0f766e",
    letterSpacing: 3,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  content: {
    padding: 18,
    paddingBottom: 106,
  },
  homeContent: {
    paddingBottom: homeBottomPadding,
    paddingHorizontal: homeSideMargin,
    paddingTop: homeTopPadding,
  },
  tawkContent: {
    padding: 0,
    paddingBottom: 0,
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  createTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontWeight: "normal",
    color: "#031311",
    fontSize: sf(60),
    lineHeight: sy(72),
    marginBottom: sy(78),
    textAlign: "center",
  },
  createAccountTitle: {
    marginBottom: sy(40),
  },
  signupFooterText: {
    ...typography.bodySmall,
    marginTop: 10,
  },
  dangerButton: {
    alignItems: "center",
    backgroundColor: "#fee2e2",
    borderRadius: 8,
    flex: 1,
    paddingVertical: 11,
  },
  dangerText: {
    ...typography.button,
    color: "#b91c1c",
  },
  dateArrow: {
    ...typography.emphasis,
    color: "#64748b",
    fontSize: 20,
  },
  dateCard: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#dce8e5",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    marginBottom: 18,
    minHeight: 66,
    paddingHorizontal: 16,
    shadowColor: "#0f172a",
    shadowOffset: { height: 2, width: 0 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  dateIcon: {
    ...typography.emphasis,
    color: "#159b89",
    fontSize: 22,
    marginRight: 10,
  },
  dateInputInline: {
    ...typography.body,
    color: "#173f3c",
    flex: 1,
    minHeight: 54,
  },
  disabled: {
    opacity: 0.6,
  },
  empty: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#d9eee9",
    borderRadius: 8,
    borderWidth: 1,
    padding: 24,
  },
  emptyText: {
    ...typography.body,
    color: "#64748b",
    textAlign: "center",
  },
  eyebrow: {
    ...typography.bodySmall,
    color: "#0f766e",
    textTransform: "uppercase",
  },
  field: {
    flex: 1,
    marginBottom: 10,
  },
  flex: {
    flex: 1,
  },
  introLogoImage: {
    height: sy(165),
    width: sx(620),
  },
  introPage: {
    backgroundColor: "#c3ebe2",
    flex: 1,
  },
  introStage: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: sx(40),
  },
  hero: {
    backgroundColor: "#0f766e",
    borderRadius: 8,
    marginBottom: 12,
    padding: 20,
  },
  heroSmall: {
    ...typography.semibold,
    color: "#a7f3d0",
    textTransform: "uppercase",
  },
  heroText: {
    ...typography.body,
    color: "#e0f2f1",
  },
  heroTitle: {
    ...typography.heading,
    color: "#ffffff",
    marginVertical: 6,
  },
  input: {
    ...typography.input,
    backgroundColor: "#f8fafc",
    borderColor: "#cbd5e1",
    borderRadius: 16,
    borderWidth: 1,
    color: "#0f172a",
    minHeight: 46,
    paddingHorizontal: 12,
  },
  inputDisabled: {
    backgroundColor: "#edf4f2",
    color: "#627b75",
  },
  label: {
    ...typography.bodySmall,
    color: "#155e75",
    marginBottom: 6,
  },
  loadingBar: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  moduleLoading: { justifyContent: "center", paddingHorizontal: 16, paddingVertical: 20 },
  topLoadingLine: { position: "absolute", left: 0, right: 0, zIndex: 20 },
  pendingAction: { alignItems: "center", flexDirection: "row", gap: 8, justifyContent: "center" },
  pendingActionText: { flexShrink: 1 },
  logoCircle: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "#ffffff",
    borderRadius: 8,
    height: 76,
    justifyContent: "center",
    marginBottom: 18,
    width: 76,
  },
  logoText: {
    ...typography.body,
    color: "#0f766e",
  },
  forgotText: {
    fontFamily: "Poppins_600SemiBold",
    fontWeight: "normal",
    color: "#0f8f82",
    fontSize: sf(30),
    lineHeight: sy(38),
  },
  loginMeta: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    height: sy(38),
    justifyContent: "space-between",
    marginBottom: sy(41),
    marginTop: 0,
    width: sx(822),
  },
  loginButton: {
    alignSelf: "center",
    backgroundColor: "#18b6a8",
    borderRadius: sx(40),
    height: sy(146),
    marginTop: 0,
    minHeight: sy(146),
    paddingVertical: 0,
    width: sx(828),
  },
  loginButtonText: {
    fontFamily: "Poppins_600SemiBold",
    fontWeight: "normal",
    fontSize: sf(40),
    lineHeight: sy(48),
  },
  resetResendButton: {
    marginBottom: sy(34),
    marginTop: sy(28),
  },
  resetResendActive: {
    backgroundColor: "#ffffff",
    elevation: 0,
    shadowOpacity: 0,
  },
  resetResendActiveText: {
    color: "#108979",
  },
  resetResendCooldown: {
    backgroundColor: "#f4f7f6",
    elevation: 0,
    shadowOpacity: 0,
  },
  resetResendCooldownText: {
    color: "#a8b8b4",
  },
  loginInput: {
    fontFamily: "Poppins_400Regular",
    fontWeight: "normal",
    color: "#6f8782",
    fontSize: sf(39),
    height: sy(141),
    lineHeight: sy(48),
    minHeight: sy(141),
    paddingHorizontal: sx(43),
    paddingVertical: 0,
  },
  loginInputIcon: {
    fontSize: sf(43),
    width: sx(43),
  },
  loginInputIconBox: {
    alignItems: "center",
    height: sy(44),
    justifyContent: "center",
    width: sx(43),
  },
  loginInputEyeBox: {
    alignItems: "center",
    height: sy(62),
    justifyContent: "center",
    minHeight: sf(34),
    width: sx(64),
  },
  loginInputIconMuted: {
    fontSize: sf(49),
    textAlign: "center",
    width: sx(50),
  },
  loginInputShell: {
    alignSelf: "center",
    backgroundColor: "#e7f8f6",
    borderRadius: sx(36),
    borderWidth: 0,
    height: sy(141),
    marginBottom: sy(37),
    minHeight: sy(141),
    paddingLeft: sx(44),
    paddingRight: sx(45),
    width: sx(822),
  },
  loginSwitchLine: {
    fontFamily: "Poppins_400Regular",
    fontWeight: "normal",
    fontSize: sf(29),
    lineHeight: sy(34),
    marginTop: sy(40),
  },
  logoutButton: {
    backgroundColor: "#e0f2f1",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  logoutText: {
    ...typography.button,
    color: "#0f766e",
  },
  muted: {
    ...typography.body,
    color: "#64748b",
    marginTop: 4,
  },
  nav: {
    backgroundColor: "#ffffff",
    borderTopColor: "rgba(16, 137, 121, 0.1)",
    borderTopWidth: 1,
    bottom: 0,
    flexDirection: "row",
    gap: 0,
    left: 0,
    paddingHorizontal: hsx(18),
    paddingTop: 4,
    position: "absolute",
    right: 0,
    shadowColor: "#0f172a",
    shadowOffset: { height: -4, width: 0 },
    shadowOpacity: 0.07,
    shadowRadius: hsf(14),
    elevation: 14,
  },
  navIconCircle: {
    alignItems: "center",
    borderRadius: 16,
    height: 32,
    justifyContent: "center",
    position: "relative",
    width: 46,
  },
  navProfileAttentionDot: {
    backgroundColor: "#d92d20",
    borderColor: "#ffffff",
    borderRadius: 5,
    borderWidth: 1.5,
    height: 10,
    position: "absolute",
    top: 2,
    right: 7,
    width: 10,
  },
  navItem: {
    alignItems: "center",
    borderRadius: 14,
    flex: 1,
    height: bottomNavBaseHeight - 5,
    justifyContent: "center",
    overflow: "hidden",
    paddingBottom: 0,
    paddingTop: 0,
  },
  navItemPressed: {
    backgroundColor: "rgba(201, 247, 233, 0.56)",
    opacity: 0.92,
  },
  navText: {
    ...typography.buttonSmall,
    color: "#6f8782",
    marginTop: 1,
  },
  navTextActive: {
    ...typography.semibold,
    color: "#109b88",
  },
  note: {
    ...typography.body,
    backgroundColor: "#fff7ed",
    borderRadius: 8,
    color: "#9a3412",
    marginTop: 12,
    padding: 12,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: "#15a99a",
    borderRadius: 19,
    marginTop: 14,
    minHeight: 70,
    justifyContent: "center",
    paddingVertical: 18,
    shadowColor: "#0f766e",
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.24,
    shadowRadius: 14,
  },
  primaryText: {
    ...typography.button,
    color: "#ffffff",
  },
  queueNo: {
    ...typography.headingSmall,
    color: "#0f766e",
  },
  queueEmptyCard: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 20,
    marginTop: 36,
    minHeight: 300,
    paddingHorizontal: 28,
    paddingVertical: 70,
    shadowColor: "#0f172a",
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.13,
    shadowRadius: 18,
  },
  queueEmptyIcon: {
    alignItems: "center",
    backgroundColor: "#e6fff7",
    borderRadius: 20,
    height: 70,
    justifyContent: "center",
    marginBottom: 26,
    width: 70,
  },
  queueEmptyIconText: {
    ...typography.emphasis,
    color: "#159b89",
    fontSize: 30,
  },
  queueEmptyText: {
    ...typography.bodySmall,
    color: "#7f8f8c",
    textAlign: "center",
  },
  queueEmptyTitle: {
    ...typography.section,
    color: "#173f3c",
    marginBottom: 12,
  },
  quickButton: {
    backgroundColor: "#ecfeff",
    borderColor: "#bae6fd",
    borderRadius: 8,
    borderWidth: 1,
    flexBasis: "48%",
    flexGrow: 1,
    padding: 14,
  },
  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: hsx(18),
  },
  quickText: {
    ...typography.button,
    color: "#155e75",
  },
  secondaryButton: {
    alignItems: "center",
    backgroundColor: "#e0f2f1",
    borderRadius: 8,
    flex: 1,
    paddingVertical: 11,
  },
  secondaryText: {
    ...typography.button,
    color: "#0f766e",
  },
  sectionTitle: {
    ...typography.section,
    color: "#0f172a",
    marginBottom: 10,
    marginTop: 6,
  },
  segment: {
    backgroundColor: "#f1f5f9",
    borderRadius: 8,
    flexDirection: "row",
    marginBottom: 12,
    padding: 4,
  },
  segmentActive: {
    backgroundColor: "#0f766e",
  },
  segmentItem: {
    alignItems: "center",
    borderRadius: 8,
    flex: 1,
    paddingVertical: 10,
  },
  segmentText: {
    ...typography.button,
    color: "#64748b",
  },
  segmentTextActive: {
    color: "#ffffff",
  },
  serviceGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 20,
  },
  serviceActive: {
    backgroundColor: "#0f8f82",
    borderColor: "#0f8f82",
  },
  serviceButton: {
    backgroundColor: "transparent",
    borderColor: "#d5e2df",
    borderRadius: 9,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  serviceText: {
    ...typography.buttonSmall,
    fontSize: 14,
    lineHeight: 20,
    width: "100%",
    color: "#365c52",
    textAlign: "center",
  },
  serviceTextActive: {
    color: "#ffffff",
  },
  stat: {
    backgroundColor: "#ffffff",
    borderColor: "#d9eee9",
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    padding: 13,
  },
  statLabel: {
    ...typography.bodySmall,
    color: "#64748b",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  statValue: {
    ...typography.headingSmall,
    color: "#0f766e",
  },
  textArea: {
    minHeight: 88,
    paddingTop: 11,
    textAlignVertical: "top",
  },
  timeButton: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#dce8e5",
    borderRadius: 14,
    borderWidth: 1,
    flexBasis: "30.8%",
    flexGrow: 1,
    justifyContent: "center",
    minHeight: 56,
    paddingHorizontal: 8,
  },
  timeButtonActive: {
    backgroundColor: "#e9fff8",
    borderColor: "#18a999",
  },
  timeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9,
    marginBottom: 16,
  },
  timeText: {
    ...typography.buttonSmall,
    color: "#7a8d89",
  },
  timeTextActive: {
    color: "#0f766e",
  },
  topBar: {
    ...headerDividerShadow,
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderBottomColor: "#d9eee9",
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 16,
  },
  topTitle: {
    ...typography.heading,
    ...typography.appBarFont,
    color: "#0f172a",
  },
  twoCols: {
    flexDirection: "row",
    gap: 10,
  },
  authBrandSmall: {
    fontFamily: "Poppins_600SemiBold",
    fontWeight: "normal",
    color: "#8b1e2d",
    fontSize: 11,
    letterSpacing: 2,
    marginBottom: 14,
    textAlign: "center",
  },
  avatar: {
    flexShrink: 0,
    alignItems: "center",
    backgroundColor: "transparent",
    height: homeAvatarSize,
    justifyContent: "center",
    width: homeAvatarSize,
  },
  avatarImage: {
    height: "100%",
    width: "100%",
  },
  avatarText: {
    ...typography.headingSmall,
    fontSize: 26,
    lineHeight: 32,
    includeFontPadding: false,
    textAlign: "center",
    color: "#0f8f82",
  },
  blueIcon: {
    backgroundColor: "#e8f6ff",
  },
  botAvatar: {
    alignItems: "center",
    backgroundColor: "#dcfce7",
    borderRadius: 8,
    height: 28,
    justifyContent: "center",
    marginRight: 8,
    width: 28,
  },
  botAvatarText: {
    ...typography.bodySmall,
    color: "#16a34a",
  },
  botBubble: {
    backgroundColor: "#12b76a",
    borderRadius: 8,
    maxWidth: "78%",
    padding: 10,
  },
  botLine: {
    alignItems: "flex-start",
    flexDirection: "row",
    marginBottom: 12,
  },
  botText: {
    ...typography.body,
    color: "#ffffff",
  },
  cameraDot: {
    alignItems: "center",
    backgroundColor: "#39bfa7",
    borderColor: "#ffffff",
    borderRadius: 8,
    borderWidth: 2,
    bottom: -2,
    height: 24,
    justifyContent: "center",
    position: "absolute",
    right: -2,
    width: 24,
  },
  cameraDotText: {
    ...typography.bodySmall,
    color: "#ffffff",
  },
  careCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    marginBottom: 20,
    overflow: "hidden",
    paddingBottom: 18,
    paddingHorizontal: 20,
    paddingTop: 18,
    position: "relative",
    shadowColor: "#0f172a",
    shadowOffset: { height: 10, width: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    width: "100%",
    elevation: 10,
  },
  careIcon: {
    alignItems: "center",
    backgroundColor: "#d9fbef",
    borderRadius: Math.round(homeCareIconSize * 0.24),
    height: homeCareIconSize,
    justifyContent: "center",
    marginBottom: 10,
    width: homeCareIconSize,
    shadowColor: "#0f766e",
    shadowOffset: { height: 4, width: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 9,
    elevation: 3,
  },
  careIconText: {
    ...typography.emphasis,
    color: "#208f7d",
    fontSize: 29,
  },
  careItem: {
    alignItems: "center",
    flex: 1,
    justifyContent: "flex-start",
    minHeight: Math.round(clamp(homeCardWidth * 0.27, 96, 118)),
    minWidth: 0,
    paddingHorizontal: 8,
  },
  careSplit: {
    alignItems: "center",
    flexDirection: "row",
    marginTop: 16,
  },
  careTitle: {
    ...typography.sectionLarge,
    color: "#173f3c",
    maxWidth: "100%",
  },
  careKicker: {
    ...typography.bodySmall,
    color: "#0f8f82",
    letterSpacing: 2,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  careLabel: {
    ...typography.bodySmall,
    color: "#7f9c98",
    textAlign: "center",
  },
  careValue: {
    ...typography.body,
    color: "#173f3c",
    marginTop: 4,
    minHeight: 40,
    textAlign: "center",
  },
  chatBack: {
    ...typography.button,
    color: "#ffffff",
  },
  chatBody: {
    backgroundColor: "#ffffff",
    flex: 1,
    padding: 14,
  },
  chatInput: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderTopColor: "#e2e8f0",
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 12,
  },
  chatMenu: {
    ...typography.button,
    color: "#ffffff",
  },
  chatName: {
    ...typography.body,
    color: "#ffffff",
  },
  chatPlaceholder: {
    color: "#94a3b8",
  },
  chatSend: {
    ...typography.button,
    color: "#12b76a",
  },
  chatShell: {
    backgroundColor: "#ffffff",
    borderRadius: 8,
    minHeight: 620,
    overflow: "hidden",
  },
  chatSub: {
    ...typography.bodySmall,
    color: "#d1fae5",
  },
  chatTop: {
    alignItems: "center",
    backgroundColor: "#12b76a",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 56,
    paddingHorizontal: 14,
  },
  chatHistoryError: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, padding: 8, backgroundColor: "#fff7ed" },
  chatHistoryErrorText: { ...typography.bodySmall, flex: 1, color: "#9a3412" },
  chatHistoryControl: { minHeight: 44, justifyContent: "center", padding: 8 },
  chatHistoryControlText: { ...typography.semibold, color: "#0d847b", fontSize: 13 },
  assistantScreen: {
    backgroundColor: "#ffffff",
    borderRadius: 0,
    minHeight: 0,
    overflow: "hidden",
    width: "100%",
  },
  assistantHeader: {
    alignItems: "center",
    backgroundColor: "#0d847b",
    flexDirection: "row",
    minHeight: tawkHeaderHeight,
    paddingHorizontal: 12,
    gap: 4,
  },
  assistantBackButton: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: 0,
    height: 44,
    justifyContent: "center",
    marginRight: 0,
    width: 44,
    borderWidth: 0,
  },
  assistantLanguageButton: { alignItems: "center", justifyContent: "center", minWidth: 44, minHeight: 44, paddingHorizontal: 0 },
  assistantLanguageFrame: { flexDirection: "row", alignItems: "center", justifyContent: "center", height: 32, paddingHorizontal: 7, gap: 5, borderWidth: 1, borderColor: "#ffffff", borderRadius: 6 },
  assistantLanguageText: { ...typography.semibold, color: "#ffffff", fontSize: 12, lineHeight: 17 },
  assistantHeaderPressed: { opacity: 0.8 },
  assistantHeaderAvatar: {
    alignItems: "center",
    backgroundColor: "#18b6a8",
    borderRadius: 17,
    height: 34,
    justifyContent: "center",
    marginRight: 10,
    width: 34,
  },
  assistantHeaderCopy: {
    flex: 1,
    flexShrink: 1,
  },
  assistantHeaderSubtitle: {
    ...typography.bodySmall,
    color: "#666666",
    marginTop: 2,
  },
  assistantHeaderTitle: {
    ...typography.section,
    fontFamily: "Inter_700Bold",
    color: "#ffffff",
    fontSize: 12,
    lineHeight: 17,
  },
  assistantBody: {
    backgroundColor: "#ffffff",
    flex: 1,
    minHeight: 0,
    overflow: "hidden",
    width: "100%",
  },
  assistantOpening: { flex: 1 },
  humanSupportBody: {
    backgroundColor: "#ffffff",
    flexGrow: 1,
    minHeight: 0,
    overflow: "hidden",
    width: "100%",
  },
  humanSupportPanel: {
    backgroundColor: "transparent",
    borderWidth: 0,
    shadowOpacity: 0,
    elevation: 0,
  },
  tawkBackButton: {
    alignItems: "center",
    backgroundColor: "#e8fff8",
    borderRadius: 17,
    height: 34,
    justifyContent: "center",
    marginRight: 10,
    width: 34,
  },
  assistantActionButton: {
    alignItems: "center",
    backgroundColor: "#0d847b",
    borderColor: "#0d847b",
    borderRadius: 0,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  assistantActionPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.98 }],
  },
  assistantActionText: {
    ...typography.button,
    color: "#ffffff",
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  assistantActionWrap: {
    alignItems: "stretch",
    flexDirection: "column",
    flexWrap: "nowrap",
    gap: 8,
    marginTop: 10,
    maxWidth: "100%",
    width: "100%",
    padding: 15,
    borderWidth: 1,
    borderColor: "#e2e2e2",
    borderRadius: 3,
  },
  assistantActionDisabled: { opacity: 0.65 },
  assistantBubble: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e2e2",
    borderRadius: 3,
    borderWidth: 1,
    maxWidth: "100%",
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  assistantComposer: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderTopColor: "#e2e2e2",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 6,
    paddingVertical: 0,
  },
  assistantInput: {
    ...typography.input,
    backgroundColor: "#ffffff",
    borderColor: "#d2f1eb",
    borderRadius: 0,
    borderWidth: 0,
    color: "#123b37",
    flex: 1,
    maxHeight: 92,
    minHeight: 36,
    lineHeight: 22,
    paddingHorizontal: 4,
    paddingVertical: 7,
    textAlignVertical: "top",
  },
  assistantLiveDot: {
    backgroundColor: "#16c784",
    borderRadius: 4,
    height: 8,
    marginRight: 5,
    width: 8,
  },
  assistantLivePill: {
    alignItems: "center",
    backgroundColor: "#e8fff8",
    borderRadius: 999,
    flexDirection: "row",
    marginLeft: "auto",
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  assistantLiveText: {
    ...typography.bodySmall,
    color: "#0f766e",
  },
  assistantMessageText: {
    ...typography.body,
    color: "#123b37",
    fontSize: 13,
    lineHeight: 22,
  },
  assistantMessageWrap: {
    alignItems: "flex-start",
    marginBottom: 10,
    width: "100%",
  },
  assistantMessageContent: { width: "100%", minWidth: 0 },
  assistantBotMessageWrap: {
    paddingLeft: 50,
  },
  assistantMessageAvatar: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  assistantProfileImage: {
    width: 40,
    height: 40,
  },
  assistantPatientAvatar: { position: "absolute", right: 0, top: 0, alignItems: "center", justifyContent: "center", width: 32, height: 32, borderRadius: 16, backgroundColor: "#0d847b" },
  assistantPatientAvatarText: { ...typography.semibold, color: "#ffffff", fontSize: 12, lineHeight: 16 },
  assistantPatientName: {
    ...typography.emphasis,

  },
  assistantTimestamp: {
    ...typography.bodySmall,
    color: "#617976",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
    marginHorizontal: 2,
  },
  assistantPatientTimestamp: { textAlign: "right" },
  assistantFeedback: { marginTop: 8, padding: 10, borderWidth: 1, borderColor: "#e2e2e2", borderRadius: 3 },
  assistantFeedbackText: { ...typography.bodySmall, color: "#123b37", fontSize: 12, lineHeight: 18, marginBottom: 6 },
  assistantFeedbackButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  assistantRatingButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, minWidth: 44, minHeight: 44, paddingHorizontal: 8, borderRadius: 3, borderWidth: 1, borderColor: "#cfe5e1", backgroundColor: "#ffffff" },
  assistantRatingText: { ...typography.semibold, color: "#0d847b", fontSize: 12, lineHeight: 17 },
  assistantRatingSelected: { backgroundColor: "#eaf7f5", borderColor: "#0d847b" },
  assistantRatingDisabled: { opacity: 0.55 },
  assistantTopicsLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 46,
    paddingVertical: 12,
  },
  assistantMessages: {
    backgroundColor: "#ffffff",
    flex: 1,
  },
  assistantMessagesContent: {
    paddingBottom: 12,
    paddingHorizontal: 10,
    paddingTop: 10,
  },
  assistantPatientBubble: {
    backgroundColor: "#eaf7f5",
    borderColor: "#cfe5e1",
    maxWidth: "100%",
  },
  assistantPatientText: {
    color: "#123b37",
  },
  assistantPatientWrap: {
    alignItems: "flex-end",
    paddingLeft: 50,
    paddingRight: 40,
  },
  assistantSendButton: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 0,
    height: 44,
    justifyContent: "center",
    width: 44,
    borderColor: "#dddddd",
    borderWidth: 0,
  },
  assistantSendButtonDisabled: {
    backgroundColor: "#ffffff",
    borderColor: "#dddddd",
  },
  assistantShell: {
    backgroundColor: "#ffffff",
  },
  assistantStaffButton: {
    backgroundColor: "#0d847b",
    borderColor: "#0d847b",
  },
  assistantStaffButtonText: {
    color: "#ffffff",
  },
  assistantSystemBubble: {
    alignSelf: "center",
    backgroundColor: "#ffffff",
    borderColor: "#dbeeea",
    borderRadius: 0,
    maxWidth: "92%",
  },
  assistantSystemText: {
    ...typography.bodySmall,
    color: "#526f6a",
    textAlign: "center",
  },
  tawkError: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  tawkErrorText: {
    ...typography.bodySmall,
    color: "#64748b",
    marginTop: 8,
    textAlign: "center",
  },
  tawkErrorTitle: {
    ...typography.section,
    color: "#173f3c",
    marginTop: 16,
  },
  tawkHeader: {
    ...headerDividerShadow,
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderBottomColor: "#d9eee9",
    borderBottomWidth: 1,
    flexDirection: "row",
    minHeight: tawkHeaderHeight,
    paddingHorizontal: 16,
  },
  tawkHeaderCopy: {
    flexShrink: 1,
  },
  tawkLoading: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.92)",
    bottom: 0,
    justifyContent: "center",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
  tawkLoadingText: {
    ...typography.bodySmall,
    color: "#607d78",
    marginTop: 12,
  },
  tawkRetryButton: {
    alignItems: "center",
    backgroundColor: "#18b6a8",
    borderRadius: 18,
    marginTop: 20,
    minHeight: 46,
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  tawkRetryText: {
    ...typography.button,
    color: "#ffffff",
  },
  tawkModalRoot: {
    flex: 1,
  },
  tawkBubblePanel: {
    backgroundColor: "#ffffff",
    borderColor: "#cbf2e9",
    borderRadius: 0,
    borderWidth: 1,
    overflow: "hidden",
    position: "absolute",
    right: tawkBubbleSideInset,
    shadowColor: "#0f172a",
    shadowOffset: { height: 12, width: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 22,
    width: tawkBubbleWidth,
    zIndex: 30,
    elevation: 20,
  },
  tawkScreen: {
    backgroundColor: "#ffffff",
    borderRadius: 0,
    minHeight: 0,
    overflow: "hidden",
    shadowColor: "transparent",
    shadowOffset: { height: 0, width: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    width: "100%",
    elevation: 0,
  },
  tawkSubtitle: {
    ...typography.bodySmall,
    color: "#6f8782",
    marginTop: 2,
  },
  tawkTitle: {
    ...typography.section,
    ...typography.appBarFont,
    color: "#173f3c",
  },
  tawkWebView: {
    backgroundColor: "#ffffff",
    flex: 1,
  },
  tawkWebViewShell: {
    backgroundColor: "#ffffff",
    flex: 1,
    minHeight: 0,
    overflow: "hidden",
    width: "100%",
  },
  typingBubble: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#d9eee9",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  divider: {
    backgroundColor: "#e2e8f0",
    height: Math.round(clamp(homeCardWidth * 0.32, 110, 136)),
    width: Math.max(1, hsx(2)),
  },
  floatingChat: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: 42,
    bottom: 108,
    height: 86,
    justifyContent: "center",
    position: "absolute",
    right: 10,
    shadowColor: "#0f172a",
    shadowOffset: { height: 6, width: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    width: 86,
  },
  floatingChatImage: {
    height: 86,
    width: 86,
  },
  floatingChatText: {
    ...typography.emphasis,
    color: "#ffffff",
    fontSize: 22,
  },
  greenDot: {
    flexShrink: 0,
    backgroundColor: "#119985",
    borderRadius: 5,
    height: 10,
    marginRight: 10,
    width: 10,
  },
  closedDot: { backgroundColor: "#94a3b8", borderRadius: 5, height: 10, width: 10 },
  greetingCopy: {
    flex: 1,
    minWidth: 0,
  },
  greetingMuted: {
    ...typography.bodySmall,
    color: "#52756f",
  },
  greetingName: {
    ...typography.heading,
    color: "#173f3c",
    fontSize: 24,
    lineHeight: 31,
  },
  greetingPatientId: { ...typography.bodySmall, color: "#52756f", fontSize: 12, lineHeight: 18, marginTop: 2, flexShrink: 1 },
  greetingRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    marginBottom: 0,
    minHeight: Math.round(homeGreetingArtworkSize * 0.72),
    overflow: "hidden",
    position: "relative",
    width: "100%",
  },
  greetingRowCompact: { marginBottom: 0, minHeight: 78 },
  homeMedicalDecor: {
    height: homeGreetingArtworkSize,
    position: "absolute",
    right: 0,
    top: -4,
    width: homeGreetingArtworkSize,
    zIndex: 0,
  },
  homeMedicalDecorCompact: { height: 116, width: 116 },
  homeMedicalDecorImage: { height: "100%", opacity: 0.55, width: "100%" },
  homeAvatarCompact: { height: 54, width: 54 },
  headerActions: {
    alignItems: "center",
    flexDirection: "row",
    gap: 9,
    marginLeft: "auto",
  },
  headerActionButton: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#bde5db",
    borderRadius: 14,
    borderWidth: 1,
    height: homeHeaderButtonSize,
    justifyContent: "center",
    position: "relative",
    width: homeHeaderButtonSize,
  },
  headerIcon: {
    ...typography.emphasis,
    backgroundColor: "#ffffff",
    borderColor: "#dcefeb",
    borderRadius: 20,
    borderWidth: 1,
    color: "#0f766e",
    fontSize: 26,
    minHeight: 62,
    minWidth: 62,
    overflow: "hidden",
    paddingHorizontal: 14,
    paddingVertical: 14,
    textAlign: "center",
  },
  headerLogoImage: {
    height: homeHeaderLogoHeight,
    maxWidth: "58%",
    width: homeHeaderLogoWidth,
  },
  headerHelpButton: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#bde5db",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    height: homeHeaderButtonSize,
    justifyContent: "center",
    minWidth: homeHeaderHelpWidth,
    paddingHorizontal: 14,
  },
  headerHelpText: {
    ...typography.button,
    color: "#0f8f82",
  },
  helpCard: {
    backgroundColor: "#ffffff",
    borderColor: "#d5e9e2",
    borderWidth: 1,
    borderRadius: 22,
    minHeight: homeHelpCardHeight,
    marginRight: helpCardGap,
    overflow: "hidden",
    padding: 18,
    position: "relative",
    width: helpCardWidth,
  },
  helpCardLast: {
    marginRight: 0,
  },
  helpCardGhostIcon: {
    bottom: -18,
    opacity: 1,
    position: "absolute",
    right: -18,
  },
  helpCardIcon: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.68)",
    borderRadius: 17,
    height: homeHelpCardIconSize,
    justifyContent: "center",
    marginBottom: 18,
    width: homeHelpCardIconSize,
  },
  helpCardIconText: {
    ...typography.emphasis,
    color: "#168675",
    fontSize: 22,
  },
  helpCardText: {
    ...typography.bodySmall,
    color: "#33504b",
    marginTop: 4,
  },
  helpCardTitle: {
    ...typography.section,
    color: "#173f3c",
  },
  helpCarousel: {
    width: "100%",
  },
  helpSectionRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  helpSectionText: {
    flex: 1,
    paddingRight: 14,
  },
  viewAllPill: {
    alignItems: "center",
    flexDirection: "row",
    paddingTop: 5,
  },
  viewAllText: {
    ...typography.button,
    color: "#168675",
  },
  helpPill: {
    ...typography.body,
    backgroundColor: "#ffffff",
    borderColor: "#dcefeb",
    borderRadius: 20,
    borderWidth: 1,
    color: "#0f766e",
    minHeight: 62,
    overflow: "hidden",
    paddingHorizontal: 18,
    paddingVertical: 18,
  },
  homeHeader: {
    ...headerDividerShadow,
    alignItems: "center",
    borderBottomColor: "#a9dfd3",
    borderBottomWidth: 1,
    flexDirection: "row",
    marginBottom: 14,
    marginTop: 4,
    paddingBottom: 10,
    width: "100%",
  },
  homeHeaderCompact: { marginBottom: 10, paddingBottom: 8 },
  homeScreen: {
    alignSelf: "center",
    maxWidth: 560,
    width: homeCardWidth,
  },
  notificationDot: {
    backgroundColor: "#ef4444",
    borderColor: "#ffffff",
    borderRadius: 11,
    borderWidth: 2,
    height: 22,
    minWidth: 22,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
    right: -4,
    top: -4,
  },
  notificationBadgeText: {
    ...typography.semibold,
    color: "#ffffff",
    fontSize: 10,
    lineHeight: 14,
    includeFontPadding: false,
    textAlign: "center",
  },
  notificationActionButton: {
    alignItems: "center",
    backgroundColor: "#ecfdf5",
    borderColor: "#bceee5",
    borderRadius: 17,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 14,
  },
  notificationActionDisabled: {
    opacity: 0.45,
  },
  notificationActionPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.985 }],
  },
  notificationActionText: {
    ...typography.button,
    color: "#0f766e",
  },
  notificationAppPage: {
    backgroundColor: "#ffffff",
  },
  notificationActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 14,
  },
  notificationBackButton: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: 16,
    height: 38,
    justifyContent: "center",
    marginRight: 8,
    width: 38,
  },
  notificationBackButtonPressed: {
    opacity: 0.55,
  },
  notificationCard: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#d7f0e9",
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    marginBottom: 13,
    minHeight: 102,
    overflow: "hidden",
    paddingHorizontal: 16,
    paddingLeft: 18,
    paddingVertical: 15,
    position: "relative",
    shadowColor: "#0f766e",
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  notificationCardAccent: {
    bottom: 16,
    borderRadius: 999,
    left: 0,
    position: "absolute",
    top: 16,
    width: 5,
  },
  notificationCardPressed: {
    opacity: 0.74,
    transform: [{ scale: 0.995 }],
  },
  notificationCardTitle: {
    ...typography.section,
    color: "#082f2c",
    flex: 1,
  },
  notificationCategoryChip: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.68)",
    borderColor: "rgba(15,143,130,0.12)",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 46,
    paddingHorizontal: 10,
    paddingRight: 12,
  },
  notificationCategoryChipSelected: {
    backgroundColor: "#ffffff",
    borderColor: "#96e8dc",
    shadowColor: "#0f766e",
    shadowOffset: { height: 5, width: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  notificationCategoryCount: {
    alignItems: "center",
    backgroundColor: "#dff7ef",
    borderRadius: 999,
    justifyContent: "center",
    marginLeft: 8,
    minWidth: 24,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  notificationCategoryCountSelected: {
    backgroundColor: "#0f8f82",
  },
  notificationCategoryCountText: {
    ...typography.bodySmall,
    color: "#0f766e",
  },
  notificationCategoryCountTextSelected: {
    color: "#ffffff",
  },
  notificationCategoryIcon: {
    alignItems: "center",
    borderRadius: 15,
    height: 30,
    justifyContent: "center",
    marginRight: 8,
    width: 30,
  },
  notificationCategoryList: {
    gap: 10,
    paddingRight: 8,
    paddingVertical: 18,
  },
  notificationCategoryText: {
    ...typography.buttonSmall,
    color: "#476660",
    textAlign: "center",
  },
  notificationCategoryTextSelected: {
    ...typography.semibold,
    color: "#082f2c",
  },
  notificationCategoryTag: {
    ...typography.bodySmall,

  },
  notificationChevron: {
    marginLeft: 10,
  },
  notificationCopy: {
    flex: 1,
    minWidth: 0,
  },
  notificationContent: {
    backgroundColor: "#ffffff",
    paddingHorizontal: 0,
    paddingTop: Math.round(clamp(SCREEN.height * 0.01, 8, 14)),
  },
  privacyPolicyContent: {
    backgroundColor: "#ffffff",
    flexGrow: 1,
    padding: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  notificationDangerAction: {
    backgroundColor: "#fff7f7",
    borderColor: "#fed7d7",
  },
  notificationDangerText: {
    ...typography.button,
    color: "#dc2626",
  },
  notificationEmptyCopy: {
    ...typography.body,
    color: "#8c949b",
    textAlign: "center",
  },
  notificationEmptyIcon: {
    alignItems: "center",
    backgroundColor: "transparent",
    height: 56,
    justifyContent: "center",
    marginBottom: 18,
    width: 56,
  },
  notificationEmptyPanel: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 32,
    shadowColor: "#000000",
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.07,
    shadowRadius: 16,
    width: "100%",
    elevation: 3,
  },
  notificationEmptyState: {
    alignItems: "center",
    paddingHorizontal: 28,
    paddingTop: Math.round(clamp(SCREEN.height * 0.1, 72, 120)),
  },
  notificationEmptyTitle: {
    ...typography.section,
    color: "#2f3439",
    marginBottom: 8,
    textAlign: "center",
  },
  notificationHero: {
    backgroundColor: "transparent",
    borderWidth: 0,
    marginBottom: 0,
    paddingTop: 10,
    shadowColor: "transparent",
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  notificationHeroTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "flex-start",
    marginBottom: 34,
    minHeight: 44,
  },
  patientSectionHeader: {
    ...headerDividerShadow,
    backgroundColor: "#ffffff",
    borderBottomColor: "#d9e5e1",
    borderBottomWidth: 1,
  },
  mintSectionHeader: {
    backgroundColor: "#c9f7e9",
    borderBottomColor: "transparent",
    borderBottomWidth: 0,
  },
  notificationHeader: {
    alignItems: "center",
    flexDirection: "row",
    minHeight: 54,
    paddingHorizontal: Math.round(clamp(SCREEN.width * 0.043, 16, 20)),
    paddingTop: 2,
  },
  bookAppointmentHeader: { ...headerDividerShadow, alignItems: "center", flexShrink: 0, minHeight: 70, backgroundColor: "#c9f7e9", paddingHorizontal: 18, paddingLeft: 26, paddingTop: 24, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: "#abdace" },
  bookAppointmentHeaderCopy: { flex: 1, minWidth: 0, maxWidth: 560 },
  medicalHistoryHeader: { ...headerDividerShadow, alignItems: "center", borderBottomColor: "#abdace", borderBottomWidth: 1, flexShrink: 0, minHeight: 64, paddingHorizontal: 18, paddingBottom: 10, paddingTop: 10 },
  medicalHistoryHeaderBack: { alignSelf: "center", flexShrink: 0, height: 44, width: 44 },
  medicalHistoryHeaderCopy: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center" },
  medicalHistoryHeaderTitle: { ...typography.medicalPageTitle, minWidth: 0, flexShrink: 1, includeFontPadding: false, textAlign: "left", textAlignVertical: "center" },
  recordLandingHeader: { ...headerDividerShadow, alignItems: "center", borderBottomColor: "#abdace", borderBottomWidth: 1, flexShrink: 0, minHeight: 70, paddingHorizontal: 18, paddingLeft: 26, paddingTop: 24, paddingBottom: 14 },
  recordLandingHeaderTitle: { ...typography.medicalPageTitle, flex: 1, minWidth: 0, textAlign: "left" },
  notificationMailboxCard: {
    backgroundColor: "#ffffff",
    borderColor: "#f1f2f4",
    borderRadius: 10,
    borderWidth: 1,
    minHeight: 154,
    overflow: "hidden",
    paddingHorizontal: 18,
    paddingVertical: 18,
    position: "relative",
    shadowColor: "#000000",
    shadowOffset: { height: 7, width: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    width: "47%",
    elevation: 4,
  },
  notificationMailboxCardSelected: {
    borderColor: "#aeece4",
    shadowColor: "#0f8f82",
    shadowOpacity: 0.12,
  },
  notificationMailboxCount: {
    alignItems: "center",
    backgroundColor: "#f2f5f5",
    borderRadius: 999,
    justifyContent: "center",
    minWidth: 25,
    paddingHorizontal: 7,
    paddingVertical: 3,
    position: "absolute",
    right: 12,
    top: 12,
  },
  notificationMailboxCountSelected: {
    backgroundColor: "#0f8f82",
  },
  notificationMailboxCountText: {
    ...typography.bodySmall,
    color: "#7d8588",
  },
  notificationMailboxCountTextSelected: {
    color: "#ffffff",
  },
  notificationMailboxDescription: {
    ...typography.bodySmall,
    color: "#8a8f95",
    marginTop: 7,
  },
  notificationMailboxGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
    justifyContent: "space-between",
  },
  notificationMailboxIcon: {
    alignItems: "center",
    borderRadius: 9,
    height: 38,
    justifyContent: "center",
    marginBottom: 18,
    width: 38,
  },
  notificationMailboxTitle: {
    ...typography.section,
    color: "#54575d",
  },
  notificationMailboxTitleSelected: {
    color: "#123b38",
  },
  notificationIconCircle: {
    alignItems: "center",
    borderRadius: 18,
    height: 48,
    justifyContent: "center",
    marginRight: 13,
    width: 48,
  },
  notificationMessage: {
    ...typography.bodySmall,
    color: "#476660",
    marginTop: 5,
  },
  notificationMetaDot: {
    backgroundColor: "#a6c7c1",
    borderRadius: 2,
    height: 4,
    width: 4,
  },
  notificationMetaRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 7,
    marginTop: 9,
  },
  notificationClearIconButton: {
    alignItems: "center",
    borderRadius: 18,
    height: 34,
    justifyContent: "center",
    marginLeft: 6,
    width: 34,
  },
  notificationMarkButton: {
    borderRadius: 12,
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  notificationRecentList: { gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  notificationRowTop: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  notificationScreen: {
    alignSelf: "center",
    backgroundColor: "#f2fbf8",
    maxWidth: 560,
    minHeight: SCREEN.height * 0.8,
    paddingBottom: 18,
    width: "100%",
  },
  notificationSectionMeta: {
    ...typography.body,
    color: "#0f766e",
  },
  notificationSectionMetaDisabled: {
    color: "#a8b0b7",
  },
  notificationSectionRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 46,
    paddingHorizontal: Math.round(clamp(SCREEN.width * 0.043, 16, 20)),
    paddingTop: Math.round(clamp(SCREEN.height * 0.018, 14, 22)),
  },
  notificationSectionDivider: {
    backgroundColor: "#eef0f2",
    height: StyleSheet.hairlineWidth,
    marginTop: 10,
    width: "100%",
  },
  notificationSectionTitle: {
    ...typography.section,
    color: "#2f3439",
    flex: 1,
    paddingRight: 12,
  },
  notificationSectionActions: {
    alignItems: "center",
    flexDirection: "row",
  },
  notificationTime: {
    ...typography.bodySmall,
    color: "#809f99",
  },
  notificationTitle: {
    ...typography.heading,
    ...typography.appBarFont,
    color: "#111827",
    flexShrink: 1,
  },
  privacyPolicyHeaderTitle: {
    ...typography.medicalPageTitle, flex: 1, minWidth: 0,
  },
  smpeFormHeader: { ...headerDividerShadow, borderBottomColor: "#abdace", borderBottomWidth: 1, flexShrink: 0 },
  smpeHeaderTitle: { ...typography.medicalPageTitle, flex: 1, minWidth: 0 },
  appointmentScheduleHeader: { ...headerDividerShadow, borderBottomColor: "#abdace", borderBottomWidth: 1, flexShrink: 0 },
  appointmentScheduleHeaderTitle: { fontSize: 22, lineHeight: 30, minWidth: 0 },
  bookAppointmentHeaderTitle: { fontSize: 24, lineHeight: 32, minWidth: 0, textAlign: "left" },
  notificationUnreadCard: {
    borderColor: "#99f6e4",
    shadowOpacity: 0.12,
  },
  notificationUnreadPill: {
    alignItems: "center",
    backgroundColor: "#14b8a6",
    borderRadius: 999,
    justifyContent: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  notificationUnreadPillText: {
    ...typography.bodySmall,
    color: "#ffffff",
  },
  notificationUpdateCopy: {
    flex: 1,
    minWidth: 0,
  },
  notificationUpdateIcon: {
    alignItems: "center",
    borderRadius: 13,
    height: Math.round(clamp(SCREEN.width * 0.102, 38, 42)),
    justifyContent: "center",
    marginRight: Math.round(clamp(SCREEN.width * 0.033, 12, 14)),
    position: "relative",
    width: Math.round(clamp(SCREEN.width * 0.102, 38, 42)),
  },
  notificationUpdateMessage: {
    ...typography.body,
    color: "#8c949b",
    marginTop: 4,
  },
  notificationUpdateRow: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#d6eae4",
    borderWidth: 1,
    borderRadius: 16,
    flexDirection: "row",
    minHeight: Math.round(clamp(SCREEN.height * 0.055, 80, 90)),
    paddingHorizontal: Math.round(clamp(SCREEN.width * 0.043, 16, 20)),
    paddingVertical: 14,
  },
  notificationUpdateRowPressed: {
    backgroundColor: "#e6f6ef",
  },
  notificationUpdateRowUnread: {
    backgroundColor: "#e8f9f2",
    borderColor: "#afdcca",
  },
  notificationUpdateTime: {
    ...typography.bodySmall,
    color: "#55726b",
    marginLeft: 8,
    minWidth: 58,
    textAlign: "right",
  },
  notificationUpdateTitle: {
    ...typography.section,
    color: "#40464d",
    flex: 1,
  },
  notificationUpdateTitleRow: {
    alignItems: "center",
    flexDirection: "row",
    minWidth: 0,
  },
  notificationUpdateTitleUnread: {
    ...typography.semibold,
    color: "#252a31",
  },
  notificationUpdateUnreadDot: {
    backgroundColor: "#ef4444",
    borderColor: "#ffffff",
    borderRadius: 5,
    borderWidth: 1,
    height: 10,
    position: "absolute",
    right: -2,
    top: -2,
    width: 10,
  },
  menuRow: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.96)",
    flexDirection: "row",
    minHeight: 60,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  menuRowTrailing: {
    alignItems: "center",
    flexDirection: "row",
    gap: 9,
  },
  menuAttentionDot: {
    backgroundColor: "#d92d20",
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  menuRowDivider: {
    borderBottomColor: "#e7f3ef",
    borderBottomWidth: 1,
  },
  menuRowPressed: {
    opacity: 0.68,
  },
  menuText: {
    ...typography.button,
    color: "#082f2c",
    flex: 1,
  },
  miniLogo: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#dcefeb",
    borderRadius: 18,
    borderWidth: 1,
    height: 62,
    justifyContent: "center",
    marginRight: 14,
    overflow: "hidden",
    width: 62,
  },
  miniLogoImage: {
    height: 54,
    width: 54,
  },
  miniLogoText: {
    ...typography.semibold,
    color: "#0f766e",
  },
  openPill: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "#e9f8f3",
    borderColor: "#a9ded2",
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "center",
    marginBottom: 18,
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 9,
    width: "100%",
    shadowColor: "#0f172a",
    shadowOffset: { height: 4, width: 0 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  openPillCompact: { marginBottom: 10, paddingVertical: 8 },
  openPillClosed: {
    backgroundColor: "#f1f5f9",
    borderColor: "#cbd5e1",
  },
  openText: {
    ...typography.bodySmall,
    color: "#0d695d",
    flexShrink: 1,
    minWidth: 0,
    textAlign: "center",
  },
  openTextClosed: {
    color: "#64748b",
  },
  otpInput: {
    ...typography.headingSmall,
    backgroundColor: "#ffffff",
    borderColor: "#99f6e4",
    borderRadius: 8,
    borderWidth: 1,
    color: "#0f766e",
    letterSpacing: 10,
    marginVertical: 16,
    minHeight: 58,
    textAlign: "center",
  },
  otpBox: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#d3e9e5",
    borderRadius: sx(26),
    borderWidth: Math.max(1, sx(2)),
    height: sy(146),
    justifyContent: "center",
    shadowColor: "#0f172a",
    shadowOffset: { height: sy(6), width: 0 },
    shadowOpacity: 0.08,
    shadowRadius: sf(10),
    width: sx(96),
  },
  otpBoxActive: {
    borderColor: "#159b89",
    borderWidth: Math.max(2, sx(4)),
  },
  otpBoxRow: {
    flexDirection: "row",
    gap: sx(15),
    justifyContent: "center",
    marginBottom: sy(60),
    marginTop: sy(48),
  },
  otpBoxText: {
    color: "#173f3c",
    fontSize: sf(44),
    fontWeight: "600",
    lineHeight: sy(56),
  },
  otpButton: {
    marginTop: 0,
    width: sx(704),
  },
  otpCard: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "rgba(246,255,252,0.9)",
    borderColor: "rgba(255,255,255,0.95)",
    borderRadius: sx(40),
    borderWidth: Math.max(1, sx(1)),
    minHeight: sy(1415),
    paddingBottom: sy(48),
    paddingHorizontal: sx(52),
    paddingTop: sy(58),
    shadowColor: "#0f172a",
    shadowOffset: { height: sy(16), width: 0 },
    shadowOpacity: 0.13,
    shadowRadius: sf(24),
    width: sx(812),
  },
  otpEmail: {
    color: "#0c302d",
    fontSize: sf(33),
    fontWeight: "600",
    lineHeight: sy(46),
    marginTop: sy(18),
    textAlign: "center",
  },
  otpExpires: {
    color: "#0c302d",
    fontSize: sf(33),
    lineHeight: sy(48),
    marginBottom: sy(46),
    marginTop: 0,
    textAlign: "center",
  },
  otpFooter: {
    color: "#6e8782",
    fontSize: sf(22),
    fontWeight: "400",
    lineHeight: sy(30),
    marginTop: sy(48),
    textAlign: "center",
  },
  otpHiddenInput: {
    height: 1,
    opacity: 0,
    width: 1,
  },
  otpInstruction: {
    color: "#0c302d",
    fontSize: sf(31),
    fontWeight: "400",
    lineHeight: sy(46),
    marginTop: sy(34),
    textAlign: "center",
  },
  otpLogoImage: {
    height: sy(135),
    width: sx(538),
  },
  otpSender: {
    color: "#6e8782",
    fontSize: sf(27),
    lineHeight: sy(42),
    marginTop: sy(42),
    textAlign: "center",
  },
  otpSuccess: {
    color: "#159b89",
    fontSize: sf(27),
    lineHeight: sy(42),
    marginBottom: sy(52),
    textAlign: "center",
  },
  profileAppPage: {
    backgroundColor: "#c9f7e9",
  },
  privacyPolicyAppPage: {
    backgroundColor: "#ffffff",
  },
  privacyPolicyPage: {
    backgroundColor: "#ffffff",
    paddingBottom: 30,
    paddingTop: 12,
  },
  privacyPolicyFixedHeader: {
    flexShrink: 0,
    minHeight: 70,
    paddingVertical: 7,
  },
  privacyBrandRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    minHeight: 88,
    marginBottom: 8,
  },
  privacyBrandLogo: {
    flexShrink: 0,
    height: 88,
    width: 88,
  },
  privacyPolicyTitle: {
    ...typography.medicalPageTitle,
    flex: 1,
    minWidth: 0,
    textAlign: "left",
  },
  privacyPolicyLead: {
    color: "#44516a",
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 24,
    marginTop: 7,
  },
  privacyPolicyRule: {
    backgroundColor: "#d9dde5",
    height: 1,
    marginBottom: 28,
    marginTop: 28,
    width: "100%",
  },
  privacyPolicySection: {
    marginBottom: 26,
  },
  privacySectionHeadingRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
  },
  privacySectionBullet: {
    backgroundColor: "#0f8f82",
    borderRadius: 4,
    height: 7,
    marginTop: 8,
    width: 7,
  },
  privacySectionHeading: {
    color: "#0f766e",
    flex: 1,
    fontFamily: "Poppins_600SemiBold",
    fontSize: 16,
    lineHeight: 24,
    textTransform: "uppercase",
  },
  privacySectionBody: {
    color: "#3f4b63",
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 23,
    marginTop: 10,
    paddingLeft: 17,
  },
  privacyListItem: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
    marginTop: 9,
    paddingLeft: 18,
  },
  privacyListBullet: {
    backgroundColor: "#0f8f82",
    borderRadius: 3,
    height: 5,
    marginTop: 8,
    width: 5,
  },
  privacyListText: {
    color: "#3f4b63",
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    flex: 1,
    lineHeight: 22,
  },
  privacyUpdated: {
    color: "#64748b",
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 14,
    paddingLeft: 17,
  },
  legalNoticeUpdated: { paddingLeft: 0, marginTop: 10 },
  legalNoticeLink: { alignSelf: "stretch", justifyContent: "center", minHeight: 44, paddingLeft: 17, paddingVertical: 8 },
  legalNoticeLinkText: { ...typography.bodySmall, color: "#0f766e", fontSize: 14, lineHeight: 22, textDecorationLine: "underline", flexShrink: 1 },
  profileAvatar: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: profileAvatarSize / 2,
    borderWidth: 0,
    height: profileAvatarSize,
    justifyContent: "center",
    marginBottom: 18,
    position: "relative",
    shadowOpacity: 0,
    width: profileAvatarSize,
    elevation: 0,
  },
  profileAvatarImage: {
    borderRadius: profileAvatarSize / 2,
    height: "100%",
    width: "100%",
  },
  profileAvatarText: {
    ...typography.headingSmall,
    color: "#082f2c",
    fontSize: 34,
    lineHeight: 42,
  },
  profilePhotoPressed: {
    opacity: 0.82,
  },
  profilePhotoActions: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "center",
    marginTop: 16,
  },
  profilePhotoButton: {
    alignItems: "center",
    borderRadius: 18,
    minHeight: 42,
    minWidth: 116,
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  profilePhotoButtonPressed: {
    opacity: 0.72,
  },
  profilePhotoDangerButton: {
    backgroundColor: "#fff1f2",
    borderColor: "#fecdd3",
    borderWidth: 1,
  },
  profilePhotoDangerText: {
    ...typography.button,
    color: "#dc2626",
  },
  profilePhotoLoading: {
    alignItems: "center",
    backgroundColor: "rgba(8, 47, 44, 0.42)",
    borderRadius: profileAvatarSize / 2,
    bottom: 0,
    justifyContent: "center",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
  profilePhotoPrimaryButton: {
    backgroundColor: "#18b6a8",
  },
  profilePhotoPrimaryText: {
    ...typography.button,
    color: "#ffffff",
  },
  profilePhotoSoftButton: {
    backgroundColor: "#e8fff8",
    borderColor: "#c8f3e8",
    borderWidth: 1,
  },
  profilePhotoSavingButton: {
    flexDirection: "row",
    gap: 8,
  },
  profilePhotoSoftText: {
    ...typography.button,
    color: "#0f8f82",
  },
  profileCameraBadge: {
    alignItems: "center",
    backgroundColor: "#0f8f82",
    borderColor: "#ffffff",
    borderRadius: profileCameraSize / 2,
    borderWidth: 4,
    bottom: 8,
    height: profileCameraSize,
    justifyContent: "center",
    position: "absolute",
    right: 4,
    width: profileCameraSize,
  },
  profileHero: {
    alignItems: "center",
    paddingBottom: 32,
    paddingHorizontal: 20,
    paddingTop: 48,
  },
  profileMenuGroup: {
    backgroundColor: "rgba(255,255,255,0.94)",
    borderColor: "rgba(255,255,255,0.84)",
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 26,
    overflow: "hidden",
    paddingHorizontal: 0,
    shadowColor: "#0f172a",
    shadowOffset: { height: 10, width: 0 },
    shadowOpacity: 0.07,
    shadowRadius: 20,
    elevation: 4,
  },
  profileMobile: {
    ...typography.body,
    color: "#6b8f89",
    marginTop: 10,
    maxWidth: "100%",
  },
  profileName: {
    ...typography.heading,
    color: "#082f2c",
    maxWidth: "100%",
  },
  profilePanel: {
    backgroundColor: "rgba(255,255,255,0.95)",
    borderColor: "rgba(255,255,255,0.84)",
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 26,
    padding: 20,
    shadowColor: "#0f172a",
    shadowOffset: { height: 10, width: 0 },
    shadowOpacity: 0.07,
    shadowRadius: 20,
    elevation: 4,
  },
  profilePanelText: {
    ...typography.body,
    color: "#6b8f89",
    marginTop: 8,
  },
  profilePanelTitle: {
    ...typography.section,
    color: "#082f2c",
    marginBottom: 12,
  },
  profileContent: {
    paddingHorizontal: Math.max(18, homeSideMargin),
    paddingTop: 0,
  },
  profileDetailsAddressTitle: {
    marginTop: 22,
  },
  profileDetailsFixedHeader: { ...headerDividerShadow, flexShrink: 0, minHeight: 54, borderBottomWidth: 1, borderBottomColor: "#abdace" },
  profileDetailsFixedTitle: { ...typography.medicalPageTitle, flex: 1, minWidth: 0 },
  profileDetailsHeader: { marginBottom: 14, paddingHorizontal: 0 },
  profileDetailsCard: {
    backgroundColor: "transparent",
    borderColor: "transparent",
    borderRadius: 24,
    borderWidth: 0,
    marginBottom: 24,
    padding: 0,
    shadowColor: "transparent",
    shadowOffset: { height: 0, width: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  profileDetailsError: {
    ...typography.bodySmall,
    color: "#b42318",
    marginTop: 12,
  },
  profileDetailsFieldError: {
    ...typography.bodySmall,
    color: "#b42318",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  profileDetailsField: {
    marginBottom: 14,
  },
  profileDetailsFloatingField: {
    marginBottom: 14,
    position: "relative",
  },
  profileDetailsFloatingInput: {
    backgroundColor: "#ffffff",
    borderColor: "#badfd6",
    borderRadius: 12,
    height: 60,
    minHeight: 60,
    paddingBottom: 4,
    paddingTop: 24,
    textAlignVertical: "top",
  },
  profileDetailsFloatingSelect: {
    borderRadius: 12,
    height: 60,
    minHeight: 60,
    paddingTop: 14,
  },
  profileDetailsFloatingLabel: {
    color: "#5c7771",
    lineHeight: 18,
    paddingHorizontal: 1,
    position: "absolute",
    zIndex: 1,
  },
  profileDetailsFloatingLabelRaised: {
    backgroundColor: "#ffffff",
    color: "#0f766e",
    paddingHorizontal: 3,
  },
  profileDetailsInputError: {
    borderColor: "#d92d20",
    borderWidth: 1.5,
  },
  profileDetailsLocationError: {
    ...typography.bodySmall,
    color: "#8a5a10",
    lineHeight: 19,
    marginTop: 8,
  },
  profileDetailsPostalHint: { ...typography.bodySmall, color: colors.muted, marginBottom: 16, paddingHorizontal: 2 },
  profileDetailsSaveButton: {
    borderRadius: 12,
    marginTop: 22,
    minHeight: 56,
    paddingVertical: 13,
  },
  profileDetailsModalPage: {
    backgroundColor: "#c9f7e9",
    flex: 1,
  },
  profileDetailsModalContent: {
    paddingBottom: 24,
    paddingTop: 0,
  },
  profileDetailsScreen: {
    alignSelf: "center",
    maxWidth: 560,
    paddingBottom: 18,
    width: "100%",
  },
  profileDetailsScreenSticky: { paddingTop: 14 },
  profileDetailsSectionTitle: {
    ...typography.section,
    color: "#082f2c",
    marginBottom: 16,
  },
  profileDetailsSelect: {
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderColor: "#cbd5e1",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 52,
    paddingHorizontal: 14,
  },
  profileDetailsSelectDisabled: {
    backgroundColor: "#edf4f2",
  },
  profileDetailsSelectWhite: {
    backgroundColor: "#ffffff",
  },
  profileDetailsSelectText: {
    ...typography.input,
    color: "#173f3c",
    flex: 1,
    marginRight: 8,
  },
  profileScreen: {
    alignSelf: "center",
    maxWidth: 560,
    minHeight: SCREEN.height * 0.78,
    width: "100%",
  },
  profileSection: {
    ...typography.sectionLarge,
    color: "#082f2c",
    marginBottom: 13,
    marginTop: 2,
  },
  profileLocationBackdrop: {
    ...popup.backdrop,
  },
  profileLocationClose: {
    alignItems: "center",
    backgroundColor: "#eef7f4",
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  profileLocationEmpty: {
    ...typography.bodySmall,
    color: "#6b8f89",
    paddingHorizontal: 12,
    paddingVertical: 18,
    textAlign: "center",
  },
  profileLocationHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  profileLocationList: {
    marginTop: 12,
    maxHeight: 400,
  },
  profileLocationLoadError: {
    ...typography.bodySmall,
    color: "#8a5a10",
    padding: 10,
  },
  profileLocationManualButton: {
    borderRadius: 12,
    marginTop: 16,
    minHeight: 50,
    paddingVertical: 12,
  },
  profileLocationManualHint: {
    ...typography.bodySmall,
    color: "#6b8f89",
    lineHeight: 20,
  },
  profileLocationManualLink: {
    alignItems: "center",
    borderColor: "#b7dcd3",
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 12,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  profileLocationManualLinkText: {
    ...typography.buttonSmall,
    color: "#0f766e",
  },
  profileLocationManualWrap: {
    paddingTop: 14,
  },
  profileLocationModal: {
    ...popup.card,
    maxHeight: "84%",
  },
  profileLocationOption: {
    alignItems: "center",
    borderBottomColor: "#e8f0ed",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 48,
    paddingHorizontal: 8,
  },
  profileLocationOptionPressed: {
    backgroundColor: "#effaf6",
  },
  profileLocationOptionText: {
    ...typography.body,
    color: "#173f3c",
    flex: 1,
  },
  profileLocationSearch: {
    ...typography.body,
    backgroundColor: "#f8fafc",
    borderColor: "#cbd5e1",
    borderRadius: 12,
    borderWidth: 1,
    color: "#173f3c",
    minHeight: 48,
    paddingHorizontal: 12,
  },
  profileLocationTitle: {
    ...typography.section,
    color: "#082f2c",
    flex: 1,
    marginRight: 10,
  },
  themeDot: {
    borderRadius: 11,
    height: 22,
    marginRight: 12,
    width: 22,
  },
  themeDotBlue: {
    backgroundColor: "#2563eb",
  },
  themeDotTeal: {
    backgroundColor: "#18b6a8",
  },
  themePreviewRow: {
    alignItems: "center",
    flexDirection: "row",
    minHeight: 42,
  },
  rememberText: {
    fontFamily: "Poppins_400Regular",
    fontWeight: "normal",
    color: "#6f8782",
    fontSize: sf(30),
    lineHeight: sy(38),
  },
  rememberRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: sx(26),
  },
  rememberBox: {
    alignItems: "center",
    borderColor: "#63847f",
    borderRadius: sx(2),
    borderWidth: Math.max(1, sx(3)),
    height: sx(38),
    justifyContent: "center",
    width: sx(38),
  },
  rememberBoxActive: {
    backgroundColor: "#0f8f82",
    borderColor: "#0f8f82",
  },
  resetIntro: {
    alignItems: "center",
    marginBottom: 12,
  },
  recoveryKicker: {
    fontFamily: "Poppins_500Medium",
    fontWeight: "normal",
    color: "#0f8f82",
    fontSize: sf(27),
    letterSpacing: sx(5),
    lineHeight: sy(36),
    marginBottom: sy(24),
    textAlign: "center",
  },
  resetInfoCard: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "#e7f8f6",
    borderColor: "rgba(15, 143, 130, 0.08)",
    borderRadius: sx(36),
    borderWidth: Math.max(1, sx(1)),
    flexDirection: "row",
    gap: sx(30),
    marginBottom: sy(48),
    minHeight: sy(188),
    paddingHorizontal: sx(32),
    paddingVertical: sy(28),
    width: sx(822),
  },
  resetInfoCopy: {
    flex: 1,
  },
  resetInfoIcon: {
    alignItems: "center",
    backgroundColor: "#d8f5ef",
    borderRadius: sx(24),
    height: sf(92),
    justifyContent: "center",
    width: sf(92),
  },
  resetInfoIconText: {
    color: "#159b89",
    fontSize: 32,
    fontWeight: "900",
  },
  resetInfoText: {
    fontFamily: "Poppins_400Regular",
    fontWeight: "normal",
    color: "#6f8782",
    fontSize: sf(25),
    lineHeight: sy(38),
    marginTop: sy(6),
  },
  resetInfoTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontWeight: "normal",
    color: "#031311",
    fontSize: sf(32),
    lineHeight: sy(42),
  },
  resetExpiryNotice: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "#e7f8f6",
    borderColor: "#bde5db",
    borderRadius: sx(24),
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: sy(24),
    minHeight: sy(76),
    paddingHorizontal: sx(28),
    width: sx(822),
  },
  resetExpiryNoticeExpired: {
    backgroundColor: "#fff1f2",
    borderColor: "#fecdd3",
  },
  resetExpiryLabel: {
    color: "#176b60",
    flexShrink: 1,
    fontFamily: "Poppins_500Medium",
    fontSize: sf(28),
    lineHeight: sy(40),
  },
  resetExpiryTime: {
    color: "#0f766e",
    fontFamily: "Poppins_600SemiBold",
    fontSize: sf(33),
    lineHeight: sy(42),
    marginLeft: sx(16),
  },
  resetExpiryTextExpired: {
    color: "#be123c",
  },
  resetChangeEmail: {
    color: "#0f8f82",
    fontFamily: "Poppins_600SemiBold",
    fontSize: sf(24),
    lineHeight: sy(36),
    textAlign: "center",
    textDecorationLine: "underline",
  },
  resetChangeEmailButton: {
    alignSelf: "center",
    marginTop: sy(24),
    paddingHorizontal: sx(12),
    paddingVertical: sy(6),
  },
  resetChangeEmailPressed: {
    opacity: 0.65,
  },
  resetLogoImage: {
    alignSelf: "center",
    height: sf(230),
    marginBottom: sy(0),
    width: sf(230),
  },
  recordConnection: {
    alignSelf: "stretch",
    backgroundColor: "#e7f8f6",
    borderColor: "#bde7df",
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 16,
    padding: 12,
  },
  recordConnectionText: { ...typography.bodySmall, color: "#176b60", textAlign: "center" },
  recordSearchBox: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#dcefe9", borderRadius: 20, borderWidth: 1, elevation: 1, flexDirection: "row", marginBottom: 24, minHeight: 58, paddingHorizontal: 16, shadowColor: "#0b5f56", shadowOffset: { height: 2, width: 0 }, shadowOpacity: 0.05, shadowRadius: 5, zIndex: 1 },
  recordLandingBack: { alignItems: "center", borderRadius: 22, height: 42, justifyContent: "center", marginRight: 10, width: 42 },
  recordLandingBackPressed: { backgroundColor: "rgba(15, 143, 130, 0.10)" },
  recordSearchInput: { color: "#173f3c", flex: 1, fontSize: 15, lineHeight: 21, minWidth: 0, paddingHorizontal: 12, paddingVertical: 0 },
  recordSearchClear: { alignItems: "center", height: 32, justifyContent: "center", width: 32 },
  recordSearchEmpty: { alignItems: "center", backgroundColor: "#effaf7", borderColor: "#bde4da", borderRadius: 14, borderWidth: 1, marginBottom: 14, paddingHorizontal: 16, paddingVertical: 18 },
  recordSearchEmptyText: { ...typography.bodySmall, color: "#5d7e75", textAlign: "center" },
  recordSafetyImageCard: {
    alignSelf: "stretch",
    aspectRatio: 1807 / 596,
    borderRadius: 18,
    marginTop: 10,
    overflow: "hidden",
    position: "relative",
    width: "100%",
  },
  // Show the inner artwork (x: 96, y: 100, w: 1807, h: 596), hiding the JPEG's baked-in frame.
  // Explicit dimensions also override the bundled image's intrinsic pixel size.
  recordSafetyBannerImage: {
    height: "131.8792%",
    left: "-5.3127%",
    position: "absolute",
    top: "-16.7785%",
    width: "110.6253%",
  },
  recordSafetyLearnMoreHitbox: {
    height: "29%",
    left: "41%",
    position: "absolute",
    top: "65%",
    width: "34%",
  },
  recordSafetyLearnMorePressed: { backgroundColor: "rgba(15, 143, 130, 0.10)", borderRadius: 14 },
  recordAvailableLabel: { ...typography.bodySmall, alignSelf: "center", color: "#0f8f82", letterSpacing: 1.4, marginBottom: 8 },
  recordCatalogCard: { backgroundColor: "#ffffff", borderColor: "#9bd8cc", borderRadius: 20, borderWidth: 1.5, elevation: 3, marginBottom: 18, padding: 18, shadowColor: "#0b5f56", shadowOffset: { height: 5, width: 0 }, shadowOpacity: 0.1, shadowRadius: 10 },
  recordCatalogCardPressed: { backgroundColor: "#f1fcf8", transform: [{ scale: 0.99 }] },
  recordCatalogCode: { alignItems: "center", backgroundColor: "#effaf7", borderColor: "#0f8f82", borderRadius: 16, borderWidth: 1.5, height: 82, justifyContent: "center", marginLeft: 14, width: 116 },
  recordCatalogCodeArrow: { ...typography.sectionLarge, color: "#0f766e", fontSize: 32, lineHeight: 32, marginLeft: 8, marginTop: -1 },
  recordCatalogCodeContent: { alignItems: "center", flexDirection: "row", justifyContent: "center", width: "100%" },
  recordCatalogCodeForm: { ...typography.button, color: "#0f766e", fontSize: 11, letterSpacing: 0.5, lineHeight: 16, textAlign: "left" },
  recordCatalogCodeKicker: { ...typography.button, color: "#0f766e", fontSize: 10, letterSpacing: 0.55, lineHeight: 14, textAlign: "left" },
  recordCatalogCodeOpen: { ...typography.section, color: "#0f766e", fontSize: 14, letterSpacing: 0.25, lineHeight: 18, textAlign: "left" },
  recordCatalogCodeTextStack: { alignItems: "flex-start", justifyContent: "center" },
  recordCatalogCopy: { flex: 1, justifyContent: "center", minWidth: 0 },
  recordCatalogAvailableOutside: { ...typography.body, color: "#0f766e", marginBottom: 8, marginLeft: 4 },
  recordCatalogTitle: { ...typography.sectionLarge, color: "#0f766e", fontSize: 22, lineHeight: 29 },
  recordCatalogTop: { alignItems: "center", flexDirection: "row" },
  recordField: { marginBottom: 12 },
  recordAvailableRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  recordListArrow: { alignItems: "center", backgroundColor: "#0f8f82", borderRadius: 10, height: 40, justifyContent: "center", marginLeft: 10, width: 40 },
  recordListArrowPressed: { backgroundColor: "#0b766b", transform: [{ scale: 0.97 }] },
  recordListCompletedActions: { alignItems: "stretch", flexShrink: 0, gap: 6, marginLeft: 8, width: 86 },
  recordListCompleteBadge: { alignItems: "center", backgroundColor: "#e4f7ee", borderRadius: 8, justifyContent: "center", minHeight: 30, paddingHorizontal: 6, paddingVertical: 4 },
  recordListCompleteText: { ...typography.buttonSmall, color: "#086b53", fontSize: 11 },
  recordListCopy: { flex: 1, minWidth: 0, paddingRight: 4 },
  recordListIcon: { alignItems: "center", backgroundColor: "#e7f8f6", borderRadius: 12, height: 42, justifyContent: "center", marginRight: 13, width: 42 },
  recordListLogo: { flexShrink: 0, height: 54, marginRight: 10, width: 54 },
  recordListItem: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#bde4da", borderRadius: 18, borderWidth: 1, elevation: 2, flexDirection: "row", marginBottom: 16, minHeight: 112, paddingHorizontal: 15, paddingVertical: 14, shadowColor: "#0b5f56", shadowOffset: { height: 3, width: 0 }, shadowOpacity: 0.07, shadowRadius: 8 },
  recordListEditCue: { alignItems: "center", borderColor: "#9bd8cc", borderRadius: 8, borderWidth: 1, justifyContent: "center", minHeight: 40, paddingHorizontal: 6, paddingVertical: 8 },
  recordListEditCuePressed: { backgroundColor: "#effaf7", transform: [{ scale: 0.97 }] },
  recordListEditCueText: { ...typography.buttonSmall, color: "#0f766e", fontSize: 10 },
  recordListSectionTitle: { ...typography.section, color: "#173f3c", fontSize: 18, lineHeight: 24 },
  recordListText: { ...typography.bodySmall, color: "#5d7e75", lineHeight: 18, marginTop: 4 },
  recordListTitle: { ...typography.section, color: "#173f3c", fontSize: 15, lineHeight: 20 },
  recordFlow: { flex: 1, minHeight: 0, width: "100%" },
  recordFlowActions: { alignItems: "center", backgroundColor: "transparent", flexDirection: "row", flexShrink: 0, gap: 10, justifyContent: "flex-end", paddingBottom: 8, paddingHorizontal: 16, paddingTop: 6 },
  recordFlowActionsSingle: { justifyContent: "flex-end" },
  recordFlowBackButton: { alignItems: "center", borderColor: "#0f8f82", borderRadius: 8, borderWidth: 1.5, height: 40, justifyContent: "center", paddingHorizontal: 14, width: 78 },
  recordFlowBackText: { ...typography.button, color: "#0f766e" },
  recordFlowBody: { backgroundColor: "#c9f7e9", paddingBottom: 0, paddingHorizontal: 16, paddingTop: 14 },
  recordFlowPrimaryButton: { borderRadius: 8, marginTop: 0, minHeight: 40, paddingHorizontal: 14, paddingVertical: 7, shadowOpacity: 0.1, shadowRadius: 6 },
  recordFlowPrimaryButtonSingle: { borderRadius: 8, marginTop: 0, minHeight: 40, paddingHorizontal: 14, paddingVertical: 7, shadowOpacity: 0.1, shadowRadius: 6 },
  recordFlowPrimaryWrap: { flex: 0, width: 108 },
  recordFlowPrimaryWrapSingle: { flex: 0, width: 108 },
  recordFlowPrimaryWrapSubmit: { width: 124 },
  recordFlowPrimaryWrapResubmit: { width: 160 },
  recordFlowScrollContent: { flexGrow: 1, paddingBottom: 32 },
  recordFlowIntro: {
    backgroundColor: "#ffffff",
    borderColor: "#cce9e4",
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 16,
    padding: 22,
  },
  recordIntroIcon: { alignItems: "center", alignSelf: "center", backgroundColor: "#dff7f0", borderRadius: 22, height: 44, justifyContent: "center", marginBottom: 14, width: 44 },
  recordIntroTag: { backgroundColor: "#edf8f5", borderRadius: 12, paddingHorizontal: 9, paddingVertical: 6 },
  recordIntroTagText: { ...typography.bodySmall, color: "#397267", fontSize: 10 },
  recordIntroTags: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center", marginTop: 13 },
  recordFlowText: { ...typography.body, color: "#58746e", lineHeight: 22, marginTop: 8 },
  recordFlowTitle: { ...typography.sectionLarge, color: "#173f3c", fontSize: 23, lineHeight: 30, marginTop: 0, textAlign: "center" },
  recordHelper: { ...typography.bodySmall, color: "#5c7771", lineHeight: 19, marginBottom: 14 },
  recordFormCard: { backgroundColor: "#ffffff", borderRadius: 28, paddingHorizontal: 24, paddingTop: 26, paddingBottom: 24 },
  recordFormCardSubtitle: { ...typography.body, color: "#597971", fontSize: 19, lineHeight: 26, marginBottom: 22 },
  recordFormCardTitle: { ...typography.section, color: "#087d70", fontSize: 22, letterSpacing: 3.2, lineHeight: 31, marginBottom: 15, textTransform: "uppercase" },
  recordCompactFieldLabel: { color: "#115f6a", fontSize: 12, lineHeight: 16, marginBottom: 5 },
  recordCompactInput: { backgroundColor: "#ffffff", borderColor: "#badfd6", borderRadius: 10, fontSize: 13, minHeight: 46, paddingHorizontal: 11 },
  recordDetailsInput: { marginTop: 12, minHeight: 76, paddingTop: 12, textAlignVertical: "top" },
  recordExamBadge: { alignSelf: "flex-start", backgroundColor: "#e5faf5", borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  recordExamBadgeText: { ...typography.buttonSmall, color: "#0f766e", fontSize: 11 },
  recordFieldInput: { ...typography.input, backgroundColor: "#f8fafc", borderColor: "#cbd5e1", borderRadius: 22, borderWidth: 1, color: "#1f2937", minHeight: 56, paddingHorizontal: 16 },
  recordFieldLabel: { ...typography.body, color: "#115f6a", fontSize: 17, lineHeight: 23, marginBottom: 8 },
  recordChoiceField: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#badfd6", borderRadius: 12, borderWidth: 1, flexDirection: "row", minHeight: 76, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 12 },
  recordChoiceFieldWrap: { minHeight: 76 },
  recordChoiceModal: { ...popup.card },
  recordChoiceOption: { alignItems: "center", borderColor: "#e2efeb", borderRadius: 10, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", marginTop: 8, minHeight: 46, paddingHorizontal: 13 },
  recordChoiceOptionSelected: { backgroundColor: "#e9fbf5", borderColor: "#8ed8c7" },
  recordChoiceOptionText: { ...typography.bodySmall, color: "#234b45" },
  recordChoiceOptionTextSelected: { color: "#0f766e", fontFamily: "Inter_600SemiBold" },
  recordDateField: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#badfd6", borderRadius: 12, borderWidth: 1, flexDirection: "row", minHeight: 76, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 12 },
  recordDateFieldActive: { borderColor: "#0f8f82", borderWidth: 1.5 },
  recordDateFieldCopy: { flex: 1, minWidth: 0, paddingRight: 5 },
  recordDateFieldLabel: { ...typography.bodySmall, color: "#0f766e", fontSize: 11, lineHeight: 16, marginBottom: 3 },
  recordDateFieldPlaceholder: { color: "#5c7771", fontSize: 14 },
  recordDateFieldValue: { ...typography.body, color: "#173f3c", fontSize: 15, lineHeight: 22, textAlign: "left" },
  recordDateFieldWrap: { minHeight: 76 },
  recordDateModalBackdrop: { ...popup.backdrop },
  recordDateModalClose: { alignItems: "center", backgroundColor: "#e8f8f3", borderRadius: 16, height: 32, justifyContent: "center", width: 32 },
  recordDateModalTitle: { ...typography.section, color: "#0f766e", fontSize: 16 },
  recordDateModalTopRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: 14 },
  recordFloatingField: { minHeight: 76, width: "100%" },
  recordInputSurface: { position: "relative", width: "100%", minWidth: 0 },
  recordFloatingInput: { backgroundColor: "#fff", borderRadius: 12, fontSize: 15, includeFontPadding: false, lineHeight: 22, minHeight: 76, paddingBottom: 12, paddingTop: 32, paddingHorizontal: 14, textAlign: "left", textAlignVertical: "top", width: "100%" },
  recordFloatingInputActive: { borderColor: "#0f8f82", borderWidth: 1.5 },
  recordFloatingInputError: { borderColor: "#d92d20", borderWidth: 1.5 },
  recordFloatingLabel: { ...typography.body, color: "#5c7771", lineHeight: 18, paddingHorizontal: 0, position: "absolute", textAlign: "left", zIndex: 1 },
  recordFloatingErrorText: { ...typography.bodySmall, color: "#b42318", fontSize: 10, lineHeight: 14, marginTop: 3 },
  recordFloatingLabelRaised: { color: "#0f766e" },
  recordPersonalForm: { backgroundColor: "transparent", borderRadius: 0, paddingBottom: 0, paddingHorizontal: 0, paddingTop: 0 },
  recordPersonalSectionHeader: { marginBottom: 8 },
  recordPersonalPrompt: { marginBottom: 0 },
  recordPersonalFieldGroup: { width: "100%", gap: 8 },
  recordPersonalGrid: { width: "100%", gap: 14 },
  recordPersonalGridItem: { width: "100%", minHeight: 76, padding: 0 },
  recordPhotoCard: { width: "100%", backgroundColor: "#fff", borderRadius: 12, padding: 16, borderWidth: 1, borderColor: "#badfd6" },
  recordSafetyCard: { width: "100%", borderRadius: 16, overflow: "hidden" },
  recordSafetyImage: { width: "100%", aspectRatio: 1999 / 786 },
  recordLandingNext: { alignSelf: "flex-end", alignItems: "center", justifyContent: "center", minHeight: 48, minWidth: 104, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10, backgroundColor: "#0f8f82" },
  recordLandingNextText: { ...typography.button, color: "#fff", fontSize: 14 },
  recordGuardianSectionHeader: { marginBottom: 0, width: "100%" },
  recordPhysicalGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  recordPhysicalGridItem: { marginBottom: 12, width: "47.5%" },
  recordPhysicalInput: { borderRadius: 10, height: 46, minHeight: 46, paddingHorizontal: 11 },
  recordProgress: { flexDirection: "row", gap: 4, justifyContent: "space-between" },
  recordProgressDot: { alignItems: "center", backgroundColor: "#e4eeeb", borderRadius: 17, height: 34, justifyContent: "center", width: 34 },
  recordProgressDotActive: { backgroundColor: "#0f8f82" },
  recordProgressItem: { alignItems: "center", flex: 1, minWidth: 0 },
  recordProgressLabel: { ...typography.bodySmall, color: "#6b837d", fontSize: 11, lineHeight: 15, marginTop: 7, textAlign: "center" },
  recordProgressLabelActive: { color: "#0f766e", fontFamily: "Inter_600SemiBold", fontWeight: "normal" },
  recordProgressNumber: { ...typography.buttonSmall, color: "#57736c" },
  recordProgressNumberActive: { color: "#ffffff" },
  recordScrollView: { backgroundColor: "#c9f7e9", flex: 1, minHeight: 0 },
  recordBodySectionTitle: { ...typography.section, color: "#173f3c", marginBottom: 6 },
  recordSectionCopy: { flex: 1, minWidth: 0 },
  recordSectionHeader: { alignItems: "center", flexDirection: "row", marginBottom: 18 },
  recordSectionIcon: { alignItems: "center", backgroundColor: "#e6f8f3", borderRadius: 16, height: 32, justifyContent: "center", marginRight: 10, width: 32 },
  recordSectionKicker: { ...typography.bodySmall, color: "#5c7771", fontSize: 11, lineHeight: 15 },
  recordSectionSubtitle: { ...typography.bodySmall, color: "#5c7771", fontSize: 12, lineHeight: 17, marginTop: 2 },
  recordSectionTitle: { ...typography.section, color: "#111827", fontSize: 17, letterSpacing: 0.35, lineHeight: 22, marginTop: 1, textTransform: "uppercase" },
  schoolIdCard: { marginTop: 14, gap: 12, padding: 14, borderWidth: 1, borderColor: "#c8e6dd", borderRadius: 14, backgroundColor: "#ffffff" },
  schoolIdCardError: { borderColor: "#b42318" },
  schoolIdPreview: { width: "100%", height: 190, maxWidth: 420, alignSelf: "center", borderRadius: 8 },
  schoolIdRemove: { minHeight: 44, padding: 12, alignItems: "center" },
  schoolIdError: { ...typography.bodySmall, color: "#b42318", flexShrink: 1 },
  medicalHistoryPrompt: { ...typography.buttonSmall, color: "#175d53", fontSize: 12, lineHeight: 19, marginBottom: 14 },
  recordStartContent: { backgroundColor: "#c9f7e9", flexGrow: 1, padding: 16, paddingBottom: 32 },
  recordStatusContent: { backgroundColor: "#c9f7e9", flexGrow: 1, padding: 20, paddingBottom: 32 },
  smpePrintButton: { alignItems: "center", alignSelf: "stretch", backgroundColor: "#15a99a", borderColor: "#15a99a", borderRadius: 8, borderWidth: 1, flexDirection: "row", gap: 8, justifyContent: "center", marginTop: 8, minHeight: 40, paddingHorizontal: 14, paddingVertical: 7, shadowColor: "#0f766e", shadowOffset: { height: 3, width: 0 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 2 },
  smpePrintButtonPressed: { backgroundColor: "#0f8f82", borderColor: "#0f8f82" },
  smpePrintButtonText: { ...typography.buttonSmall, color: "#ffffff" },
  smpePreviewScroll: { marginTop: 8, width: "100%" },
  smpePreviewScrollContent: { paddingVertical: 4 },
  smpePreviewPage: { aspectRatio: 2159 / 2768, alignSelf: "flex-start", backgroundColor: "#ffffff", overflow: "hidden", position: "relative" },
  smpePreviewText: { color: "#151515", fontWeight: "500", includeFontPadding: false, textAlignVertical: "center" },
  smpePreviewVitalsTitle: { position: "absolute", left: "2%", top: "89%", width: "57.43%", height: "2.9%", backgroundColor: "#ffffff", color: "#087f3c", fontWeight: "700", includeFontPadding: false, textAlignVertical: "center" },
  smpePreviewVital: { textAlign: "center" },
  smpePreviewRemarks: { lineHeight: 9, textAlignVertical: "top" },
  smpePreviewMark: { color: "#111111", fontWeight: "700", includeFontPadding: false, textAlign: "center", textAlignVertical: "center" },
  recordStatusCard: { backgroundColor: "#ffffff", borderColor: "#bde4da", borderRadius: 22, borderWidth: 1, gap: 18, padding: 18 },
  medicalHistoryEmptySectionTitle: { ...typography.section, color: colors.text, flexShrink: 1, marginBottom: 12 },
  medicalHistoryEmptyCard: { alignItems: "center", minHeight: 350, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 30 },
  medicalHistoryEmptyIllustration: { alignSelf: "center", backgroundColor: "transparent", height: 190, marginBottom: 18, maxWidth: "100%", width: 210 },
  medicalHistoryEmptyTitle: { ...typography.sectionLarge, color: colors.text, textAlign: "center" },
  medicalHistoryEmptyText: { ...typography.body, color: colors.muted, textAlign: "center", marginTop: 10, maxWidth: 500 },
  medicalHistoryEmptyLink: { ...typography.medium, color: colors.accent, textDecorationLine: "underline" },
  medicalHistoryRecordsButtonPressed: { backgroundColor: "#e7f8f2", borderColor: "#0f8f82" },
  medicalHistoryRecordsButtonText: { ...typography.buttonSmall, color: "#0f766e", flexShrink: 1, textAlign: "center" },
  recordStatusHeader: { alignItems: "center", flexDirection: "row", gap: 12 },
  recordStatusLogo: { alignItems: "center", backgroundColor: "transparent", height: 68, justifyContent: "center", width: 68 },
  recordStatusLogoImage: { height: 64, width: 64 },
  recordStatusHeaderCopy: { flex: 1, minWidth: 0 },
  recordStatusCardTitle: { ...typography.section, color: "#173f3c", flexShrink: 1, fontSize: 16, lineHeight: 22 },
  recordSubmittedTitle: { ...typography.section, color: "#173f3c", marginBottom: 16 },
  recordSubmittedContent: { paddingHorizontal: 18 },
  recordSubmittedLanding: { alignItems: "center", alignSelf: "center", justifyContent: "center", maxWidth: 720, minHeight: 350, paddingHorizontal: 16, paddingVertical: 30, width: "100%" },
  recordSubmittedLandingTitle: { alignSelf: "stretch", flexShrink: 1, fontSize: 17, lineHeight: 24, minWidth: 0, textAlign: "center" },
  // Latest square PNGs share the same uncropped frame as Medical Records.
  recordSubmittedIllustrationFrame: { alignItems: "center", justifyContent: "center", height: 210, marginBottom: 18, maxWidth: "100%", width: 210 },
  recordSubmittedIllustration: { flexShrink: 1, height: 210, width: 210, maxWidth: "100%" },
  recordSubmittedHistoryLink: { ...typography.medium, color: colors.accent, textDecorationLine: "underline" },
  recordSubmittedCard: { borderColor: "#0f8f82", borderRadius: 14, borderWidth: 2, gap: 14, marginBottom: 16, padding: 18 },
  recordSubmittedOverview: { gap: 20 },
  recordSubmittedOverviewPressed: { opacity: 0.85 },
  recordSubmittedDetailsCard: { gap: 18, padding: 16 },
  recordSubmittedDetailLogo: { alignSelf: "center", backgroundColor: "transparent", flexShrink: 0, height: 88, maxWidth: "100%", width: 88 },
  recordSubmittedDetailRow: { borderBottomColor: "#e4eeeb", borderBottomWidth: 1, gap: 4, paddingVertical: 10 },
  recordSubmittedDetailLabel: { ...typography.bodySmall, color: "#66807a", flexShrink: 1, textAlign: "left" },
  recordSubmittedDetailValue: { ...typography.body, color: "#173f3c", flexShrink: 1, textAlign: "left" },
  recordSubmittedHeader: { alignItems: "flex-start", gap: 8 },
  recordSubmittedHeading: { alignItems: "center", flex: 1, flexDirection: "row", minWidth: 0 },
  recordSubmittedLogo: { backgroundColor: "transparent", flexShrink: 0 },
  recordSubmittedCardTitle: { ...typography.section, color: "#111827", flexShrink: 1, minWidth: 0, width: "100%", textAlign: "center" },
  recordSubmittedBadge: { alignSelf: "flex-start", maxWidth: "100%", backgroundColor: "#e7f8f2", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  recordSubmittedBadgeText: { includeFontPadding: false, minWidth: 0 },
  recordSubmittedBadgePending: { backgroundColor: "#fff3cf", borderColor: "#f4dc9e" },
  recordSubmittedTextPending: { color: "#a86c12" },
  recordSubmittedDivider: { backgroundColor: "#d7eee6", height: 1, width: "100%" },
  recordSubmittedMetaRow: { alignItems: "center", flexDirection: "row", gap: 14 },
  recordSubmittedMetaIcon: { backgroundColor: "transparent", textAlign: "center", width: 36 },
  recordSubmittedMetaCopy: { flex: 1, minWidth: 0 },
  recordSubmittedMetaLabel: { ...typography.bodySmall, color: "#637b74", marginBottom: 3 },
  recordSubmittedMetaValue: { ...typography.button, color: "#173f3c", flexShrink: 1 },
  recordSubmittedPanel: { backgroundColor: "#f4fbf9", borderColor: "#d6eee8", borderWidth: 1, borderRadius: 14, padding: 12, gap: 12 },
  recordSubmittedPanelTitle: { ...typography.buttonSmall, color: "#55746c", letterSpacing: 0.4, textTransform: "uppercase" },
  recordSubmittedActions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  recordSubmittedButton: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d6e9e3", borderRadius: 12, borderWidth: 1, flexDirection: "row", flexGrow: 1, flexBasis: 120, gap: 8, justifyContent: "center", minHeight: 48, paddingHorizontal: 12, paddingVertical: 12 },
  recordStatusRemarksPanel: { backgroundColor: "#fffaf0", borderColor: "#f0e1b9", borderRadius: 12, borderWidth: 1, padding: 12 },
  recordStatusRemarksLabel: { ...typography.buttonSmall, color: "#7a5a1a", marginBottom: 4 },
  recordStatusRemarks: { ...typography.bodySmall, color: "#5d4037", lineHeight: 19 },
  recordStickyHeader: { backgroundColor: "#c9f7e9", paddingHorizontal: 16, paddingTop: 20, paddingBottom: 22 },
  recordStickySection: { ...typography.section, color: "#214c44", marginTop: 8 },
  recordStickyStep: { ...typography.bodySmall, color: "#637b74", marginTop: 8 },
  recordsAppPage: { backgroundColor: "#c9f7e9" },
  recordsHost: { backgroundColor: "#c9f7e9", flex: 1, minHeight: 0 },
  recordReviewHeading: { ...typography.section, color: "#174f47", marginTop: 18, marginBottom: 7 },
  recordReviewHeadingFirst: { marginTop: 0 },
  recordReviewCard: { paddingTop: 18 },
  recordReviewSectionHeader: { marginBottom: 8 },
  recordReviewPrompt: { marginBottom: 0 },
  schoolIdReviewCard: { alignSelf: "stretch", marginTop: 8, marginBottom: 12, padding: 12, gap: 8 },
  schoolIdReviewTitle: { marginTop: 0, marginBottom: 0 },
  recordReviewLogo: { alignSelf: "center", height: 88, marginBottom: 16, width: 88 },
  recordReviewLabel: { ...typography.bodySmall, color: "#66807a", flex: 1, paddingRight: 12 },
  recordReviewRow: { borderBottomColor: "#e4eeeb", borderBottomWidth: 1, flexDirection: "row", paddingVertical: 8 },
  recordReviewValue: { ...typography.bodySmall, color: "#173f3c", flex: 1, textAlign: "right" },
  recordDetailSummary: { backgroundColor: "#effbf6", borderColor: "#c7e9df", borderRadius: 12, borderWidth: 1, marginBottom: 16, padding: 14 },
  recordDetailStatusRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  recordDetailStatusBadge: { alignSelf: "flex-start", backgroundColor: "#ffffff", borderColor: "#c7e9df", borderRadius: 8, borderWidth: 1, maxWidth: "100%", paddingHorizontal: 10, paddingVertical: 6 },
  recordDetailStatus: { ...typography.buttonSmall, color: "#0f766e", flexShrink: 1, textAlign: "center" },
  recordStatusBadgeApproved: { backgroundColor: "#eaf8ef", borderColor: "#a8d9b9" },
  recordStatusTextApproved: { color: "#187245" },
  recordStatusBadgeRejected: { backgroundColor: "#fff0f0", borderColor: "#f2b4b4" },
  recordStatusTextRejected: { color: "#b42318" },
  recordStatusBadgeCorrection: { backgroundColor: "#fff7e6", borderColor: "#f3d28a" },
  recordStatusTextCorrection: { color: "#995c00" },
  recordDetailMetadata: { borderTopColor: "#d7eee6", borderTopWidth: 1, marginTop: 12, paddingTop: 10 },
  recordDetailMeta: { ...typography.bodySmall, color: "#5d7770", flexShrink: 1, marginTop: 3 },
  recordSuccessCancelButton: { alignItems: "center", justifyContent: "center", marginTop: sy(12), minHeight: sy(70), width: "100%" },
  historyAnswer: { alignItems: "center", borderColor: "#c7dfd9", borderRadius: 9, borderWidth: 1, minWidth: 56, paddingHorizontal: 10, paddingVertical: 7 },
  historyAnswerActive: { backgroundColor: "#0f8f82", borderColor: "#0f8f82" },
  historyAnswerText: { ...typography.buttonSmall, color: "#42655d" },
  historyAnswerTextActive: { color: "#ffffff" },
  historyAnswers: { flexDirection: "row", gap: 8, marginTop: 9 },
  historyQuestion: { backgroundColor: "#ffffff", borderColor: "#bde4da", borderRadius: 12, borderWidth: 1, marginBottom: 12, paddingHorizontal: 13, paddingVertical: 12 },
  historyQuestionError: { borderColor: "#d92d20", borderWidth: 1.5 },
  historyQuestionText: { ...typography.body, color: "#193f39" },
  resetSuccessBackdrop: {
    ...popup.backdrop,
  },
  resetSuccessButton: {
    ...popup.button,
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "#18b6a8",
    borderRadius: 10,
    flex: 0,
    minHeight: 48,
    justifyContent: "center",
    marginTop: sy(16),
    width: "100%",
  },
  resetSuccessButtonText: {
    ...popup.buttonText, ...popup.primaryText,
  },
  logoutConfirmActions: {
    ...popup.actions,
  },
  profileDraftConfirmButton: { height: "auto", minHeight: 52, paddingHorizontal: 8, paddingVertical: 12 },
  profileDraftConfirmText: { fontSize: 14, lineHeight: 20, textAlign: "center" },
  logoutConfirmNoButton: {
    ...popup.button, ...popup.secondary,
  },
  logoutConfirmYesButton: {
    ...popup.button, ...popup.primary,
  },
  logoutConfirmButtonPressed: {
    opacity: 0.78,
  },
  logoutConfirmNoText: {
    ...popup.buttonText, ...popup.secondaryText,
  },
  logoutConfirmYesText: {
    ...popup.buttonText, ...popup.primaryText,
  },
  resetSuccessCard: {
    ...popup.card,
    alignItems: "center", paddingHorizontal: 22,
    width: Math.min(sx(812), sx(908) - 40, 420),
  },
  resetSuccessText: {
    ...popup.copy,
  },
  resetSuccessTitle: {
    ...popup.title,
  },
  resetSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontWeight: "normal",
    alignSelf: "center",
    color: "#6f8782",
    fontSize: sf(30),
    lineHeight: sy(52),
    marginBottom: sy(48),
    textAlign: "center",
    width: sx(790),
  },
  resetStepCount: {
    alignSelf: "center",
    color: "#0f8f82",
    fontFamily: "Poppins_600SemiBold",
    fontSize: sf(24),
    letterSpacing: sx(3),
    lineHeight: sy(38),
    marginBottom: sy(15),
  },
  resetSteps: {
    alignSelf: "center",
    flexDirection: "row",
    gap: sx(12),
    marginBottom: sy(32),
    width: sx(440),
  },
  resetStepBar: {
    backgroundColor: "#c5e3dc",
    borderRadius: sy(6),
    flex: 1,
    height: sy(9),
  },
  resetStepBarActive: {
    backgroundColor: "#0f8f82",
  },
  resetTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontWeight: "normal",
    color: "#173f3c",
    fontSize: 24,
    marginBottom: 8,
    textAlign: "center",
  },
  resetTitleLarge: {
    fontFamily: "Poppins_600SemiBold",
    fontWeight: "normal",
    color: "#031311",
    fontSize: sf(58),
    lineHeight: sy(70),
    marginBottom: sy(22),
    textAlign: "center",
  },
  resendDisabled: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.72)",
    borderRadius: sx(34),
    marginBottom: sy(58),
    marginTop: sy(36),
    minHeight: sy(116),
    justifyContent: "center",
    width: sx(704),
  },
  resendDisabledText: {
    fontFamily: "Poppins_600SemiBold",
    fontWeight: "normal",
    color: "#a8b8b4",
    fontSize: sf(31),
    lineHeight: sy(42),
  },
  resendReady: {
    backgroundColor: "#ffffff",
    borderColor: "#108979",
    borderWidth: 1.5,
    shadowColor: "#108979",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
  resendReadyText: {
    color: "#108979",
  },
  resendReadyPressed: {
    backgroundColor: "#edf9f5",
  },
  returnLogin: {
    ...typography.button,
    color: "#108979",
    textAlign: "center",
  },
  signupLogoImage: {
    alignSelf: "center",
    height: sf(258),
    marginBottom: sy(0),
    width: sf(258),
  },
  passwordRuleList: {
    alignSelf: "center",
    gap: sy(16),
    marginBottom: sy(44),
    marginTop: sy(2),
    width: sx(822),
  },
  signupPasswordRuleList: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: sx(30),
    marginBottom: sy(24),
    maxWidth: "100%",
  },
  signupPasswordRuleColumn: {
    flex: 1,
    gap: sy(12),
    minWidth: 0,
  },
  signupPasswordRuleText: {
    flexShrink: 1,
  },
  passwordRuleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: sx(24),
  },
  passwordRuleDot: {
    alignItems: "center",
    backgroundColor: "rgba(127, 156, 152, 0.28)",
    borderRadius: sf(11),
    height: sf(22),
    justifyContent: "center",
    width: sf(22),
  },
  passwordRuleDotMet: {
    backgroundColor: "#20c66b",
    shadowColor: "#20c66b",
    shadowOffset: { height: 0, width: 0 },
    shadowOpacity: 0.45,
    shadowRadius: sf(9),
  },
  passwordRuleText: {
    fontFamily: "Poppins_400Regular",
    fontWeight: "normal",
    color: "#6f8782",
    fontSize: sf(29),
    lineHeight: sy(38),
  },
  passwordRuleTextMet: {
    color: "#108979",
  },
  promoImage: {
    backgroundColor: "#ffffff",
    borderRadius: hsx(32),
    height: "100%",
    width: "100%",
  },
  offerCaption: {
    backgroundColor: "rgba(3, 19, 17, 0.72)",
    borderBottomLeftRadius: hsx(32),
    borderBottomRightRadius: hsx(32),
    bottom: 0,
    left: 0,
    paddingHorizontal: hsx(30),
    paddingVertical: hsy(22),
    position: "absolute",
    right: 0,
  },
  offerCaptionText: {
    ...typography.body,
    color: "rgba(255,255,255,0.82)",
    marginTop: hsy(4),
  },
  offerCaptionTitle: {
    ...typography.section,
    color: "#ffffff",
  },
  offerCard: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#bde5db",
    borderRadius: 18,
    borderWidth: 1,
    height: offerCardHeight,
    justifyContent: "center",
    marginRight: offerCardGap,
    overflow: "hidden",
    position: "relative",
    width: offerCardWidth,
  },
  offerCardLast: {
    marginRight: 0,
  },
  offerCarousel: {
    height: offerCardHeight,
    marginBottom: 0,
    width: "100%",
  },
  offerDot: {
    backgroundColor: "rgba(20, 184, 166, 0.16)",
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  offerDotActive: {
    backgroundColor: "#14b8a6",
    width: 30,
  },
  offerDots: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginBottom: 36,
    marginTop: 14,
  },
  offersHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  homeOffersTitle: { marginBottom: 0 },
  homeOfferPages: { alignItems: "center", flexDirection: "row", gap: 2 },
  homeOfferPageButton: { alignItems: "center", height: 28, justifyContent: "center", width: 24 },
  homeOfferPageDot: { backgroundColor: "#a3cfc5", borderRadius: 5, height: 7, width: 7 },
  homeOfferPageDotActive: { backgroundColor: "#0f8f82", width: 16 },
  sectionBig: {
    ...typography.sectionLarge,
    color: "#173f3c",
    marginBottom: 3,
  },
  sectionSub: {
    ...typography.bodySmall,
    color: "#7f9c98",
    marginBottom: 0,
  },
  screenIntro: {
    marginBottom: 16,
  },
  screenSubtitle: {
    ...typography.bodySmall,
    color: "#6d8782",
    marginTop: 8,
  },
  screenTitle: {
    ...typography.heading,
    ...typography.appBarFont,
    color: "#173f3c",
  },
  screenTitleIcon: {
    ...typography.emphasis,
    color: "#168675",
    fontSize: 28,
  },
  screenTitleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  googleSignInButton: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "#e7f8f6",
    borderRadius: Math.max(9, sf(28)),
    justifyContent: "center",
    marginTop: Math.max(8, sy(20)),
    maxWidth: "100%",
    minHeight: 48,
    paddingHorizontal: Math.max(44, sx(96)),
    paddingVertical: 10,
    position: "relative",
    width: sx(780),
  },
  googleSignInPressed: {
    backgroundColor: "#d8f1ed",
    opacity: 0.92,
  },
  googleSignInDivider: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 12,
    marginTop: Math.max(12, sy(28)),
    maxWidth: "100%",
    width: sx(780),
  },
  googleSignInDividerLine: {
    backgroundColor: "rgba(91, 131, 123, 0.18)",
    flex: 1,
    height: 1,
  },
  googleSignInDividerText: {
    color: "#7f9c98",
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  googleSignInIcon: {
    height: 20,
    left: Math.max(12, sx(32)),
    position: "absolute",
    width: 20,
  },
  googleSignInText: {
    color: "#173f3c",
    fontFamily: "Poppins_400Regular",
    fontWeight: "normal",
    fontSize: Math.round(clamp(SCREEN.width * 0.039, 14, 16)),
    lineHeight: 22,
    textAlign: "center",
  },
  googleProfileTitle: {
    fontSize: sf(42),
    lineHeight: sy(56),
    marginBottom: sy(28),
  },
  googleProfileEmailLabel: {
    ...typography.bodySmall,
    color: "#526d68",
    marginBottom: 4,
    textAlign: "center",
  },
  googleProfileEmail: {
    ...typography.emphasis,
    color: "#173f3c",
    marginBottom: sy(18),
    textAlign: "center",
  },
  googleProfileHint: {
    ...typography.bodySmall,
    color: "#526d68",
    lineHeight: 21,
    marginBottom: 18,
    textAlign: "center",
  },
  googleProfileFieldError: {
    alignSelf: "center",
    color: "#b42318",
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 4,
    marginTop: -10,
    width: sx(822),
  },
  switchText: {
    ...typography.button,
    color: "#0f766e",
    marginTop: 14,
    textAlign: "center",
  },
  tawkNavButton: {
    alignItems: "center",
    backgroundColor: "#0d847b",
    borderRadius: tawkNavSize / 2,
    height: tawkNavSize,
    justifyContent: "center",
    shadowColor: "#0d847b",
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    width: tawkNavSize,
    elevation: 6,
  },
  tawkNavDock: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    position: "absolute",
    zIndex: 30,
    elevation: 14,
  },
  tawkPrompt: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "rgba(13, 132, 123, 0.24)",
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: 4,
    paddingVertical: 8,
    position: "relative",
    shadowColor: "#0f172a",
    shadowOffset: { height: 5, width: 0 },
    shadowOpacity: 0.13,
    shadowRadius: 12,
    width: tawkPromptWidth,
    elevation: 5,
  },
  tawkPromptPressed: {
    opacity: 0.82,
  },
  tawkPromptText: {
    color: "#14554e",
    flexShrink: 1,
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    width: tawkPromptWidth - 8,
  },
  tawkPromptPointer: {
    backgroundColor: "#ffffff",
    borderColor: "rgba(13, 132, 123, 0.24)",
    borderRightWidth: 1,
    borderTopWidth: 1,
    height: 9,
    marginTop: -5,
    position: "absolute",
    right: -6,
    top: "50%",
    transform: [{ rotate: "45deg" }],
    width: 9,
  },
  tawkNavPressable: {
    alignItems: "center",
    height: "100%",
    justifyContent: "center",
    width: "100%",
  },
  tawkNavPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.97 }],
  },
  userBubble: {
    alignSelf: "flex-end",
    backgroundColor: "#f1f5f9",
    borderRadius: 8,
    marginBottom: 12,
    maxWidth: "72%",
    padding: 10,
  },
  userText: {
    ...typography.body,
    color: "#334155",
  },
  wordmark: {
    ...typography.body,
    color: "#173f3c",
  },
});
