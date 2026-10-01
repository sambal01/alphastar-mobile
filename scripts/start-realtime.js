const { spawn } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { networkInterfaces } = require("node:os");
const path = require("node:path");

function savedEnvironmentValue(name, file = "../.env") {
  try {
    const content = readFileSync(path.resolve(__dirname, file), "utf8");
    const line = content.split(/\r?\n/).find(value => value.trim().startsWith(`${name}=`));
    return line ? line.slice(line.indexOf("=") + 1).trim().replace(/^['"]|['"]$/g, "") : "";
  } catch {
    return "";
  }
}

function lanAddress() {
  const addresses = Object.entries(networkInterfaces()).flatMap(([name, values]) =>
    (values || []).filter(value =>
      (value.family === "IPv4" || value.family === 4) && !value.internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(value.address),
    ).map(value => ({ name, address: value.address })),
  );
  addresses.sort((a, b) => {
    const score = value => /virtual|vmware|hyper-v|vbox|wsl|docker|bluetooth|vpn|tailscale|vethernet/i.test(value.name) ? -1
      : /wi-?fi|wlan|wireless/i.test(value.name) ? 2
        : /ethernet/i.test(value.name) ? 1 : 0;
    return score(b) - score(a);
  });
  return addresses[0]?.address || "";
}

function isLocalApiUrl(value) {
  try {
    const host = new URL(value).hostname;
    return /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(host);
  } catch {
    return false;
  }
}

function expoEnvironment(environment, configuredUrl, address, port) {
  const next = { ...environment };
  if (configuredUrl) next.EXPO_PUBLIC_ALPHASTAR_API_BASE_URL = configuredUrl;
  if ((!configuredUrl || isLocalApiUrl(configuredUrl)) && address) {
    next.EXPO_PUBLIC_ALPHASTAR_API_BASE_URL = `http://${address}:${port}/api`;
    next.EXPO_PUBLIC_ALPHASTAR_API_HOST = address;
    next.EXPO_PUBLIC_ALPHASTAR_API_PORT = port;
    // Keep Expo's QR/Metro address on the same interface as the local API.
    // Expo CLI honors this environment variable when creating its LAN URL.
    if (!next.REACT_NATIVE_PACKAGER_HOSTNAME) {
      next.REACT_NATIVE_PACKAGER_HOSTNAME = address;
    }
  }
  return next;
}

const configuredApiUrl = process.env.EXPO_PUBLIC_ALPHASTAR_API_BASE_URL ||
  savedEnvironmentValue("EXPO_PUBLIC_ALPHASTAR_API_BASE_URL");
const localAddress = lanAddress();
const backendPort = process.env.PORT || savedEnvironmentValue("PORT", "../backend/.env") || "4000";
const apiPort = process.env.EXPO_PUBLIC_ALPHASTAR_API_PORT ||
  savedEnvironmentValue("EXPO_PUBLIC_ALPHASTAR_API_PORT") || backendPort;
const hostedApi = /^https:\/\//i.test(configuredApiUrl || "");
const expoEnv = expoEnvironment(process.env, configuredApiUrl, localAddress, apiPort);
if (expoEnv.EXPO_PUBLIC_ALPHASTAR_API_HOST === localAddress && localAddress) {
  console.log(`Mobile API for this LAN session: ${expoEnv.EXPO_PUBLIC_ALPHASTAR_API_BASE_URL}`);
}
if (process.argv.includes("--check-api-address")) {
  console.log(`Selected mobile API: ${expoEnv.EXPO_PUBLIC_ALPHASTAR_API_BASE_URL || configuredApiUrl || "not available"}`);
  if (expoEnv.REACT_NATIVE_PACKAGER_HOSTNAME) {
    console.log(`Expo LAN host: ${expoEnv.REACT_NATIVE_PACKAGER_HOSTNAME}`);
  }
  process.exit(0);
}

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const options = { stdio: "inherit", shell: process.platform === "win32" };
const processes = [];
let stopping = false;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of processes) child.kill();
  process.exit(code);
}

function apiBaseUrl(value) {
  const clean = String(value || "").replace(/\/+$/, "");
  return clean.endsWith("/api") ? clean : `${clean}/api`;
}

async function checkReady(baseUrl) {
  const readyUrl = `${apiBaseUrl(baseUrl)}/ready`;
  try {
    const response = await fetch(readyUrl, { signal: AbortSignal.timeout(2000) });
    const body = await response.json().catch(() => ({}));
    return {
      ready: response.ok && body.ok === true && body.service === "alphastar-mobile-backend",
      responded: true,
      detail: `HTTP ${response.status}`,
      url: readyUrl,
    };
  } catch (error) {
    return { ready: false, responded: false, detail: error.message, url: readyUrl };
  }
}

async function main() {
  const localBackendUrl = `http://127.0.0.1:${backendPort}/api`;
  let backend;

  if (!hostedApi) {
    let status = await checkReady(localBackendUrl);
    if (status.ready) {
      console.log(`Reusing ready backend at ${status.url}`);
    } else if (status.responded) {
      throw new Error(`Backend at ${status.url} is not ready (${status.detail}). Check backend/.env and the backend logs.`);
    } else {
      console.log("Starting Alphastar backend before Expo...");
      backend = spawn(npm, ["--prefix", "backend", "run", "dev"], options);
      processes.push(backend);
      let backendFailure = "";
      backend.on("error", error => { backendFailure = error.message; });
      backend.on("exit", code => { backendFailure = `backend exited (${code ?? "unknown"})`; });

      const deadline = Date.now() + 30000;
      while (Date.now() < deadline) {
        if (backendFailure) throw new Error(`Unable to start the Alphastar backend: ${backendFailure}`);
        status = await checkReady(localBackendUrl);
        if (status.ready) break;
        if (status.responded && status.detail !== "HTTP 503") break;
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      if (!status.ready) {
        throw new Error(`Alphastar backend did not become ready at ${status.url} (${status.detail}). Check backend/.env and run npm --prefix backend run dev to see the startup error.`);
      }
    }
  }

  const selectedApiUrl = expoEnv.EXPO_PUBLIC_ALPHASTAR_API_BASE_URL || configuredApiUrl || localBackendUrl;
  const mobileStatus = await checkReady(selectedApiUrl);
  if (!mobileStatus.ready) {
    throw new Error(`The mobile API address ${mobileStatus.url} is not ready (${mobileStatus.detail}). Check the configured API host and port. On your phone, open this address to check Wi-Fi or firewall access.`);
  }

  console.log(`Backend ready for Expo Go: ${mobileStatus.url}`);
  const expo = spawn(npm, ["run", "start:lan"], { ...options, env: expoEnv });
  processes.push(expo);
  expo.on("error", error => {
    console.error(`Unable to start Expo: ${error.message}`);
    stop(1);
  });
  expo.on("exit", code => {
    if (!stopping) stop(code || 0);
  });
  backend?.on("exit", code => {
    if (!stopping) {
      console.error(`Alphastar backend stopped (${code ?? "unknown"}). Closing Expo.`);
      stop(code || 1);
    }
  });
}

if (require.main === module) {
  process.on("SIGINT", () => stop());
  process.on("SIGTERM", () => stop());
  main().catch(error => {
    console.error(error.message);
    stop(1);
  });
}

module.exports = { apiBaseUrl, checkReady, expoEnvironment };
