import React, { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { Appointment, Session } from "../lib/api";
import { clinicDate, slotTimeLabel } from "../lib/booking";
import { bookingDateLabel, isBookingDate } from "../lib/bookingDate";
import { cardSurface, colors, layout } from "../theme/layout";
import { typography } from "../theme/typography";
import BookingDatePicker from "./BookingDatePicker";
import ServiceTimeSlots from "./ServiceTimeSlots";
import RescheduleConfirmation from "./RescheduleConfirmation";
import AppIcon from "./AppIcon";
import { usePatientDraft } from "../lib/usePatientDraft";

type Props = {
  session: Session;
  appointment: Appointment;
  appointments: Appointment[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (date: string, time: string) => Promise<void>;
};

export default function RescheduleAppointment({ session, appointment, appointments, busy, onCancel, onSubmit }: Props) {
  const { height, fontScale } = useWindowDimensions();
  const inlineActions = height < 640 || fontScale > 1.3;
  // This draft belongs only to the appointment being rescheduled.
  const [draft, setDraft] = usePatientDraft(session.uid, `reschedule.${appointment.id}`, () => {
    const scheduled = new Date(appointment.scheduledAt || "");
    const originalDate = Number.isFinite(scheduled.getTime()) ? clinicDate(scheduled) : clinicDate();
    return { date: originalDate < clinicDate() ? clinicDate() : originalDate, time: "" };
  });
  const { date, time } = draft;
  const setDate = (date: string) => setDraft(current => ({ ...current, date }));
  const setTime = (time: string) => setDraft(current => ({ ...current, time }));
  const [slotValid, setSlotValid] = useState(false);
  const [calendarValid, setCalendarValid] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const submitting = useRef(false);
  const serviceName = appointment.serviceName || "";
  const dateValid = isBookingDate(date) && date >= clinicDate();
  const canSubmit = !busy && Boolean(serviceName) && dateValid && calendarValid && Boolean(time) && slotValid;
  const selectionReady = dateValid && calendarValid && Boolean(time) && slotValid;
  const nextAction = !serviceName ? "Contact the clinic to update this appointment."
    : !dateValid ? "Choose today or a future date."
    : !calendarValid ? "Choose an available date."
    : !time ? "Select an available time to continue."
    : !slotValid ? "Checking your selected time..."
    : "Review your new schedule, then send your request.";
  const scheduled = new Date(appointment.scheduledAt || "");
  const currentDate = Number.isFinite(scheduled.getTime())
    ? scheduled.toLocaleDateString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" })
    : "To be confirmed";
  const currentTime = Number.isFinite(scheduled.getTime())
    ? scheduled.toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }) + (appointment.endTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(appointment.endTime) ? ` – ${slotTimeLabel(appointment.endTime)}` : "")
    : "To be confirmed";

  async function submit() {
    if (!canSubmit || submitting.current) return;
    submitting.current = true;
    try {
      await onSubmit(date, time);
      setConfirmVisible(false);
    } finally {
      submitting.current = false;
    }
  }

  const actions = (
    <View style={styles.footer}>
      <View accessibilityLiveRegion="polite" style={[styles.selection, selectionReady && styles.selectionReady]}>
        <AppIcon name={selectionReady ? "check-circle" : "clock"} size={20} color={colors.accent} />
        <View style={styles.flexCopy}>
          {selectionReady ? <>
            <Text style={styles.selectionLabel}>New requested schedule</Text>
            <Text style={styles.selectionValue}>{bookingDateLabel(date)} · {slotTimeLabel(time)}</Text>
          </> : <Text style={styles.helper}>{nextAction}</Text>}
        </View>
      </View>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Sends the new date and time to the clinic for review"
          accessibilityState={{ disabled: !canSubmit, busy }}
          disabled={!canSubmit}
          onPress={() => { if (canSubmit) setConfirmVisible(true); }}
          style={({ pressed }) => [styles.button, styles.submitButton, !canSubmit && !busy && styles.submitDisabled, pressed && styles.dimmed]}
        >
          {busy && <ActivityIndicator color={colors.surface} size="small" />}
          <Text style={[styles.submitText, !canSubmit && !busy && styles.submitDisabledText]}>{busy ? "Sending request..." : "Request reschedule"}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Goes back without changing your appointment"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onCancel}
          style={({ pressed }) => [styles.backButton, (pressed || busy) && styles.dimmed]}
        >
          <Text style={styles.cancelText}>Keep current schedule</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={styles.panel}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} bounces={false}>
        <View style={styles.summary}>
          <View style={styles.summaryHeading}>
            <View style={styles.summaryIcon}><AppIcon name="calendar" size={23} color={colors.accent} /></View>
            <View style={styles.flexCopy}>
              <Text style={styles.label}>Home-service appointment</Text>
              <Text style={styles.service}>{serviceName || "Home service"}</Text>
            </View>
          </View>
          <View style={styles.currentSchedule}>
            <Text style={styles.schedule}>{currentDate}</Text>
            <View style={styles.timeBadge}><AppIcon name="clock" size={14} color={colors.accent} /><Text style={styles.timeBadgeText}>{currentTime}</Text></View>
          </View>
        </View>
        <View pointerEvents={busy ? "none" : "auto"}>
          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <View style={styles.step}><Text style={styles.stepText}>1</Text></View>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Choose a date</Text>
            </View>
            <BookingDatePicker
              session={session}
              service={serviceName}
              excludedId={appointment.recordKey || appointment.id}
              refreshKey={appointments.map(item => `${item.id}:${item.status}:${item.updatedAt}`).join("|")}
              initiallyExpanded={false}
              style={styles.datePicker}
              value={date}
              onValidity={setCalendarValid}
              onChange={nextDate => {
                setCalendarValid(false);
                setSlotValid(false);
                setTime("");
                setDate(nextDate);
              }}
            />
          </View>
          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <View style={styles.step}><Text style={styles.stepText}>2</Text></View>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Home-service time</Text>
            </View>
            <Text style={styles.timeHint}>{bookingDateLabel(date)}</Text>
            {serviceName ? (
              <ServiceTimeSlots
                key={date}
                variant="reschedule"
                excludedId={appointment.recordKey || appointment.id}
                session={session}
                service={serviceName}
                date={date}
                selected={time}
                dateAvailable={calendarValid}
                refreshKey={appointments.map(item => `${item.id}:${item.status}:${item.updatedAt}`).join("|")}
                onSelect={setTime}
                onValidity={setSlotValid}
              />
            ) : <Text style={styles.helper}>The appointment's service is unavailable. Please contact the clinic for help rescheduling.</Text>}
          </View>
        </View>
        <View style={styles.notice}>
          <AppIcon name="info" size={18} color={colors.accent} />
          <Text style={styles.noticeText}>Your current appointment stays in place while the clinic reviews your request.</Text>
        </View>
        {inlineActions && actions}
      </ScrollView>
      {!inlineActions && actions}
      <RescheduleConfirmation visible={confirmVisible} service={serviceName} schedule={`${bookingDateLabel(date)} · ${slotTimeLabel(time)}`} busy={busy || submitting.current}
        onCancel={() => setConfirmVisible(false)} onConfirm={submit} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { alignSelf: "center", flex: 1, minHeight: 0, width: "100%", maxWidth: 600 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 2, paddingBottom: 12 },
  summary: { ...cardSurface, borderRadius: 18, padding: 16, marginBottom: 14 },
  summaryHeading: { flexDirection: "row", gap: 12, alignItems: "center" },
  summaryIcon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  flexCopy: { flex: 1, minWidth: 0 },
  label: { ...typography.bodySmall, fontSize: 12, lineHeight: 18, color: colors.muted },
  service: { ...typography.section, color: colors.text, marginTop: 2 },
  currentSchedule: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, marginTop: 12, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  schedule: { ...typography.body, color: colors.text, flexShrink: 1 },
  timeBadge: { paddingVertical: 4, flexDirection: "row", gap: 6, alignItems: "center" },
  timeBadgeText: { ...typography.buttonSmall, color: colors.accent },
  section: { ...cardSurface, padding: 14, borderRadius: 18, marginBottom: 14 },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  step: { minWidth: 28, minHeight: 28, paddingHorizontal: 7, paddingVertical: 3, alignItems: "center", justifyContent: "center" },
  stepText: { ...typography.buttonSmall, color: colors.accent },
  sectionTitle: { ...typography.section, color: colors.text, flex: 1 },
  datePicker: { marginBottom: 0 },
  timeHint: { ...typography.bodySmall, color: colors.muted, marginBottom: 14 },
  notice: { flexDirection: "row", gap: 8, alignItems: "flex-start", paddingHorizontal: 4, marginBottom: 12 },
  noticeText: { ...typography.bodySmall, color: "#42685f", flex: 1 },
  footer: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 12, marginTop: 4 },
  selection: { flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: 4, paddingVertical: 4, marginBottom: 10 },
  selectionReady: { backgroundColor: colors.subtle, padding: 10, borderRadius: 10 },
  selectionLabel: { ...typography.bodySmall, fontSize: 12, lineHeight: 18, color: colors.muted },
  selectionValue: { ...typography.buttonSmall, color: colors.text, marginTop: 2 },
  helper: { ...typography.bodySmall, color: colors.muted },
  actions: { gap: 2 },
  button: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", minHeight: layout.buttonHeight, borderRadius: layout.buttonRadius, paddingHorizontal: 12, paddingVertical: 12 },
  backButton: { alignItems: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderRadius: layout.buttonRadius },
  submitButton: { backgroundColor: colors.accent },
  submitDisabled: { backgroundColor: "#dfebe7" },
  submitDisabledText: { color: "#557169" },
  cancelText: { ...typography.buttonSmall, color: colors.accent, textAlign: "center" },
  submitText: { ...typography.buttonSmall, color: colors.surface, flexShrink: 1, textAlign: "center" },
  dimmed: { opacity: 0.6 },
});
