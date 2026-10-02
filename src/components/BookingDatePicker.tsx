import React, { useEffect, useState } from "react";
import { typography } from "../theme/typography";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import AppIcon from "./AppIcon";
import { cardSurface, colors, layout } from "../theme/layout";
import { clinicDate } from "../lib/booking";
import { bookingCalendarDays, bookingDateLabel, isBookingDate, shiftBookingMonth } from "../lib/bookingDate";

export default function BookingDatePicker({ value, onChange, initiallyExpanded = true, style }: { value: string; onChange: (date: string) => void; initiallyExpanded?: boolean; style?: StyleProp<ViewStyle> }) {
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
  const toggle = () => {
    if (!open) setMonth(!invalid ? value.slice(0, 7) : today.slice(0, 7));
    setOpen(!open);
  };
  return <View style={[styles.section, style]}>
    <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={`Preferred date, ${bookingDateLabel(value)}`} accessibilityState={{ expanded: open }} style={[styles.field, open && styles.focused]}>
      <AppIcon name="calendar" size={21} color="#0f8f82" />
      <Text style={styles.value}>{bookingDateLabel(value)}</Text>
      <AppIcon name={open ? "chevron-up" : "chevron-down"} size={20} color="#52706a" />
    </Pressable>
    <Text style={[styles.hint, invalid && styles.error]}>{invalid ? "Choose today or a future date for your visit." : open ? "Select a date to view available appointment times." : "Tap the date to choose another day."}</Text>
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
          {date && <Pressable accessibilityRole="button" accessibilityLabel={bookingDateLabel(date)} accessibilityState={{ disabled: date < today, selected: date === value }} disabled={date < today} onPress={() => { if (date >= clinicDate()) { onChange(date); setOpen(false); } else setToday(clinicDate()); }} style={[styles.day, date === today && styles.today, date === value && styles.selected]}>
            <Text style={[styles.dayText, date < today && styles.past, date === value && styles.selectedText]}>{Number(date.slice(-2))}</Text>
          </Pressable>}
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
  past: { color: "#b3c1bd" },
  selectedText: {
    ...typography.semibold,
    color: "#ffffff",
  },
});
