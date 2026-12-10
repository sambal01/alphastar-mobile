import { useEffect, useRef, useState } from "react";
import { Animated, Keyboard, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from "react-native";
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
  const [scrollMetrics, setScrollMetrics] = useState({ content: 0, viewport: 0 });
  const [scrollOffset] = useState(() => new Animated.Value(0));
  const [progress] = useState(() => new Animated.Value(0));
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const { height: screenHeight, width: screenWidth, fontScale } = useWindowDimensions();
  const measure = () => host.current?.measureInWindow((x, y, width, height) => {
    if (width > 0 && height > 0) setAnchor(current =>
      current?.x === x && current.y === y && current.width === width && current.height === height
        ? current : { x, y, width, height });
  });
  const close = () => {
    animation.current?.stop();
    animation.current = Animated.timing(progress, { toValue: 0, duration: 140, useNativeDriver: true });
    animation.current.start(({ finished }) => { if (finished) setVisible(false); });
  };
  const open = () => {
    Keyboard.dismiss();
    progress.setValue(0);
    scrollOffset.setValue(0);
    setScrollMetrics({ content: 0, viewport: 0 });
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
  const optionHeight = Math.max(50, Math.ceil(22 * (fontScale || 1) + 27));
  const optionsHeight = options.length * optionHeight + 4;
  const opensAbove = below < Math.min(200, optionsHeight) && above > below;
  const menuHeight = Math.max(48, Math.min(250, optionsHeight, opensAbove ? above : below));
  const viewportHeight = scrollMetrics.viewport || menuHeight;
  const contentHeight = scrollMetrics.content || optionsHeight;
  const scrollable = contentHeight > viewportHeight + 1;
  const trackHeight = Math.max(0, viewportHeight - 12);
  const thumbHeight = Math.min(trackHeight, Math.max(28, trackHeight * viewportHeight / contentHeight));
  const thumbOffset = scrollOffset.interpolate({ inputRange: [0, Math.max(1, contentHeight - viewportHeight)],
    outputRange: [0, Math.max(0, trackHeight - thumbHeight)], extrapolate: "clamp" });
  const menu = visible ? <Animated.View testID={testID + "-menu"} style={{ maxHeight: menuHeight, opacity: progress }}>
    <Animated.ScrollView testID={testID + "-options"} nestedScrollEnabled keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator persistentScrollbar indicatorStyle="black" bounces={false}
      accessibilityLabel={accessibilityLabel + " choices"} accessibilityHint="Swipe up or down to see all choices."
      onLayout={({ nativeEvent }) => setScrollMetrics(current => current.viewport === nativeEvent.layout.height ? current : { ...current, viewport: nativeEvent.layout.height })}
      onContentSizeChange={(_, height) => setScrollMetrics(current => current.content === height ? current : { ...current, content: height })}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollOffset } } }], { useNativeDriver: true })}
      scrollEventThrottle={16}
      style={{ height: menuHeight, maxHeight: menuHeight, flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 4 }}>
      {options.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={option.label}
        accessibilityState={{ selected: option.value === value }} onPress={() => { setVisible(false); onChange(option.value); }}
        style={({ pressed }) => [s.option, option.value === value && s.selected, pressed && s.pressed]}>
        <Text style={s.value}>{option.label}</Text>{option.value === value && <AppIcon name="check" size={17} color="#0f766e" />}
      </Pressable>)}
    </Animated.ScrollView>
    {scrollable && <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      testID={testID + "-scroll-track"} style={[s.scrollTrack, { height: trackHeight }]}>
      <Animated.View testID={testID + "-scroll-thumb"} style={[s.scrollThumb, { height: thumbHeight, transform: [{ translateY: thumbOffset }] }]} />
    </View>}
  </Animated.View> : null;
  return <View ref={host} collapsable={false} style={s.host} testID={testID + "-anchor"}>
    <View testID={testID + "-box"} style={[s.frame, fieldStyle, error && s.error]}>{trigger(false)}</View>
    {visible && <Modal transparent animationType="none" visible statusBarTranslucent onRequestClose={close}>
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
    </Modal>}
  </View>;
}
const s = StyleSheet.create({
  host: { width: "100%", minWidth: 0 }, frame: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#badfd6", borderRadius: 12, overflow: "hidden", width: "100%", justifyContent: "center" },
  openFrame: { borderColor: "#0f8f82" }, error: { borderColor: "#d92d20", borderWidth: 1.5 },
  trigger: { width: "100%", minHeight: 56, paddingHorizontal: 14, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  copy: { flex: 1, minWidth: 0 }, label: { color: "#0f766e", fontSize: 11, lineHeight: 16, marginBottom: 3 },
  value: { color: "#175e55", fontSize: 14, lineHeight: 22, flexShrink: 1, textAlign: "left" }, placeholder: { color: "#5c7771" },
  backdrop: { flex: 1, backgroundColor: "transparent" }, popup: { position: "absolute", zIndex: 1, elevation: 12, shadowColor: "#144c43", shadowOpacity: .15, shadowOffset: { width: 0, height: 5 }, shadowRadius: 12 },
  option: { minHeight: 50, paddingLeft: 14, paddingRight: 24, paddingVertical: 13, borderTopWidth: 1, borderTopColor: "#e0eeea", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  scrollTrack: { position: "absolute", top: 6, right: 6, width: 5, borderRadius: 3, backgroundColor: "#d6ebe5" },
  scrollThumb: { width: 5, borderRadius: 3, backgroundColor: "#0f766e" },
  selected: { backgroundColor: "#e7f7f2" }, pressed: { backgroundColor: "#edf9f4" },
});
