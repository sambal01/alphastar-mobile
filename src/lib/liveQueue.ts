import type { Session } from "./api";
import { alphastarApiBaseUrlCandidates } from "./firebase";

export type LiveQueueEntry = {
  id: string;
  queueNo: string;
  patientName: string;
  serviceName: string;
  floor?: string; room?: string; department?: string; nextService?: string; nextFloor?: string; nextRoom?: string; journeyStatus?: string; previousService?: string;
  status: "waiting" | "called" | "serving" | "completed" | "skipped";
  isOwn: boolean;
  position: number | null;
};
export type LiveQueueSnapshot = {
  date: string;
  serverNow: string;
  entries: LiveQueueEntry[];
  nowServing: LiveQueueEntry[];
  next: LiveQueueEntry | null;
  waiting: LiveQueueEntry[];
  ownEntry: LiveQueueEntry | null;
  ownPosition: number | null;
  totalWaiting: number;
};
export type QueueConnection = "connecting" | "live" | "polling" | "reconnecting" | "expired" | "paused" | "unavailable";

// SSE messages can be split at any character by the network, including CRLF.
export function createQueueEventParser(onEvent: (event: string, data: string) => void) {
  let pending = "";
  return (chunk: string) => {
    pending += chunk;
    let boundary: RegExpExecArray | null;
    while ((boundary = /\r?\n\r?\n/.exec(pending))) {
      const frame = pending.slice(0, boundary.index);
      pending = pending.slice(boundary.index + boundary[0].length);
      let event = "message";
      const data: string[] = [];
      for (const line of frame.split(/\r?\n/)) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
      if (data.length) onEvent(event, data.join("\n"));
    }
    if (pending.length > 2 * 1024 * 1024) throw new Error("Queue message is too large.");
  };
}

export function isQueueSnapshot(value: unknown): value is LiveQueueSnapshot {
  const item = value as Partial<LiveQueueSnapshot> | null;
  const entry = (row: unknown) => {
    const candidate = row as Partial<LiveQueueEntry> | null;
    return !!candidate && typeof candidate.id === "string" && typeof candidate.queueNo === "string"
      && typeof candidate.patientName === "string" && typeof candidate.serviceName === "string"
      && ["waiting", "called", "serving", "completed", "skipped"].includes(candidate.status || "")
      && typeof candidate.isOwn === "boolean";
  };
  return !!item && typeof item.date === "string" && Array.isArray(item.entries)
    && Array.isArray(item.nowServing) && Array.isArray(item.waiting)
    && item.entries.every(entry) && item.nowServing.every(entry) && item.waiting.every(entry)
    && (item.next === null || entry(item.next)) && (item.ownEntry === null || entry(item.ownEntry))
    && (item.ownPosition === null || (Number.isInteger(item.ownPosition) && Number(item.ownPosition) > 0))
    && Number.isInteger(item.totalWaiting) && Number(item.totalWaiting) >= 0
    && typeof item.serverNow === "string" && Number.isFinite(Date.parse(item.serverNow));
}

export function subscribeToLiveQueue(
  session: Session,
  onSnapshot: (snapshot: LiveQueueSnapshot) => void,
  onConnection: (state: QueueConnection) => void,
) {
  let disposed = false;
  let stopped = false;
  let failures = 0;
  let baseIndex = 0;
  let request: XMLHttpRequest | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let rotation: ReturnType<typeof setTimeout> | undefined;
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let pollController: AbortController | null = null;
  let polling = false;
  let liveStream = false;

  function stopPolling() {
    clearTimeout(pollTimer);
    pollTimer = undefined;
    pollController?.abort();
    pollController = null;
  }

  async function pollSnapshot() {
    if (disposed || stopped || liveStream || polling || typeof fetch !== "function") return;
    const base = alphastarApiBaseUrlCandidates[baseIndex];
    if (!base) return;
    polling = true;
    const controller = new AbortController();
    pollController = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(`${base}/queue/live`, {
        headers: { Authorization: `Bearer ${session.idToken}` },
        signal: controller.signal,
      });
      if (disposed || stopped || liveStream || controller.signal.aborted) return;
      if (response.status === 401 || response.status === 403) {
        stopped = true;
        clearConnection();
        stopPolling();
        clearTimeout(retryTimer);
        onConnection("expired");
        return;
      }
      if (!response.ok) return;
      const snapshot: unknown = await response.json();
      if (disposed || stopped || liveStream || !isQueueSnapshot(snapshot)) return;
      onSnapshot(snapshot);
      onConnection("polling");
    } catch {
      // The stream retry remains active; retain the last confirmed snapshot.
    } finally {
      clearTimeout(timeout);
      if (pollController === controller) pollController = null;
      polling = false;
    }
  }

  function startPolling() {
    if (disposed || stopped || liveStream || typeof fetch !== "function") return;
    void pollSnapshot();
    if (!pollTimer) pollTimer = setTimeout(function tick() {
      pollTimer = undefined;
      if (disposed || stopped || liveStream) return;
      void pollSnapshot();
      pollTimer = setTimeout(tick, 15000);
    }, 15000);
  }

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
    liveStream = false;
    onConnection("reconnecting");
    baseIndex = (baseIndex + 1) % Math.max(1, alphastarApiBaseUrlCandidates.length);
    startPolling();
    const delay = Math.min(15000, 1000 * 2 ** Math.min(failures++, 4));
    retryTimer = setTimeout(() => { retryTimer = undefined; connect(); }, delay);
  }

  function touch(timeout = 45000) {
    clearTimeout(watchdog);
    watchdog = setTimeout(retry, timeout);
  }

  function connect() {
    if (disposed || stopped) return;
    const base = alphastarApiBaseUrlCandidates[baseIndex];
    if (!base) { retry(); return; }
    const current = new XMLHttpRequest();
    request = current;
    let offset = 0;
    const consume = createQueueEventParser((event, data) => {
      if (disposed || request !== current) return;
      if (event === "error") { retry(); return; }
      if (event !== "queue") return;
      const snapshot: unknown = JSON.parse(data);
      if (!isQueueSnapshot(snapshot)) throw new Error("Invalid queue response.");
      failures = 0;
      liveStream = true;
      stopPolling();
      onSnapshot(snapshot);
      onConnection("live");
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
        // Native XHR buffers responseText. Bound memory by renewing the stream.
        if (offset > 1024 * 1024 && request === current) {
          clearConnection();
          onConnection("connecting");
          connect();
        }
      } catch { retry(); }
    };
    current.open("GET", `${base}/queue/stream`, true);
    current.setRequestHeader("Authorization", `Bearer ${session.idToken}`);
    current.setRequestHeader("Accept", "text/event-stream");
    current.onreadystatechange = () => {
      if (disposed || request !== current || current.readyState < 2) return;
      if (current.status === 401 || current.status === 403) {
        stopped = true;
        clearConnection();
        stopPolling();
        clearTimeout(retryTimer);
        onConnection("expired");
      } else if (current.status >= 400) retry();
      else if (current.readyState >= 3) read();
    };
    current.onprogress = read;
    current.onerror = () => { if (request === current) retry(); };
    current.onloadend = () => { if (request === current) retry(); };
    touch(30000);
    rotation = setTimeout(() => {
      clearConnection();
      onConnection("connecting");
      connect();
    }, 5 * 60 * 1000);
    try { current.send(); } catch { retry(); }
  }

  if (!alphastarApiBaseUrlCandidates.length) {
    onConnection("unavailable");
  } else {
    onConnection("connecting");
    connect();
    void pollSnapshot();
  }
  return () => {
    disposed = true;
    clearTimeout(retryTimer);
    stopPolling();
    clearConnection();
  };
}
