import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as Crypto from "expo-crypto";
import QRCode from "react-native-qrcode-svg";
import { PatientModal } from "./PatientPrivacyBoundary";
import AppIcon from "./AppIcon";
import { disablePatientAuthenticator, enablePatientAuthenticator, loadPatientAuthenticatorStatus, startPatientAuthenticatorSetup,
  type AuthenticatorChange, type AuthenticatorCredential, type AuthenticatorSetup, type AuthenticatorStatus, type Session } from "../lib/api";
import { confirmGooglePatientCredential } from "../lib/nativeGoogleSignIn";

export type AuthenticatorChangeHandler = (work: (session: Session) => Promise<AuthenticatorChange>) => Promise<AuthenticatorChange>;
export default function AuthenticatorSettings({ session, onChange }: { session: Session; onChange: AuthenticatorChangeHandler }) {
  const { width } = useWindowDimensions();
  const [status, setStatus] = useState<AuthenticatorStatus | null>(null);
  const [mode, setMode] = useState<"closed" | "preparing" | "reauth" | "connect" | "disable" | "recovery">("closed");
  const [setup, setSetup] = useState<AuthenticatorSetup | null>(null);
  const [manual, setManual] = useState(false);
  const [codeFocused, setCodeFocused] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [expired, setExpired] = useState(false);
  const pending = useRef(false), mounted = useRef(true), deadline = useRef(0), operation = useRef("");
  const google = session.authProviderId === "google.com";
  async function refresh() {
    setError("");
    try { const next = await loadPatientAuthenticatorStatus(session); if (mounted.current) setStatus(next); }
    catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : "Unable to load security settings."); }
  }
  useEffect(() => { mounted.current = true; void refresh(); return () => { mounted.current = false; operation.current = ""; }; }, []);
  useEffect(() => {
    if (!setup || mode !== "connect") return;
    const tick = () => setExpired(Date.now() >= deadline.current);
    tick(); const timer = setInterval(tick, 1000);
    const listener = AppState.addEventListener("change", value => { if (value === "active") tick(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [setup, mode]);
  function close(acknowledged = false) {
    if (pending.current || (mode === "recovery" && !acknowledged)) return;
    setMode("closed"); setSetup(null); setPassword(""); setCode(""); setCodes([]); setManual(false); setCodeFocused(false); setError(""); operation.current = "";
  }
  function open() {
    if (!status || pending.current || (!status.enabled && !status.available)) return;
    setError(""); setMessage(""); setPassword(""); setCode(""); setSetup(null); setManual(false); setCodeFocused(false);
    operation.current = `${Crypto.randomUUID()}${Crypto.randomUUID()}`.replace(/-/g, "");
    if (!status.enabled && google) return prepareQr();
    setMode(status.enabled ? "disable" : "reauth");
  }
  async function loadSetup(input: AuthenticatorCredential & { useRecentSignIn?: boolean }) {
    const result = await startPatientAuthenticatorSetup(session, input);
    if (!mounted.current) return;
    deadline.current = Date.now() + result.expiresIn * 1000;
    setSetup(result); setPassword(""); setCode(""); setExpired(false); setMode("connect");
  }
  async function prepareQr() {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(""); setMode("preparing");
    try { await loadSetup({ useRecentSignIn: true }); }
    catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : "Unable to generate your QR code. Please try again."); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  async function credential(): Promise<AuthenticatorCredential> {
    return google ? { googleIdToken: await confirmGooglePatientCredential() } : { currentPassword: password };
  }
  async function submit() {
    if (pending.current) return;
    if (mode === "preparing") return prepareQr();
    pending.current = true; setBusy(true); setError("");
    try {
      if (mode === "reauth") {
        await loadSetup(await credential());
      } else if (mode === "connect" && setup) {
        const result = await onChange(active => enablePatientAuthenticator(active, setup.setupToken, code));
        if (!mounted.current) return;
        setStatus({ available: true, enabled: true, recoveryCodesRemaining: result.recoveryCodes?.length || 0 });
        setCodes(result.recoveryCodes || []); setSetup(null); setCode(""); setMode("recovery"); setMessage(result.warning || "Authenticator is now ON.");
      } else if (mode === "disable") {
        const fresh = await credential();
        const result = await onChange(active => disablePatientAuthenticator(active, fresh, operation.current, code));
        if (!mounted.current) return;
        setStatus(current => ({ ...current!, enabled: false, recoveryCodesRemaining: 0 }));
        setPassword(""); setCode(""); setMode("closed"); setMessage(result.warning || "Authenticator is now OFF. Your normal sign-in and PIN still work.");
      }
    } catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : "Unable to confirm this change. Please try again."); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  async function copy(value: string) {
    try { await Clipboard.setStringAsync(value); if (mounted.current) setMessage("Copied. Keep this private and do not share it."); }
    catch { if (mounted.current) setError("Unable to copy. You can enter the setup key manually."); }
  }
  const disabled = busy || ((mode === "reauth" || mode === "disable") && !google && !password) || (mode === "connect" && code.length !== 6) || (mode === "disable" && !code);
  // Include the modal padding and the QR's white quiet zone on small phones.
  const qrSize = Math.max(64, Math.min(180, width - 124));
  return <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
    <View style={s.card}>
      <View style={s.row}><View style={s.grow}><Text style={s.title}>Authenticator app</Text><Text style={s.recommended}>Recommended</Text></View>
        <Switch accessibilityLabel="Authenticator app" value={status?.enabled || false} disabled={!status || busy || (!status.available && !status.enabled)} trackColor={{ false: "#adbbb7", true: "#0f8f82" }} thumbColor="#fff" onValueChange={open} /></View>
      <Text style={s.body}>Add another security check when you sign in. Use Google Authenticator or another compatible app.</Text>
      <Text style={s.body}>{status ? status.enabled ? `ON · ${status.recoveryCodesRemaining} recovery codes remaining` : status.available ? "OFF · Your current sign-in is unchanged." : "Setup will be available after the clinic's security update." : "Checking your security settings…"}</Text>
      {!!message && <Text accessibilityLiveRegion="polite" style={s.notice}>{message}</Text>}
      {!!error && mode === "closed" && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void refresh()} style={s.linkButton}><Text style={s.link}>Refresh status</Text></Pressable>
    </View>
    <PatientModal visible={mode !== "closed"} transparent animationType="none" onRequestClose={() => close()}>
      <KeyboardAvoidingView style={s.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView style={s.modalScroll} contentContainerStyle={s.modalScrollContent} keyboardShouldPersistTaps="handled"><View accessibilityViewIsModal style={s.modal}>
          <View style={s.row}><Text accessibilityRole="header" style={[s.title, s.grow]}>{mode === "disable" ? "Turn off authenticator?" : mode === "recovery" ? "Save your recovery codes" : mode === "reauth" ? "Confirm your account" : "Connect your authenticator app"}</Text>
            {mode !== "recovery" && <Pressable accessibilityRole="button" accessibilityLabel="Close authenticator setup" disabled={busy} hitSlop={8} onPress={() => close()} style={s.close}><AppIcon name="x" size={21} color="#476b65" /></Pressable>}</View>
          {(mode === "reauth" || mode === "connect") && <Text style={s.step}>{mode === "reauth" ? "Step 1 of 2 · Confirm account" : "Step 2 of 2 · Scan and verify"}</Text>}
          {mode === "preparing" && <Text style={s.body}>{busy ? "Preparing your personal QR code using your current Alphastar sign-in. No second Google sign-in popup is needed." : "Your QR code could not be prepared. Check the message below before trying again."}</Text>}
          {(mode === "reauth" || mode === "disable") && <>
            <Text style={s.body}>{mode === "disable" ? "Turning this off removes the authenticator check at sign-in. Confirm your account and enter a current authenticator code or unused recovery code." : "Confirm that this Alphastar account is yours. Your personal setup QR code will appear next."}</Text>
            {mode === "reauth" && <View style={s.account}>
              <AppIcon name="shield" size={20} color="#087f73" />
              <View style={s.grow}><Text style={s.accountEmail}>{session.email}</Text><Text style={s.accountHint}>{google ? "This account uses Google sign-in. Confirm the same Google account once to show your QR code." : "Enter your Alphastar password below, not your 6-digit app PIN."}</Text></View>
            </View>}
            {!google && <TextInput accessibilityLabel="Current password for authenticator" value={password} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" editable={!busy} onChangeText={setPassword} style={s.input} placeholder="Current password" />}
          </>}
          {mode === "connect" && setup && <>
            <Text style={s.body}>Scan the QR code using Google Authenticator or another authenticator app, then enter the 6-digit code from that app.</Text>
            {manual ? <View style={s.manual}>
              <Text selectable accessibilityLabel="Authenticator setup key" style={s.secret}>{setup.secret.match(/.{1,4}/g)?.join(" ")}</Text>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void copy(setup.secret)} style={[s.linkButton, s.copyButton]}><AppIcon name="copy" size={16} color="#087f73" /><Text style={s.link}>Copy setup key</Text></Pressable>
            </View> : <View accessibilityLabel="Authenticator setup QR code" style={s.qr}><QRCode value={setup.uri} size={qrSize} quietZone={12} /></View>}
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setManual(value => !value); setMessage(""); }} style={s.toggle}><Text style={s.link}>{manual ? "Show QR code" : "Can't scan? Enter the setup key manually"}</Text></Pressable>
            <Text style={s.hint}>{manual ? "On the same phone: copy this key, open your authenticator app, choose “Enter a setup key” and select “Time based”. Keep the key private." : "Using the same phone? Tap “Can't scan?” above to copy your setup key instead."}</Text>
          </>}
          {(mode === "connect" || mode === "disable") && <>
            <Text style={s.label}>{mode === "connect" ? "6-digit code" : "Authenticator or recovery code"}</Text>
            <TextInput accessibilityLabel="Authenticator verification code" value={code} autoCapitalize="none" autoCorrect={false} autoComplete="off" editable={!busy}
              keyboardType={mode === "connect" ? "number-pad" : "default"} maxLength={mode === "connect" ? 6 : 35}
              onChangeText={value => setCode(mode === "connect" ? value.replace(/\D/g, "").slice(0, 6) : value)} onFocus={() => setCodeFocused(true)} onBlur={() => setCodeFocused(false)}
              placeholder={mode === "connect" ? "6-digit code" : undefined} style={[s.input, mode === "connect" && s.codeInput, codeFocused && s.inputFocused]} />
            {mode === "connect" && <Text style={s.hint}>Use the rotating code from your authenticator app, not your app PIN or an email code. Protection stays OFF until you verify.</Text>}
            {expired && mode === "connect" && <Text style={s.error}>Setup time has ended. Retry an interrupted verification, or cancel and start again.</Text>}
          </>}
          {mode === "recovery" && <>
            <Text style={s.body}>Keep these codes somewhere safe, outside this app. Each code works once if you lose access to your authenticator. They are not emailed.</Text>
            <View style={s.recovery}>{codes.map(value => <Text selectable key={value} style={s.recoveryCode}>{value}</Text>)}</View>
            <Pressable accessibilityRole="button" onPress={() => void copy(codes.join("\n"))} style={s.toggle}><Text style={s.link}>Copy recovery codes</Text></Pressable>
          </>}
          {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
          {!!message && (mode === "recovery" || mode === "connect") && <Text style={s.notice}>{message}</Text>}
          <View style={s.actions}>{mode !== "recovery" && <Pressable accessibilityRole="button" disabled={busy} onPress={() => close()} style={[s.button, s.secondary]}><Text style={s.link}>Cancel</Text></Pressable>}
            <Pressable accessibilityRole="button" disabled={mode !== "recovery" && disabled} onPress={mode === "recovery" ? () => close(true) : () => void submit()} style={[s.button, s.primary, mode !== "recovery" && disabled && s.disabled]}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{mode === "recovery" ? "I've saved my codes" : mode === "disable" ? "Turn off" : mode === "connect" ? "Verify" : mode === "preparing" ? "Try again" : "Continue to QR code"}</Text>}
            </Pressable></View>
        </View></ScrollView>
      </KeyboardAvoidingView>
    </PatientModal>
  </ScrollView>;
}
const s = StyleSheet.create({
  step: { fontFamily: "Inter_600SemiBold", fontSize: 12, lineHeight: 18, color: "#087f73", marginTop: 8 },
  account: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 12, backgroundColor: "#dff3ed", padding: 12, marginTop: 16 },
  accountEmail: { fontFamily: "Inter_600SemiBold", fontSize: 14, lineHeight: 21, color: "#123e36", flexShrink: 1 },
  accountHint: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 19, color: "#476b65", marginTop: 5 },
  copyButton: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, alignSelf: "center" },
  codeInput: { textAlign: "center", letterSpacing: 3, fontFamily: "Inter_600SemiBold" }, inputFocused: { borderColor: "#087f73" },
  page: { padding: 18, alignItems: "center" }, card: { width: "100%", maxWidth: 560, backgroundColor: "#effbf7", borderRadius: 18, padding: 20 }, row: { flexDirection: "row", alignItems: "center", gap: 10 }, grow: { flex: 1, minWidth: 0 }, title: { fontFamily: "Inter_700Bold", color: "#123e36", fontSize: 19, lineHeight: 27 },
  recommended: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#087f73", marginTop: 4 }, body: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 22, color: "#476b65", marginTop: 12 }, notice: { color: "#087f73", fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 20, marginTop: 12 }, error: { fontFamily: "Inter_500Medium", color: "#b42318", fontSize: 13, lineHeight: 20, marginTop: 12 },
  link: { fontFamily: "Inter_600SemiBold", color: "#087f73", fontSize: 14, lineHeight: 21, textAlign: "center" }, linkButton: { minHeight: 44, justifyContent: "center", alignItems: "center", marginTop: 8 }, backdrop: { flex: 1, backgroundColor: "#123e367d", justifyContent: "center", padding: 18 }, modalScroll: { flexGrow: 0, width: "100%" }, modalScrollContent: { alignItems: "center", paddingVertical: 12 }, modal: { width: "100%", maxWidth: 430, borderRadius: 20, padding: 20, backgroundColor: "#effbf7" }, close: { width: 36, height: 40, alignItems: "center", justifyContent: "center" },
  label: { fontFamily: "Inter_600SemiBold", color: "#123e36", fontSize: 14, marginTop: 16 }, input: { width: "100%", minHeight: 50, backgroundColor: "#fff", borderWidth: 1, borderColor: "#91cbbd", borderRadius: 10, padding: 12, fontFamily: "Inter_400Regular", color: "#123e36", fontSize: 16, marginTop: 10 }, qr: { alignSelf: "center", backgroundColor: "white", padding: 12, marginTop: 20 }, manual: { marginTop: 20, padding: 12, borderRadius: 12, backgroundColor: "#dff3ed" }, secret: { color: "#123e36", textAlign: "center", fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 14, lineHeight: 25 }, toggle: { borderWidth: 1, borderColor: "#087f73", borderRadius: 10, padding: 10, marginTop: 18, minHeight: 44, justifyContent: "center" }, hint: { color: "#476b65", fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 19, marginTop: 10 },
  recovery: { borderRadius: 12, backgroundColor: "#dff3ed", padding: 10, marginTop: 16, gap: 8 }, recoveryCode: { fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 11, color: "#123e36", lineHeight: 19, textAlign: "center" }, actions: { flexDirection: "row", gap: 10, marginTop: 20 }, button: { flex: 1, minHeight: 48, paddingHorizontal: 10, paddingVertical: 12, borderRadius: 10, justifyContent: "center", alignItems: "center" }, primary: { backgroundColor: "#0f8f82" }, secondary: { borderWidth: 1, borderColor: "#0f8f82", backgroundColor: "white" }, primaryText: { fontFamily: "Inter_700Bold", fontSize: 14, color: "white", textAlign: "center" }, disabled: { opacity: 0.5 },
});
