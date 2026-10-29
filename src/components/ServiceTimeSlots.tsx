import React, { useEffect, useRef, useState } from "react";
import { typography } from "../theme/typography";
import { layout } from "../theme/layout";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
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
  variant?: "default" | "reschedule";
  excludedId?: string;
  dateAvailable?: boolean;
};
const colors = { available: "#effbf5", selected: "#0f8f82", full: "#d9dfe0", unavailable: "#d9dfe0" };

export default function ServiceTimeSlots({ session, service, date, selected, refreshKey, onSelect, onValidity, variant = "default", excludedId = "", dateAvailable = true }: Props) {
  const { fontScale } = useWindowDimensions();
  const readable = variant === "reschedule";
  const [loadedSchedule, setLoadedSchedule] = useState<{ owner: string; excludedId: string; value: BookingSchedule } | null>(null);
  const schedule = loadedSchedule?.owner === session.uid && loadedSchedule?.excludedId === excludedId ? loadedSchedule.value : null;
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
    setLoadedSchedule(null);
    setLoading(true);
    setError("");
    callbacks.current.onValidity(false);
    const validDate = isBookingDate(date) && date >= clinicDate();
    async function refresh() {
      if (disposed || fetching || !validDate || !service) return;
      fetching = true;
      try {
        const result = await loadBookingSlots(session, service, date, excludedId);
        if (disposed) return;
        const serverTime = Date.parse(result.serverNow);
        offset.current = Number.isFinite(serverTime) ? serverTime - Date.now() : 0;
        setNow(Date.now() + offset.current);
        setLoadedSchedule({ owner: session.uid, excludedId, value: result });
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
  }, [session.uid, session.idToken, service, date, refreshKey, retry, excludedId]);

  const current = schedule?.date === date && schedule?.serviceName.toLowerCase() === service.toLowerCase();
  const slots = current ? schedule.slots.filter(slot => !slot.isBreak) : [];
  const selectionValid = dateAvailable && !loading && !error && slots.some(slot => slot.startTime === selected && slotState(slot, date, now) === "available");
  useEffect(() => {
    callbacks.current.onValidity(selectionValid);
    if (selected && !selectionValid && !loading) callbacks.current.onSelect("");
  }, [selected, selectionValid, loading]);

  const columns = slots.length <= 3 || fontScale > 1.2 || (width > 0 && width < 320) ? 1 : width >= 720 ? 3 : 2;
  const buttonWidth = width > 0 ? (width - 8 * (columns - 1)) / columns : columns === 1 ? "100%" : "48%";
  return (
    <View>
      {!readable && <View style={styles.legend}>
        {([["available", "Available"], ["selected", "Selected"], ["full", "Full"], ["unavailable", "Unavailable/Expired"]] as const).map(([key, label]) => (
          <View key={key} style={styles.legendItem}><View style={[styles.dot, { backgroundColor: colors[key] }]} /><Text style={styles.legendText}>{label}</Text></View>
        ))}
      </View>}
      {loading && <ActivityIndicator style={styles.loading} color={colors.selected} accessibilityLabel="Loading service times" />}
      {!!error && <View style={styles.notice}><Text style={styles.noticeText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => setRetry(n => n + 1)} style={styles.retry}><Text style={typography.button}>Refresh times</Text></Pressable></View>}
      {!loading && !error && slots.length === 0 && <Text style={styles.noticeText}>No appointment times are scheduled for this service and date.</Text>}
      {!loading && !error && current && (Number(schedule.dailyBookedCount) >= 3 || slots.length === 3 && slots.every(slot => slot.bookedCount >= 1)) && <Text accessibilityLiveRegion="polite" style={styles.noticeText}>Fully Booked</Text>}
      <View style={styles.grid} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
        {slots.map(slot => {
          const slotStatus = slotState(slot, date, now);
          const status = loading || error || !dateAvailable && slotStatus === "available" ? "unavailable" : slotStatus;
          const active = status === "available" && selected === slot.startTime;
          const label = `${slotTimeLabel(slot.startTime)} to ${slotTimeLabel(slot.endTime)}`;
          return <Pressable key={slot.id} disabled={status !== "available"}
            accessibilityRole="button" accessibilityLabel={`${label}, ${active ? "selected" : status}`}
            accessibilityState={{ disabled: status !== "available", selected: active }}
            onPress={() => { if (status === "available") callbacks.current.onSelect(slot.startTime); }}
            style={[styles.button, readable && styles.readableButton, { width: buttonWidth, backgroundColor: readable && !active && status === "available" ? "#f4fbf8" : colors[active ? "selected" : status] }, readable && active && styles.readableSelected]}>
            <Text
              style={[styles.time, active && styles.whiteText]}
            >
              {label}
            </Text>
            <Text style={[styles.slotStatus, active && styles.whiteText]}>{active ? "Selected" : status === "available" ? "Available" : status === "full" ? slot.bookedCount > 0 ? "Already booked" : "Daily limit reached" : "Unavailable"}</Text>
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
  button: { minHeight: 68, paddingVertical: 10, borderRadius: layout.buttonRadius, borderWidth: 1, borderColor: "#b7c9c3", justifyContent: "center", alignItems: "center", paddingHorizontal: 8 },
  time: {
    ...typography.buttonSmall,
    color: "#24473f",
    textAlign: "center",
  },
  whiteText: { color: "#ffffff" },
  readableButton: { height: "auto", minHeight: 68, paddingHorizontal: 8, paddingVertical: 10, borderColor: "#cadfd8" },
  readableSelected: { borderColor: "#086f64", borderWidth: 2 },
  slotStatus: { ...typography.bodySmall, fontSize: 12, lineHeight: 18, color: "#526964", textAlign: "center", marginTop: 4 },
  loading: { marginVertical: 12 },
  notice: { marginBottom: 12 },
  noticeText: {
    ...typography.bodySmall,
    color: "#526964",
    marginBottom: 8,
  },
  retry: { minHeight: layout.buttonHeight, padding: 12, alignSelf: "flex-start" },
});
