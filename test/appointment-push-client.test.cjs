"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm"), ts = require("typescript");
const source = fs.readFileSync("src/lib/useAppointmentPush.ts", "utf8");
const flush = () => new Promise(resolve => setImmediate(resolve));
function fixture({ permission = "granted", projectId = "synthetic-project-id", offline = false } = {}) {
  const calls = [], timers = new Set(), module = { exports: {} }; let cleanup, handler, response, resume, tokenChange, opened = 0, permissionRequests = 0, fail = offline;
  const state = { currentState: "active", addEventListener(_, fn) { resume = fn; return { remove() { resume = null; } }; } };
  const notifications = {
    AndroidImportance: { HIGH: 4 }, setNotificationHandler(value) { handler = value; }, setNotificationChannelAsync: async () => {},
    getPermissionsAsync: async () => ({ status: permission }), requestPermissionsAsync: async () => { permissionRequests++; return { status: "granted" }; },
    getExpoPushTokenAsync: async () => ({ data: "ExpoPushToken[synthetic-patient-token]" }),
    getLastNotificationResponse: () => null, clearLastNotificationResponseAsync: async () => {},
    addNotificationResponseReceivedListener(fn) { response = fn; return { remove() { response = null; } }; },
    addPushTokenListener(fn) { tokenChange = fn; return { remove() { tokenChange = null; } }; },
  };
  const mocks = {
    react: { useRef: value => ({ current: value }), useEffect(fn) { cleanup = fn(); } },
    "react-native": { Platform: { OS: "android" }, AppState: state },
    "expo-constants": { __esModule: true, default: { expoConfig: { extra: { eas: { projectId } } } } },
    "expo-notifications": notifications,
    "./booking": { async bookingRequest(session, path, body) { if (fail) throw Error("Synthetic offline"); calls.push({ uid: session.uid, path, body }); return { ok: true }; } },
  };
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports: module.exports, module, require: name => { assert.ok(name in mocks, name); return mocks[name]; },
    setInterval(fn) { timers.add(fn); return fn; }, clearInterval(fn) { timers.delete(fn); },
  });
  module.exports.useAppointmentPush({ uid: "p0", idToken: "synthetic-token" }, () => { opened++; });
  return { calls, timers, handler: () => handler, opened: () => opened, permissions: () => permissionRequests,
    response: value => response?.(value), cleanup: () => cleanup?.(), online() { fail = false; resume?.("active"); },
    subscribers: () => Boolean(response || resume || tokenChange), async settle() { await flush(); await flush(); } };
}
test("push registration requests permission only when needed and binds a token to the signed-in patient", async () => {
  const f = fixture({ permission: "undetermined" }); await f.settle();
  assert.equal(f.permissions(), 1); assert.equal(f.calls.length, 1); assert.equal(f.calls[0].uid, "p0");
  assert.equal(f.calls[0].path, "/patient/push-device"); assert.equal(f.calls[0].body.enabled, true); assert.ok(f.calls[0].body.bindingId);
  const response = userId => ({ notification: { request: { identifier: "notice-one", content: { data: { userId } } } } });
  f.response(response("p1")); assert.equal(f.opened(), 0);
  f.response(response("p0")); f.response(response("p0")); assert.equal(f.opened(), 1);
  assert.equal((await f.handler().handleNotification(response("p1").notification)).shouldShowBanner, false);
  f.cleanup(); await f.settle();
  assert.equal(f.calls.at(-1).body.enabled, false); assert.equal(f.calls.at(-1).body.bindingId, f.calls[0].body.bindingId);
  assert.equal(f.timers.size, 0); assert.equal(f.subscribers(), false);
  assert.equal((await f.handler().handleNotification(response("p0").notification)).shouldShowBanner, false);
});
test("denied permissions, missing project configuration and offline registration do not break the patient app", async () => {
  for (const config of [{ permission: "denied" }, { projectId: "" }, { offline: true }]) {
    const f = fixture(config); await f.settle(); assert.equal(f.calls.length, 0); assert.equal(f.permissions(), 0);
    if (config.offline) { f.online(); await f.settle(); assert.equal(f.calls[0].body.enabled, true); }
    f.cleanup(); await f.settle(); assert.equal(f.timers.size, 0);
  }
});
