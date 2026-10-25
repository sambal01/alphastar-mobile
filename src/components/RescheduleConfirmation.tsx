import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { PatientModal as Modal } from "./PatientPrivacyBoundary";
import { popup } from "../theme/popup";
import { typography } from "../theme/typography";

export default function RescheduleConfirmation({ visible, service, schedule, busy, onCancel, onConfirm }: {
  visible: boolean; service: string; schedule: string; busy: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  return <Modal transparent animationType="fade" visible={visible} onRequestClose={() => { if (!busy) onCancel(); }}>
    <View style={styles.backdrop}><View accessibilityViewIsModal style={styles.card}>
      <ScrollView style={{ flexGrow: 0 }}>
      <Text accessibilityRole="header" style={styles.title}>Confirm reschedule</Text>
      <Text style={styles.copy}>{service}</Text><Text style={styles.schedule}>{schedule}</Text>
      <Text style={styles.copy}>Send this new schedule for staff approval? Your current appointment stays in place until staff approves the change.</Text>
      </ScrollView>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={[styles.button, styles.no]}><Text style={styles.noText}>No</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onConfirm} style={[styles.button, styles.yes, busy && styles.disabled]}><Text style={styles.yesText}>{busy ? "Sending..." : "Yes"}</Text></Pressable>
      </View>
    </View></View>
  </Modal>;
}
const styles = StyleSheet.create({
  backdrop: popup.backdrop,
  card: popup.card,
  title: popup.title,
  copy: popup.copy,
  schedule: { ...typography.buttonSmall, color: "#173f3c", textAlign: "center", marginBottom: 14 },
  actions: popup.actions, button: popup.button,
  no: popup.secondary, yes: popup.primary, noText: {...popup.buttonText,...popup.secondaryText}, yesText: {...popup.buttonText,...popup.primaryText}, disabled: {opacity: .6},
});
