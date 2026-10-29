import type { ViewStyle, TextStyle } from "react-native";

// Shared with logout: mint surface, dark green copy, outlined secondary and teal primary.
export const popup = {
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 20, paddingVertical: 20, backgroundColor: "rgba(3, 19, 17, 0.56)" } as ViewStyle,
  card: { width: "100%", maxWidth: 420, maxHeight: "90%", borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.98)", backgroundColor: "rgba(246,255,252,0.97)", padding: 22, shadowColor: "#0f172a", shadowOffset: { width: 0, height: 8 }, shadowOpacity: .18, shadowRadius: 12, elevation: 8 } as ViewStyle,
  title: { fontFamily: "Poppins_600SemiBold", fontSize: 20, lineHeight: 28, color: "#031311", textAlign: "center", marginBottom: 12 } as TextStyle,
  copy: { fontFamily: "Poppins_400Regular", fontSize: 14, lineHeight: 22, color: "#173f3c", textAlign: "center", marginBottom: 16 } as TextStyle,
  actions: { flexDirection: "row", flexShrink: 0, gap: 10, marginTop: 12, width: "100%" } as ViewStyle,
  button: { flex: 1, minHeight: 48, borderRadius: 10, borderWidth: 1.5, borderColor: "#18b6a8", paddingVertical: 12, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" } as ViewStyle,
  secondary: { backgroundColor: "#ffffff" } as ViewStyle,
  primary: { backgroundColor: "#18b6a8" } as ViewStyle,
  buttonText: { fontFamily: "Poppins_600SemiBold", fontSize: 14, lineHeight: 21, textAlign: "center" } as TextStyle,
  secondaryText: { color: "#108979" } as TextStyle,
  primaryText: { color: "#ffffff" } as TextStyle,
};
