import type { ViewStyle } from "react-native";

export const layout = {
  screenPadding: 18,
  sectionGap: 20,
  headerHeight: 60,
  navigationHeight: 68,
  buttonHeight: 50,
  inputHeight: 54,
  cardRadius: 14,
  buttonRadius: 12,
  iconContainer: 42,
  iconSize: 22,
  navigationIcon: 24,
  avatarSize: 88,
} as const;

export const colors = {
  background: "#c9f7e9",
  surface: "#ffffff",
  subtle: "#f0f9f5",
  border: "#d5e9e2",
  text: "#214c44",
  muted: "#637b74",
  accent: "#0f8f82",
  accentSoft: "#e8f7f4",
  danger: "#c84141",
} as const;

export const cardSurface = {
  backgroundColor: colors.surface,
  borderColor: colors.border,
  borderWidth: 1,
  borderRadius: layout.cardRadius,
  shadowColor: "#17212b",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.035,
  shadowRadius: 8,
  elevation: 1,
} satisfies ViewStyle;
