import { StyleSheet, Text, View } from "react-native";

export default function PinRecoveryProgress({ activeStep }: { activeStep: 1 | 2 | 3 }) {
  const steps = ["Enter OTP", "Create New PIN", "Confirm New PIN"] as const;
  return (
    <View style={s.container} accessibilityLabel={`Step ${activeStep} of 3: ${steps[activeStep - 1]}`}>
      {steps.map((label, index) => {
        const step = (index + 1) as 1 | 2 | 3;
        const complete = step < activeStep;
        const active = step === activeStep;
        return (
          <View key={label} style={s.step}>
            <View style={s.row}>
              <View style={[s.line, step <= activeStep && s.lineComplete, index === 0 && s.lineSpacer]} />
              <View style={[s.circle, (active || complete) && s.circleActive]}>
                <Text style={[s.number, (active || complete) && s.numberActive]}>{complete ? "✓" : step}</Text>
              </View>
              <View style={[s.line, step < activeStep && s.lineComplete, index === steps.length - 1 && s.lineSpacer]} />
            </View>
            <Text style={[s.label, active && s.labelActive]}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  container: { width: "100%", maxWidth: 390, flexDirection: "row", alignItems: "flex-start", marginBottom: 30 },
  step: { flex: 1, minWidth: 0, alignItems: "center" },
  row: { width: "100%", height: 44, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  line: { flex: 1, height: 4, borderRadius: 3, backgroundColor: "#dbe6e9" },
  lineComplete: { backgroundColor: "#15b4a8" },
  lineSpacer: { opacity: 0 },
  circle: { width: 40, height: 40, flexShrink: 0, borderRadius: 20, borderWidth: 2, borderColor: "#dbe6e9", backgroundColor: "#f5fbfa", alignItems: "center", justifyContent: "center" },
  circleActive: { borderColor: "#0f8f82", backgroundColor: "#e1f7f2" },
  number: { color: "#71847e", fontFamily: "Inter_700Bold", fontSize: 15 },
  numberActive: { color: "#0f8f82" },
  label: { width: "100%", minHeight: 30, paddingHorizontal: 4, marginTop: 8, textAlign: "center", textAlignVertical: "top", includeFontPadding: false, color: "#657872", fontFamily: "Inter_500Medium", fontSize: 11, lineHeight: 15 },
  labelActive: { color: "#164d43", fontFamily: "Inter_700Bold" },
});
