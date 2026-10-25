import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { PatientModal as Modal } from "./PatientPrivacyBoundary";
import { listenForPatientAlerts, type PatientAlert } from "../lib/patientAlerts";
import { popup } from "../theme/popup";

export default function PatientAlertHost({ scope }: { scope: string }) {
  const [entry, setEntry] = useState<{ scope: string; notice: PatientAlert } | null>(null);
  const notice = entry?.scope === scope ? entry.notice : null;
  const current = useRef<PatientAlert | null>(null);
  useEffect(() => {
    current.current = null; setEntry(null);
    const stop = listenForPatientAlerts(next => { current.current = next; setEntry({ scope, notice: next }); });
    return () => { current.current = null; stop(); };
  }, [scope]);
  const dismiss = (index?: number) => {
    if (!notice || current.current !== notice) return;
    const button = index === undefined ? notice.buttons.find(item => item.style === "cancel") : notice.buttons[index];
    current.current = null; setEntry(null);
    button?.onPress?.();
  };
  return <PatientAlertDialog notice={notice} onDismiss={dismiss} />;
}

export function PatientAlertDialog({ notice, onDismiss }: { notice: PatientAlert | null; onDismiss: (index?: number) => void }) {
  return <Modal transparent animationType="fade" visible={Boolean(notice)} onRequestClose={() => onDismiss()}>
    <View style={popup.backdrop}><View accessibilityViewIsModal style={popup.card}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
        <Text accessibilityRole="header" style={popup.title}>{notice?.title}</Text>
        {!!notice?.message && <Text style={popup.copy}>{notice.message}</Text>}
      </ScrollView>
      <View style={popup.actions}>
        {notice?.buttons.map((button, index) => {
          const secondary = button.style === "cancel";
          return <Pressable key={index} accessibilityRole="button" onPress={() => onDismiss(index)}
            style={({ pressed }) => [popup.button, secondary ? popup.secondary : popup.primary, pressed && { opacity: .78 }]}>
            <Text style={[popup.buttonText, secondary ? popup.secondaryText : popup.primaryText]}>{button.text || "OK"}</Text>
          </Pressable>;
        })}
      </View>
    </View></View>
  </Modal>;
}
