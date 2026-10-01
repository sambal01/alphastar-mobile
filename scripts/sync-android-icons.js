const path = require("node:path");
const { getConfig } = require("@expo/config");
const { getAdaptiveIcon, getIcon, setIconAsync } = require("@expo/prebuild-config/build/plugins/icons/withAndroidIcons");
const { applyLauncherInsets } = require("../plugins/withAlphastarLauncherIcon");

async function main() {
  const projectRoot = path.resolve(__dirname, "..");
  const { exp } = getConfig(projectRoot);
  if (!exp.android?.adaptiveIcon?.foregroundImage) {
    throw new Error("Configure android.adaptiveIcon.foregroundImage before generating icons.");
  }
  // Refresh only launcher resources in the existing Android project.
  // This preserves the current native signing and Google sign-in settings.
  await setIconAsync(projectRoot, {
    icon: getIcon(exp),
    ...getAdaptiveIcon(exp),
    isAdaptive: true,
  });
  await applyLauncherInsets(projectRoot);
  console.log("Alphastar launcher icons updated at all five Android densities.");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
