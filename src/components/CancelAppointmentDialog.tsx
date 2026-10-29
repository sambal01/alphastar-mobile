import React, { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { PatientModal as Modal } from "./PatientPrivacyBoundary";
import { colors } from "../theme/layout";
import { popup } from "../theme/popup";
import { typography } from "../theme/typography";
import { useKeyboardFormScroll } from "../lib/useKeyboardFormScroll";

const reasons = ["Schedule conflict", "Not feeling well", "Booked by mistake", "Changed my mind", "Other"];

export default function CancelAppointmentDialog({ onClose, onConfirm }: {
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [selected, setSelected] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const other = selected === reasons[4];
  const formKeyboard = useKeyboardFormScroll(`cancel:${other}`);
  const reason = other ? details.trim() : selected;
  async function submit() {
    if (submitting.current || !reason) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await onConfirm(other ? `Other: ${reason}` : reason);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to cancel. Please try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return <Modal transparent animationType="fade" onRequestClose={() => { if (!submitting.current) onClose(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.overlay}>
      <View accessibilityViewIsModal style={styles.card}>
        <ScrollView ref={formKeyboard.scrollRef} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          onFocus={formKeyboard.onFocus} onBlur={formKeyboard.onBlur} onLayout={formKeyboard.keepFocusedVisible}
          onContentSizeChange={formKeyboard.keepFocusedVisible} onScroll={formKeyboard.onScroll} scrollEventThrottle={16}>
          <Text accessibilityRole="header" style={styles.title}>Cancel appointment?</Text>
          <Text style={styles.question}>Reason</Text>
          {reasons.map(option => <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: selected === option, disabled: busy }} disabled={busy} onPress={() => setSelected(option)} style={[styles.option, selected === option && styles.selected]}>
            <View style={[styles.radio, selected === option && styles.checked]} />
            <Text style={styles.optionText}>{option}</Text>
          </Pressable>)}
          {other && <TextInput accessibilityLabel="Other cancellation reason" placeholder="Please specify your reason" placeholderTextColor={colors.muted} value={details} onChangeText={setDetails} editable={!busy} multiline maxLength={900} style={styles.input} />}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        </ScrollView>
        <View style={popup.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Keep appointment" disabled={busy} onPress={onClose} style={[popup.button, popup.secondary, busy && styles.disabled]}><Text style={[popup.buttonText, popup.secondaryText]}>Keep</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel appointment" disabled={busy || !reason} onPress={submit} style={[popup.button, popup.primary, (busy || !reason) && styles.disabled]}><Text style={[popup.buttonText, popup.primaryText]}>{busy ? "Cancelling…" : "Cancel"}</Text></Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: popup.backdrop,
  card: popup.card,
  title: popup.title,
  question: popup.copy,
  option: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, marginBottom: 10 },
  selected: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: colors.muted },
  checked: { borderColor: colors.accent, borderWidth: 5 },
  optionText: { ...typography.button, color: colors.text, flexShrink: 1 },
  input: { ...typography.input, color: colors.text, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 90, textAlignVertical: "top", marginBottom: 12 },
  error: { ...typography.bodySmall, color: colors.danger, marginBottom: 12 },
  submit: { backgroundColor: colors.danger, borderRadius: 12, padding: 14, alignItems: "center", marginTop: 8 },
  submitText: { ...typography.button, color: "white" },
  disabled: { opacity: 0.45 },
  keep: { padding: 14, alignItems: "center" },
});
