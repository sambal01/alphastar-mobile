import { useEffect, useRef, useState, type RefObject } from "react";
import { AppState, Image, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import LoadingLine from "./LoadingLine";
import type { Session } from "../lib/api";
import { endStaffConversation, mergeStaffMessages, openStaffConversation, readStaffConversation, requestStaffConnection, sendStaffMessage, sendStaffTyping, staffMessageId, type StaffChatMessage, type StaffConversation } from "../lib/staffChat";
import { assistantRelativeTime } from "../lib/chatPresentation";
import ChatTypingIndicator from "./ChatTypingIndicator";
import { isClinicOpen, STAFF_SUPPORT_HOURS } from "../lib/clinicHours";

const firstName = (value?: string) => ["Alphastar Staff", "Support assistant"].includes(value || "") ? value! : (value?.trim() || "Patient").split(/\s+/u)[0];
const initials = (value?: string) => (value?.trim() || "?").split(/\s+/u).map((part, index, all) => index === 0 || index === all.length - 1 ? Array.from(part)[0] : "").join("").toLocaleUpperCase().slice(0, 4);
const staffLabel = (row: StaffChatMessage) => firstName(row.name?.trim() || "Support assistant") + (row.staffRole === "admin" ? " · Admin" : row.staffRole === "staff" ? " · Staff" : "");
const absoluteTime = (value: string) => new Date(value).toLocaleString("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
// Retain the requested support-handoff typing cue, but never delay opening a transcript.
const introductionDelay = () => new Promise<void>(resolve => setTimeout(resolve, 1000));
const systemLabel = "Alphastar Support (System Message)";
const staffNoticeText = (value: string) => value.replace(/\s*\((?:Philippine time|oras sa Pilipinas)\)/gi, "");

export default function StaffChat({ session, height, onBack, onEnded = onBack, requestBackRef }: { session: Session; height: number; onBack: () => void; onEnded?: () => void; requestBackRef?: RefObject<(() => void) | null> }) {
  const [conversation, setConversation] = useState<StaffConversation | null>(null);
  const [messages, setMessages] = useState<StaffChatMessage[]>([]);
  const [before, setBefore] = useState("");
  const [text, setText] = useState(""), [error, setError] = useState("");
  const [loading, setLoading] = useState(true), [sending, setSending] = useState(false), [retry, setRetry] = useState(0);
  const [feedback, setFeedback] = useState(false), [rating, setRating] = useState<"up" | "down" | null>(null);
  const [comment, setComment] = useState("");
  const [clock, setClock] = useState(Date.now());
  const [requestLoading, setRequestLoading] = useState(false);
  const [earlierLoading, setEarlierLoading] = useState(false);
  const [systemReplyPending, setSystemReplyPending] = useState(false);
  const systemReplyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestTransition = useRef(false);
  const typing = useRef({ clientId: "", sequence: 0, cycle: 0, on: false, last: 0 });
  const draft = useRef(""), feedbackOpen = useRef(false);
  const generation = useRef(0), busy = useRef(false), current = useRef<StaffConversation | null>(null);
  const pending = useRef<{ text: string; id: string; cycle: number } | null>(null);
  const operationError = useRef("");
  const scroll = useRef<ScrollView>(null), nearBottom = useRef(true);
  const followComposer = useRef(false);
  const refresh = useRef<() => Promise<void>>(async () => {});
  function reportTyping(isTyping: boolean) {
    const row = current.current, marker = typing.current;
    if (row && marker.cycle !== row.cycle) { marker.on = false; marker.last = 0; marker.cycle = row.cycle; }
    if (!row || !["waiting", "connected"].includes(row.status) || isTyping && marker.on && Date.now() - marker.last < 2000 || !isTyping && !marker.on) return;
    marker.on = isTyping; marker.last = Date.now(); marker.clientId ||= staffMessageId();
    void sendStaffTyping(session, row.id, { cycle: row.cycle, isTyping, clientId: marker.clientId, sequence: ++marker.sequence }).catch(() => {});
  }
  function stopTyping() { reportTyping(false); }
  function refreshTyping() { reportTyping(Boolean(isClinicOpen() && current.current?.supportHours?.open !== false && AppState.currentState === "active" && !busy.current && !feedbackOpen.current && draft.current.trim())); }
  function scrollToLatest(animated = true) { nearBottom.current = true; scroll.current?.scrollToEnd({ animated }); }
  function keepLatestVisible() { if (followComposer.current || nearBottom.current) scrollToLatest(false); }
  function focusComposer() { followComposer.current = true; scrollToLatest(); }
  function changeText(value: string) { draft.current = value; setText(value); refreshTyping(); focusComposer(); }
  function cancelSystemReply() {
    if (systemReplyTimer.current !== null) {
      clearTimeout(systemReplyTimer.current); feedbackOpen.current = false; setFeedback(false);
    }
    systemReplyTimer.current = null; setSystemReplyPending(false);
  }
  function queueSystemReply(kind: "feedback" | "continue") {
    if (busy.current || systemReplyTimer.current !== null) return;
    const epoch = generation.current;
    Keyboard.dismiss(); followComposer.current = false; nearBottom.current = true;
    feedbackOpen.current = true; stopTyping(); setFeedback(false); setSystemReplyPending(true);
    systemReplyTimer.current = setTimeout(() => {
      systemReplyTimer.current = null;
      if (generation.current !== epoch) return;
      setSystemReplyPending(false);
      if (kind === "feedback") setFeedback(true);
      else { feedbackOpen.current = false; setRating(null); refreshTyping(); }
      scrollToLatest();
    }, 1000);
  }
  function openFeedback() {
    queueSystemReply("feedback");
  }
  function continueConversation() {
    queueSystemReply("continue");
  }
  function requestBack() {
    if (busy.current && !feedbackOpen.current) return;
    Keyboard.dismiss(); stopTyping(); cancelSystemReply(); onBack();
  }
  useEffect(() => {
    if (!requestBackRef) return;
    requestBackRef.current = requestBack;
    return () => { if (requestBackRef.current === requestBack) requestBackRef.current = null; };
  });
  function accept(row: StaffConversation, older = false) {
    if (row.provider !== "alphastar" || !row.cycle || !row.status) throw Error("Staff chat needs a clinic server update.");
    const previous = current.current;
    if (older || !previous) setBefore(row.before || "");
    setMessages(value => mergeStaffMessages(value, row.messages));
    if (!previous || row.updatedAt >= previous.updatedAt) {
      if (row.status === "ended" || previous && row.cycle !== previous.cycle) { typing.current.on = false; typing.current.last = 0; }
      current.current = row; setConversation(row);
      if (previous && row.cycle !== previous.cycle) { cancelSystemReply(); pending.current = null; draft.current = ""; feedbackOpen.current = false; setText(""); setRating(null); setComment(""); setFeedback(false); }
    }
  }
  useEffect(() => {
    const epoch = ++generation.current;
    let active = true, reading = false, id = "";
    cancelSystemReply(); busy.current = false; requestTransition.current = false; setRequestLoading(false); setEarlierLoading(false); setSending(false); setLoading(true); setError("");
    async function read() {
      if (!active || reading || AppState.currentState !== "active") return;
      reading = true;
      try {
        const result = await (id ? readStaffConversation(session, id) : openStaffConversation(session));
        if (!active || generation.current !== epoch) return;
        if (requestTransition.current) return;
        if (!id) { id = result.conversation.id; setBefore(result.conversation.before || ""); }
        accept(result.conversation); setError(operationError.current);
      } catch { if (active) setError(operationError.current || "Unable to connect. Tap Retry."); }
      finally { reading = false; if (active) setLoading(false); }
    }
    refresh.current = read; void read();
    const timer = setInterval(() => { refreshTyping(); void read(); }, 2000);
    const presentation = setInterval(() => { if (AppState.currentState === "active") setClock(Date.now()); }, 1000);
    const listener = AppState.addEventListener("change", state => { if (state === "active") { refreshTyping(); void read(); } else stopTyping(); });
    // Closing, logout and backgrounding do not end a mobile conversation.
    return () => { stopTyping(); active = false; generation.current++; if (systemReplyTimer.current !== null) clearTimeout(systemReplyTimer.current); systemReplyTimer.current = null; clearInterval(timer); clearInterval(presentation); listener.remove(); };
  }, [session.uid, session.idToken, retry]);
  async function send() {
    const row = current.current, value = text.trim(), epoch = generation.current;
    if (!isClinicOpen() || row?.supportHours?.open === false) { setError(STAFF_SUPPORT_HOURS); return; }
    if (!row || !["waiting", "connected"].includes(row.status) || !value || busy.current || feedbackOpen.current || systemReplyTimer.current !== null) return;
    const attempt = pending.current?.text === value && pending.current.cycle === row.cycle ? pending.current : { text: value, id: staffMessageId(), cycle: row.cycle };
    pending.current = attempt; busy.current = true; setSending(true); setError("");
    stopTyping();
    try {
      const result = await sendStaffMessage(session, row.id, value, attempt.id, row.cycle);
      if (generation.current !== epoch) return;
      setMessages(previous => mergeStaffMessages(previous, [result.message])); draft.current = ""; setText(""); pending.current = null; nearBottom.current = true;
    } catch { if (generation.current === epoch) { setError("Message not confirmed. Tap Send to retry."); void refresh.current(); } }
    finally { if (generation.current === epoch) { busy.current = false; setSending(false); } }
  }
  async function action(kind: "request" | "end", vote?: "up" | "down") {
    const row = current.current, epoch = generation.current;
    if (kind === "request" && (!isClinicOpen() || row?.supportHours?.open === false)) { setError(STAFF_SUPPORT_HOURS); return; }
    if (!row || busy.current) return;
    if (kind === "end") Keyboard.dismiss();
    if (vote) setRating(vote);
    busy.current = true; setSending(true); operationError.current = ""; setError("");
    requestTransition.current = kind === "request"; setRequestLoading(true);
    if (kind === "end") stopTyping();
    try {
      const [result] = await Promise.all([kind === "request" ? requestStaffConnection(session, row.id, row.cycle) : endStaffConversation(session, row.id, row.cycle, vote || null, comment.trim()), kind === "request" ? introductionDelay() : Promise.resolve()]);
      if (generation.current !== epoch) return;
      if (kind === "end" && result.conversation.status !== "ended") throw Error("Conversation was not ended.");
      accept(result.conversation); feedbackOpen.current = false; draft.current = ""; setFeedback(false); setRating(null); setComment(""); setText(""); pending.current = null; nearBottom.current = true;
      if (kind === "end") onEnded();
    } catch { if (generation.current === epoch) { operationError.current = kind === "end" ? vote || comment.trim() ? "Unable to save feedback. Tap Submit feedback to retry." : "Unable to end the conversation. Try again, or use Back to leave without ending it." : "Unable to save. Tap Retry."; setError(operationError.current); void refresh.current(); } }
    finally { if (generation.current === epoch) { busy.current = false; setSending(false); requestTransition.current = false; setRequestLoading(false); } }
  }
  async function earlier() {
    const row = current.current, epoch = generation.current;
    if (!row || !before || busy.current) return;
    busy.current = true;
    setEarlierLoading(true);
    try { const result = await readStaffConversation(session, row.id, before); if (generation.current === epoch) { nearBottom.current = false; accept(result.conversation, true); } }
    catch { if (generation.current === epoch) setError("Unable to load earlier messages."); }
    finally { if (generation.current === epoch) { busy.current = false; setEarlierLoading(false); } }
  }
  const supportOpen = isClinicOpen(clock) && conversation?.supportHours?.open !== false;
  const canSend = conversation && ["waiting", "connected"].includes(conversation.status);
  const staffTyping = supportOpen && canSend && (conversation?.typing?.staff?.expiresAt || 0) > clock;
  const profile = (kind: string, letters?: string) => <View accessible={false} style={s.avatar}>{kind === "clinic" ? <Image accessible={false} source={require("../../assets/alphastarlogo.png")} resizeMode="contain" style={s.logo} /> : <Text style={s.initials}>{letters || "?"}</Text>}</View>;
  const primary = (label: string, onPress: () => void, disabled = sending, stretch = false, pending = false) => <Pressable accessibilityRole="button" accessibilityState={{ busy: pending, disabled }} disabled={disabled} onPress={onPress} style={[s.send, stretch && s.feedbackAction, disabled && s.disabled]}><Text style={[s.sendText, stretch && s.feedbackActionText]}>{label}</Text></Pressable>;
  return <View style={[s.panel, { height }]}>
    <View style={s.header}><Text style={s.headerTitle}>CHAT WITH US</Text><Pressable accessibilityRole="button" accessibilityLabel="Close staff chat" disabled={sending && !feedback} onPress={requestBack} style={s.close}><Text style={s.closeText}>×</Text></Pressable></View>
    {(loading || earlierLoading || sending) && <LoadingLine label={loading ? "Loading conversation" : earlierLoading ? "Loading earlier messages" : "Updating conversation"} />}
    {!loading && <View style={s.toolbar} testID="staff-chat-toolbar"><Pressable accessibilityRole="button" accessibilityLabel="Back to Staff Support" disabled={sending && !feedback} onPress={requestBack} style={s.toolbarButton}><Text style={s.toolbarText}>Back</Text></Pressable>{canSend && !feedback && !systemReplyPending ? <Pressable accessibilityRole="button" disabled={sending} onPress={openFeedback} style={s.toolbarButton}><Text style={s.toolbarText}>End conversation</Text></Pressable> : null}</View>}
    {!loading && <>
      {!supportOpen && <Text accessibilityRole="text" style={s.ended}>{staffNoticeText(STAFF_SUPPORT_HOURS)}</Text>}
      <ScrollView ref={scroll} testID="staff-chat-history" style={s.history} contentContainerStyle={s.messages} keyboardShouldPersistTaps="handled" onLayout={keepLatestVisible} onScrollBeginDrag={() => { followComposer.current = false; nearBottom.current = false; }} onScroll={event => { const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent; nearBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 100; }} scrollEventThrottle={100} onContentSizeChange={() => { if (followComposer.current || nearBottom.current) scrollToLatest(); }}>
        {before && !feedback ? <Pressable accessibilityRole="button" accessibilityState={{ busy: earlierLoading, disabled: earlierLoading || sending }} disabled={earlierLoading || sending} onPress={() => void earlier()} style={s.earlier}><Text style={s.link}>{earlierLoading ? "Loading earlier messages…" : "Earlier messages"}</Text></Pressable> : null}
        {messages.map(row => <View key={row.id} style={[s.messageRow, row.sender === "visitor" && s.ownRow]}>
          {row.sender === "system" ? profile("initials", "S") : profile(row.avatar || (row.sender === "staff" && ["Support assistant", "Alphastar Staff"].includes(row.name || "Support assistant") ? "clinic" : "initials"), row.initials || initials(row.sender === "visitor" ? row.name || conversation?.visitorName : row.name))}
          <View style={s.bubbleContent}>
            <Text style={[s.messageSender, row.sender === "visitor" && s.ownSender]}>{row.sender === "system" ? systemLabel : row.sender === "staff" ? staffLabel(row) : firstName(row.name || conversation?.visitorName)}</Text>
            <View style={[s.bubbleSurface, row.sender === "visitor" && s.ownSurface]}>
              <Text selectable style={s.message}>{row.sender === "system" ? staffNoticeText(row.text) : row.text}</Text><Text accessibilityLabel={absoluteTime(row.time)} style={[s.time, s.messageTime]}>{assistantRelativeTime(Date.parse(row.time), clock, "english")}</Text>
            </View>
          </View>
        </View>)}
        {feedback ? <><View style={s.messageRow}>{profile("initials", "S")}<View style={s.bubbleContent}><Text style={s.messageSender}>{systemLabel}</Text><View style={s.bubbleSurface}><Text style={s.message}>Did this help?</Text></View></View></View>
          <View style={s.feedback}>
            <Text style={s.feedbackLabel}>Feedback is optional.</Text>
            <View style={s.rating}>{(["up", "down"] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={value === "up" ? "Like" : "Dislike"} accessibilityState={{ selected: rating === value, disabled: sending }} disabled={sending} onPress={() => void action("end", value)} style={[s.choice, s.ratingChoice, rating === value && s.chosen, sending && s.disabled]}><Text style={s.emoji}>{value === "up" ? "👍" : "👎"}</Text><Text style={s.ratingCaption}>{value === "up" ? "Like" : "Dislike"}</Text></Pressable>)}</View>
            <Text style={s.feedbackLabel}>Comment (optional)</Text>
            <TextInput accessibilityLabel="Feedback comment" placeholder="Share your feedback" placeholderTextColor="#7f9c98" value={comment} onChangeText={setComment} onFocus={focusComposer} onContentSizeChange={keepLatestVisible} onBlur={() => { followComposer.current = false; }} maxLength={1000} multiline editable={!sending} style={[s.input, s.comment]} />
            <View style={s.feedbackActions}><Pressable accessibilityRole="button" disabled={sending} onPress={continueConversation} style={[s.feedbackAction, s.keepChatting]}><Text style={s.keepChattingText}>Continue conversation</Text></Pressable>{primary(sending ? "Saving…" : rating || comment.trim() ? "Submit feedback" : "End conversation", () => void action("end", rating || undefined), sending, true, sending)}</View>
          </View>
        </> : null}
        {(systemReplyPending || requestLoading || !feedback && staffTyping) ? <View style={s.typingRow}><ChatTypingIndicator language="english" logoSource={require("../../assets/alphastarlogo.png")} circleAvatar avatarSize={30} label={`${systemReplyPending || requestLoading ? "Alphastar Support" : firstName(conversation?.connectedName || "Support assistant")} is typing…`} avatarInitials={systemReplyPending || requestLoading ? "S" : conversation?.connectedAvatar === "initials" ? conversation.connectedInitials || initials(conversation.connectedName) : undefined} /></View> : null}
      </ScrollView>
      {conversation?.status === "welcome" ? <View style={s.actions}>{primary(requestLoading ? "Connecting…" : "Yes, connect me to support", () => void action("request"), sending || !supportOpen, false, requestLoading)}</View>
        : conversation?.status === "ended" ? <View style={s.actions}><Text style={s.ended}>Conversation ended</Text>{primary(requestLoading ? "Connecting…" : "Continue conversation", () => void action("request"), sending || !supportOpen, false, requestLoading)}</View>
        : canSend && supportOpen ? <View style={s.composer} testID="staff-chat-composer"><TextInput accessibilityLabel="Message for clinic staff" placeholder="Type your message..." placeholderTextColor="#7f9c98" underlineColorAndroid="transparent" value={text} onChangeText={changeText} onFocus={focusComposer} onBlur={() => { followComposer.current = false; }} onContentSizeChange={keepLatestVisible} maxLength={2000} multiline editable={!sending && !feedback && !systemReplyPending} style={s.input} />{primary(sending && !feedback ? "Sending…" : "Send", () => void send(), earlierLoading || sending || feedback || systemReplyPending || !text.trim(), false, sending && !feedback)}</View> : null}
    </>}
    {error ? <View style={s.errorRow}><Text accessibilityRole="alert" style={s.error}>{staffNoticeText(error)}</Text><Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)}><Text style={s.link}>Retry</Text></Pressable></View> : null}
  </View>;
}
const s = StyleSheet.create({
  toolbar: { flexShrink: 0, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: "#d6e9e4" }, toolbarButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }, toolbarText: { color: "#0f766e", fontSize: 14 },
  feedbackError: { color: "#a33237", fontSize: 12 },
  feedbackActionText: { fontSize: 13, textAlign: "center" },
  feedbackActions: { flexDirection: "row", gap: 8, alignItems: "stretch" }, feedbackAction: { flex: 1, flexBasis: 0, minWidth: 0, minHeight: 48, borderWidth: 1, borderColor: "transparent", alignItems: "center", justifyContent: "center", paddingHorizontal: 8, paddingVertical: 8 }, keepChatting: { borderWidth: 1, borderColor: "#cfe5e1", borderRadius: 12, backgroundColor: "#fff" }, keepChattingText: { color: "#0f766e", fontWeight: "600", textAlign: "center", fontSize: 13 }, ratingChoice: { flex: 1, minHeight: 58, flexDirection: "row", gap: 8, padding: 8 }, ratingCaption: { color: "#153d37", fontWeight: "600", fontSize: 13 }, feedbackLabel: { color: "#617976", fontSize: 12, fontWeight: "600" },
  messageRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, maxWidth: "95%", alignSelf: "flex-start" }, ownRow: { flexDirection: "row-reverse", alignSelf: "flex-end" }, messageSender: { color: "#617976", fontSize: 11, fontWeight: "500", marginBottom: 4 }, messageTime: { textAlign: "right" }, typingRow: { alignSelf: "flex-start", maxWidth: "95%", backgroundColor: "transparent" }, headerTitle: { color: "#fff", fontSize: 14, fontWeight: "700", flexShrink: 1 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 2 }, headerEnd: { minHeight: 44, justifyContent: "center", paddingHorizontal: 6 }, headerEndText: { color: "#fff", fontSize: 11, fontWeight: "600" }, bubbleSurface: { borderWidth: 1, borderColor: "#d6e9e4", borderRadius: 4, padding: 10, backgroundColor: "#f3f8f7" }, ownSurface: { backgroundColor: "#def7ee" }, ownSender: { textAlign: "right" },
  avatar: { width: 30, height: 30, borderRadius: 15, flexShrink: 0, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderColor: "#cfe5e1", backgroundColor: "#fff" }, logo: { width: 30, height: 30 }, initials: { color: "#0f766e", fontWeight: "700", fontSize: 11 }, bubbleContent: { flexShrink: 1, minWidth: 0 }, typing: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 4 }, typingDots: { color: "#0f766e", fontSize: 16 }, typingLabel: { flexShrink: 1, color: "#617976", fontSize: 11 },
  actions: { padding: 14, gap: 10 }, feedback: { gap: 10, minWidth: 0, padding: 12, backgroundColor: "#fff", borderColor: "#d6e9e4", borderWidth: 1, borderRadius: 14 }, rating: { flexDirection: "row", gap: 10 }, choice: { minWidth: 48, minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#d6e9e4", borderRadius: 10 }, chosen: { backgroundColor: "#def7ee", borderColor: "#0f766e" }, emoji: { fontSize: 22 }, comment: { flex: 0, minHeight: 60, maxHeight: 80 }, end: { alignSelf: "center" }, ended: { textAlign: "center", color: "#617976" },
  panel: { width: "100%", backgroundColor: "#fff", overflow: "hidden" }, header: { flexShrink: 0, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "#0f766e", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, title: { color: "#fff", fontSize: 16, fontWeight: "700" }, subtitle: { color: "#d9f7ee", fontSize: 12, marginTop: 3 }, close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" }, closeText: { color: "#fff", fontSize: 30 }, history: { flex: 1, minHeight: 0 }, messages: { padding: 14, gap: 12 }, empty: { color: "#617976", textAlign: "center", marginTop: 24 }, bubble: { flexDirection: "row", gap: 8, maxWidth: "95%", alignSelf: "flex-start", backgroundColor: "#f3f8f7", borderColor: "#d6e9e4", borderWidth: 1, borderRadius: 14, padding: 10 }, mine: { alignSelf: "flex-end", backgroundColor: "#def7ee" }, sender: { fontSize: 12, fontWeight: "700", color: "#0f766e", marginBottom: 5 }, message: { color: "#153d37", fontSize: 15, lineHeight: 22 }, time: { color: "#617976", fontSize: 10, marginTop: 6 }, composer: { flexShrink: 0, flexDirection: "row", alignItems: "flex-end", padding: 10, gap: 8, borderTopWidth: 1, borderColor: "#d6e9e4" }, input: { flex: 1, minHeight: 44, maxHeight: 110, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: "#d6e9e4", borderRadius: 12, color: "#153d37", fontSize: 15 }, send: { backgroundColor: "#0f766e", borderRadius: 12, minHeight: 44, paddingHorizontal: 15, justifyContent: "center" }, sendText: { color: "#fff", fontWeight: "700" }, disabled: { opacity: .4 }, errorRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8 }, error: { flex: 1, color: "#a33237", fontSize: 12 }, link: { color: "#0f766e", fontWeight: "700", padding: 8 }, earlier: { alignSelf: "center" },
});
