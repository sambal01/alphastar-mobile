import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import AppIcon from "./AppIcon";
import type { ExaminationType } from "../lib/examinations";

const options = [{ value: "smape" as const, label: "Student" }, { value: "mape" as const, label: "Non-student" }];

export default function ExaminationKindSelector({ value, onChange }: { value: ExaminationType | null; onChange: (type: ExaminationType) => void }) {
  const [open, setOpen] = useState(false);
  const [menuHeight, setMenuHeight] = useState(113);
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(progress, { toValue: open ? 1 : 0, duration: 180, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [open, progress]);
  return <View style={s.host}>
    <View testID="examination-kind-box" style={[s.box, open && s.openBox]}>
      <Pressable testID="examination-kind-trigger" accessibilityRole="button" accessibilityLabel="Choose patient type" accessibilityState={{ expanded: open }} onPress={() => setOpen(current => !current)} style={({ pressed }) => [s.select, pressed && s.pressed]}>
        <Text style={[s.value, !value && s.placeholder]}>{options.find(row => row.value === value)?.label || "Select student or non-student"}</Text>
        <Animated.View style={{ transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] }) }] }}><AppIcon name="chevron-down" size={18} color="#175e55" /></Animated.View>
      </Pressable>
      <Animated.View testID="examination-kind-menu" pointerEvents={open ? "auto" : "none"} accessibilityElementsHidden={!open} importantForAccessibility={open ? "auto" : "no-hide-descendants"} style={{ height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, menuHeight] }), overflow: "hidden" }}>
        <View onLayout={event => { const height = Math.ceil(event.nativeEvent.layout.height); if (height > 0 && height !== menuHeight) setMenuHeight(height); }} style={s.menu}>
          {options.map(row => <Pressable key={row.value} accessibilityRole="button" accessibilityLabel={row.label} accessibilityState={{ selected: row.value === value }} onPress={() => { setOpen(false); onChange(row.value); }} style={({ pressed }) => [s.option, row.value === value && s.chosen, pressed && s.pressed]}>
            <Text style={s.value}>{row.label}</Text>{row.value === value && <AppIcon name="check" size={17} color="#0f766e" />}
          </Pressable>)}
        </View>
      </Animated.View>
    </View>
  </View>;
}
const s = StyleSheet.create({
  host: { width: "100%", minWidth: 0 },
  box: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#badfd6", borderRadius: 12, overflow: "hidden", width: "100%" },
  openBox: { borderColor: "#0f8f82" },
  select: { minHeight: 56, paddingHorizontal: 14, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  value: { color: "#175e55", fontSize: 14, lineHeight: 22, flexShrink: 1, textAlign: "left" },
  placeholder: { color: "#5c7771" },
  menu: { borderTopWidth: 1, borderTopColor: "#d6e9e4", width: "100%" },
  option: { minHeight: 56, paddingHorizontal: 14, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  chosen: { backgroundColor: "#e7f7f2" },
  pressed: { backgroundColor: "#edf9f4" },
});
