import React, { useEffect, useRef, useState } from "react";
import { typography } from "../theme/typography";
import { layout } from "../theme/layout";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import type { Session } from "../lib/api";
import { BookingSchedule, clinicDate, isBookingBackendUnavailable, loadBookingSlots, slotState, slotTimeLabel } from "../lib/booking";
import { isBookingDate } from "../lib/bookingDate";

type Props = {
  session: Session;
  service: string;
  date: string;
  selected: string;
  refreshKey: string;
  onSelect: (time: string) => void;
  onValidity: (valid: boolean) => void;
};
const colors = { available: "#effbf5", selected: "#0f8f82", full: "#d64545", unavailable: "#d9dfe0" };

export default function ServiceTimeSlots({ session, service, date, selected, refreshKey, onSelect, onValidity }: Props) {
  const [schedule, setSchedule] = useState<BookingSchedule | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [width, setWidth] = useState(0);
  const offset = useRef(0);
  const callbacks = useRef({ onSelect, onValidity });
  callbacks.current = { onSelect, onValidity };

  useEffect(() => {
    let disposed = false;
    let fetching = false;
    setSchedule(null);
    setLoading(true);
    setError("");
    callbacks.current.onValidity(false);
    const validDate = isBookingDate(date) && date >= clinicDate();
    async function refresh() {
      if (disposed || fetching || !validDate || !service) return;
      fetching = true;
      try {
        const result = await loadBookingSlots(session, service, date);
        if (disposed) return;
        const serverTime = Date.parse(result.serverNow);
        offset.current = Number.isFinite(serverTime) ? serverTime - Date.now() : 0;
        setNow(Date.now() + offset.current);
        setSchedule(result);
        setError("");
      } catch (e) {
        if (!disposed) setError(isBookingBackendUnavailable(e)
          ? "Appointment times are unavailable. Retrying automatically…"
          : e instanceof Error ? e.message : "Unable to load appointment times.");
      } finally {
        fetching = false;
        if (!disposed) setLoading(false);
      }
    }
    if (!validDate) { setLoading(false); setError("Choose today or a future date to view available times."); }
    else if (!service) { setLoading(false); setError("Select a service to view available times."); }
    void refresh();
    const clockTimer = setInterval(() => {
      setNow(Date.now() + offset.current);
    }, 1000);
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void refresh();
    }, 10000);
    const resumed = AppState.addEventListener("change", state => { if (state === "active") void refresh(); });
    return () => { disposed = true; clearInterval(clockTimer); clearInterval(timer); resumed.remove(); };
  }, [session.uid, session.idToken, service, date, refreshKey, retry]);

  const current = schedule?.date === date && schedule?.serviceName.toLowerCase() === service.toLowerCase();
  const slots = current ? schedule.slots.filter(slot => !slot.isBreak) : [];
  const selectionValid = !loading && !error && slots.some(slot => slot.startTime === selected && slotState(slot, date, now) === "available");
  useEffect(() => {
    callbacks.current.onValidity(selectionValid);
    if (selected && !selectionValid && !loading) callbacks.current.onSelect("");
  }, [selected, selectionValid, loading]);

  const columns = width >= 520 ? 3 : 2;
  const buttonWidth = width > 0 ? (width - 8 * (columns - 1)) / columns : "48%";
  return (
    <View>
      <View style={styles.legend}>
        {([["available", "Available"], ["selected", "Selected"], ["full", "Full"], ["unavailable", "Unavailable/Expired"]] as const).map(([key, label]) => (
          <View key={key} style={styles.legendItem}><View style={[styles.dot, { backgroundColor: colors[key] }]} /><Text style={styles.legendText}>{label}</Text></View>
        ))}
      </View>
      {loading && <ActivityIndicator style={styles.loading} color={colors.selected} accessibilityLabel="Loading service times" />}
      {!!error && <View style={styles.notice}><Text style={styles.noticeText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => setRetry(n => n + 1)} style={styles.retry}><Text style={typography.button}>Refresh times</Text></Pressable></View>}
      {!loading && !error && slots.length === 0 && <Text style={styles.noticeText}>No appointment times are scheduled for this service and date.</Text>}
      <View style={styles.grid} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
        {slots.map(slot => {
          const status = loading || error ? "unavailable" : slotState(slot, date, now);
          const active = status === "available" && selected === slot.startTime;
          const label = `${slotTimeLabel(slot.startTime)} – ${slotTimeLabel(slot.endTime)}`;
          return <Pressable key={slot.id} disabled={status !== "available"}
            accessibilityRole="button" accessibilityLabel={`${label}, ${active ? "selected" : status}`}
            accessibilityState={{ disabled: status !== "available", selected: active }}
            onPress={() => callbacks.current.onSelect(slot.startTime)}
            style={[styles.button, { width: buttonWidth, backgroundColor: colors[active ? "selected" : status] }]}>
            <Text
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              numberOfLines={1}
              style={[styles.time, (active || status === "full") && styles.whiteText]}
            >
              {label}
            </Text>
          </Pressable>;
        })}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendText: {
    ...typography.bodySmall,
    color: "#526964",
  },
  dot: { width: 12, height: 12, borderRadius: 3, borderWidth: 1, borderColor: "#b7c9c3" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  button: { height: layout.buttonHeight, borderRadius: layout.buttonRadius, borderWidth: 1, borderColor: "#e5e7eb", justifyContent: "center", alignItems: "center", paddingHorizontal: 4 },
  time: {
    ...typography.buttonSmall,
    color: "#24473f",
    textAlign: "center",
  },
  whiteText: { color: "#ffffff" },
  loading: { marginVertical: 12 },
  notice: { marginBottom: 12 },
  noticeText: {
    ...typography.bodySmall,
    color: "#526964",
    marginBottom: 8,
  },
  retry: { minHeight: layout.buttonHeight, padding: 12, alignSelf: "flex-start" },
});
