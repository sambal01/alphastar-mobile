import React from "react";
import type { StyleProp, TextStyle } from "react-native";
import { Feather, FontAwesome5 } from "@expo/vector-icons";
import { colors, layout } from "../theme/layout";

export type AppIconName = React.ComponentProps<typeof Feather>["name"] |
  "calendar-plus" | "calendar-check" | "user-circle" | "user-clock" | "star-solid";

export default function AppIcon({ name, size = layout.iconSize, color = colors.muted, style }: {
  name: AppIconName;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  if (name === "star-solid") {
    return <FontAwesome5 name="star" solid size={size} color={color} style={style} />;
  }
  if (name === "calendar-plus" || name === "calendar-check" || name === "user-circle" || name === "user-clock") {
    return <FontAwesome5 name={name} size={size} color={color} style={style} />;
  }
  return <Feather name={name} size={size} color={color} style={style} />;
}
