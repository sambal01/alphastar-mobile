import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";

export default function LoadingLine({ label }: { label: string }) {
  const [width, setWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let mounted = true;
    const preference = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted) setReduceMotion(value);
    }).catch(() => undefined);
    return () => { mounted = false; preference.remove(); };
  }, []);

  useEffect(() => {
    if (reduceMotion || !width) return;
    progress.setValue(0);
    const animation = Animated.loop(Animated.timing(progress, {
      toValue: 1, duration: 1050, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    animation.start();
    return () => animation.stop();
  }, [progress, reduceMotion, width]);

  return <View accessibilityRole="progressbar" accessibilityLabel={label} accessible
    pointerEvents="none" onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} style={styles.track}>
    {reduceMotion || !width ? <View style={styles.stationary} /> : <Animated.View
      style={[styles.segment, { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.36, width] }) }] }]} />}
  </View>;
}

const styles = StyleSheet.create({
  track: { backgroundColor: "#bde8df", height: 3, width: "100%", overflow: "hidden", flexShrink: 0 },
  segment: { backgroundColor: "#0d847b", height: "100%", width: "36%", borderRadius: 2 },
  stationary: { backgroundColor: "#0d847b", height: "100%", width: "100%" },
});
