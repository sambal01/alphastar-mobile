const { expo: baseConfig } = require("./app.json");

const googleIosUrlScheme = String(
  process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME || "",
).trim();
const plugins = [...(baseConfig.plugins || [])];

plugins.push("./plugins/with-android-cxx-runtime");
plugins.push("./plugins/with-android-password-mask");
plugins.push("./plugins/with-android-autofill-highlight");
plugins.push("expo-secure-store");
plugins.push("expo-notifications");
const pushProjectId = String(process.env.EXPO_PUBLIC_EAS_PROJECT_ID || baseConfig.extra?.eas?.projectId || "").trim();

if (googleIosUrlScheme) {
  if (!googleIosUrlScheme.startsWith("com.googleusercontent.apps.")) {
    throw new Error(
      "EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME must be the reversed iOS OAuth client ID (com.googleusercontent.apps...).",
    );
  }
  plugins.push([
    "@react-native-google-signin/google-signin",
    { iosUrlScheme: googleIosUrlScheme },
  ]);
}

module.exports = {
  ...baseConfig,
  ...(pushProjectId ? { extra: { ...baseConfig.extra, eas: { ...baseConfig.extra?.eas, projectId: pushProjectId } } } : {}),
  android: { ...baseConfig.android, ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}), permissions: [...new Set([...(baseConfig.android?.permissions || []), "POST_NOTIFICATIONS"])] },
  plugins,
};
