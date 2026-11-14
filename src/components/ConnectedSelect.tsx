import { useEffect, useRef, useState } from "react";
import { Animated, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from "react-native";
import AppIcon from "./AppIcon";
type Option = { value: string; label: string };
type Anchor = { x: number; y: number; width: number; height: number };

/** Anchored portal: opening choices never changes the form's layout height. */
export default function ConnectedSelect({ accessibilityLabel, label, value, placeholder, options, onChange, fieldStyle, error, testID = "connected-select" }: {
  accessibilityLabel: string; label?: string; value: string | null; placeholder: string;
  options: readonly Option[]; onChange: (value: string) => void; fieldStyle?: ViewStyle; error?: boolean; testID?: string;
}) {
  const host = useRef<View | null>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [visible, setVisible] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const { height: screenHeight, width: screenWidth } = useWindowDimensions();
  const measure = () => host.current?.measureInWindow((x, y, width, height) => {
    if (width > 0 && height > 0) setAnchor({ x, y, width, height });
  });
  const close = () => {
    animation.current?.stop();
    animation.current = Animated.timing(progress, { toValue: 0, duration: 140, useNativeDriver: true });
    animation.current.start(({ finished }) => { if (finished) setVisible(false); });
  };
  const open = () => {
    Keyboard.dismiss();
    host.current?.measureInWindow((x, y, width, height) => {
      if (width <= 0 || height <= 0) return;
      setAnchor({ x, y, width, height }); setVisible(true);
    });
  };
  useEffect(() => {
    if (!visible) return;
    animation.current?.stop();
    animation.current = Animated.timing(progress, { toValue: 1, duration: 170, useNativeDriver: true });
    animation.current.start();
    const keyboard = Keyboard.addListener("keyboardDidHide", measure);
    return () => { keyboard.remove(); animation.current?.stop(); };
  }, [visible, progress]);
  useEffect(() => { if (visible) measure(); }, [screenWidth, screenHeight]);
  const selected = options.find(option => option.value === value)?.label;
  const trigger = (overlay: boolean) => <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
    accessibilityState={{ expanded: visible }} testID={testID + (overlay ? "-active-trigger" : "-trigger")}
    onPress={overlay ? close : open} style={s.trigger}>
    <View style={s.copy}>{!!selected && !!label && <Text style={s.label}>{label}</Text>}
      <Text style={[s.value, !selected && s.placeholder]}>{selected || placeholder}</Text></View>
    <AppIcon name={overlay ? "chevron-up" : "chevron-down"} size={18} color="#175e55" />
  </Pressable>;
  const below = anchor ? screenHeight - anchor.y - anchor.height - 16 : 0, above = anchor ? anchor.y - 16 : 0;
  const opensAbove = below < Math.min(200, options.length * 50 + 1) && above > below;
  const menuHeight = Math.max(48, Math.min(250, options.length * 50 + 1, opensAbove ? above : below));
  const menu = <Animated.View testID={testID + "-menu"} style={{ maxHeight: menuHeight, opacity: progress,
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [opensAbove ? 5 : -5, 0] }) }] }}>
    <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: menuHeight }}>
      {options.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={option.label}
        accessibilityState={{ selected: option.value === value }} onPress={() => { onChange(option.value); close(); }}
        style={({ pressed }) => [s.option, option.value === value && s.selected, pressed && s.pressed]}>
        <Text style={s.value}>{option.label}</Text>{option.value === value && <AppIcon name="check" size={17} color="#0f766e" />}
      </Pressable>)}
    </ScrollView>
  </Animated.View>;
  return <View ref={host} collapsable={false} style={s.host} testID={testID + "-anchor"}>
    <View testID={testID + "-box"} style={[s.frame, fieldStyle, error && s.error]}>{trigger(false)}</View>
    <Modal transparent animationType="none" visible={visible} statusBarTranslucent onShow={measure} onRequestClose={close}>
      <View style={s.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close choices" onPress={close} style={StyleSheet.absoluteFill} />
        {anchor && <View testID={testID + "-popup"} style={[s.popup, { left: anchor.x, width: anchor.width,
          ...(opensAbove ? { bottom: screenHeight - anchor.y - anchor.height } : { top: anchor.y }) }]}>
          <View style={[s.frame, fieldStyle, s.openFrame, error && s.error]}>
            {opensAbove && menu}
            <View style={{ height: anchor.height - (error ? 3 : 2), justifyContent: "center" }}>{trigger(true)}</View>
            {!opensAbove && menu}
          </View>
        </View>}
      </View>
    </Modal>
  </View>;
}
const s = StyleSheet.create({
  host: { width: "100%", minWidth: 0 }, frame: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#badfd6", borderRadius: 12, overflow: "hidden", width: "100%", justifyContent: "center" },
  openFrame: { borderColor: "#0f8f82" }, error: { borderColor: "#d92d20", borderWidth: 1.5 },
  trigger: { width: "100%", minHeight: 56, paddingHorizontal: 14, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  copy: { flex: 1, minWidth: 0 }, label: { color: "#0f766e", fontSize: 11, lineHeight: 16, marginBottom: 3 },
  value: { color: "#175e55", fontSize: 14, lineHeight: 22, flexShrink: 1, textAlign: "left" }, placeholder: { color: "#5c7771" },
  backdrop: { flex: 1, backgroundColor: "transparent" }, popup: { position: "absolute", elevation: 12, shadowColor: "#144c43", shadowOpacity: .15, shadowOffset: { width: 0, height: 5 }, shadowRadius: 12 },
  option: { minHeight: 50, paddingHorizontal: 14, paddingVertical: 13, borderTopWidth: 1, borderTopColor: "#e0eeea", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  selected: { backgroundColor: "#e7f7f2" }, pressed: { backgroundColor: "#edf9f4" },
});
