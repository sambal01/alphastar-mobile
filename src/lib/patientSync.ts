import type { Session } from "./api";
import { alphastarApiBaseUrlCandidates } from "./firebase";
import { createQueueEventParser } from "./liveQueue";

// One authenticated stream covers the account's collections. Invalidation
// messages trigger an ordinary read, so incomplete events never become records.
export function subscribeToPatientChanges(session: Session, onChange: () => void, onError?: (error: Error & { status?: number; code?: string }) => void) {
  if (!alphastarApiBaseUrlCandidates.length) {
    onError?.(Object.assign(new Error("The clinic backend is not configured for this app."), { code: "SYNC_NOT_CONFIGURED" }));
    return () => {};
  }
  let disposed = false;
  let stopped = false;
  let failures = 0;
  let baseIndex = 0;
  let request: XMLHttpRequest | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let rotation: ReturnType<typeof setTimeout> | undefined;

  function clearConnection() {
    clearTimeout(watchdog);
    clearTimeout(rotation);
    const previous = request;
    request = null;
    previous?.abort();
  }

  function retry() {
    if (disposed || stopped || retryTimer) return;
    clearConnection();
    baseIndex = (baseIndex + 1) % Math.max(1, alphastarApiBaseUrlCandidates.length);
    retryTimer = setTimeout(() => { retryTimer = undefined; connect(); },
      Math.min(30000, 1000 * 2 ** Math.min(failures++, 5)));
  }

  function touch(timeout = 45000) {
    clearTimeout(watchdog);
    watchdog = setTimeout(retry, timeout);
  }

  function connectionError(status: number, code = "SYNC_UNAVAILABLE", message = "Live updates are reconnecting.") {
    const error = Object.assign(new Error(message), { status, code });
    if (status === 401 || status === 403) {
      stopped = true;
      clearConnection();
      if (onError) onError(error);
      else onChange();
    } else {
      onError?.(error);
      retry();
    }
  }

  function connect() {
    if (disposed || stopped) return;
    const base = alphastarApiBaseUrlCandidates[baseIndex];
    if (!base || typeof XMLHttpRequest !== "function") { retry(); return; }
    const current = new XMLHttpRequest();
    request = current;
    let offset = 0;
    const consume = createQueueEventParser((event, data) => {
      if (disposed || request !== current) return;
      if (event === "error") {
        const value = JSON.parse(data) as { code?: string; error?: string };
        connectionError(value.code === "SYNC_UNAUTHENTICATED" ? 401 : value.code === "SYNC_FORBIDDEN" ? 403 : 503, value.code, value.error);
        return;
      }
      if (event !== "change") return;
      const message: unknown = JSON.parse(data);
      if (!message || typeof message !== "object" || !("paths" in message)
        || !Array.isArray(message.paths) || !message.paths.every(path => typeof path === "string")) {
        throw new Error("Invalid patient sync response.");
      }
      failures = 0;
      onChange();
    });
    const read = () => {
      if (disposed || request !== current || current.status !== 200) return;
      try {
        const response = current.responseText || "";
        if (response.length <= offset) return;
        const chunk = response.slice(offset);
        offset = response.length;
        touch();
        consume(chunk);
        if (offset > 1024 * 1024 && request === current) {
          clearConnection();
          connect();
        }
      } catch { retry(); }
    };
    current.open("GET", `${base}/patient/sync/stream`, true);
    current.setRequestHeader("Authorization", `Bearer ${session.idToken}`);
    current.setRequestHeader("Accept", "text/event-stream");
    current.onreadystatechange = () => {
      if (disposed || request !== current || current.readyState < 2) return;
      if (current.status === 401 || current.status === 403) {
        connectionError(current.status);
      } else if (current.status >= 400) connectionError(current.status);
      else if (current.readyState >= 3) read();
    };
    current.onprogress = read;
    current.onerror = () => { if (request === current) connectionError(0); };
    current.onloadend = () => { if (request === current) retry(); };
    touch(30000);
    rotation = setTimeout(() => { clearConnection(); connect(); }, 5 * 60 * 1000);
    try { current.send(); } catch { retry(); }
  }

  connect();
  return () => { disposed = true; clearTimeout(retryTimer); clearConnection(); };
}

type RefreshTask = (isCurrent: () => boolean) => Promise<void>;

// Coalesce bursts, but always run one more read for changes received during a
// read. Invalidation also guards against late replies after logout/re-login.
export function createRefreshCoordinator() {
  let active: { pending: RefreshTask | null; promise: Promise<void> } | null = null;
  return {
    invalidate() { active = null; },
    request(task: RefreshTask): Promise<void> {
      if (active) { active.pending = task; return active.promise; }
      const run = { pending: task as RefreshTask | null, promise: Promise.resolve() };
      active = run;
      run.promise = Promise.resolve().then(async () => {
        try {
          while (active === run && run.pending) {
            const next = run.pending;
            run.pending = null;
            await next(() => active === run);
          }
        } finally { if (active === run) active = null; }
      });
      return run.promise;
    },
  };
}
