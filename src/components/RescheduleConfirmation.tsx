import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { typography } from "../theme/typography";

export default function RescheduleConfirmation({ visible, service, schedule, busy, onCancel, onConfirm }: {
  visible: boolean; service: string; schedule: string; busy: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  return <Modal transparent animationType="fade" visible={visible} onRequestClose={() => { if (!busy) onCancel(); }}>
    <View style={styles.backdrop}><View accessibilityViewIsModal style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Confirm reschedule</Text>
      <Text style={styles.copy}>{service}</Text><Text style={styles.schedule}>{schedule}</Text>
      <Text style={styles.copy}>Send this new schedule for staff approval? Your current appointment stays in place until staff approves the change.</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={[styles.button, styles.no]}><Text style={styles.noText}>No</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onConfirm} style={[styles.button, styles.yes, busy && styles.disabled]}><Text style={styles.yesText}>{busy ? "Sending..." : "Yes"}</Text></Pressable>
      </View>
    </View></View>
  </Modal>;
}
const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20, backgroundColor: "rgba(3, 19, 17, 0.56)" },
  card: { width: "100%", maxWidth: 420, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.98)", backgroundColor: "rgba(246,255,252,0.97)", padding: 24, shadowColor: "#0f172a", shadowOffset: {width: 0, height: 8}, shadowOpacity: .18, shadowRadius: 12 },
  title: { ...typography.section, color: "#031311", textAlign: "center", marginBottom: 14 },
  copy: { ...typography.bodySmall, color: "#173f3c", textAlign: "center", marginBottom: 12 },
  schedule: { ...typography.buttonSmall, color: "#173f3c", textAlign: "center", marginBottom: 14 },
  actions: { flexDirection: "row", gap: 10, marginTop: 8 }, button: {flex: 1, minHeight: 48, padding: 12, borderRadius: 10, borderWidth: 1.5, borderColor: "#18b6a8", alignItems: "center", justifyContent: "center"},
  no: { backgroundColor: "#fff" }, yes: { backgroundColor: "#18b6a8" }, noText: {...typography.buttonSmall,color: "#108979"}, yesText: {...typography.buttonSmall,color: "#fff"}, disabled: {opacity: .6},
});
