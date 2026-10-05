const fs = require("node:fs");
const path = require("node:path");
const { withMainActivity } = require("@expo/config-plugins");

const begin = "// @generated begin alphastar-password-mask";
const end = "// @generated end alphastar-password-mask";
const install = "    AlphastarPasswordMask.install(window.decorView)";

function applyPasswordMask(contents) {
  const start = contents.indexOf(begin);
  if (start !== -1) {
    const finish = contents.indexOf(end, start);
    if (finish === -1) throw new Error("Incomplete Alphastar password mask block in MainActivity.");
    contents = contents.slice(0, start) + contents.slice(finish + end.length);
  }
  if (!contents.includes(install.trim())) {
    const onCreate = /super\.onCreate\((?:null|savedInstanceState)\);?/;
    if (!onCreate.test(contents)) throw new Error("Cannot install Alphastar password mask in MainActivity.");
    contents = contents.replace(onCreate, (match) => `${match}\n${install}`);
  }
  const nativeMask = fs.readFileSync(path.join(__dirname, "android", "AlphastarPasswordMask.kt"), "utf8").trim();
  return `${contents.trimEnd()}\n\n${begin}\n${nativeMask}\n${end}\n`;
}

module.exports = function withAndroidPasswordMask(config) {
  return withMainActivity(config, (modConfig) => {
    if (modConfig.modResults.language !== "kt") throw new Error("Alphastar password masking requires Kotlin MainActivity.");
    modConfig.modResults.contents = applyPasswordMask(modConfig.modResults.contents);
    return modConfig;
  });
};
module.exports.applyPasswordMask = applyPasswordMask;
