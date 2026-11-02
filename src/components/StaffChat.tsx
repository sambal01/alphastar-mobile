import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { Session } from "../lib/api";
import { mergeStaffMessages, openStaffConversation, readStaffConversation, sendStaffMessage, staffMessageId, type StaffChatMessage } from "../lib/staffChat";

export default function StaffChat({ session, height, onBack }: { session: Session; height: number; onBack: () => void }) {
  const [id, setId] = useState("");
  const [messages, setMessages] = useState<StaffChatMessage[]>([]);
  const [before, setBefore] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [retry, setRetry] = useState(0);
  const alive = useRef(false), busy = useRef(false), pending = useRef<{ text: string; id: string } | null>(null);
  const scroll = useRef<ScrollView>(null), nearBottom = useRef(true);
  useEffect(() => {
    let active = true, reading = false, conversationId = "";
    alive.current = true; setLoading(true); setError("");
    async function read() {
      if (!active || reading || AppState.currentState !== "active") return;
      reading = true;
      try {
        const result = conversationId ? await readStaffConversation(session, conversationId) : await openStaffConversation(session);
        if (!active) return;
        const row = result.conversation;
        if (row.provider !== "alphastar") throw Error("Staff chat needs a clinic server update.");
        if (!conversationId) { conversationId = row.id; setId(row.id); setBefore(row.before); }
        setMessages(previous => mergeStaffMessages(previous, row.messages)); setError("");
      } catch { if (active) setError("Unable to connect. Tap Retry."); }
      finally { reading = false; if (active) setLoading(false); }
    }
    void read(); const timer = setInterval(() => void read(), 3000);
    const listener = AppState.addEventListener("change", state => { if (state === "active") void read(); });
    return () => { active = false; alive.current = false; clearInterval(timer); listener.remove(); };
  }, [session.uid, session.idToken, retry]);
  async function send() {
    const value = text.trim(); if (!id || !value || busy.current) return;
    const attempt = pending.current?.text === value ? pending.current : { text: value, id: staffMessageId() };
    pending.current = attempt; busy.current = true; setSending(true); setError("");
    try {
      const result = await sendStaffMessage(session, id, value, attempt.id);
      if (!alive.current) return;
      setMessages(previous => mergeStaffMessages(previous, [result.message])); setText(""); pending.current = null; nearBottom.current = true;
    } catch { if (alive.current) setError("Message not confirmed. Tap Send to retry."); }
    finally { busy.current = false; if (alive.current) setSending(false); }
  }
  async function earlier() {
    if (!before || busy.current) return; busy.current = true;
    try { const result = await readStaffConversation(session, id, before); if (alive.current) { nearBottom.current = false; setMessages(previous => mergeStaffMessages(previous, result.conversation.messages)); setBefore(result.conversation.before); } }
    catch { if (alive.current) setError("Unable to load earlier messages."); }
    finally { busy.current = false; }
  }
  return <View style={[s.panel, { height }]}>
    <View style={s.header}><View><Text style={s.title}>CHAT WITH US</Text><Text style={s.subtitle}>Clinic staff</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Back to Chat with Us" onPress={onBack} style={s.close}><Text style={s.closeText}>×</Text></Pressable></View>
    <ScrollView ref={scroll} style={s.history} contentContainerStyle={s.messages} keyboardShouldPersistTaps="handled" onScroll={event => { const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent; nearBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 100; }} scrollEventThrottle={100} onContentSizeChange={() => { if (nearBottom.current) scroll.current?.scrollToEnd({ animated: true }); }}>
      {before ? <Pressable accessibilityRole="button" onPress={() => void earlier()} style={s.earlier}><Text style={s.link}>Earlier messages</Text></Pressable> : null}
      {loading && !id ? <ActivityIndicator color="#0f766e" /> : !messages.length ? <Text style={s.empty}>Send a message to clinic staff.</Text> : null}
      {messages.map(row => <View key={row.id} style={[s.bubble, row.sender === "visitor" && s.mine]}><Text style={s.sender}>{row.sender === "staff" ? "Clinic staff" : "You"}</Text><Text selectable style={s.message}>{row.text}</Text><Text style={s.time}>{new Date(row.time).toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</Text></View>)}
    </ScrollView>
    {error ? <View style={s.errorRow}><Text accessibilityRole="alert" style={s.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)}><Text style={s.link}>Retry</Text></Pressable></View> : null}
    <View style={s.composer}><TextInput accessibilityLabel="Message for clinic staff" placeholder="Type your message..." value={text} onChangeText={setText} maxLength={2000} multiline editable={!sending} style={s.input} /><Pressable accessibilityRole="button" accessibilityState={{ disabled: sending || !id || !text.trim() }} disabled={sending || !id || !text.trim()} onPress={() => void send()} style={[s.send, (sending || !id || !text.trim()) && s.disabled]}><Text style={s.sendText}>{sending ? "Sending…" : "Send"}</Text></Pressable></View>
  </View>;
}
const s = StyleSheet.create({
  panel: { width: "100%", backgroundColor: "#fff", overflow: "hidden" }, header: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "#0f766e", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, title: { color: "#fff", fontSize: 16, fontWeight: "700" }, subtitle: { color: "#d9f7ee", fontSize: 12, marginTop: 3 }, close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" }, closeText: { color: "#fff", fontSize: 30 }, history: { flex: 1 }, messages: { padding: 14, gap: 12 }, empty: { color: "#617976", textAlign: "center", marginTop: 24 }, bubble: { maxWidth: "90%", alignSelf: "flex-start", backgroundColor: "#f3f8f7", borderColor: "#d6e9e4", borderWidth: 1, borderRadius: 14, padding: 12 }, mine: { alignSelf: "flex-end", backgroundColor: "#def7ee" }, sender: { fontSize: 12, fontWeight: "700", color: "#0f766e", marginBottom: 5 }, message: { color: "#153d37", fontSize: 15, lineHeight: 22 }, time: { color: "#617976", fontSize: 10, marginTop: 6 }, composer: { flexDirection: "row", alignItems: "flex-end", padding: 10, gap: 8, borderTopWidth: 1, borderColor: "#d6e9e4" }, input: { flex: 1, minHeight: 44, maxHeight: 110, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: "#d6e9e4", borderRadius: 12, color: "#153d37", fontSize: 15 }, send: { backgroundColor: "#0f766e", borderRadius: 12, minHeight: 44, paddingHorizontal: 15, justifyContent: "center" }, sendText: { color: "#fff", fontWeight: "700" }, disabled: { opacity: .4 }, errorRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8 }, error: { flex: 1, color: "#a33237", fontSize: 12 }, link: { color: "#0f766e", fontWeight: "700", padding: 8 }, earlier: { alignSelf: "center" },
});
