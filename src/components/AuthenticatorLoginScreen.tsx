import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { verifyPatientAuthenticatorLogin, type AuthenticatorChallenge, type Session } from "../lib/api";

export default function AuthenticatorLoginScreen({ challenge, onVerified, onCancel }: {
  challenge: AuthenticatorChallenge; onVerified: (session: Session) => Promise<void>; onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState(challenge.expiresIn);
  const deadline = useRef(Date.now() + challenge.expiresIn * 1000), pending = useRef(false), mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const tick = () => setRemaining(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    const timer = setInterval(tick, 1000);
    const listener = AppState.addEventListener("change", state => { if (state === "active") tick(); });
    const back = BackHandler.addEventListener("hardwareBackPress", () => { if (!pending.current) onCancel(); return true; });
    return () => { mounted.current = false; clearInterval(timer); listener.remove(); back.remove(); };
  }, []);
  async function submit() {
    if (pending.current || !code || remaining <= 0) return;
    pending.current = true; setBusy(true); setError("");
    try {
      const session = await verifyPatientAuthenticatorLogin(challenge, code.trim());
      if (mounted.current) { setCode(""); await onVerified(session); }
    } catch (cause) { if (mounted.current) { setCode(""); setError(cause instanceof Error ? cause.message : "Unable to verify this code. Please try again."); } }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  return <SafeAreaView style={s.page}><KeyboardAvoidingView style={s.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"><View style={s.card}>
      <Image accessibilityLabel="Alphastar Clinic logo" source={require("../../assets/alphastarlogo.png")} resizeMode="contain" style={s.logo} />
      <Text accessibilityRole="header" style={s.title}>Verify your sign-in</Text>
      {!!challenge.email && <Text style={s.email}>{challenge.email}</Text>}
      <Text style={s.body}>{recovery ? "Enter one unused recovery code you saved during setup." : "Open Google Authenticator and enter the current 6-digit code for Alphastar. This is not your PIN or an email code."}</Text>
      <TextInput accessibilityLabel={recovery ? "Authenticator recovery code" : "6-digit authenticator sign-in code"} value={code}
        keyboardType={recovery ? "default" : "number-pad"} maxLength={recovery ? 35 : 6} autoComplete="off" autoCapitalize="none" autoCorrect={false}
        editable={!busy && remaining > 0} onChangeText={value => { setError(""); setCode(recovery ? value : value.replace(/\D/g, "").slice(0, 6)); }} onSubmitEditing={() => void submit()} style={s.input} />
      <Text accessibilityLiveRegion="polite" style={s.hint}>{remaining > 0 ? `Sign-in request expires in ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}` : "This request expired. Go back and sign in again."}</Text>
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy || remaining <= 0 || (recovery ? !code.trim() : code.length !== 6) }} disabled={busy || remaining <= 0 || (recovery ? !code.trim() : code.length !== 6)} onPress={() => void submit()} style={[s.primary, (busy || remaining <= 0) && { opacity: 0.6 }, busy && s.progress]}>
        {busy && <ActivityIndicator size="small" color="#fff" />}
        <Text style={s.primaryText}>{busy ? "Verifying sign-in…" : "Verify and continue"}</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setRecovery(value => !value); setCode(""); setError(""); }} style={s.linkButton}><Text style={[s.link, s.recoveryLink]}>{recovery ? "Use authenticator code" : "Use a recovery code instead"}</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={s.linkButton}><Text style={s.link}>Back to sign-in</Text></Pressable>
      <Text style={s.hint}>If you lost both your authenticator and recovery codes, contact the clinic for identity-checked recovery. Email alone cannot turn this protection off.</Text>
    </View></ScrollView>
  </KeyboardAvoidingView></SafeAreaView>;
}
const s = StyleSheet.create({
  progress: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  flex: { flex: 1 }, page: { flex: 1, backgroundColor: "#c2ece3" }, content: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 22 }, card: { width: "100%", maxWidth: 420, alignItems: "center", paddingVertical: 24 },
  logo: { alignSelf: "center", backgroundColor: "transparent", width: 88, height: 88, maxWidth: "100%", flexShrink: 0 },
  title: { fontFamily: "Inter_700Bold", fontSize: 25, lineHeight: 34, color: "#123e36", textAlign: "center", marginTop: 20 }, email: { fontFamily: "Inter_600SemiBold", fontSize: 14, lineHeight: 22, color: "#123e36", textAlign: "center", marginTop: 10 }, body: { fontFamily: "Inter_400Regular", color: "#476b65", fontSize: 15, lineHeight: 24, textAlign: "center", marginTop: 16 },
  input: { width: "100%", minHeight: 56, backgroundColor: "#effbf7", borderWidth: 1, borderColor: "#0f8f82", borderRadius: 12, padding: 12, fontFamily: "Inter_600SemiBold", fontSize: 18, color: "#123e36", textAlign: "center", marginTop: 24 }, hint: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 19, color: "#476b65", textAlign: "center", marginTop: 14 }, error: { color: "#b42318", fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 20, marginTop: 12, textAlign: "center" },
  primary: { width: "100%", minHeight: 52, padding: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#0f8f82", borderRadius: 14, marginTop: 20 }, primaryText: { color: "white", fontFamily: "Inter_700Bold", fontSize: 16 }, linkButton: { width: "100%", minHeight: 44, justifyContent: "center", alignItems: "center", padding: 8, marginTop: 4 }, link: { color: "#087f73", fontFamily: "Inter_600SemiBold", fontSize: 14, lineHeight: 20, textAlign: "center", textDecorationLine: "underline" },
  recoveryLink: { textDecorationLine: "none" },
});
