import { NativeModules, Platform } from "react-native";

export const firebaseConfig = {
  apiKey:
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY ||
    "AIzaSyDovlYRntcWR9RbPRVE3Bvtj_zxy14houI",
  appId:
    process.env.EXPO_PUBLIC_FIREBASE_APP_ID ||
    "1:269434063894:web:877eebdb44ead72c837937",
  authDomain:
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    "alpha-star-clinic-mobile.firebaseapp.com",
  databaseURL:
    process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL ||
    "https://alpha-star-clinic-mobile-default-rtdb.firebaseio.com",
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "269434063894",
  projectId:
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || "alpha-star-clinic-mobile",
  storageBucket:
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    "alpha-star-clinic-mobile.firebasestorage.app",
};

export const authBaseUrl = "https://identitytoolkit.googleapis.com/v1";

// Public OAuth identifiers, verified against this project's enabled Google
// provider. Keep the default paired with its Firebase project so another
// project's build must supply its own Web Client ID.
export const googleSignInConfig = {
  webClientId:
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ||
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID?.trim() ||
    (firebaseConfig.projectId === "alpha-star-clinic-mobile"
      ? "269434063894-16erocn3nhbt06st8bhud2a7236fka9e.apps.googleusercontent.com"
      : ""),
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || "",
};

const ALPHASTAR_API_PORT =
  process.env.EXPO_PUBLIC_ALPHASTAR_API_PORT || "4000";

function cleanApiBaseUrl(value?: string) {
  const url = String(value || "").trim();
  if (!url) return "";
  return url.replace(/\/+$/, "").endsWith("/api")
    ? url.replace(/\/+$/, "")
    : `${url.replace(/\/+$/, "")}/api`;
}

function hostFromMetroBundle() {
  const scriptUrl = String(NativeModules?.SourceCode?.scriptURL || "");
  const match = scriptUrl.match(/^https?:\/\/([^/:]+)/i);
  return match?.[1] || "";
}

function hostFromBrowserLocation() {
  const location = globalThis as typeof globalThis & {
    location?: { hostname?: string };
  };
  return location.location?.hostname || "";
}

function apiBaseFromHost(host?: string) {
  const cleanHost = String(host || "").trim();
  if (!cleanHost) return "";
  return `http://${cleanHost}:${ALPHASTAR_API_PORT}/api`;
}

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

const configuredApiBaseUrl = cleanApiBaseUrl(process.env.EXPO_PUBLIC_ALPHASTAR_API_BASE_URL);
const metroHost = hostFromMetroBundle();
const localHostPattern = /^(?:localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|[\w-]+(?:\.[\w-]+)*\.local)$/i;
const isLocalHost = (host: string) => localHostPattern.test(host);
const isLoopbackHost = (host: string) => /^(?:localhost|127(?:\.\d{1,3}){3})$/i.test(host);
const configuredIsHttps = /^https:\/\//i.test(configuredApiBaseUrl);
const configuredHost = configuredApiBaseUrl.match(/^https?:\/\/([^/:]+)/i)?.[1] || "";
const configuredIsPublicHttps = configuredIsHttps && !isLocalHost(configuredHost);
const metroApiBaseUrl = isLocalHost(metroHost)
  ? apiBaseFromHost(Platform.OS === "android" && isLoopbackHost(metroHost) ? "10.0.2.2" : metroHost)
  : "";

export const alphastarApiBaseUrlCandidates = __DEV__ ? configuredIsHttps
  ? [configuredApiBaseUrl]
  : Platform.OS === "web"
    ? unique([
        configuredApiBaseUrl,
        apiBaseFromHost(hostFromBrowserLocation()),
      ])
    : unique([
        // Expo Go receives the live Metro address. This survives a change in
        // Wi-Fi even when a stale private address is embedded in the bundle.
        metroApiBaseUrl,
        configuredApiBaseUrl,
        apiBaseFromHost(process.env.EXPO_PUBLIC_ALPHASTAR_API_HOST),
        // Only use an emulator/simulator loopback when Metro did not provide
        // a reachable LAN host; physical devices cannot use PC localhost.
        !metroApiBaseUrl && !configuredApiBaseUrl
          ? apiBaseFromHost(Platform.OS === "android" ? "10.0.2.2" : "127.0.0.1")
          : "",
      ]) : unique([
  // A release build cannot reach the developer's LAN or its own localhost.
  // Expo inlines this public HTTPS address when the app is built.
  configuredIsPublicHttps ? configuredApiBaseUrl : "",
]);

export const alphastarApiBaseUrl = alphastarApiBaseUrlCandidates[0] || "";
