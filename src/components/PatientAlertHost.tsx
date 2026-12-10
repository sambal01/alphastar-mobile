import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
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
  const { width, fontScale } = useWindowDimensions();
  const stackActions = Boolean(notice && notice.buttons.length > 1 && notice.buttons.some(button => (button.text || "OK").length > 14)
    && (width < 380 || fontScale > 1.25));
  return <Modal transparent animationType="fade" visible={Boolean(notice)} onRequestClose={() => onDismiss()}>
    <View style={popup.backdrop}><View accessibilityViewIsModal style={popup.card}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
        <Text accessibilityRole="header" style={popup.title}>{notice?.title}</Text>
        {!!notice?.message && <Text style={popup.copy}>{notice.message}</Text>}
      </ScrollView>
      <View style={[popup.actions, stackActions && { flexDirection: "column" }]}>
        {notice?.buttons.map((button, index) => {
          const secondary = button.style === "cancel";
          return <Pressable key={index} accessibilityRole="button" onPress={() => onDismiss(index)}
            style={({ pressed }) => [popup.button, secondary ? popup.secondary : popup.primary,
              { minWidth: 0, minHeight: 52, height: "auto", ...(stackActions ? { flex: 0, width: "100%" } : {}) }, pressed && { opacity: .78 }]}>
            <Text adjustsFontSizeToFit={!stackActions} minimumFontScale={0.85} numberOfLines={stackActions ? undefined : 2}
              style={[popup.buttonText, secondary ? popup.secondaryText : popup.primaryText, { flexShrink: 1, maxWidth: "100%" }]}>{button.text || "OK"}</Text>
          </Pressable>;
        })}
      </View>
    </View></View>
  </Modal>;
}
