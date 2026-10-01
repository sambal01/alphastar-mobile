const fs = require("node:fs/promises");
const path = require("node:path");
const { withFinalizedMod } = require("@expo/config-plugins");

// Keep the original transparent logo intact. Its outer star must fit inside
// Android's central 66dp safe circle on the full 108dp adaptive-icon layer.
const FOREGROUND_INSET_PERCENT = 17;

async function applyLauncherInsets(projectRoot) {
  const resourceDirectory = path.join(projectRoot, "android/app/src/main/res/mipmap-anydpi-v26");
  for (const filename of ["ic_launcher.xml", "ic_launcher_round.xml"]) {
    const filepath = path.join(resourceDirectory, filename);
    const xml = await fs.readFile(filepath, "utf8");
    const foreground = /<foreground\b[^>]*\/>|<foreground\b[^>]*>[\s\S]*?<\/foreground>/;
    if (!foreground.test(xml)) {
      throw new Error(`Missing adaptive icon foreground in ${filepath}`);
    }
    const inset = `${FOREGROUND_INSET_PERCENT}%`;
    const updated = xml.replace(foreground, `<foreground>
        <inset android:drawable="@mipmap/ic_launcher_foreground"
            android:insetLeft="${inset}" android:insetTop="${inset}"
            android:insetRight="${inset}" android:insetBottom="${inset}"/>
    </foreground>`);
    if (updated !== xml) await fs.writeFile(filepath, updated, "utf8");
  }
}

// Run after Expo creates the launcher resources on every future prebuild.
module.exports = function withAlphastarLauncherIcon(config) {
  return withFinalizedMod(config, ["android", async (modConfig) => {
    await applyLauncherInsets(modConfig.modRequest.projectRoot);
    return modConfig;
  }]);
};
module.exports.applyLauncherInsets = applyLauncherInsets;
module.exports.FOREGROUND_INSET_PERCENT = FOREGROUND_INSET_PERCENT;
