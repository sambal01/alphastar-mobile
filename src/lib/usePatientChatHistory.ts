import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import type { AssistantConversationState } from "../App";
import { encryptedPatientStorage } from "./patientDrafts";
import { normalizeChatConversation } from "./chatConversation";
import { createPatientChatHistoryStore } from "./patientChatHistoryStore";

export const patientChatHistory = createPatientChatHistoryStore({
  ...encryptedPatientStorage,
  async write(key: string, value: string) {
    if (Platform.OS === "web") throw Error("Encrypted chat storage needs the installed app.");
    await encryptedPatientStorage.write(key, value);
  },
}, normalizeChatConversation);

export function usePatientChatHistory(uid: string, initialConversation?: AssistantConversationState) {
  const [loaded, setLoaded] = useState<{ uid: string; value?: AssistantConversationState } | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [retry, setRetry] = useState(0);
  const active = useRef(false), latest = useRef<AssistantConversationState | undefined>(undefined);
  const owner = useRef(uid);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const revisionRef = useRef(0), generation = useRef(patientChatHistory.epoch(uid));
  const initial = useRef({ uid, value: initialConversation });
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current); timer.current = undefined;
    if (!latest.current) return;
    const epoch = generation.current, version = revisionRef.current;
    try { await patientChatHistory.save(uid, latest.current, epoch); if (active.current && owner.current === uid && version === revisionRef.current) setError(""); }
    catch { if (active.current && owner.current === uid && version === revisionRef.current) setError("Chat is not saved on this device. Retry."); }
  }, [uid]);
  useEffect(() => {
    let current = true; active.current = true; owner.current = uid; generation.current = patientChatHistory.epoch(uid);
    setLoaded(null); setError(""); latest.current = undefined;
    void patientChatHistory.read(uid).then(saved => {
      if (!current) return;
      const value = initial.current.uid === uid ? initial.current.value || saved : saved; latest.current = value;
      setLoaded({ uid, value });
      if (patientChatHistory.failed(uid)) setError("Chat is not saved on this device. Retry.");
    }).catch(() => { if (current) setError("Saved chat could not be opened. Retry."); });
    const subscription = AppState.addEventListener("change", state => { if (state !== "active") void flush(); });
    return () => { current = false; active.current = false; subscription.remove(); void flush(); };
  }, [uid, retry, flush]);
  const save = useCallback((value: AssistantConversationState) => {
    if (!active.current || owner.current !== uid || revision !== revisionRef.current) return;
    const previous = latest.current;
    const messagesChanged = !previous || previous.messages.length !== value.messages.length || previous.messages.at(-1)?.id !== value.messages.at(-1)?.id;
    latest.current = value;
    if (timer.current) clearTimeout(timer.current);
    if (messagesChanged) void flush();
    else timer.current = setTimeout(() => { void flush(); }, 400);
  }, [revision, flush]);
  const clear = useCallback(async () => {
    if (!active.current || owner.current !== uid) return;
    const next = ++revisionRef.current; latest.current = undefined;
    if (timer.current) clearTimeout(timer.current); timer.current = undefined;
    try {
      await patientChatHistory.clear(uid);
      if (!active.current || owner.current !== uid) return;
      generation.current = patientChatHistory.epoch(uid);
      initial.current = { uid, value: undefined }; setError(""); setLoaded({ uid }); setRevision(next);
    } catch { if (active.current && owner.current === uid) { generation.current = patientChatHistory.epoch(uid); setError("Chat could not be cleared. Retry."); setRevision(next); } }
  }, [uid]);
  return { ready: loaded?.uid === uid, value: loaded?.uid === uid ? loaded.value : undefined, error, save, clear, revision,
    retry: () => { if (loaded?.uid === uid) void flush(); else setRetry(value => value + 1); } };
}
