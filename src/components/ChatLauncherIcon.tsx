import Svg, { Path } from "react-native-svg";

// Use the same crisp speech-bubble outline as the website's chat launcher.
export default function ChatLauncherIcon() {
  return (
    <Svg
      accessible={false}
      pointerEvents="none"
      width={28}
      height={28}
      viewBox="0 0 24 24"
      fill="none"
    >
      <Path
        d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v8z"
        stroke="#ffffff"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
