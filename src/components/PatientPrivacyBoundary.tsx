import React, { createContext, useContext } from "react";
import { Modal as NativeModal, StyleSheet, View } from "react-native";
import type { ModalProps } from "react-native";

const Covered = createContext(false);
const styles = StyleSheet.create({ flex: { flex: 1 }, cover: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "#c2ece3", zIndex: 9999 } });

function CoveredContent({ covered, children }: { covered: boolean; children: React.ReactNode }) {
  return <View style={styles.flex}>
    <View style={styles.flex} pointerEvents={covered ? "none" : "auto"}
      importantForAccessibility={covered ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={covered}>
      {children}
    </View>
    {covered && <View accessibilityLabel="Patient privacy cover" style={styles.cover} />}
  </View>;
}

// Cover, never replace: replacing children discards text/steps on every app switch.
export default function PatientPrivacyBoundary({ covered, children }: { covered: boolean; children: React.ReactNode }) {
  return <Covered.Provider value={covered}><CoveredContent covered={covered}>{children}</CoveredContent></Covered.Provider>;
}

// Native dialogs are separate windows above the page. Cover them too while
// leaving their input components mounted, including an open profile editor.
export function PatientModal({ children, ...props }: ModalProps) {
  const covered = useContext(Covered);
  return <NativeModal {...props}><CoveredContent covered={covered}>{children}</CoveredContent></NativeModal>;
}
