const { withAndroidStyles } = require("@expo/config-plugins");

// Android draws this theme drawable over an autofilled EditText. Make only
// that overlay transparent; keep Autofill IDs/hints and field backgrounds.
function applyAutofillHighlight(styles) {
  const appTheme = styles.resources?.style?.find(style => style.$?.name === "AppTheme");
  if (!appTheme) throw new Error("Cannot configure autofill highlight: AppTheme is missing.");
  appTheme.item = (appTheme.item || []).filter(item => item.$?.name !== "android:autofilledHighlight");
  appTheme.item.push({ $: { name: "android:autofilledHighlight" }, _: "@android:color/transparent" });
  return styles;
}

module.exports = function withAndroidAutofillHighlight(config) {
  return withAndroidStyles(config, modConfig => {
    modConfig.modResults = applyAutofillHighlight(modConfig.modResults);
    return modConfig;
  });
};
module.exports.applyAutofillHighlight = applyAutofillHighlight;
