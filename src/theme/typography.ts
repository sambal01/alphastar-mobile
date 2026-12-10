import type { TextStyle } from "react-native";

// React Native uses density-independent units; font scaling remains available
// wherever the screen allows it. Each weight uses its bundled Inter font face.
export const typography = {
  appBarFont: { fontFamily: "Poppins_500Medium", fontWeight: "normal" },
  medicalPageTitle: { fontFamily: "Poppins_500Medium", fontWeight: "normal", fontSize: 20, lineHeight: 28, color: "#0f766e", textTransform: "uppercase" },
  body: { fontFamily: "Inter_400Regular", fontWeight: "normal", fontSize: 15, lineHeight: 22 },
  bodySmall: { fontFamily: "Inter_400Regular", fontWeight: "normal", fontSize: 14, lineHeight: 20 },
  input: { fontFamily: "Inter_400Regular", fontWeight: "normal", fontSize: 16, lineHeight: 24 },
  button: { fontFamily: "Inter_600SemiBold", fontWeight: "normal", fontSize: 15, lineHeight: 22 },
  buttonSmall: { fontFamily: "Inter_600SemiBold", fontWeight: "normal", fontSize: 14, lineHeight: 20 },
  section: { fontFamily: "Inter_600SemiBold", fontWeight: "normal", fontSize: 18, lineHeight: 26 },
  sectionLarge: { fontFamily: "Inter_600SemiBold", fontWeight: "normal", fontSize: 20, lineHeight: 28 },
  heading: { fontFamily: "Inter_700Bold", fontWeight: "normal", fontSize: 26, lineHeight: 34 },
  headingSmall: { fontFamily: "Inter_700Bold", fontWeight: "normal", fontSize: 24, lineHeight: 32 },
  headingLarge: { fontFamily: "Inter_700Bold", fontWeight: "normal", fontSize: 28, lineHeight: 36 },
  emphasis: { fontFamily: "Inter_700Bold", fontWeight: "normal" },
  medium: { fontFamily: "Inter_500Medium", fontWeight: "normal" },
  semibold: { fontFamily: "Inter_600SemiBold", fontWeight: "normal" },
} satisfies Record<string, TextStyle>;
