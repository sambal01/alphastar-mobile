import Svg, { Path, Rect } from "react-native-svg";

type WorkspaceIconProps = {
  name: "home" | "schedule";
  size: number;
  color: string;
};

export default function WorkspaceIcon({ name, size, color }: WorkspaceIconProps) {
  return (
    <Svg
      accessible={false}
      pointerEvents="none"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "home" ? (
        <Path d="M2.5 13.8 16 2.8 29.5 13.8H26.8V29H19.7V19.2H12.3V29H5.2V13.8Z" />
      ) : (
        <>
          <Rect x={3.5} y={6} width={25} height={23} rx={2.8} />
          <Path d="M10 2.8V9M22 2.8V9M3.5 13H28.5" />
          {/* Keep the filled star centered in the calendar body, clear of its border. */}
          <Path
            d="M16 16 17.65 19.35 21.35 19.89 18.68 22.5 19.31 26.19 16 24.45 12.69 26.19 13.32 22.5 10.65 19.89 14.35 19.35Z"
            fill={color}
            stroke="none"
          />
        </>
      )}
    </Svg>
  );
}
