import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Image, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";

type Props = {
  mode: "create" | "unlock";
  email: string;
  onSubmit: (pin: string) => Promise<void>;
  onExit: () => void;
  onForgot?: () => void;
  busyMessage?: string;
  successMessage?: string;
  onSuccess?: () => void;
};

export default function PatientPinScreen({ mode, email, onSubmit, onExit, onForgot, busyMessage, successMessage, onSuccess }: Props) {
  const { width, height } = useWindowDimensions();
  const compact = height < 700;
  const keySize = Math.max(48, Math.min(compact ? 48 : 56, (width - 112) / 3));
  const [digits, setDigits] = useState("");
  const firstPin = useRef("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const digitsRef = useRef("");
  const [error, setError] = useState("");
  const [pinFailed, setPinFailed] = useState(false);
  const mounted = useRef(true);
  const onExitRef = useRef(onExit);
  const pinInputRef = useRef<TextInput>(null);
  useEffect(() => {
    onExitRef.current = onExit;
  }, [onExit]);
  useEffect(() => {
    mounted.current = true;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (busyRef.current) onExitRef.current();
      return true;
    });
    return () => { mounted.current = false; firstPin.current = ""; digitsRef.current = ""; back.remove(); };
  }, []);

  useEffect(() => {
    if (mode !== "unlock") return;
    // Give the PIN screen time to mount before asking Android to animate in its keyboard.
    const focusTimer = setTimeout(() => pinInputRef.current?.focus(), 350);
    return () => clearTimeout(focusTimer);
  }, [mode]);

  async function submitDigits(next: string) {
    if (busyRef.current || successMessage) return;
    if (next.length !== 6) return;
    if (mode === "create" && !confirm) {
      firstPin.current = next;
      digitsRef.current = "";
      setDigits("");
      setPinFailed(false);
      setConfirm(true);
      return;
    }
    if (mode === "create" && next !== firstPin.current) {
      digitsRef.current = "";
      setDigits("");
      setError("Your PINs do not match. Enter your PIN again to confirm.");
      setPinFailed(true);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try { await onSubmit(next); }
    catch (cause) {
      if (mounted.current) {
        const message = cause instanceof Error ? cause.message : "Unable to check your PIN. Please try again.";
        setError(message);
        setPinFailed(mode === "unlock" && /incorrect pin|too many incorrect attempts/i.test(message));
      }
    }
    finally {
      busyRef.current = false;
      digitsRef.current = "";
      if (mounted.current) { setBusy(false); setDigits(""); }
    }
  }

  function updateDigits(raw: string) {
    if (busyRef.current || successMessage) return;
    const next = raw.replace(/\D/g, "").slice(0, 6);
    setError("");
    setPinFailed(false);
    digitsRef.current = next;
    setDigits(next);
    if (next.length === 6) void submitDigits(next);
  }

  function pressKey(key: string) {
    if (busyRef.current || successMessage) return;
    const next = key === "delete" ? digitsRef.current.slice(0, -1) : (digitsRef.current + key).slice(0, 6);
    updateDigits(next);
  }

  return (
    <SafeAreaView style={s.page}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={[s.content, compact && { paddingVertical: 8 }]} bounces={false}
        keyboardShouldPersistTaps="handled" onTouchStart={mode === "unlock" ? Keyboard.dismiss : undefined}>
        <View style={s.body}>
          {mode === "unlock" && <Image source={require("../../assets/alphastarlogo.png")} resizeMode="contain" accessibilityLabel="Alphastar logo"
            style={{ width: compact ? 56 : 80, height: compact ? 56 : 80, marginBottom: 12 }} />}
          <Text style={[s.title, compact && { fontSize: 22, lineHeight: 28 }]} accessibilityRole="header">{mode === "unlock" ? "Login to Alphastar" : confirm ? "Confirm your PIN" : "Create your PIN"}</Text>
          {mode === "unlock" && <Text style={s.email}>{email}</Text>}
          <Text style={[s.hint, compact && { marginTop: 8, fontSize: 13, lineHeight: 18 }]}>{mode === "unlock" ? "Enter your 6-digit PIN" : confirm ? "Enter the same 6 digits to confirm." : "Choose a private 6-digit PIN."}</Text>
          <Pressable style={[s.dots, compact && { marginTop: 14 }]} accessible accessibilityRole={mode === "unlock" ? "button" : undefined}
            accessibilityLabel={pinFailed ? "Incorrect PIN. Enter all 6 digits again." : `${digits.length} of 6 PIN digits entered${mode === "unlock" ? ". Tap to enter your PIN." : ""}`}
            onPress={mode === "unlock" ? () => pinInputRef.current?.focus() : undefined}>
            {Array.from({ length: 6 }, (_, i) => <View key={i} style={[s.dot, pinFailed ? s.failedDot : i < digits.length && s.filledDot]} />)}
          </Pressable>
          {mode === "unlock" && <TextInput ref={pinInputRef} value={digits} onChangeText={updateDigits}
            keyboardType="number-pad" autoComplete="off" importantForAutofill="no" textContentType="none"
            secureTextEntry caretHidden maxLength={6} showSoftInputOnFocus accessibilityLabel="Enter your 6-digit PIN"
            style={s.hiddenPinInput} />}
          <Text style={s.count} accessibilityLiveRegion="polite">{busy ? busyMessage || "Finishing…" : `${digits.length} of 6 digits entered`}</Text>
          <View style={[s.feedback, compact && { minHeight: 32, paddingVertical: 4 }]} accessibilityLiveRegion="polite">
            {busy ? <ActivityIndicator color="#0f8f82" accessibilityLabel="Please wait" /> : <Text style={s.error}>{error || " "}</Text>}
          </View>
          {mode === "create" && <View style={[s.keypad, { width: keySize * 3 + 48, rowGap: compact ? 8 : 12 }]}>
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "delete"].map((key, i) => key ? (
              <Pressable key={key} accessibilityRole="button" accessibilityLabel={key === "delete" ? "Delete last PIN digit" : key}
                disabled={busy || Boolean(successMessage)} onPress={() => void pressKey(key)}
                hitSlop={10} pressRetentionOffset={{ top: 16, right: 16, bottom: 16, left: 16 }}
                style={({ pressed }) => [s.key, { width: keySize, height: keySize, borderRadius: keySize / 2 }, pressed && s.pressed, busy && { opacity: 0.45 }]}>
                <Text style={[s.keyText, key === "delete" && { fontSize: 27 }]}>{key === "delete" ? "⌫" : key}</Text>
              </Pressable>
            ) : <View key={`spacer-${i}`} style={{ width: keySize, height: keySize }} />)}
          </View>}
          {mode === "unlock" ? <Pressable disabled={busy} onPress={onForgot} style={s.linkButton}><Text style={s.link}>Forgot PIN?</Text></Pressable>
            : confirm ? <Pressable disabled={busy} style={s.linkButton} onPress={() => {
              firstPin.current = ""; digitsRef.current = ""; setDigits(""); setConfirm(false); setError(""); setPinFailed(false);
            }}><Text style={s.link}>Choose a different PIN</Text></Pressable> : !compact && <Text style={s.note}>Your PIN is for this device. Never share it.</Text>}
        </View>
        <Pressable onPress={onExit} style={[s.exit, compact && { marginTop: 0 }]} accessibilityRole="button">
          <Text style={s.exitText}>{busy ? "Taking too long? " : mode === "unlock" ? "Not you? " : "Want to return? "}<Text style={s.link}>{busy ? "Cancel and return to login" : mode === "unlock" ? "Log out" : "Back to login"}</Text></Text>
        </Pressable>
      </ScrollView>
      <Modal transparent animationType="fade" visible={Boolean(successMessage)} onRequestClose={onSuccess}>
        <View style={s.backdrop}><View style={s.card}>
          <Image
            accessibilityLabel="AlphaStar logo"
            resizeMode="contain"
            source={require("../../assets/alphastarlogo.png")}
            style={s.successLogo}
          />
          <Text style={s.title}>Congratulations!</Text><Text style={s.success}>{successMessage}</Text>
          <Pressable onPress={onSuccess} accessibilityRole="button" style={s.ok}><Text style={s.okText}>OK</Text></Pressable>
        </View></View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#c2ece3" },
  content: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, paddingVertical: 16 },
  body: { width: "100%", maxWidth: 400, alignItems: "center", flexGrow: 1, justifyContent: "center" },
  title: { fontFamily: "Inter_700Bold", fontSize: 24, lineHeight: 32, color: "#123e36", textAlign: "center" },
  email: { fontFamily: "Inter_600SemiBold", fontSize: 15, lineHeight: 22, color: "#276457", textAlign: "center", marginTop: 10 },
  hint: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21, textAlign: "center", color: "#526e66", marginTop: 12 },
  dots: { flexDirection: "row", gap: 24, justifyContent: "center", marginTop: 18 },
  hiddenPinInput: { position: "absolute", width: 1, height: 1, opacity: 0, left: 0, top: 0 },
  count: { marginTop: 10, minHeight: 19, color: "#526e66", fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, textAlign: "center" },
  dot: { width: 15, height: 15, borderRadius: 8, borderWidth: 2, borderColor: "#0f8f82" },
  filledDot: { backgroundColor: "#0f8f82" },
  failedDot: { backgroundColor: "#b52a32", borderColor: "#b52a32" },
  feedback: { minHeight: 40, justifyContent: "center", paddingVertical: 8 },
  error: { fontFamily: "Inter_400Regular", color: "#b52a32", fontSize: 13, lineHeight: 19, textAlign: "center" },
  keypad: { flexDirection: "row", flexWrap: "wrap", gap: 24, rowGap: 12 },
  key: { borderWidth: 1.5, borderColor: "#439c8e", alignItems: "center", justifyContent: "center", backgroundColor: "#ffffff30" },
  pressed: { backgroundColor: "#9bddd1" },
  keyText: { fontFamily: "Inter_500Medium", fontSize: 24, color: "#164d43" },
  linkButton: { minHeight: 48, justifyContent: "center", marginTop: 10 },
  link: { color: "#087f73", fontFamily: "Inter_700Bold", fontSize: 14, textDecorationLine: "underline" },
  note: { marginTop: 20, color: "#526e66", fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 18, textAlign: "center" },
  exit: { minHeight: 48, justifyContent: "center", marginTop: 8 },
  exitText: { color: "#526e66", fontFamily: "Inter_400Regular", fontSize: 14, textAlign: "center" },
  backdrop: { flex: 1, backgroundColor: "#123e3670", justifyContent: "center", alignItems: "center", padding: 24 },
  card: { width: "100%", maxWidth: 360, backgroundColor: "white", borderRadius: 24, padding: 24, alignItems: "center" },
  successLogo: { width: 84, height: 84, marginBottom: 14 },
  success: { marginVertical: 18, color: "#526e66", fontFamily: "Inter_400Regular", fontSize: 15, lineHeight: 23, textAlign: "center" },
  ok: { backgroundColor: "#15b4a8", borderRadius: 18, padding: 16, alignItems: "center", width: "100%" },
  okText: { fontFamily: "Inter_700Bold", fontSize: 17, color: "white" },
});
