import React, { useEffect, useState } from "react";
import { typography } from "../theme/typography";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import AppIcon from "./AppIcon";
import { cardSurface, colors, layout } from "../theme/layout";
import { BookingCalendar, clinicDate, loadBookingCalendar } from "../lib/booking";
import type { Session } from "../lib/api";
import { bookingCalendarDays, bookingDateLabel, bookingDayState, isBookingDate, shiftBookingMonth } from "../lib/bookingDate";

export default function BookingDatePicker({ value, onChange, initiallyExpanded = true, style, session, service = "", excludedId = "", refreshKey = "", onValidity }: {
  value: string; onChange: (date: string) => void; initiallyExpanded?: boolean; style?: StyleProp<ViewStyle>;
  session?: Session; service?: string; excludedId?: string; refreshKey?: string; onValidity?: (valid: boolean) => void;
}) {
  const [today, setToday] = useState(clinicDate);
  // The date step is calendar-first so patients can choose a day immediately.
  const [open, setOpen] = useState(initiallyExpanded);
  const [month, setMonth] = useState(() => isBookingDate(value) && value >= today ? value.slice(0, 7) : today.slice(0, 7));
  useEffect(() => {
    const update = () => setToday(clinicDate());
    const timer = setInterval(update, 30000);
    const subscription = AppState.addEventListener("change", state => { if (state === "active") update(); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, []);
  const invalid = !isBookingDate(value) || value < today;
  const visibleMonth = month < today.slice(0, 7) ? today.slice(0, 7) : month;
  const [availability, setAvailability] = useState<{ owner: string; excludedId: string; calendar: BookingCalendar } | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const checksAvailability = Boolean(session && service);
  const current = availability?.owner === session?.uid && availability?.excludedId === excludedId && availability?.calendar.month === visibleMonth && availability?.calendar.serviceName === service ? availability.calendar : null;
  useEffect(() => {
    let disposed = false, fetching = false;
    setAvailability(null); setError("");
    async function refresh() {
      if (!session || !service || disposed || fetching) return;
      fetching = true;
      try {
        const calendar = await loadBookingCalendar(session, service, visibleMonth, excludedId);
        if (!disposed) { setAvailability({ owner: session.uid, excludedId, calendar }); setError(""); }
      } catch { if (!disposed) setError("Availability is unavailable. Please retry."); }
      finally { fetching = false; }
    }
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === "active") void refresh(); }, 10000);
    const resumed = AppState.addEventListener("change", state => { if (state === "active") void refresh(); });
    return () => { disposed = true; clearInterval(timer); resumed.remove(); };
  }, [session?.uid, session?.idToken, service, visibleMonth, excludedId, refreshKey, retry, today]);
  const selectedDayState = bookingDayState(current?.days.find(day => day.date === value));
  const selectedAvailable = !invalid && (!checksAvailability || !error && selectedDayState === "available");
  const selectedUnavailable = !invalid && checksAvailability && Boolean(current) && selectedDayState !== "available";
  const availabilityLoading = checksAvailability && !current && !error;
  useEffect(() => { onValidity?.(selectedAvailable); }, [value, selectedAvailable, onValidity]);
  const toggle = () => {
    if (!open) setMonth(!invalid ? value.slice(0, 7) : today.slice(0, 7));
    setOpen(!open);
  };
  return <View style={[styles.section, style]}>
    <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={`Preferred date, ${bookingDateLabel(value)}${selectedUnavailable ? ", unavailable" : ""}`} accessibilityState={{ expanded: open, busy: availabilityLoading }} style={[styles.field, open && styles.focused, selectedUnavailable && styles.unavailable]}>
      <AppIcon name="calendar" size={21} color="#0f8f82" />
      <Text style={styles.value}>{bookingDateLabel(value)}</Text>
      <AppIcon name={open ? "chevron-up" : "chevron-down"} size={20} color="#52706a" />
    </Pressable>
    {invalid && <Text style={[styles.hint, styles.error]}>Choose today or a future date for your visit.</Text>}
    {availabilityLoading && <View accessibilityLiveRegion="polite" style={styles.progress}><ActivityIndicator size="small" color="#0f766e" /><Text style={styles.progressText}>Checking availability…</Text></View>}
    {checksAvailability && Boolean(error) && <Text accessibilityRole="alert" style={styles.hint}>{error}</Text>}
    {!!error && <Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)} style={styles.retry}><Text style={styles.retryText}>Retry availability</Text></Pressable>}
    {open && <View style={styles.calendar}>
      <View style={styles.heading}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" accessibilityState={{ disabled: visibleMonth <= today.slice(0, 7) }} disabled={visibleMonth <= today.slice(0, 7)} onPress={() => setMonth(shiftBookingMonth(visibleMonth, -1))} style={styles.arrow}>
          <AppIcon name="chevron-left" size={22} color={visibleMonth <= today.slice(0, 7) ? "#bac9c5" : "#0f766e"} />
        </Pressable>
        <Text style={styles.month}>{new Date(`${visibleMonth}-01T00:00:00Z`).toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" })}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setMonth(shiftBookingMonth(visibleMonth, 1))} style={styles.arrow}><AppIcon name="chevron-right" size={22} color="#0f766e" /></Pressable>
      </View>
      <View style={styles.grid}>
        {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => <Text key={`label-${index}`} style={styles.weekday}>{day}</Text>)}
        {bookingCalendarDays(visibleMonth).map((date, index) => <View key={date || `empty-${index}`} style={styles.cell}>
          {date && (() => {
            const day = current?.days.find(day => day.date === date);
            const dayState = bookingDayState(day);
            const disabled = date < today || checksAvailability && (Boolean(error) || dayState !== "available");
            const selected = date === value && !disabled;
            return <Pressable accessibilityRole="button" accessibilityLabel={bookingDateLabel(date) + (dayState === "full" ? ", fully booked" : "")} accessibilityState={{ disabled, selected }} disabled={disabled}
              onPress={() => {
                const currentDate = clinicDate();
                if (disabled || date < currentDate) { setToday(currentDate); return; }
                if (date !== value) onChange(date);
              }}
              style={[styles.day, date === today && styles.today, disabled && styles.unavailable, selected && styles.selected]}>
              <Text style={[styles.dayText, disabled && styles.past, selected && styles.selectedText]}>{Number(date.slice(-2))}</Text>
            </Pressable>;
          })()}
        </View>)}
      </View>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  section: { marginBottom: 22 },
  field: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: layout.inputHeight, borderWidth: 1, borderColor: colors.border, borderRadius: layout.buttonRadius, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 12 },
  focused: { borderColor: "#0f8f82" },
  value: {
    ...typography.input,
    flex: 1,
    color: "#214c44",
  },
  hint: {
    ...typography.bodySmall,
    color: "#637b74",
    marginTop: 8,
  },
  error: { color: "#ae3d37" },
  progress: { marginTop: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  progressText: { ...typography.bodySmall, color: "#637b74" },
  calendar: { ...cardSurface, padding: 8, marginTop: 16 },
  heading: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  arrow: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  month: {
    ...typography.section,
    flex: 1,
    textAlign: "center",
    color: "#214c44",
  },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  weekday: {
    ...typography.bodySmall,
    width: "14.285714%",
    textAlign: "center",
    color: "#637b74",
    paddingVertical: 8,
  },
  cell: { width: "14.285714%", padding: 2 },
  day: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: "transparent" },
  today: { borderColor: "#0f8f82" },
  selected: { backgroundColor: "#0f8f82" },
  dayText: {
    ...typography.buttonSmall,
    color: "#214c44",
  },
  past: { color: "#66736f" },
  unavailable: { backgroundColor: "#edf0f0", borderColor: "#d6dcdc" },
  retry: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  retryText: { ...typography.buttonSmall, color: "#0f766e" },
  selectedText: {
    ...typography.semibold,
    color: "#ffffff",
  },
});
