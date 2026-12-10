import React, { useRef, useState } from "react";
import { Image, StyleSheet, View } from "react-native";

// Keep the complete ID visible. Portrait IDs must not be cropped to landscape.
export default function SchoolIdPreview({ uri, accessibilityLabel = "School ID for clinic review" }: { uri: string; accessibilityLabel?: string }) {
  const currentUri = useRef(uri);
  currentUri.current = uri;
  const [availableWidth, setAvailableWidth] = useState(0);
  const [loaded, setLoaded] = useState<{ uri: string; ratio: number } | null>(null);
  const ratio = loaded?.uri === uri ? loaded.ratio : 1.586;
  const width = availableWidth ? Math.min(availableWidth, 320 * ratio) : undefined;
  return <View style={styles.frame} testID="school-id-preview-frame" onLayout={event => {
    const measured = event.nativeEvent.layout.width;
    if (Number.isFinite(measured) && measured > 0) setAvailableWidth(measured);
  }}>
    <Image accessibilityLabel={accessibilityLabel} source={{ uri }} resizeMode="contain" resizeMethod="resize"
      style={[styles.image, { aspectRatio: ratio }, width ? { width, height: width / ratio } : null]}
      onLoad={event => {
        const source = event.nativeEvent.source;
        if (currentUri.current === uri && Number.isFinite(source.width) && Number.isFinite(source.height) && source.width > 0 && source.height > 0) {
          setLoaded({ uri, ratio: source.width / source.height });
        }
      }} />
  </View>;
}

const styles = StyleSheet.create({
  frame: { alignItems: "center", alignSelf: "stretch", minWidth: 0, overflow: "hidden" },
  image: { width: "100%", borderRadius: 8 },
});
