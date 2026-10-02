import { Platform, TurboModuleRegistry } from "react-native";

type GoogleSignInModule = typeof import("@react-native-google-signin/google-signin");

export const googleSignInBuildRequiredMessage =
  "Google sign-in needs the installed Alphastar app. This preview does not support it. Please use email and password here.";

export function getNativeGoogleSignIn(): GoogleSignInModule | null {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return null;

  // get() returns null when the binary lacks this module (including Expo Go).
  // Do not import the library first: it calls getEnforcing() during evaluation,
  // and Metro can report that failure before an outer try/catch handles it.
  if (!TurboModuleRegistry.get("RNGoogleSignin")) return null;

  const library = require("@react-native-google-signin/google-signin") as GoogleSignInModule | undefined;
  if (
    typeof library?.GoogleSignin?.configure !== "function" ||
    typeof library?.GoogleSignin?.hasPlayServices !== "function" ||
    typeof library?.GoogleSignin?.signOut !== "function" ||
    typeof library?.GoogleSignin?.signIn !== "function" ||
    typeof library?.GoogleSignin?.getTokens !== "function" ||
    typeof library?.isErrorWithCode !== "function" ||
    !library?.statusCodes ||
    typeof library.statusCodes !== "object"
  ) {
    return null;
  }

  return library;
}
