const fs = require("node:fs/promises");
const path = require("node:path");
const { withAppBuildGradle, withDangerousMod } = require("@expo/config-plugins");

const cmakeRuntimeArgument =
  "-DCMAKE_CXX_STANDARD_LIBRARIES=-latomic -lm -lc++_shared";

function withAppRuntimeArgument(config) {
  return withAppBuildGradle(config, (modConfig) => {
    let { contents } = modConfig.modResults;
    if (!contents.includes(cmakeRuntimeArgument)) {
      const defaultConfig = /(\bdefaultConfig\s*\{\s*\r?\n)/;
      if (!defaultConfig.test(contents)) {
        throw new Error("Could not add the Android C++ runtime to app/build.gradle.");
      }
      contents = contents.replace(
        defaultConfig,
        `$1        externalNativeBuild {\n          cmake {\n            arguments "${cmakeRuntimeArgument}"\n          }\n        }\n\n`,
      );
    }
    modConfig.modResults.contents = contents;
    return modConfig;
  });
}

function withExpoModulesCoreRuntime(config) {
  return withDangerousMod(config, ["android", async (modConfig) => {
    const cmakePath = path.join(
      modConfig.modRequest.projectRoot,
      "node_modules",
      "expo-modules-core",
      "android",
      "cmake",
      "main.cmake",
    );
    const contents = await fs.readFile(cmakePath, "utf8");
    if (!contents.includes("  c++_shared\n")) {
      const linkLibraries = /(target_link_libraries\(\s*\r?\n\s*expo-modules-core\s*\r?\n\s*PRIVATE[\s\S]*?)(\r?\n\s*\))/;
      if (!linkLibraries.test(contents)) {
        throw new Error("Could not add the Android C++ runtime to expo-modules-core.");
      }
      await fs.writeFile(
        cmakePath,
        contents.replace(linkLibraries, "$1\n  c++_shared$2"),
      );
    }
    return modConfig;
  }]);
}

module.exports = function withAndroidCxxRuntime(config) {
  return withExpoModulesCoreRuntime(withAppRuntimeArgument(config));
};
