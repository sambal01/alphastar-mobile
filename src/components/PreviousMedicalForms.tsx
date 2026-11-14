import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { PreviousExaminationForm } from "../lib/examinationHistory";
import { examinationReference } from "../lib/examinations";

export default function PreviousMedicalForms({ forms, historical, onSelect, onCurrent }: {
  forms: PreviousExaminationForm[];
  historical: boolean;
  onSelect: (form: PreviousExaminationForm) => void;
  onCurrent: () => void;
}) {
  const [open, setOpen] = useState(false);
  const date = (value?: string) => {
    const timestamp = Date.parse(value || "");
    return Number.isFinite(timestamp) ? new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }).format(timestamp) : "Date not recorded";
  };
  return <View style={styles.section}>
    <View style={styles.actions}>
      {historical && <Pressable accessibilityRole="button" onPress={onCurrent} style={styles.button}><Text style={styles.buttonText}>Current Form</Text></Pressable>}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)} style={styles.button}>
        <Text style={styles.buttonText}>Previous Forms ({forms.length}) {open ? "▴" : "▾"}</Text>
      </Pressable>
    </View>
    {historical && <Text style={styles.hint}>Previous form · Read-only</Text>}
    {open && <View style={styles.list}>
      {!forms.length && <Text style={styles.hint}>No previous completed forms.</Text>}
      {forms.map(form => <Pressable key={form.key + ":" + form.ref} accessibilityRole="button" accessibilityLabel={`View previous form submitted ${date(form.record.submittedAt || form.record.recordedAt)}`}
        onPress={() => { onSelect(form); setOpen(false); }} style={styles.item}>
        <View style={styles.copy}><Text style={styles.reference}>{examinationReference(form.record.medicalRecordId || form.key)}</Text>
          <Text style={styles.date}>Submitted: {date(form.record.submittedAt || form.record.recordedAt)}</Text>
          <Text style={styles.date}>Saved: {date(form.record.lastEditedAt || form.record.reviewedAt || form.record.updatedAt)}</Text>
        </View><Text style={styles.buttonText}>View</Text>
      </Pressable>)}
    </View>}
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: 10, marginBottom: 14 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: { minHeight: 42, flexGrow: 1, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: "#b9ded6", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#fff" },
  buttonText: { color: "#0f766e", fontWeight: "600", fontSize: 13 },
  list: { gap: 8 },
  item: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: "#d6e8e4", borderRadius: 12, padding: 12, backgroundColor: "#fff" },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  reference: { color: "#174c43", fontWeight: "600", fontSize: 13 },
  date: { color: "#617b75", fontSize: 12, lineHeight: 17 },
  hint: { color: "#617b75", fontSize: 13, lineHeight: 19 },
});
