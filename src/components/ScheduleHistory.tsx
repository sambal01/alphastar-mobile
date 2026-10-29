import React, { useEffect, useRef, useState } from "react";
import { History, Search } from "lucide-react-native";
import { typography } from "../theme/typography";
import { cardSurface, colors, layout } from "../theme/layout";
import { Image, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { Appointment, QueueEntry, Session } from "../lib/api";
import { readCache, writeCache } from "../lib/cache";

const scheduleIllustration = require("../../assets/schedule.png");
const alphastarLogo = require("../../assets/alphastarlogo.png");

type HistoryCategory = "completed" | "cancelled" | "expired" | "other";

const terminalStatuses = new Set(["complete", "completed", "done", "success", "successful", "cancelled", "canceled", "expired", "rejected", "declined", "deleted", "no_show"]);
const normalizedStatus = (appointment: Appointment) => String(appointment.status || appointment.appointmentStatus || "pending")
  .trim().toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");
const historyCategory = (status: string): HistoryCategory => {
  if (["complete", "completed", "done", "success", "successful"].includes(status)) return "completed";
  if (["cancelled", "canceled"].includes(status)) return "cancelled";
  if (status === "expired") return "expired";
  return "other";
};
const statusLabel = (status: string) => status.replaceAll("_", " ").replace(/\b\w/g, character => character.toUpperCase());

export default function ScheduleHistory({ session, appointments, queue, stale = false, busy, historyOpen, onHistoryOpenChange, onCancel, onReschedule, onBookAppointment }: {
  session: Session;
  appointments: Appointment[];
  queue: QueueEntry[];
  stale?: boolean;
  busy: boolean;
  historyOpen: boolean;
  onHistoryOpenChange: (open: boolean) => void;
  onCancel: (appointment: Appointment) => void;
  onReschedule: (appointment: Appointment) => void;
  onBookAppointment: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [seenHistoryEvents, setSeenHistoryEvents] = useState<Set<string>>(() => new Set());
  const [historyNoticeReady, setHistoryNoticeReady] = useState(false);
  const historyOpenRequested = useRef(historyOpen);
  const pendingHistoryAcknowledgements = useRef(new Map<string, Set<string>>());
  const activePatientId = useRef(session.uid);
  const historyNoticeKey = (uid: string) => `alphastar-mobile:v2:history-notices:${encodeURIComponent(uid)}`;

  useEffect(() => {
    let current = true;
    activePatientId.current = session.uid;
    setSeenHistoryEvents(new Set());
    setHistoryNoticeReady(false);
    void readCache<unknown>(historyNoticeKey(session.uid)).then(saved => {
      if (!current) return;
      const events = Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : [];
      const combined = new Set(events);
      pendingHistoryAcknowledgements.current.get(session.uid)?.forEach(event => combined.add(event));
      setSeenHistoryEvents(combined);
      setHistoryNoticeReady(true);
    });
    return () => { current = false; };
  }, [session.uid]);
  const destinationStatuses = ["confirmed", "scheduled", "approved", "checked_in", "in_progress", "in_service", "in_consultation", "serving"];
  const schedulePriority = (appointment: Appointment) => {
    const status = normalizedStatus(appointment);
    if (["on_the_way", "checked_in", "in_progress", "in_service", "in_consultation", "serving"].includes(status)) return 0;
    if (["scheduled", "confirmed", "approved"].includes(status)) return 1;
    return 2;
  };
  const ordered = appointments.filter(appointment => !terminalStatuses.has(normalizedStatus(appointment))).sort((a, b) => {
    const priority = schedulePriority(a) - schedulePriority(b);
    if (priority) return priority;
    return (Date.parse(b.createdAt || b.scheduledAt || "") || 0) - (Date.parse(a.createdAt || a.scheduledAt || "") || 0);
  });
  const history = appointments.filter(appointment => terminalStatuses.has(normalizedStatus(appointment))).sort((a, b) =>
    (Date.parse(b.updatedAt || b.expiredAt || b.scheduledAt || b.createdAt || "") || 0)
      - (Date.parse(a.updatedAt || a.expiredAt || a.scheduledAt || a.createdAt || "") || 0),
  );
  const unreadHistoryEvents = history
    .filter(appointment => ["completed", "cancelled"].includes(historyCategory(normalizedStatus(appointment))))
    .map(appointment => `${appointment.recordKey || appointment.id}:${historyCategory(normalizedStatus(appointment))}`);
  const hasUnreadHistory = historyNoticeReady && unreadHistoryEvents.some(event => !seenHistoryEvents.has(event));
  const acknowledgeHistory = () => {
    const uid = session.uid;
    const key = historyNoticeKey(uid);
    const pending = pendingHistoryAcknowledgements.current.get(uid) || new Set<string>();
    unreadHistoryEvents.forEach(event => pending.add(event));
    pendingHistoryAcknowledgements.current.set(uid, pending);
    if (activePatientId.current === uid) {
      setSeenHistoryEvents(previous => new Set([...previous, ...unreadHistoryEvents]));
      setHistoryNoticeReady(true);
    }
    void readCache<unknown>(key).then(saved => {
      const existing = Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : [];
      const merged = new Set([...existing, ...(pendingHistoryAcknowledgements.current.get(uid) || [])]);
      return writeCache(key, [...merged]);
    });
  };
  useEffect(() => {
    historyOpenRequested.current = historyOpen;
  }, [session.uid, historyOpen]);
  const openHistory = () => {
    if (historyOpen || historyOpenRequested.current) return;
    historyOpenRequested.current = true;
    Keyboard.dismiss();
    acknowledgeHistory();
    onHistoryOpenChange(true);
  };
  const activeAppointment = ordered[0];
  const dateLabel = (value?: string) => {
    const date = new Date(value || "");
    return Number.isFinite(date.getTime()) ? date.toLocaleString("en-PH", {
      timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
    }) : "Date to be confirmed";
  };
  const appointmentDate = (value?: string) => {
    const date = new Date(value || "");
    return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-PH", {
      timeZone: "Asia/Manila", month: "long", day: "numeric", year: "numeric",
    }) : "To be confirmed";
  };
  const appointmentTime = (value?: string, endTime?: string) => {
    const date = new Date(value || "");
    if (!Number.isFinite(date.getTime())) return "To be confirmed";
    const start = date.toLocaleTimeString("en-PH", {
      timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit",
    });
    if (!endTime || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime)) return start;
    const day = new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 10);
    const end = new Date(`${day}T${endTime}:00+08:00`).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
    return `${start} – ${end}`;
  };
  const query = searchQuery.trim().toLocaleLowerCase();
  const matchesSearch = (appointment: Appointment) => !query || [
    appointment.serviceName,
    appointment.reason,
    normalizedStatus(appointment),
    appointment.scheduledAt,
    appointmentDate(appointment.scheduledAt),
    appointmentTime(appointment.scheduledAt, appointment.endTime),
    appointment.appointmentNumber,
    appointment.ref,
    appointment.referenceId,
    appointment.id,
  ].filter(Boolean).join(" ").toLocaleLowerCase().includes(query);
  const filteredHistory = history.filter(matchesSearch);
  const filteredAppointments = ordered.filter(matchesSearch);
  const visible = expanded ? filteredAppointments : filteredAppointments.slice(0, 3);
  const searchBar = <View style={styles.searchBar}>
    <Search size={21} color={colors.muted} />
    <TextInput
      accessibilityLabel="Search appointments, date, or service"
      allowFontScaling={false}
      autoCapitalize="none"
      autoCorrect={false}
      clearButtonMode="while-editing"
      multiline={false}
      onChangeText={value => { setSearchQuery(value); setExpanded(false); }}
      placeholder="Search date or service"
      placeholderTextColor="#718b83"
      returnKeyType="search"
      style={styles.searchInput}
      value={searchQuery}
    />
    {!historyOpen && <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Appointment history${hasUnreadHistory ? ", unread updates" : ""}`}
      accessibilityHint="Opens appointment history"
      onPress={openHistory}
      style={({ pressed }) => [styles.historySearchButton, pressed && styles.pressed]}
    >
      <History size={25} color={colors.accent} />
      {hasUnreadHistory && <View accessibilityLabel="Unread appointment update" style={styles.unreadDot} />}
    </Pressable>}
  </View>;
  const destinationFor = (appointment: Appointment) => {
    const assignedRoom = appointment.destinationRoom || appointment.destinationDepartment;
    return appointment.destinationFloor && assignedRoom ? `${appointment.destinationFloor} – ${assignedRoom}` : "";
  };
  if (historyOpen) {
    return <View style={styles.section}>
      {searchBar}
      <View style={styles.historyCountRow}><Text style={styles.count}>{filteredHistory.length} {filteredHistory.length === 1 ? "appointment" : "appointments"}</Text></View>
      {!filteredHistory.length && <View style={styles.emptyCard}>
        {!query && <Image
          accessibilityLabel="AlphaStar logo"
          resizeMode="contain"
          source={alphastarLogo}
          style={styles.historyEmptyLogo}
        />}
        <Text style={styles.emptyTitle}>{query ? "No matching appointments" : "No appointment history yet"}</Text>
        <Text style={styles.emptyText}>{stale ? "Appointment history is temporarily unavailable. Please check again shortly." : query ? "Try another service, date, or search term." : "Previous appointment records will appear here."}</Text>
      </View>}
      {filteredHistory.map(appointment => {
        const status = normalizedStatus(appointment);
        const category = historyCategory(status);
        const reference = appointment.appointmentNumber || appointment.ref || appointment.referenceId;
        return <View key={appointment.id} style={styles.historyCard}>
          <View style={styles.cardHeader}>
            <Text style={styles.service}>{appointment.serviceName || appointment.reason || "Clinic appointment"}</Text>
            <View style={[styles.status, styles.historyStatus, category === "completed" && styles.completedStatus, category === "cancelled" && styles.cancelledStatus, category === "expired" && styles.expiredStatus]}>
              <Text style={[styles.statusText, styles.historyStatusText, category === "completed" && styles.completedStatusText, category === "cancelled" && styles.cancelledStatusText, category === "expired" && styles.expiredStatusText]}>{statusLabel(status)}</Text>
            </View>
          </View>
          <View style={styles.historyDivider} />
          <Text style={styles.historyDateLabel}>APPOINTMENT DATE</Text>
          <Text style={styles.historyDate}>{appointmentDate(appointment.scheduledAt)}</Text>
          <Text style={styles.historyTime}>{appointmentTime(appointment.scheduledAt, appointment.endTime)}</Text>
          {!!reference && <View style={styles.historyMetaRow}><Text style={styles.metaLabel}>Reference</Text><Text style={styles.metaValue}>{reference}</Text></View>}
          {!!appointment.expiryReason && status === "expired" && <Text style={styles.historyReason}>{appointment.expiryReason}</Text>}
          {!!appointment.decisionReason && <Text style={styles.historyReason}>{appointment.decisionReason}</Text>}
        </View>;
      })}
    </View>;
  }
  return <View style={styles.section}>
    {searchBar}
    <View style={styles.listHeading}>
      <Text style={styles.listTitle}>Upcoming &amp; active</Text>
      {!!filteredAppointments.length && <Text style={styles.count}>{filteredAppointments.length} {filteredAppointments.length === 1 ? "appointment" : "appointments"}</Text>}
    </View>
    {!filteredAppointments.length && !query && <View style={styles.emptyCard}>
      <Image accessibilityLabel="Calendar with a plus sign" resizeMode="contain" source={scheduleIllustration} style={styles.scheduleEmptyIllustration} />
      <Text style={styles.emptyTitle}>No upcoming schedule</Text>
      {stale
        ? <Text style={styles.emptyText}>Appointments are temporarily unavailable. Please check again shortly.</Text>
        : <Text style={styles.emptyText}>You don’t have any upcoming appointments yet. Book a new appointment to <Text accessibilityRole="link" onPress={onBookAppointment} style={styles.inlineLink}>get started.</Text></Text>}
    </View>}
    {!filteredAppointments.length && !!query && <View style={styles.emptyCard}>
      <View style={styles.emptyIcon}><Search size={24} color={colors.accent} /></View>
      <Text style={styles.emptyTitle}>No matching appointments</Text>
      <Text style={styles.emptyText}>Try another service, date, or search term.</Text>
    </View>}
    {visible.map((appointment, index) => {
      const status = normalizedStatus(appointment);
      // A patient may revise a request only until staff has approved it.  The
      // server applies the same rule so a stale mobile screen cannot bypass it.
      const canReschedule = ["pending", "reschedule_requested"].includes(status);
      const canCancel = ["pending", "reschedule_requested", "confirmed", "approved", "scheduled"].includes(status);
      const isActive = activeAppointment?.id === appointment.id;
      const destination = destinationStatuses.includes(status) ? destinationFor(appointment) : "";
      const queueEntry = queue.find(entry => entry.appointmentId === appointment.id && !["completed", "cancelled", "canceled", "removed"].includes((entry.status || "").toLowerCase()));
      const queueNumber = queueEntry?.queueNo || (queueEntry?.queueNumber ? String(queueEntry.queueNumber) : "");
      return <View key={appointment.id} style={[styles.card, isActive && styles.activeCard, index === visible.length - 1 && styles.lastCard]}>
        <View style={styles.cardHeader}>
          <Text style={styles.service}>{appointment.serviceName || appointment.reason || "Clinic appointment"}</Text>
          <View style={styles.status}><Text style={styles.statusText}>{statusLabel(status)}</Text></View>
        </View>
        <View style={styles.schedulePanel}>
          <Text style={styles.scheduleLabel}>Appointment schedule</Text>
          <View style={styles.scheduleGrid}>
            <View style={styles.scheduleItem}><Text style={styles.scheduleKey}>Date</Text><Text style={styles.scheduleValue}>{appointmentDate(appointment.scheduledAt)}</Text></View>
            <View style={styles.scheduleItem}><Text style={styles.scheduleKey}>Time</Text><Text style={styles.scheduleValue}>{appointmentTime(appointment.scheduledAt, appointment.endTime)}</Text></View>
          </View>
        </View>
        {!!appointment.createdAt && <Text style={styles.bookedAt}>Booked on {dateLabel(appointment.createdAt)}</Text>}
        {!!(appointment.appointmentNumber || appointment.ref) && <View style={styles.reference}>
          <View style={styles.referenceRow}><Text style={styles.referenceLabel}>Reference</Text><Text style={styles.referenceValue}>{appointment.appointmentNumber || appointment.ref}</Text></View>
          <Text style={styles.referenceInstruction}>{["pending", "reschedule_requested"].includes(status)
            ? "Wait for clinic staff to approve your request before proceeding. Staff will coordinate your home visit and any payment."
            : ["approved", "confirmed", "scheduled"].includes(status)
              ? "Your home-service appointment is approved. Keep this reference for staff coordination; wait for staff instructions about your visit and any payment."
              : "Keep this reference for staff coordination. Follow staff instructions about your home visit and any payment."}</Text>
        </View>}
        {!!queueNumber && <View style={styles.queue}><Text style={styles.queueLabel}>Queue number</Text><Text style={styles.queueValue}>{queueNumber}</Text></View>}
        {!!destination && <View style={styles.destination}>
          <Text style={styles.destinationLabel}>Destination</Text>
          <Text style={styles.destinationValue}>{destination}</Text>
          <Text style={styles.destinationInstruction}>Please proceed to the {destination} when your queue number is called.</Text>
        </View>}
        {!!appointment.requestedScheduledAt && status === "reschedule_requested" && <Text style={styles.detail}>Requested new time: {dateLabel(appointment.requestedScheduledAt)}</Text>}
        {!!appointment.decisionReason && <Text style={styles.detail}>{appointment.decisionReason}</Text>}
        {status === "on_the_way" && <Text accessibilityLiveRegion="polite" style={styles.detail}>Our staff is on the way to your address. Please keep your phone available.</Text>}
        {!!appointment.staffUpdate && <Text selectable accessibilityLiveRegion="polite" style={styles.detail}>Staff update: {appointment.staffUpdate}</Text>}
        {(canReschedule || canCancel) && <View style={styles.actions}>
          {canReschedule && <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel={`Reschedule ${appointment.serviceName || "appointment"}`} onPress={() => onReschedule(appointment)} style={[styles.action, busy && styles.disabled]}><Text style={styles.actionText}>Reschedule</Text></Pressable>}
          {canCancel && <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel={`Cancel ${appointment.serviceName || "appointment"}`} onPress={() => onCancel(appointment)} style={[styles.action, busy && styles.disabled]}><Text style={styles.cancelText}>Cancel</Text></Pressable>}
        </View>}
      </View>;
    })}
    {filteredAppointments.length > 3 && <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.more}><Text style={styles.actionText}>{expanded ? "Show less" : `View all appointments (${filteredAppointments.length})`}</Text></Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  section: { marginTop: 0, width: "100%" },
  eyebrow: { ...typography.buttonSmall, color: colors.accent, fontSize: 12, letterSpacing: 1, marginBottom: 5 },
  subtitle: {
    ...typography.bodySmall,
    color: "#637b74",
    marginBottom: 16,
  },
  pressed: { opacity: 0.8 },
  searchBar: { ...cardSurface, alignItems: "center", flexDirection: "row", gap: 8, height: 62, borderRadius: 999, paddingHorizontal: 14, marginBottom: 20 },
  historySearchButton: { alignItems: "center", height: 44, justifyContent: "center", position: "relative", width: 38 },
  unreadDot: { backgroundColor: "#e04444", borderColor: colors.surface, borderRadius: 6, borderWidth: 1.5, height: 12, position: "absolute", right: 0, top: 2, width: 12 },
  searchInput: {
    ...typography.input,
    color: colors.text,
    flex: 1,
    fontSize: 14,
    height: 44,
    includeFontPadding: false,
    lineHeight: 20,
    minWidth: 0,
    paddingHorizontal: 0,
    paddingVertical: 0,
    textAlignVertical: "center",
  },
  listHeading: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between", gap: 8, marginBottom: 12 },
  listTitle: { ...typography.section, color: colors.text, flexShrink: 1 },
  count: { ...typography.bodySmall, color: colors.muted, fontSize: 12 },
  historyCountRow: { alignItems: "center", flexDirection: "row", justifyContent: "flex-end", marginBottom: 12 },
  card: { ...cardSurface, padding: 18, marginBottom: 16 },
  historyCard: { ...cardSurface, padding: 18, marginBottom: 12 },
  activeCard: { borderColor: "#0f8f82", borderWidth: 2 },
  lastCard: { marginBottom: 0 },
  cardHeader: { flexDirection: "column", alignItems: "flex-start", gap: 8 },
  service: {
    ...typography.section,
    color: "#214c44",
    flexShrink: 1,
    width: "100%",
  },
  status: { backgroundColor: "#e7f8f2", alignSelf: "flex-start", maxWidth: "100%", paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  historyStatus: { backgroundColor: "#eef2f3" },
  completedStatus: { backgroundColor: "#e5f5eb" },
  cancelledStatus: { backgroundColor: "#fcebea" },
  expiredStatus: { backgroundColor: "#fff2dd" },
  statusText: {
    ...typography.buttonSmall,
    color: "#0f766e",
  },
  historyStatusText: { color: "#586970" },
  completedStatusText: { color: "#287246" },
  cancelledStatusText: { color: "#a74343" },
  expiredStatusText: { color: "#98641b" },
  historyDivider: { borderTopColor: colors.border, borderTopWidth: 1, marginTop: 15, marginBottom: 12 },
  historyDateLabel: { ...typography.buttonSmall, color: colors.muted, fontSize: 11, letterSpacing: 0.8 },
  historyDate: { ...typography.button, color: colors.text, marginTop: 3 },
  historyTime: { ...typography.bodySmall, color: colors.muted, marginTop: 1 },
  historyMetaRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginTop: 12 },
  metaLabel: { ...typography.bodySmall, color: colors.muted },
  metaValue: { ...typography.buttonSmall, color: colors.text },
  historyReason: { ...typography.bodySmall, color: colors.muted, marginTop: 10 },
  schedulePanel: { backgroundColor: "#f4fbf9", borderColor: "#d6eee8", borderWidth: 1, borderRadius: layout.cardRadius, marginTop: 14, padding: 12 },
  scheduleLabel: { ...typography.buttonSmall, color: "#55746c", letterSpacing: 0.4, textTransform: "uppercase" },
  scheduleGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 8 },
  scheduleItem: { flex: 1, minWidth: 130 },
  scheduleKey: { ...typography.bodySmall, color: "#637b74" },
  scheduleValue: { ...typography.button, color: "#214c44", marginTop: 2 },
  bookedAt: { ...typography.bodySmall, color: "#637b74", marginTop: 10 },
  reference: { backgroundColor: "#f8fbfa", borderColor: "#e0ece8", borderRadius: 10, borderWidth: 1, marginTop: 10, padding: 10 },
  referenceRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8 },
  referenceLabel: { ...typography.bodySmall, color: "#637b74" },
  referenceValue: { ...typography.buttonSmall, color: "#365c52" },
  referenceInstruction: { ...typography.bodySmall, color: "#55746c", marginTop: 5 },
  queue: { alignItems: "center", backgroundColor: "#eef9ff", borderColor: "#c8e8f7", borderRadius: 10, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", marginTop: 12, paddingHorizontal: 12, paddingVertical: 9 },
  queueLabel: { ...typography.bodySmall, color: "#365c52" },
  queueValue: { ...typography.section, color: "#0b6f85" },
  detail: {
    ...typography.bodySmall,
    color: "#637b74",
    marginTop: 8,
  },
  destination: { backgroundColor: "#e8f7f4", borderColor: "#b9e4dc", borderWidth: 1, borderRadius: layout.cardRadius, marginTop: 12, padding: 12 },
  destinationLabel: { ...typography.buttonSmall, color: "#0f766e", textTransform: "uppercase" },
  destinationValue: { ...typography.button, color: "#214c44", marginTop: 4 },
  destinationInstruction: { ...typography.bodySmall, color: "#365c52", marginTop: 5 },
  activeLabel: { ...typography.buttonSmall, backgroundColor: "#e7f8f2", borderRadius: 999, color: "#0f766e", marginTop: 10, overflow: "hidden", paddingHorizontal: 9, paddingVertical: 5, alignSelf: "flex-start" },
  empty: {
    ...typography.bodySmall,
    color: "#637b74",
  },
  emptyCard: { ...cardSurface, alignItems: "center", borderRadius: 24, minHeight: 350, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 30 },
  emptyIcon: { alignItems: "center", backgroundColor: colors.accentSoft, borderRadius: 24, height: 48, justifyContent: "center", marginBottom: 12, width: 48 },
  scheduleEmptyIllustration: { alignSelf: "center", height: 190, marginBottom: 18, width: 210 },
  historyEmptyLogo: { alignSelf: "center", height: 100, marginBottom: 14, width: 100 },
  emptyTitle: { ...typography.sectionLarge, color: colors.text, textAlign: "center" },
  emptyText: { ...typography.body, color: colors.muted, textAlign: "center", marginTop: 10, maxWidth: 500 },
  inlineLink: { ...typography.medium, color: colors.accent, textDecorationLine: "underline" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 },
  action: { alignItems: "center", flex: 1, minHeight: layout.buttonHeight, justifyContent: "center", minWidth: 120, paddingHorizontal: 16, borderColor: colors.border, borderWidth: 1, borderRadius: layout.buttonRadius },
  actionText: {
    ...typography.button,
    color: "#0f766e",
  },
  cancelText: {
    ...typography.button,
    color: "#b64040",
  },
  disabled: { opacity: 0.5 },
  more: { minHeight: layout.buttonHeight, marginTop: 16, alignItems: "center", justifyContent: "center" },
});
