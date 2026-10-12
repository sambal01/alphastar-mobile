const { expo: baseConfig } = require("./app.json");

const googleIosUrlScheme = String(
  process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME || "",
).trim();
const plugins = [...(baseConfig.plugins || [])];

plugins.push("./plugins/with-android-cxx-runtime");
plugins.push("./plugins/with-android-password-mask");
plugins.push("./plugins/with-android-autofill-highlight");
plugins.push("expo-secure-store");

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
  plugins,
};
