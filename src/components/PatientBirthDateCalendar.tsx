import { useEffect, useRef, useState } from "react";
import { AppState, FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppIcon from "./AppIcon";
import { PatientModal } from "./PatientPrivacyBoundary";
import { clinicDate } from "../lib/booking";
import { bookingCalendarDays, shiftBookingMonth } from "../lib/bookingDate";
import { birthDateBounds, birthDateHeader, birthDateInMonth, birthMonthNames, initialBirthDate, isAllowedBirthDate } from "../lib/birthDateCalendar";
import { colors } from "../theme/layout";

const YEAR_ROW_HEIGHT = 52;
type Mode = "day" | "year" | "month";

export default function PatientBirthDateCalendar({ visible, value, onCancel, onConfirm }: {
  visible: boolean;
  value: string;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}) {
  const [today, setToday] = useState(clinicDate);
  const [selected, setSelected] = useState(() => initialBirthDate(value, today));
  const [month, setMonth] = useState(() => selected.slice(0, 7));
  const [mode, setMode] = useState<Mode>("day");
  const selectionRef = useRef(selected);
  const yearsRef = useRef<FlatList<number> | null>(null);
  const dimensions = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bounds = birthDateBounds(today);
  const selectedYear = Number(selected.slice(0, 4));
  const visibleYear = Number(month.slice(0, 4));
  const visibleMonth = Number(month.slice(5, 7));
  const years = Array.from({ length: 121 }, (_, index) => bounds.firstYear + index);
  const days = bookingCalendarDays(month);
  const weeks = Array.from({ length: days.length / 7 }, (_, index) => days.slice(index * 7, index * 7 + 7));
  const side = dimensions.width < 360 ? 16 : 22;
  const dialogWidth = Math.min(400, dimensions.width - insets.left - insets.right - side * 2);
  const availableHeight = dimensions.height - insets.top - insets.bottom - 32;
  const compact = availableHeight < 400;
  const headerHeight = compact ? 104 : 124;
  const bodyHeight = Math.max(0, Math.min(392, availableHeight - headerHeight - 64));
  const circleSize = Math.max(24, Math.min(40, (dialogWidth - 24) / 7 - 4));
  const canGoBack = month > bounds.minimum.slice(0, 7);
  const canGoNext = month < today.slice(0, 7);
  const selectedIndex = selectedYear - bounds.firstYear;
  const yearOffset = Math.max(0, selectedIndex * YEAR_ROW_HEIGHT - (bodyHeight - YEAR_ROW_HEIGHT) / 2);

  function select(date: string) { selectionRef.current = date; setSelected(date); }
  useEffect(() => {
    if (!visible) return;
    const liveToday = clinicDate();
    const initial = initialBirthDate(value, liveToday);
    setToday(liveToday); select(initial); setMonth(initial.slice(0, 7)); setMode("day");
  }, [visible, value]);
  useEffect(() => {
    if (!visible) return;
    const update = () => setToday(clinicDate());
    const timer = setInterval(update, 30_000);
    const subscription = AppState.addEventListener("change", state => { if (state === "active") update(); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [visible]);

  function moveMonth(offset: number) {
    const next = shiftBookingMonth(month, offset);
    const liveBounds = birthDateBounds(clinicDate());
    if (next < liveBounds.minimum.slice(0, 7) || next > liveBounds.maximum.slice(0, 7)) return;
    setMonth(next);
  }
  function chooseYear(year: number) {
    const next = birthDateInMonth(selectionRef.current, `${year}${selectionRef.current.slice(4, 7)}`, clinicDate());
    select(next); setMonth(next.slice(0, 7)); setMode("day");
  }
  function chooseMonth(monthNumber: number) {
    const next = birthDateInMonth(selectionRef.current, `${visibleYear}-${String(monthNumber).padStart(2, "0")}`, clinicDate());
    select(next); setMonth(next.slice(0, 7)); setMode("day");
  }
  function confirm() {
    const liveToday = clinicDate();
    if (!isAllowedBirthDate(selectionRef.current, liveToday)) {
      const next = initialBirthDate(selectionRef.current, liveToday);
      setToday(liveToday); select(next); setMonth(next.slice(0, 7)); setMode("day");
      return;
    }
    onConfirm(selectionRef.current);
  }

  return <PatientModal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
    <View style={[s.backdrop, { paddingHorizontal: side, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <View accessibilityViewIsModal style={[s.dialog, { width: dialogWidth, maxHeight: availableHeight }]}>
        <View style={[s.header, { height: headerHeight }, compact && s.compactHeader]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Choose birth year" accessibilityState={{ expanded: mode === "year" }}
            onPress={() => setMode(current => current === "year" ? "day" : "year")} style={s.yearToggle}>
            <Text maxFontSizeMultiplier={1.2} style={[s.headerYear, mode === "year" && s.headerActive]}>{selectedYear}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Show calendar days" onPress={() => setMode("day")} style={[s.dateToggle, compact && { minHeight: 40 }]}>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[s.headerDate, compact && { fontSize: 26, lineHeight: 35 }, mode !== "day" && s.headerInactive]}>{birthDateHeader(selected)}</Text>
          </Pressable>
        </View>
        <View style={{ height: bodyHeight }}>
          {mode === "year" ? <FlatList ref={yearsRef} accessibilityLabel="Birth year list" data={years} extraData={selectedYear} keyExtractor={year => String(year)}
            initialScrollIndex={Math.max(0, Math.min(years.length - 1, Math.floor(yearOffset / YEAR_ROW_HEIGHT)))}
            getItemLayout={(_, index) => ({ length: YEAR_ROW_HEIGHT, offset: YEAR_ROW_HEIGHT * index, index })}
            onLayout={() => yearsRef.current?.scrollToOffset({ offset: yearOffset, animated: false })}
            initialNumToRender={12} windowSize={5} removeClippedSubviews={false} showsVerticalScrollIndicator style={s.yearList}
            renderItem={({ item: year }) => <Pressable accessibilityRole="button" accessibilityLabel={`Select ${year}`} accessibilityState={{ selected: year === selectedYear }}
              onPress={() => chooseYear(year)} style={({ pressed }) => [s.yearRow, pressed && s.pressed]}>
              <Text maxFontSizeMultiplier={1.3} style={[s.yearText, year === selectedYear && s.yearSelected]}>{year}</Text>
            </Pressable>} /> : <ScrollView key={mode} showsVerticalScrollIndicator={false} contentContainerStyle={s.calendarBody}>
            <View style={s.monthRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Previous month" accessibilityState={{ disabled: !canGoBack }} disabled={!canGoBack} onPress={() => moveMonth(-1)} style={s.arrow}>
                <AppIcon name="chevron-left" size={24} color={canGoBack ? colors.text : "#c8d5d0"} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Choose birth month" accessibilityState={{ expanded: mode === "month" }} onPress={() => setMode(current => current === "month" ? "day" : "month")} style={s.monthToggle}>
                <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={s.monthTitle}>{birthMonthNames[visibleMonth - 1]} {visibleYear}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Next month" accessibilityState={{ disabled: !canGoNext }} disabled={!canGoNext} onPress={() => moveMonth(1)} style={s.arrow}>
                <AppIcon name="chevron-right" size={24} color={canGoNext ? colors.text : "#c8d5d0"} />
              </Pressable>
            </View>
            {mode === "month" ? <View style={s.grid}>
              {birthMonthNames.map((name, index) => {
                const disabled = visibleYear === bounds.currentYear && index + 1 > Number(today.slice(5, 7));
                return <Pressable key={name} accessibilityRole="button" accessibilityLabel={`Select ${name}`} accessibilityState={{ selected: index + 1 === visibleMonth, disabled }} disabled={disabled}
                  onPress={() => chooseMonth(index + 1)} style={({ pressed }) => [s.monthOption, pressed && s.pressed]}>
                  <Text style={[s.monthOptionText, index + 1 === visibleMonth && s.accent, disabled && s.disabled]}>{name.slice(0, 3)}</Text>
                </Pressable>;
              })}
            </View> : <View>
              <View style={s.weekRow}>
                {["S", "M", "T", "W", "T", "F", "S"].map((label, index) => <Text key={`weekday-${index}`} maxFontSizeMultiplier={1.3} numberOfLines={1} style={s.weekday}>{label}</Text>)}
              </View>
              {weeks.map((week, weekIndex) => <View key={`week-${weekIndex}`} style={s.weekRow}>
                {week.map((date, dayIndex) => date ? <Pressable key={date} accessibilityRole="button" accessibilityLabel={date}
                  accessibilityState={{ selected: date === selected, disabled: !isAllowedBirthDate(date, today) }} disabled={!isAllowedBirthDate(date, today)}
                  onPress={() => { if (isAllowedBirthDate(date, clinicDate())) select(date); }} style={s.dayCell}>
                  <View style={[s.circle, { width: circleSize, height: circleSize, borderRadius: circleSize / 2 }, date === selected && s.selectedCircle]}>
                    <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[s.dayText, date === today && s.accent, !isAllowedBirthDate(date, today) && s.disabled, date === selected && s.selectedText]}>{Number(date.slice(-2))}</Text>
                  </View>
                </Pressable> : <View key={`empty-${dayIndex}`} style={s.dayCell} />)}
              </View>)}
            </View>}
          </ScrollView>}
        </View>
        <View style={s.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel birth date selection" onPress={onCancel} style={({ pressed }) => [s.action, pressed && s.pressed]}><Text maxFontSizeMultiplier={1.5} style={s.actionText}>CANCEL</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Confirm birth date" onPress={confirm} style={({ pressed }) => [s.action, pressed && s.pressed]}><Text maxFontSizeMultiplier={1.5} style={s.actionText}>OK</Text></Pressable>
        </View>
      </View>
    </View>
  </PatientModal>;
}

const s = StyleSheet.create({
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(15, 41, 38, 0.5)" },
  dialog: { backgroundColor: "white", borderRadius: 8, overflow: "hidden", elevation: 10, shadowColor: "#172c28", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 16 },
  header: { backgroundColor: colors.accent, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 }, compactHeader: { paddingVertical: 8 },
  yearToggle: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", minWidth: 64 }, headerYear: { fontFamily: "Inter_600SemiBold", fontSize: 18, lineHeight: 25, color: "#d4f9ef" }, headerActive: { color: "white" },
  dateToggle: { minHeight: 44, justifyContent: "center" }, headerDate: { fontFamily: "Inter_600SemiBold", fontSize: 31, lineHeight: 42, color: "white" }, headerInactive: { color: "#b8e9df" },
  yearList: { flex: 1 }, yearRow: { height: YEAR_ROW_HEIGHT, alignItems: "center", justifyContent: "center" }, yearText: { fontFamily: "Inter_400Regular", fontSize: 19, lineHeight: 26, color: colors.text }, yearSelected: { fontFamily: "Inter_700Bold", fontSize: 26, lineHeight: 34, color: colors.accent },
  calendarBody: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 }, monthRow: { flexDirection: "row", alignItems: "center", marginBottom: 8, minHeight: 52 }, arrow: { width: 44, height: 48, justifyContent: "center", alignItems: "center" }, monthToggle: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: "center" }, monthTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16, lineHeight: 23, textAlign: "center", color: colors.text },
  grid: { flexDirection: "row", flexWrap: "wrap" }, weekRow: { flexDirection: "row", flexWrap: "nowrap" }, weekday: { flex: 1, minWidth: 0, paddingVertical: 10, fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 20, color: colors.muted, textAlign: "center" }, dayCell: { flex: 1, minWidth: 0, minHeight: 48, alignItems: "center", justifyContent: "center" }, circle: { alignItems: "center", justifyContent: "center" }, selectedCircle: { backgroundColor: colors.accent }, dayText: { fontFamily: "Inter_400Regular", fontSize: 15, lineHeight: 22, color: colors.text }, selectedText: { color: "white", fontFamily: "Inter_600SemiBold" }, accent: { color: colors.accent }, disabled: { color: "#c5cecb" },
  monthOption: { width: "33.333333%", minHeight: 64, justifyContent: "center", alignItems: "center" }, monthOptionText: { fontFamily: "Inter_600SemiBold", fontSize: 16, color: colors.text },
  actions: { height: 64, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", paddingHorizontal: 12, gap: 8 }, action: { minWidth: 64, minHeight: 48, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", borderRadius: 8 }, actionText: { fontFamily: "Inter_600SemiBold", fontSize: 15, lineHeight: 22, letterSpacing: 1, color: colors.accent }, pressed: { backgroundColor: colors.accentSoft },
});
