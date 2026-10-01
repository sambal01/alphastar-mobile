import { useEffect, useState } from "react";
import { typography } from "../theme/typography";
import { cardSurface, colors, layout } from "../theme/layout";
import { ActivityIndicator, AppState, StyleSheet, Text, View } from "react-native";
import type { Session } from "../lib/api";
import { LiveQueueEntry, LiveQueueSnapshot, QueueConnection, subscribeToLiveQueue } from "../lib/liveQueue";

const labels = { waiting: "Waiting", called: "Called", serving: "In Service", completed: "Completed", skipped: "Skipped" };

function Ticket({ entry, featured = false }: { entry: LiveQueueEntry; featured?: boolean }) {
  const destination = [entry.floor, entry.room || entry.department].filter(Boolean).join(" – ");
  return <View style={[styles.ticket, featured && styles.featuredTicket, entry.isOwn && styles.ownTicket]}>
    <View style={[styles.numberBox, featured && styles.featuredNumberBox]}>
      <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={[styles.number, featured && styles.featuredNumber]}>{entry.queueNo}</Text>
    </View>
    <View style={styles.ticketDetails}>
      <Text style={[styles.name, featured && styles.featuredText]}>{entry.patientName || "Patient"}{entry.isOwn ? " (You)" : ""}</Text>
      <Text style={[styles.service, featured && styles.featuredSubtext]}>{entry.serviceName || "Clinic service"}</Text>
      {featured && !!destination && <Text style={[styles.destination, styles.featuredSubtext]}>{destination}</Text>}
      <Text style={[styles.status, featured && styles.featuredSubtext]}>{labels[entry.status]}</Text>
    </View>
  </View>;
}

export function QueueBoard({ snapshot, connection }: { snapshot: LiveQueueSnapshot | null; connection: QueueConnection }) {
  const live = connection === "live";
  const own = snapshot?.ownEntry;
  const next = snapshot?.next;
  const waiting = (snapshot?.waiting || []).filter(entry => entry.id !== next?.id);
  const patientsAhead = own && ["waiting", "called"].includes(own.status) && snapshot?.ownPosition != null
    ? Math.max(0, snapshot.ownPosition - 1)
    : null;
  const destination = own?.floor ? [own.floor, own.room || own.department].filter(Boolean).join(" – ") : "";
  const connectionLabel = live ? "Live" : connection === "polling" ? "Updating" : connection === "expired" ? "Sign in again" : connection === "paused" ? "Paused" : connection === "unavailable" ? "Unavailable" : connection === "reconnecting" ? "Reconnecting" : "Connecting";
  const ownMessage = own?.status === "serving" ? "It’s your turn"
    : own?.status === "called" ? (destination ? "Please proceed to " + destination : "Please proceed to the clinic desk")
    : own?.status === "skipped" ? "Your number was skipped. Please speak with the clinic desk."
    : own?.status === "completed" ? "Your visit is complete"
    : own && snapshot?.ownPosition ? `Position ${snapshot.ownPosition} in today’s queue`
    : "Your position appears when clinic staff adds you to today’s queue.";

  return <View style={styles.page}>
    <View style={styles.headingRow}>
      <View style={styles.headingCopy}><Text style={styles.heading}>Today’s live queue</Text><Text style={styles.subtitle}>Follow your turn at Alphastar.</Text></View>
      <View style={styles.connection}><View style={[styles.dot, !live && styles.offlineDot]} /><Text style={styles.connectionText}>{connectionLabel}</Text></View>
    </View>
    {!live && <View style={styles.notice} accessibilityLiveRegion="polite"><Text style={styles.noticeText}>{connection === "expired" ? "Your session needs to reconnect. Sign in again if this message remains." : connection === "unavailable" ? "The clinic queue is not configured for this app. Please contact the clinic." : connection === "polling" ? "Queue information is updating. Live changes will resume when connected." : snapshot ? "Showing the last update. Live changes will resume when connected." : "Connecting to the clinic’s live queue…"}</Text></View>}
    {!snapshot && connection !== "unavailable" && <ActivityIndicator color="#0f8f82" style={styles.loader} accessibilityLabel="Loading the live queue" />}
    {snapshot && <>
      <View style={styles.queueSummary} accessibilityLiveRegion="polite">
        <View style={styles.queueStat} accessible accessibilityLabel={`${snapshot.totalWaiting} ${snapshot.totalWaiting === 1 ? "patient" : "patients"} waiting`}>
          <Text testID="queue-waiting-count" style={styles.queueTotal}>{snapshot.totalWaiting}</Text>
          <Text style={styles.queueStatLabel}>{snapshot.totalWaiting === 1 ? "Patient waiting" : "Patients waiting"}</Text>
        </View>
        <View style={styles.queueStat} accessible accessibilityLabel={`${snapshot.nowServing.length} ${snapshot.nowServing.length === 1 ? "patient" : "patients"} being served`}>
          <Text testID="queue-serving-count" style={styles.queueTotal}>{snapshot.nowServing.length}</Text>
          <Text style={styles.queueStatLabel}>Being served</Text>
        </View>
      </View>
      <View style={styles.positionCard} accessibilityLiveRegion="polite">
        <Text style={styles.sectionLabel}>Your place in line</Text>
        <Text style={styles.positionTitle}>{own?.queueNo || "No queue number yet"}</Text>
        <Text style={styles.positionText}>{ownMessage}</Text>
        {patientsAhead !== null && <Text testID="queue-ahead-count" style={styles.aheadText}>{patientsAhead === 0 ? "No patients ahead of you." : `${patientsAhead} ${patientsAhead === 1 ? "patient" : "patients"} ahead of you`}</Text>}
        {own?.status === "waiting" && own.id === next?.id && <Text style={styles.nextHint}>You’re next in the waiting queue.</Text>}
      </View>
      {own && own.status !== "completed" && <View style={styles.positionCard} accessibilityLiveRegion="polite">
        <Text style={styles.sectionLabel}>{own.journeyStatus === "transferred_to_next_service" ? "NEXT SERVICE" : "YOUR DESTINATION"}</Text>
        <Text style={styles.positionText}>{own.serviceName}</Text>
        <Text style={styles.positionText}>{own.journeyStatus === "transferred_to_next_service" ? "Transferred to Next Service" : own.journeyStatus === "proceed_to_floor" ? "Proceed to Floor" : labels[own.status]}</Text>
        <Text style={[styles.positionTitle,{fontSize:36,lineHeight:44}]}>{destination || "Ask the clinic desk"}</Text>
        <Text style={styles.positionText}>{destination ? (own.previousService ? `Your ${own.previousService} is complete. ` : "") + `Please proceed to the ${destination}${own.status === "called" || own.status === "serving" ? " now." : " when your queue number is called."}` : "Staff will confirm your destination."}</Text>
        {!!own.nextService && <Text style={styles.positionText}>Next: {own.nextService}{own.nextFloor ? ` – ${[own.nextFloor, own.nextRoom].filter(Boolean).join(" – ")}` : ""}</Text>}
      </View>}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Now serving ({snapshot.nowServing.length})</Text>
        {snapshot.nowServing.length ? snapshot.nowServing.map(entry => <Ticket key={entry.id} entry={entry} featured />) : <View style={styles.emptyCard}><Text style={styles.emptyText}>No patient is being served right now.</Text></View>}
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Next</Text>
        {next ? <Ticket entry={next} /> : <View style={styles.emptyCard}><Text style={styles.emptyText}>No patients are waiting.</Text></View>}
      </View>
      <View style={styles.section}>
        <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>Also waiting</Text><Text style={styles.count}>{waiting.length}</Text></View>
        {waiting.length ? waiting.map(entry => <Ticket key={entry.id} entry={entry} />) : <Text style={styles.emptyText}>No other patients in line.</Text>}
      </View>
      {!!snapshot.entries.filter(entry => entry.status === "skipped").length && <View style={styles.section}>
        <Text style={styles.sectionTitle}>Skipped</Text>
        {snapshot.entries.filter(entry => entry.status === "skipped").map(entry => <Ticket key={entry.id} entry={entry} />)}
      </View>}
      <Text style={styles.footer}>Updates automatically</Text>
    </>}
  </View>;
}

export default function LiveQueue({ session }: { session: Session }) {
  const [snapshot, setSnapshot] = useState<LiveQueueSnapshot | null>(null);
  const [connection, setConnection] = useState<QueueConnection>("connecting");
  useEffect(() => {
    setSnapshot(null);
    let unsubscribe: (() => void) | undefined;
    const start = () => {
      unsubscribe?.();
      unsubscribe = subscribeToLiveQueue(session, setSnapshot, setConnection);
    };
    if (AppState.currentState !== "background" && AppState.currentState !== "inactive") start();
    const appState = AppState.addEventListener("change", state => {
      if (state === "active") start();
      else { unsubscribe?.(); unsubscribe = undefined; setConnection("paused"); }
    });
    return () => { unsubscribe?.(); appState.remove(); };
  }, [session.uid, session.idToken]);
  return <QueueBoard snapshot={snapshot} connection={connection} />;
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 680, alignSelf: "center", paddingBottom: 20 },
  headingRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 12 },
  headingCopy: { flex: 1 },
  heading: {
    ...typography.sectionLarge,
    color: "#173f3c",
  },
  subtitle: {
    ...typography.bodySmall,
    color: "#5e7b74",
    marginTop: 5,
  },
  connection: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 8 },
  connectionText: {
    ...typography.bodySmall,
    color: "#46675f",
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#0f8f82" },
  offlineDot: { backgroundColor: "#8b9c96" },
  notice: { borderWidth: 1, borderColor: "#bddbd1", backgroundColor: "#f3fbf8", padding: 12, borderRadius: 12, marginBottom: 14 },
  noticeText: {
    ...typography.bodySmall,
    color: "#55746c",
  },
  loader: { marginVertical: 28 },
  queueSummary: { ...cardSurface, flexDirection: "row", flexWrap: "wrap", gap: 12, padding: 16, marginBottom: 16 },
  queueStat: { flexGrow: 1, flexBasis: 120, minWidth: 0 },
  queueTotal: { ...typography.headingLarge, color: colors.accent, fontVariant: ["tabular-nums"] },
  queueStatLabel: { ...typography.bodySmall, color: colors.text, marginTop: 4 },
  aheadText: { ...typography.buttonSmall, color: "#126e61", marginTop: 8 },
  positionCard: { borderRadius: 16, borderWidth: 1, borderColor: "#a6d8cb", backgroundColor: "#e8faf3", padding: 18, marginBottom: 24 },
  sectionLabel: {
    ...typography.bodySmall,
    color: "#54786e",
    marginBottom: 8,
  },
  positionTitle: {
    ...typography.headingSmall,
    color: "#126e61",
    marginBottom: 6,
  },
  positionText: {
    ...typography.bodySmall,
    color: "#375e53",
  },
  nextHint: {
    ...typography.bodySmall,
    marginTop: 6,
    color: "#0f766e",
  },
  section: { marginBottom: 22 },
  sectionTitle: {
    ...typography.section,
    color: "#173f3c",
    marginBottom: 10,
  },
  sectionHeading: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  count: {
    ...typography.bodySmall,
    color: "#607f75",
  },
  ticket: { ...cardSurface, flexDirection: "row", alignItems: "center", gap: 14, padding: 18, marginBottom: 16, minHeight: 100 },
  featuredTicket: { backgroundColor: "#0f8f82", borderColor: "#0f8f82" },
  ownTicket: { borderColor: colors.accent, borderWidth: 1 },
  numberBox: { width: 64, minHeight: 58, borderRadius: 12, backgroundColor: colors.subtle, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  featuredNumberBox: { backgroundColor: "rgba(255,255,255,0.16)" },
  number: {
    ...typography.headingSmall,
    color: "#137668",
    textAlign: "center",
  },
  featuredNumber: { color: "#ffffff" },
  ticketDetails: { flex: 1, minWidth: 0 },
  name: {
    ...typography.button,
    color: "#254b40",
    marginBottom: 4,
  },
  service: {
    ...typography.bodySmall,
    color: "#5d7b71",
  },
  destination: {
    ...typography.buttonSmall,
    color: "#167868",
    marginTop: 4,
  },
  status: {
    ...typography.buttonSmall,
    color: "#167868",
    marginTop: 5,
  },
  featuredText: { color: "#ffffff" },
  featuredSubtext: { color: "#e1fbf2" },
  emptyCard: { ...cardSurface, padding: 18 },
  emptyText: {
    ...typography.bodySmall,
    color: "#628176",
  },
  footer: {
    ...typography.bodySmall,
    color: "#69867c",
    textAlign: "center",
    marginTop: 4,
  },
});
