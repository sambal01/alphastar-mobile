import Svg, { Path, Rect } from "react-native-svg";

// Matches the website's compact translation icon. The parent button owns taps
// and accessibility; no patient text is sent to a translation service.
export default function ChatTranslationIcon() {
  return <Svg accessible={false} pointerEvents="none" width={18} height={18} viewBox="0 0 28 28" fill="none">
    <Rect x={2} y={2} width={15} height={15} rx={4} stroke="#ffffff" strokeWidth={1.8} />
    <Path d="M5.5 7.5h8M9.5 5.5v2M7.2 7.5c.4 3.7 2.4 5.8 5.5 7.4M11.8 7.5c-.4 3.7-2.4 5.8-5.5 7.4"
      stroke="#ffffff" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    <Rect x={12} y={12} width={14} height={14} rx={3.5} fill="#ffffff" />
    <Path d="m15.5 22.5 3.5-7 3.5 7M16.5 20.5h5" stroke="#0d847b" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}
