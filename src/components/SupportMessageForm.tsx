import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import AppIcon from "./AppIcon";
import { typography } from "../theme/typography";
import { prepareSupportMessage, supportTopics, type SupportMessageDraft } from "../lib/supportMessage";

export default function SupportMessageForm({ draft, language, disabled = false, onChange, onPrepare, onCancel, onLayout }: {
  draft: SupportMessageDraft; language: string; disabled?: boolean;
  onChange: (value: SupportMessageDraft) => void; onPrepare: (message: string) => void; onCancel: () => void;
  onLayout?: (offset: number) => void;
}) {
  const [expanded, setExpanded] = useState(false), [error, setError] = useState("");
  const tagalog = language !== "english", say = (en: string, tl: string) => tagalog ? tl : en;
  const topic = supportTopics.find(item => item.id === draft.topic);
  const change = (value: SupportMessageDraft) => { setError(""); onChange(value); };
  return <View style={styles.card} onLayout={event => onLayout?.(event.nativeEvent.layout.y)}>
    <Text accessibilityRole="header" style={styles.title}>{say("Message for staff", "Message para sa staff")}</Text>
    <Text style={styles.label}>{say("What is it about?", "Tungkol saan?")}</Text>
    <Pressable accessibilityRole="combobox" accessibilityLabel={say("What is it about?", "Tungkol saan?")}
      accessibilityState={{ expanded, disabled }} disabled={disabled} onPress={() => setExpanded(!expanded)} style={styles.select}>
      <Text style={styles.value}>{topic ? tagalog ? topic.tagalog : topic.label : say("Choose a topic...", "Pumili ng paksa...")}</Text>
      <AppIcon name={expanded ? "chevron-up" : "chevron-down"} size={18} color="#305c53" />
    </Pressable>
    {expanded && <View style={styles.options}>{supportTopics.map(item => <Pressable key={item.id} disabled={disabled}
      accessibilityRole="radio" accessibilityState={{ checked: item.id === draft.topic, disabled }}
      onPress={() => { change({ ...draft, topic: item.id, reviewed: false }); setExpanded(false); }} style={[styles.option, item.id === draft.topic && styles.selected]}>
      <Text style={styles.value}>{tagalog ? item.tagalog : item.label}</Text>
    </Pressable>)}</View>}
    <Text style={styles.label}>{say("What do you need help with?", "Ano ang tanong o problema mo?")}</Text>
    <TextInput multiline maxLength={600} editable={!disabled} accessibilityLabel={say("What do you need help with?", "Ano ang tanong o problema mo?")}
      placeholder={say("Tell us the issue. Leave out private details.", "Isulat ang problema. Huwag isama ang private details.")}
      placeholderTextColor="#7b8986" textAlignVertical="top" style={styles.input} value={draft.comments}
      onChangeText={comments => change({ ...draft, comments, reviewed: false })} />
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: draft.reviewed, disabled }} disabled={disabled}
      accessibilityLabel={say("I checked my message. It has no personal details, passwords, PINs, codes, or medical results.", "Na-check ko ang message. Wala itong personal na detalye, password, PIN, code, o medical result.")}
      onPress={() => change({ ...draft, reviewed: !draft.reviewed })} style={styles.consent}>
      <View style={[styles.checkbox, draft.reviewed && styles.checked]}>{draft.reviewed && <AppIcon name="check" size={16} color="#ffffff" />}</View>
      <Text style={styles.consentText}>{say("I checked my message. It has no personal details, passwords, PINs, codes, or medical results.", "Na-check ko ang message. Wala itong personal na detalye, password, PIN, code, o medical result.")}</Text>
    </Pressable>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <Pressable accessibilityRole="button" disabled={disabled} style={[styles.prepare, disabled && styles.disabled]} onPress={() => {
      const result = prepareSupportMessage(draft, language); if (result.error) setError(result.error); else if (result.message) onPrepare(result.message);
    }}><Text style={styles.prepareText}>{say("Prepare message", "Gumawa ng message")}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onCancel} style={styles.cancel}><Text style={styles.cancelText}>{say("Cancel", "Huwag ituloy")}</Text></Pressable>
  </View>;
}
const styles = StyleSheet.create({
  card: { backgroundColor: "#ffffff", borderWidth: 1, borderColor: "#d9e2df", borderRadius: 3, marginTop: 12, padding: 16, width: "100%", minWidth: 0 },
  title: { ...typography.semibold, fontSize: 17, lineHeight: 25, color: "#143f36", marginBottom: 16 },
  label: { ...typography.semibold, fontSize: 14, lineHeight: 21, color: "#204b40", marginBottom: 7, marginTop: 4 },
  select: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, padding: 12, borderWidth: 1, borderColor: "#cfe2dc", borderRadius: 3, marginBottom: 16 },
  value: { ...typography.bodySmall, flex: 1, color: "#204b40", fontSize: 14, lineHeight: 21, flexShrink: 1 },
  options: { borderWidth: 1, borderColor: "#cfe2dc", marginTop: -16, marginBottom: 16 },
  option: { minHeight: 44, justifyContent: "center", padding: 12 }, selected: { backgroundColor: "#e9f7f2" },
  input: { ...typography.bodySmall, color: "#204b40", minHeight: 128, padding: 12, borderWidth: 1, borderColor: "#cfe2dc", borderRadius: 3 },
  consent: { flexDirection: "row", alignItems: "flex-start", gap: 10, minHeight: 44, marginVertical: 16 },
  checkbox: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 3, borderColor: "#7f928b", alignItems: "center", justifyContent: "center", marginTop: 2 },
  checked: { backgroundColor: "#0d847b", borderColor: "#0d847b" },
  consentText: { ...typography.bodySmall, color: "#30584c", flex: 1, flexShrink: 1, fontSize: 12, lineHeight: 19 },
  prepare: { minHeight: 48, backgroundColor: "#0d847b", alignItems: "center", justifyContent: "center", padding: 12 },
  prepareText: { ...typography.semibold, fontSize: 14, color: "#ffffff", textAlign: "center" },
  cancel: { minHeight: 44, alignItems: "center", justifyContent: "center", padding: 10, marginTop: 8 },
  cancelText: { ...typography.semibold, fontSize: 13, color: "#0d847b" },
  error: { ...typography.bodySmall, color: "#b42318", marginBottom: 10 }, disabled: { opacity: .5 },
});
