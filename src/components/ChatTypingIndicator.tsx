import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Image, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { typography } from "../theme/typography";
import type { ChatLanguage } from "../lib/chatPresentation";

export default function ChatTypingIndicator({ language, logoSource, label: customLabel, avatarInitials, avatarSize = 40, circleAvatar = false }: { language: ChatLanguage; logoSource: ImageSourcePropType; label?: string; avatarInitials?: string; avatarSize?: number; circleAvatar?: boolean }) {
  const dots = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;
  const label = customLabel || (language === "english" ? "Alphastar is typing…" : "Sumasagot ang Alphastar…");

  useEffect(() => {
    let disposed = false;
    let reducedMotion = true; // Keep still until the device preference is known.
    let motionRevision = 0;
    let foreground = AppState.currentState === "active";
    let animation: Animated.CompositeAnimation | undefined;
    function syncAnimation() {
      animation?.stop();
      animation = undefined;
      dots.forEach(dot => dot.setValue(0));
      if (disposed || reducedMotion || !foreground) return;
      animation = Animated.loop(Animated.parallel(dots.map((dot, index) => Animated.sequence([
        Animated.delay(index * 120),
        Animated.timing(dot, { toValue: 1, duration: 240, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
        Animated.timing(dot, { toValue: 0, duration: 240, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
        Animated.delay((2 - index) * 120 + 240),
      ]))));
      animation.start();
    }
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (disposed || motionRevision) return;
      reducedMotion = value;
      syncAnimation();
    }).catch(() => undefined);
    const motionSubscription = AccessibilityInfo.addEventListener("reduceMotionChanged", value => {
      motionRevision++;
      reducedMotion = value;
      syncAnimation();
    });
    const appSubscription = AppState.addEventListener("change", state => {
      foreground = state === "active";
      syncAnimation();
    });
    return () => {
      disposed = true;
      animation?.stop();
      motionSubscription.remove();
      appSubscription.remove();
    };
  }, [dots]);

  return <View accessible accessibilityRole="progressbar" accessibilityLiveRegion="polite" accessibilityLabel={label} style={styles.row}>
    {circleAvatar || avatarInitials ? <View accessible={false} style={[styles.avatarFrame, { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 }]}>
      {avatarInitials ? <Text style={styles.initials}>{avatarInitials}</Text> : <Image accessible={false} source={logoSource} resizeMode="contain" style={styles.avatar} />}
    </View> : <Image accessible={false} source={logoSource} resizeMode="contain" style={{ width: avatarSize, height: avatarSize }} />}
    <View style={styles.content}>
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.bubble}>
        {dots.map((dot, index) => <Animated.View key={index} style={[styles.dot, {
          opacity: dot.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
          transform: [{ translateY: dot.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
        }]} />)}
      </View>
      <Text accessible={false} allowFontScaling={false} style={styles.label}>{label}</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 10, marginBottom: 12 },
  avatar: { width: "100%", height: "100%" },
  avatarFrame: { flexShrink: 0, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderColor: "#cfe5e1", backgroundColor: "#fff" },
  initials: { color: "#0f766e", fontWeight: "700", fontSize: 12 },
  content: { flex: 1, minWidth: 0 },
  bubble: { flexDirection: "row", alignItems: "center", justifyContent: "center", alignSelf: "flex-start", gap: 5, minWidth: 56, minHeight: 36, padding: 10, borderWidth: 1, borderColor: "#e2e2e2", borderRadius: 3, backgroundColor: "#ffffff" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#0d847b" },
  label: { ...typography.bodySmall, fontSize: 11, lineHeight: 16, color: "#617976", marginTop: 4, marginLeft: 2 },
});
