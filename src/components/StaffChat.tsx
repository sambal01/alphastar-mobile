import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { Session } from "../lib/api";
import { endStaffConversation, mergeStaffMessages, openStaffConversation, readStaffConversation, requestStaffConnection, sendStaffMessage, staffMessageId, type StaffChatMessage, type StaffConversation } from "../lib/staffChat";

const staffLabel = (row: StaffChatMessage) => (row.name?.trim() || "Support assistant") + (row.staffRole === "admin" ? " · Admin" : row.staffRole === "staff" ? " · Staff" : "");

export default function StaffChat({ session, height, onBack }: { session: Session; height: number; onBack: () => void }) {
  const [conversation, setConversation] = useState<StaffConversation | null>(null);
  const [messages, setMessages] = useState<StaffChatMessage[]>([]);
  const [before, setBefore] = useState("");
  const [text, setText] = useState(""), [error, setError] = useState("");
  const [loading, setLoading] = useState(true), [sending, setSending] = useState(false), [retry, setRetry] = useState(0);
  const [feedback, setFeedback] = useState(false), [rating, setRating] = useState<"up" | "down" | null>(null), [comment, setComment] = useState("");
  const generation = useRef(0), busy = useRef(false), current = useRef<StaffConversation | null>(null);
  const pending = useRef<{ text: string; id: string; cycle: number } | null>(null);
  const scroll = useRef<ScrollView>(null), nearBottom = useRef(true);
  const refresh = useRef<() => Promise<void>>(async () => {});
  function accept(row: StaffConversation, older = false) {
    if (row.provider !== "alphastar" || !row.cycle || !row.status) throw Error("Staff chat needs a clinic server update.");
    const previous = current.current;
    if (older || !previous) setBefore(row.before || "");
    setMessages(value => mergeStaffMessages(value, row.messages));
    if (!previous || row.updatedAt >= previous.updatedAt) {
      current.current = row; setConversation(row);
      if (previous && row.cycle !== previous.cycle) { pending.current = null; setText(""); setRating(null); setComment(""); setFeedback(false); }
    }
  }
  useEffect(() => {
    const epoch = ++generation.current;
    let active = true, reading = false, id = "";
    busy.current = false; setSending(false); setLoading(true); setError("");
    async function read() {
      if (!active || reading || AppState.currentState !== "active") return;
      reading = true;
      try {
        const result = id ? await readStaffConversation(session, id) : await openStaffConversation(session);
        if (!active || generation.current !== epoch) return;
        if (!id) { id = result.conversation.id; setBefore(result.conversation.before || ""); }
        accept(result.conversation); setError("");
      } catch { if (active) setError("Unable to connect. Tap Retry."); }
      finally { reading = false; if (active) setLoading(false); }
    }
    refresh.current = read; void read();
    const timer = setInterval(() => void read(), 3000);
    const listener = AppState.addEventListener("change", state => { if (state === "active") void read(); });
    // Closing, logout and backgrounding do not end a mobile conversation.
    return () => { active = false; generation.current++; clearInterval(timer); listener.remove(); };
  }, [session.uid, session.idToken, retry]);
  async function send() {
    const row = current.current, value = text.trim(), epoch = generation.current;
    if (!row || !["waiting", "connected"].includes(row.status) || !value || busy.current) return;
    const attempt = pending.current?.text === value && pending.current.cycle === row.cycle ? pending.current : { text: value, id: staffMessageId(), cycle: row.cycle };
    pending.current = attempt; busy.current = true; setSending(true); setError("");
    try {
      const result = await sendStaffMessage(session, row.id, value, attempt.id, row.cycle);
      if (generation.current !== epoch) return;
      setMessages(previous => mergeStaffMessages(previous, [result.message])); setText(""); pending.current = null; nearBottom.current = true;
    } catch { if (generation.current === epoch) { setError("Message not confirmed. Tap Send to retry."); void refresh.current(); } }
    finally { if (generation.current === epoch) { busy.current = false; setSending(false); } }
  }
  async function action(kind: "request" | "end") {
    const row = current.current, epoch = generation.current;
    if (!row || busy.current || kind === "end" && !rating) return;
    busy.current = true; setSending(true); setError("");
    try {
      const result = kind === "request" ? await requestStaffConnection(session, row.id, row.cycle) : await endStaffConversation(session, row.id, row.cycle, rating!, comment);
      if (generation.current !== epoch) return;
      accept(result.conversation); setFeedback(false); setRating(null); setComment(""); setText(""); pending.current = null; nearBottom.current = true;
    } catch { if (generation.current === epoch) { setError("Unable to save. Tap Retry."); void refresh.current(); } }
    finally { if (generation.current === epoch) { busy.current = false; setSending(false); } }
  }
  async function earlier() {
    const row = current.current, epoch = generation.current;
    if (!row || !before || busy.current) return; busy.current = true;
    try { const result = await readStaffConversation(session, row.id, before); if (generation.current === epoch) { nearBottom.current = false; accept(result.conversation, true); } }
    catch { if (generation.current === epoch) setError("Unable to load earlier messages."); }
    finally { if (generation.current === epoch) busy.current = false; }
  }
  const canSend = conversation && ["waiting", "connected"].includes(conversation.status);
  const primary = (label: string, onPress: () => void, disabled = sending) => <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[s.send, disabled && s.disabled]}><Text style={s.sendText}>{label}</Text></Pressable>;
  return <View style={[s.panel, { height }]}>
    <View style={s.header}><Text style={s.title}>CHAT WITH US</Text><Pressable accessibilityRole="button" accessibilityLabel="Back to Chat with Us" onPress={onBack} style={s.close}><Text style={s.closeText}>×</Text></Pressable></View>
    {loading ? <View style={s.loading}><ActivityIndicator accessibilityLabel="Loading conversation" color="#0f766e" /></View> : <>
      <ScrollView ref={scroll} style={s.history} contentContainerStyle={s.messages} keyboardShouldPersistTaps="handled" onScroll={event => { const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent; nearBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 100; }} scrollEventThrottle={100} onContentSizeChange={() => { if (nearBottom.current) scroll.current?.scrollToEnd({ animated: true }); }}>
        {before ? <Pressable accessibilityRole="button" onPress={() => void earlier()} style={s.earlier}><Text style={s.link}>Earlier messages</Text></Pressable> : null}
        {messages.map(row => <View key={row.id} style={[s.bubble, row.sender === "visitor" && s.mine]}><Text style={s.sender}>{row.sender === "system" ? "System" : row.sender === "staff" ? staffLabel(row) : conversation?.visitorName || "You"}</Text><Text selectable style={s.message}>{row.text}</Text><Text style={s.time}>{new Date(row.time).toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</Text></View>)}
      </ScrollView>
      {feedback ? <View style={s.feedback}><Text style={s.sender}>Was this conversation helpful?</Text><View style={s.rating}>{(["up", "down"] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={value === "up" ? "Helpful" : "Not helpful"} accessibilityState={{ selected: rating === value, disabled: sending }} disabled={sending} onPress={() => setRating(value)} style={[s.choice, rating === value && s.chosen]}><Text style={s.emoji}>{value === "up" ? "👍" : "👎"}</Text></Pressable>)}</View><TextInput accessibilityLabel="Feedback comment" placeholder="Add a comment" value={comment} onChangeText={setComment} maxLength={1000} multiline style={[s.input, s.comment]} />{primary("End conversation", () => void action("end"), sending || !rating)}<Pressable accessibilityRole="button" disabled={sending} onPress={() => setFeedback(false)}><Text style={s.link}>Keep chatting</Text></Pressable></View>
        : conversation?.status === "welcome" ? <View style={s.actions}>{primary("Yes, connect me to support", () => void action("request"))}</View>
        : conversation?.status === "ended" ? <View style={s.actions}><Text style={s.ended}>Conversation ended</Text>{primary("Continue conversation", () => void action("request"))}</View>
        : canSend ? <><View style={s.composer}><TextInput accessibilityLabel="Message for clinic staff" placeholder="Type your message…" value={text} onChangeText={setText} maxLength={2000} multiline editable={!sending} style={s.input} />{primary(sending ? "Sending…" : "Send", () => void send(), sending || !text.trim())}</View><Pressable accessibilityRole="button" disabled={sending} onPress={() => setFeedback(true)} style={s.end}><Text style={s.link}>End conversation</Text></Pressable></> : null}
    </>}
    {error ? <View style={s.errorRow}><Text accessibilityRole="alert" style={s.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)}><Text style={s.link}>Retry</Text></Pressable></View> : null}
  </View>;
}
const s = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center" }, actions: { padding: 14, gap: 10 }, feedback: { padding: 12, gap: 8, borderTopWidth: 1, borderColor: "#d6e9e4" }, rating: { flexDirection: "row", gap: 10 }, choice: { minWidth: 48, minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#d6e9e4", borderRadius: 10 }, chosen: { backgroundColor: "#def7ee", borderColor: "#0f766e" }, emoji: { fontSize: 22 }, comment: { flex: 0, minHeight: 60, maxHeight: 80 }, end: { alignSelf: "center" }, ended: { textAlign: "center", color: "#617976" },
  panel: { width: "100%", backgroundColor: "#fff", overflow: "hidden" }, header: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "#0f766e", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, title: { color: "#fff", fontSize: 16, fontWeight: "700" }, subtitle: { color: "#d9f7ee", fontSize: 12, marginTop: 3 }, close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" }, closeText: { color: "#fff", fontSize: 30 }, history: { flex: 1 }, messages: { padding: 14, gap: 12 }, empty: { color: "#617976", textAlign: "center", marginTop: 24 }, bubble: { maxWidth: "90%", alignSelf: "flex-start", backgroundColor: "#f3f8f7", borderColor: "#d6e9e4", borderWidth: 1, borderRadius: 14, padding: 12 }, mine: { alignSelf: "flex-end", backgroundColor: "#def7ee" }, sender: { fontSize: 12, fontWeight: "700", color: "#0f766e", marginBottom: 5 }, message: { color: "#153d37", fontSize: 15, lineHeight: 22 }, time: { color: "#617976", fontSize: 10, marginTop: 6 }, composer: { flexDirection: "row", alignItems: "flex-end", padding: 10, gap: 8, borderTopWidth: 1, borderColor: "#d6e9e4" }, input: { flex: 1, minHeight: 44, maxHeight: 110, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: "#d6e9e4", borderRadius: 12, color: "#153d37", fontSize: 15 }, send: { backgroundColor: "#0f766e", borderRadius: 12, minHeight: 44, paddingHorizontal: 15, justifyContent: "center" }, sendText: { color: "#fff", fontWeight: "700" }, disabled: { opacity: .4 }, errorRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8 }, error: { flex: 1, color: "#a33237", fontSize: 12 }, link: { color: "#0f766e", fontWeight: "700", padding: 8 }, earlier: { alignSelf: "center" },
});
