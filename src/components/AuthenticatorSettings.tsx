import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import * as Crypto from "expo-crypto";
import QRCode from "react-native-qrcode-svg";
import { PatientModal } from "./PatientPrivacyBoundary";
import AppIcon from "./AppIcon";
import { useKeyboardFormScroll } from "../lib/useKeyboardFormScroll";
import { disablePatientAuthenticator, enablePatientAuthenticator, loadPatientAuthenticatorStatus, startPatientAuthenticatorSetup,
  type AuthenticatorChange, type AuthenticatorCredential, type AuthenticatorSetup, type AuthenticatorStatus, type Session } from "../lib/api";

export type AuthenticatorChangeHandler = (work: (session: Session) => Promise<AuthenticatorChange>) => Promise<AuthenticatorChange>;
type Mode = "closed" | "preparing" | "reauth" | "connect" | "disable" | "recovery";
export default function AuthenticatorSettings({ session, onChange, onSignInAgain }: {
  session: Session;
  onChange: AuthenticatorChangeHandler;
  onSignInAgain: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<AuthenticatorStatus | null>(null);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<Mode>("closed");
  const modalKeyboard = useKeyboardFormScroll(`authenticator:${session.uid}:${mode}`);
  const modeRef = useRef<Mode>("closed");
  const statusRequest = useRef(0);
  const activeSession = useRef(session);
  activeSession.current = session;
  const [setup, setSetup] = useState<AuthenticatorSetup | null>(null);
  const [manual, setManual] = useState(false);
  const [codeFocused, setCodeFocused] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const autoSubmittedCode = useRef("");
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [setupNeedsSignIn, setSetupNeedsSignIn] = useState(false);
  const [message, setMessage] = useState("");
  const [expired, setExpired] = useState(false);
  const pending = useRef(false), mounted = useRef(true), deadline = useRef(0), operation = useRef("");
  const google = session.authProviderId === "google.com";
  function showMode(next: Mode) { modeRef.current = next; setMode(next); }
  async function refresh() {
    if (pending.current || modeRef.current !== "closed") return;
    const request = ++statusRequest.current;
    setChecking(true); setError("");
    try {
      const next = await loadPatientAuthenticatorStatus(activeSession.current);
      if (mounted.current && request === statusRequest.current && modeRef.current === "closed") setStatus(next);
    } catch (cause) {
      if (mounted.current && request === statusRequest.current && modeRef.current === "closed") {
        setStatus(null); setError(cause instanceof Error ? cause.message : "Unable to load security settings.");
      }
    } finally { if (mounted.current && request === statusRequest.current) setChecking(false); }
  }
  useEffect(() => {
    mounted.current = true; void refresh();
    const listener = AppState.addEventListener("change", value => {
      if (value === "active") void refresh();
      else setPasswordVisible(false);
    });
    return () => { mounted.current = false; statusRequest.current++; operation.current = ""; listener.remove(); };
  }, []);
  useEffect(() => {
    if (!setup || mode !== "connect") return;
    const tick = () => setExpired(Date.now() >= deadline.current);
    tick(); const timer = setInterval(tick, 1000);
    const listener = AppState.addEventListener("change", value => { if (value === "active") tick(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [setup, mode]);
  function close(acknowledged = false) {
    if (pending.current || (mode === "recovery" && !acknowledged)) return;
    showMode("closed"); setSetup(null); setPassword(""); setCode(""); setCodes([]); setManual(false); setCodeFocused(false); setUseRecovery(false); autoSubmittedCode.current = ""; setError(""); operation.current = "";
    setSetupNeedsSignIn(false);
    setPasswordVisible(false);
  }
  function open() {
    if (!status || checking || pending.current || modeRef.current !== "closed" || (!status.enabled && !status.available)) return;
    statusRequest.current++;
    setError(""); setMessage(""); setPassword(""); setCode(""); setSetup(null); setManual(false); setCodeFocused(false);
    setUseRecovery(false); autoSubmittedCode.current = "";
    operation.current = `${Crypto.randomUUID()}${Crypto.randomUUID()}`.replace(/-/g, "");
    if (!status.enabled && google) return prepareQr();
    showMode(status.enabled ? "disable" : "reauth");
  }
  async function loadSetup(input: AuthenticatorCredential & { useRecentSignIn?: boolean }) {
    const result = await startPatientAuthenticatorSetup(session, input);
    if (!mounted.current) return;
    deadline.current = Date.now() + result.expiresIn * 1000;
    setSetup(result); setPassword(""); setCode(""); setExpired(false); showMode("connect");
  }
  async function prepareQr() {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(""); showMode("preparing");
    try { await loadSetup({ useRecentSignIn: true }); }
    catch (cause) {
      if (!mounted.current) return;
      if (cause instanceof Error && "code" in cause && cause.code === "PATIENT_AUTHENTICATOR_RECENT_LOGIN_REQUIRED") {
        setSetupNeedsSignIn(true);
        setError("Sign in again with the same Google account, then return to authenticator setup within 5 minutes.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to generate your QR code. Please try again.");
      }
    }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  async function submit(verificationCode = code) {
    if (pending.current) return;
    if (mode === "preparing" && setupNeedsSignIn) {
      close();
      onSignInAgain();
      return;
    }
    if (mode === "preparing") return prepareQr();
    if ((mode === "connect" || (mode === "disable" && google && !useRecovery)) && !/^\d{6}$/.test(verificationCode)) return;
    setPasswordVisible(false);
    pending.current = true; setBusy(true); setError("");
    try {
      if (mode === "reauth") {
        await loadSetup({ currentPassword: password });
      } else if (mode === "connect" && setup) {
        const result = await onChange(active => enablePatientAuthenticator(active, setup.setupToken, verificationCode));
        if (!mounted.current) return;
        setStatus({ available: true, enabled: true, recoveryCodesRemaining: result.recoveryCodes?.length || 0 });
        setCodes(result.recoveryCodes || []); setSetup(null); setCode(""); showMode("recovery"); setMessage(result.warning || "Authenticator is now ON.");
      } else if (mode === "disable") {
        const proof = google ? { useCurrentSession: true } : { currentPassword: password };
        const result = await onChange(active => disablePatientAuthenticator(active, proof, operation.current, verificationCode));
        if (!mounted.current) return;
        setStatus(current => ({ ...current!, enabled: false, recoveryCodesRemaining: 0 }));
        setPassword(""); setCode(""); showMode("closed"); setMessage(result.warning || "Authenticator is now OFF. Your normal sign-in and PIN still work.");
      }
    } catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : "Unable to confirm this change. Please try again."); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  async function copy(value: string) {
    try { await Clipboard.setStringAsync(value); if (mounted.current) setMessage("Copied. Keep this private and do not share it."); }
    catch { if (mounted.current) setError("Unable to copy. You can enter the setup key manually."); }
  }
  const directGoogleDisable = google && mode === "disable";
  const numericCode = mode === "connect" || (directGoogleDisable && !useRecovery);
  function changeCode(value: string) {
    if (pending.current) return;
    const next = numericCode ? value.replace(/\D/g, "").slice(0, 6) : value;
    setCode(next); setError("");
    if (directGoogleDisable && !useRecovery && /^\d{6}$/.test(next) && autoSubmittedCode.current !== next) {
      autoSubmittedCode.current = next;
      void submit(next);
    }
  }
  const validDisableCode = directGoogleDisable ? useRecovery ? /^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{8}){3})$/i.test(code) : /^\d{6}$/.test(code) : Boolean(code);
  const disabled = busy || ((mode === "reauth" || mode === "disable") && !google && !password) || (mode === "connect" && code.length !== 6) || (mode === "disable" && !validDisableCode);
  const switchDisabled = !status || checking || busy || mode !== "closed" || (!status.available && !status.enabled);
  const modalSideInset = Math.max(18, insets.left + 12, insets.right + 12);
  // Include the modal padding and the QR's white quiet zone on small phones.
  const qrSize = Math.max(64, Math.min(164, width - modalSideInset * 2 - 88, Math.max(112, Math.floor((height - insets.top - insets.bottom) * 0.22))));
  const connecting = mode === "connect" || mode === "preparing";
  return <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
    <View style={s.card}>
      <View style={s.row}>
        <Text style={[s.cardTitle, s.grow]}>Authenticator app</Text>
        <Pressable accessibilityRole="switch" accessibilityLabel="Authenticator app" accessibilityHint={status?.enabled ? "Turn off with account and authenticator verification" : "Turn on and connect your authenticator app"}
          accessibilityState={{ checked: status?.enabled, disabled: switchDisabled, busy: checking || busy }}
          accessibilityValue={{ text: checking ? "Checking status" : status ? status.enabled ? "On" : "Off" : "Status unavailable" }}
          disabled={switchDisabled} onPress={open} style={({ pressed }) => [s.switchControl, pressed && { opacity: 0.7 }]}>
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.switchVisual}>
            {checking ? <ActivityIndicator size="small" color="#087f73" /> : <Text accessible={false} style={s.switchLabel}>{status ? status.enabled ? "On" : "Off" : "—"}</Text>}
            <Switch accessible={false} value={status?.enabled || false} disabled={switchDisabled}
              trackColor={{ false: "#adbbb7", true: "#0f8f82" }} thumbColor="#fff" onValueChange={open} />
          </View>
        </Pressable>
      </View>
      <Text style={s.body}>Add another security check when you sign in. Use Google Authenticator or another compatible app.</Text>
      {status && !status.available && !status.enabled && <Text style={s.body}>Setup will be available after the clinic's security update.</Text>}
      {!!message && <Text accessibilityLiveRegion="polite" style={s.notice}>{message}</Text>}
      {!!error && mode === "closed" && <>
        <Text accessibilityRole="alert" style={s.error}>{error}</Text>
        <Pressable accessibilityRole="button" disabled={checking} onPress={() => void refresh()} style={s.linkButton}><Text style={s.link}>Try again</Text></Pressable>
      </>}
    </View>
    <PatientModal visible={mode !== "closed"} transparent animationType="none" onRequestClose={() => close()}>
      <KeyboardAvoidingView style={[s.backdrop, { paddingHorizontal: modalSideInset, paddingTop: Math.max(18, insets.top + 12), paddingBottom: Math.max(18, insets.bottom + 12) }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView ref={modalKeyboard.scrollRef} style={s.modalScroll}
          contentContainerStyle={[s.modalScrollContent, { paddingBottom: 12 + modalKeyboard.bottomInset }]}
          onFocus={modalKeyboard.onFocus} onBlur={modalKeyboard.onBlur} onLayout={modalKeyboard.keepFocusedVisible}
          onContentSizeChange={modalKeyboard.keepFocusedVisible} onScroll={modalKeyboard.onScroll} scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
          <View accessibilityViewIsModal style={[s.modal, connecting && s.connectModal]}>
          <View style={connecting ? s.connectHeader : s.row}><Text accessibilityRole="header" accessibilityLabel={connecting ? "Connect your authenticator app" : undefined} style={[s.title, connecting ? s.connectTitle : s.grow]}>{mode === "disable" ? "Turn off authenticator?" : mode === "recovery" ? "Save your recovery codes" : mode === "reauth" ? "Confirm your account" : "Connect your authenticator\napp"}</Text>
            {mode !== "recovery" && <Pressable accessibilityRole="button" accessibilityLabel="Close authenticator setup" disabled={busy} hitSlop={8} onPress={() => close()} style={[s.close, connecting && s.connectClose]}><AppIcon name="x" size={21} color="#476b65" /></Pressable>}</View>
          {mode === "reauth" && <Text style={s.step}>Step 1 of 2 · Confirm account</Text>}
          {mode === "preparing" && <Text style={s.body}>{busy ? "Preparing your personal QR code using your current Alphastar sign-in. No second Google sign-in popup is needed." : "Your QR code could not be prepared. Check the message below before trying again."}</Text>}
          {(mode === "reauth" || mode === "disable") && <>
            <Text style={s.body}>{mode === "disable" ? google ? "Enter the current code from your authenticator app to turn protection off." : "Enter your Alphastar password first, then enter a current authenticator code or an unused recovery code." : "Confirm that this Alphastar account is yours. Your personal setup QR code will appear next."}</Text>
            {mode === "reauth" && <View style={s.account}>
              <AppIcon name="shield" size={20} color="#087f73" />
              <View style={s.grow}><Text style={s.accountEmail}>{session.email}</Text><Text style={s.accountHint}>Enter your Alphastar password below.</Text></View>
            </View>}
            {!google && <>
              <Text style={s.label}>Alphastar password</Text>
              <View style={s.passwordRow}>
                <TextInput accessibilityLabel="Current password for authenticator" value={password} secureTextEntry={!passwordVisible}
                  nativeID={passwordVisible ? "alphastar-password-visible" : "alphastar-password"}
                  keyboardType={passwordVisible && Platform.OS === "android" ? "visible-password" : "default"}
                  autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="off" importantForAutofill="no" textContentType="none" underlineColorAndroid="transparent"
                  editable={!busy} onChangeText={setPassword} style={s.passwordInput} placeholder="Current password" placeholderTextColor="#64837a" />
                <Pressable accessibilityRole="button" accessibilityLabel={passwordVisible ? "Hide password" : "Show password"}
                  disabled={busy} onPress={() => setPasswordVisible(visible => !visible)} style={s.passwordToggle}>
                  <AppIcon name={passwordVisible ? "eye-off" : "eye"} size={22} color="#087f73" />
                </Pressable>
              </View>
            </>}
          </>}
          {mode === "connect" && setup && <>
            <Text style={[s.body, s.connectBody]}>{manual ? "Add this setup key to your authenticator app, then enter its 6-digit code." : "Scan this QR code, then enter the 6-digit code from your authenticator app."}</Text>
            {manual ? <View style={[s.manual, s.connectManual]}>
              <Text selectable accessibilityLabel="Authenticator setup key" style={s.secret}>{setup.secret.match(/.{1,4}/g)?.join(" ")}</Text>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void copy(setup.secret)} style={[s.linkButton, s.copyButton]}><AppIcon name="copy" size={16} color="#087f73" /><Text style={s.link}>Copy setup key</Text></Pressable>
            </View> : <View accessibilityLabel="Authenticator setup QR code" style={[s.qr, s.connectQr]}><QRCode value={setup.uri} size={qrSize} quietZone={12} /></View>}
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setManual(value => !value); setMessage(""); }} style={[s.toggle, s.connectToggle]}><Text style={[s.link, s.connectLink]}>{manual ? "Show QR code" : "Can't scan? Use setup key"}</Text></Pressable>
            <Text style={[s.hint, s.connectHint]}>{manual ? "In your authenticator app, choose “Enter a setup key” and “Time based”. Keep this key private." : "On this phone? Use the setup key instead."}</Text>
          </>}
          {(mode === "connect" || mode === "disable") && <>
            <Text style={[s.label, connecting && s.connectLabel]}>{numericCode ? "6-digit code" : directGoogleDisable ? "Recovery code" : "Authenticator or recovery code"}</Text>
            <TextInput accessibilityLabel="Authenticator verification code" value={code} autoCapitalize="none" autoCorrect={false} autoComplete="off" editable={!busy}
              keyboardType={numericCode ? "number-pad" : "default"} maxLength={numericCode ? 6 : 35} secureTextEntry={false} caretHidden={false} selectionColor="#087f73" cursorColor="#087f73" underlineColorAndroid="transparent"
              onChangeText={changeCode} onFocus={() => setCodeFocused(true)} onBlur={() => setCodeFocused(false)}
              placeholder={numericCode && !codeFocused ? "6-digit code" : undefined} style={[s.input, s.verificationInput, numericCode && s.codeInput, connecting && s.connectInput, codeFocused && s.inputFocused]} />
            {directGoogleDisable && <>
              <Text style={s.hint}>{useRecovery ? "Enter an unused recovery code, then tap Turn off." : "Verification starts automatically after all 6 digits."}</Text>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setUseRecovery(value => !value); setCode(""); setError(""); autoSubmittedCode.current = ""; }} style={s.linkButton}><Text style={s.link}>{useRecovery ? "Use authenticator code instead" : "Use a recovery code instead"}</Text></Pressable>
            </>}
            {expired && mode === "connect" && <Text style={s.error}>Setup time has ended. Retry an interrupted verification, or cancel and start again.</Text>}
          </>}
          {mode === "recovery" && <>
            <Text style={s.body}>Keep these codes somewhere safe, outside this app. Each code works once if you lose access to your authenticator. They are not emailed.</Text>
            <View style={s.recovery}>{codes.map(value => <Text selectable key={value} style={s.recoveryCode}>{value}</Text>)}</View>
            <Pressable accessibilityRole="button" onPress={() => void copy(codes.join("\n"))} style={s.toggle}><Text style={s.link}>Copy recovery codes</Text></Pressable>
          </>}
          {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
          {!!message && (mode === "recovery" || mode === "connect") && <Text style={s.notice}>{message}</Text>}
          <View style={[s.actions, connecting && s.connectActions]}>{mode !== "recovery" && <Pressable accessibilityRole="button" disabled={busy} onPress={() => close()} style={[s.button, s.secondary]}><Text style={s.link}>Cancel</Text></Pressable>}
            <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: mode !== "recovery" && disabled }} disabled={mode !== "recovery" && disabled} onPress={mode === "recovery" ? () => close(true) : () => void submit()} style={[s.button, s.primary, mode !== "recovery" && disabled && s.disabled, busy && s.progress]}>
              {busy && <ActivityIndicator size="small" color="#fff" />}
              <Text style={s.primaryText}>{busy ? "Please wait…" : mode === "recovery" ? "I've saved my codes" : mode === "disable" ? "Turn off" : mode === "connect" ? "Verify" : mode === "preparing" ? (setupNeedsSignIn ? "Sign in again" : "Try again") : "Continue to QR code"}</Text>
            </Pressable></View>
        </View></ScrollView>
      </KeyboardAvoidingView>
    </PatientModal>
  </ScrollView>;
}
const s = StyleSheet.create({
  passwordRow: { flexDirection: "row", alignItems: "center", minHeight: 50, marginTop: 8, borderWidth: 1, borderColor: "#91cbbd", borderRadius: 10, backgroundColor: "#fff" },
  passwordInput: { flex: 1, minWidth: 0, minHeight: 48, padding: 12, fontFamily: "Inter_400Regular", color: "#123e36", fontSize: 16 },
  passwordToggle: { width: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
  progress: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  connectModal: { padding: 16 }, connectHeader: { paddingTop: 24, position: "relative" },
  connectTitle: { width: "100%", textAlign: "center", fontSize: 18, lineHeight: 24 },
  connectClose: { position: "absolute", right: -8, top: -12, width: 36, height: 36 },
  connectBody: { fontSize: 13, lineHeight: 19, marginTop: 12, textAlign: "center" },
  connectQr: { padding: 8, marginTop: 10 }, connectManual: { marginTop: 12 },
  connectToggle: { minHeight: 44, marginTop: 10, paddingVertical: 8 }, connectLink: { fontSize: 13, lineHeight: 19 },
  connectHint: { lineHeight: 18, marginTop: 6, textAlign: "center" }, connectLabel: { marginTop: 12, lineHeight: 20 },
  connectInput: { marginTop: 6, paddingVertical: 10 }, connectActions: { marginTop: 12 },
  step: { fontFamily: "Inter_600SemiBold", fontSize: 12, lineHeight: 18, color: "#087f73", marginTop: 8 },
  account: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 12, backgroundColor: "#dff3ed", padding: 12, marginTop: 16 },
  accountEmail: { fontFamily: "Inter_600SemiBold", fontSize: 14, lineHeight: 21, color: "#123e36", flexShrink: 1 },
  accountHint: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 19, color: "#476b65", marginTop: 5 },
  copyButton: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, alignSelf: "center" },
  verificationInput: { textAlign: "center", textAlignVertical: "center", writingDirection: "ltr" },
  codeInput: { letterSpacing: 3, fontFamily: "Inter_600SemiBold" }, inputFocused: { borderColor: "#087f73" },
  page: { padding: 18, alignItems: "center" }, card: { width: "100%", maxWidth: 560, backgroundColor: "#effbf7", borderRadius: 18, padding: 18 }, row: { flexDirection: "row", alignItems: "center", gap: 12 }, grow: { flex: 1, minWidth: 0 }, title: { fontFamily: "Inter_700Bold", color: "#123e36", fontSize: 19, lineHeight: 27 },
  cardTitle: { fontFamily: "Inter_600SemiBold", color: "#123e36", fontSize: 17, lineHeight: 25 }, switchControl: { flexShrink: 0, minHeight: 44, justifyContent: "center" }, switchVisual: { flexDirection: "row", alignItems: "center", gap: 6 }, switchLabel: { minWidth: 26, textAlign: "right", fontFamily: "Inter_600SemiBold", fontSize: 13, lineHeight: 20, color: "#087f73" },
  body: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 22, color: "#476b65", marginTop: 12 }, notice: { color: "#087f73", fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 20, marginTop: 12 }, error: { fontFamily: "Inter_500Medium", color: "#b42318", fontSize: 13, lineHeight: 20, marginTop: 12 },
  link: { fontFamily: "Inter_600SemiBold", color: "#087f73", fontSize: 14, lineHeight: 21, textAlign: "center" }, linkButton: { minHeight: 44, justifyContent: "center", alignItems: "center", marginTop: 8 }, backdrop: { flex: 1, backgroundColor: "#123e367d", justifyContent: "center" }, modalScroll: { flexGrow: 0, flexShrink: 1, maxHeight: "100%", width: "100%" }, modalScrollContent: { alignItems: "center", paddingVertical: 12 }, modal: { width: "100%", maxWidth: 430, borderRadius: 20, padding: 20, backgroundColor: "#effbf7" }, close: { width: 36, height: 40, alignItems: "center", justifyContent: "center" },
  label: { fontFamily: "Inter_600SemiBold", color: "#123e36", fontSize: 14, marginTop: 16 }, input: { width: "100%", minHeight: 50, backgroundColor: "#fff", borderWidth: 1, borderColor: "#91cbbd", borderRadius: 10, padding: 12, fontFamily: "Inter_400Regular", color: "#123e36", fontSize: 16, marginTop: 10 }, qr: { alignSelf: "center", backgroundColor: "white", padding: 12, marginTop: 20 }, manual: { marginTop: 20, padding: 12, borderRadius: 12, backgroundColor: "#dff3ed" }, secret: { color: "#123e36", textAlign: "center", fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 14, lineHeight: 25 }, toggle: { borderWidth: 1, borderColor: "#087f73", borderRadius: 10, padding: 10, marginTop: 18, minHeight: 44, justifyContent: "center" }, hint: { color: "#476b65", fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 19, marginTop: 10 },
  recovery: { borderRadius: 12, backgroundColor: "#dff3ed", padding: 10, marginTop: 16, gap: 8 }, recoveryCode: { fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 11, color: "#123e36", lineHeight: 19, textAlign: "center" }, actions: { flexDirection: "row", gap: 10, marginTop: 20 }, button: { flex: 1, minHeight: 48, paddingHorizontal: 10, paddingVertical: 12, borderRadius: 10, justifyContent: "center", alignItems: "center" }, primary: { backgroundColor: "#0f8f82" }, secondary: { borderWidth: 1, borderColor: "#0f8f82", backgroundColor: "white" }, primaryText: { fontFamily: "Inter_700Bold", fontSize: 14, color: "white", textAlign: "center" }, disabled: { opacity: 0.5 },
});
