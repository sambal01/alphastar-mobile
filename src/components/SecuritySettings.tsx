import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import AppIcon from "./AppIcon";
import { PatientModal } from "./PatientPrivacyBoundary";
import { beginPatientAccountPinChange, beginPatientPasswordChange, changePatientAccountPin, type PatientPasswordChangeChallenge, type PatientPasswordChangeProof, type Session } from "../lib/api";
import { patientPin } from "../lib/patientPin";
import { passwordChecks } from "../lib/passwordRules";
import { useKeyboardFormScroll } from "../lib/useKeyboardFormScroll";
import { cardSurface, colors, headerDividerShadow } from "../theme/layout";
import { typography } from "../theme/typography";
import { popup } from "../theme/popup";
import AuthenticatorSettings, { type AuthenticatorChangeHandler } from "./AuthenticatorSettings";

type Page = "menu" | "pin" | "password" | "passwordOtp" | "authenticator";
type PinStep = "current" | "new" | "confirm";
type Props = {
  session: Session;
  authenticatorNoticeUnread?: boolean;
  onOpenAuthenticator?: () => void;
  onAuthenticatorChange?: AuthenticatorChangeHandler;
  onSignInAgain: () => void;
  onBack: () => void;
  onChangePassword: (current: string, next: string, confirm: string, verification: PatientPasswordChangeProof) => Promise<void>;
};

const countdown = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;

export default function SecuritySettings({ session, onBack, onChangePassword, onAuthenticatorChange, onSignInAgain, authenticatorNoticeUnread = false, onOpenAuthenticator }: Props) {
  const [page, setPage] = useState<Page>("menu");
  const [step, setStep] = useState<PinStep>("current");
  const [digits, setDigits] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [warning, setWarning] = useState("");
  const [passwords, setPasswords] = useState({ current: "", next: "", confirm: "" });
  const [visiblePasswords, setVisiblePasswords] = useState<string[]>([]);
  const [challenge, setChallenge] = useState<PatientPasswordChangeChallenge | null>(null);
  const [code, setCode] = useState("");
  const [expiresIn, setExpiresIn] = useState(0);
  const [resendIn, setResendIn] = useState(0);
  const deadlines = useRef({ expiresAt: 0, resendAt: 0 });
  const codeInput = useRef<TextInput | null>(null);
  const values = useRef({ digits: "", current: "", next: "", token: "", expiresAt: 0 });
  const pending = useRef(false);
  const mounted = useRef(true);
  const passwordInputs = useRef<(TextInput | null)[]>([]);
  const keyboard = useKeyboardFormScroll(`security:${session.uid}:${page}`);
  const dimensions = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const keySize = Math.max(48, Math.min(76, (dimensions.width - 100) / 3, (dimensions.height - insets.top - insets.bottom - 320) / 4));
  const pinPage = page === "pin";
  const passwordAccount = session.authProviderId !== "google.com";
  const checks = passwordChecks(passwords.next, passwords.confirm);
  const canSendPasswordCode = Boolean(passwords.current) && checks.every(check => check.met);
  const codeCellWidth = Math.min(44, (Math.min(dimensions.width - 60, 420) - 35) / 6);

  function clearSecrets() {
    values.current = { digits: "", current: "", next: "", token: "", expiresAt: 0 };
    setDigits(""); setPasswords({ current: "", next: "", confirm: "" }); setVisiblePasswords([]);
    setChallenge(null); setCode(""); deadlines.current = { expiresAt: 0, resendAt: 0 };
  }
  function menu() {
    Keyboard.dismiss(); clearSecrets(); setStep("current"); setError(""); setWarning(""); setSuccess(""); setPage("menu");
  }
  function back() {
    if (pending.current) return;
    if (success || page !== "menu") menu();
    else { clearSecrets(); onBack(); }
  }
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; values.current = { digits: "", current: "", next: "", token: "", expiresAt: 0 }; };
  }, []);
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => { back(); return true; });
    return () => subscription.remove();
  }, [page, success]);
  useEffect(() => {
    if (page !== "passwordOtp" || !challenge || success) return;
    const tick = () => {
      setExpiresIn(Math.max(0, Math.ceil((deadlines.current.expiresAt - Date.now()) / 1000)));
      setResendIn(Math.max(0, Math.ceil((deadlines.current.resendAt - Date.now()) / 1000)));
    };
    tick();
    const timer = setInterval(tick, 1000);
    const listener = AppState.addEventListener("change", state => { if (state === "active") tick(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [page, challenge, success]);

  function open(nextPage: Page) {
    menu();
    if (nextPage === "authenticator") onOpenAuthenticator?.();
    setPage(nextPage);
  }
  function setPasswordValue(field: keyof typeof passwords, value: string) {
    setError("");
    setPasswords(current => ({ ...current, [field]: value }));
    // Match Login: clearing a revealed field must mask the next password.
    if (!value) setVisiblePasswords(current => current.filter(visible => visible !== field));
  }
  function togglePasswordVisibility(field: keyof typeof passwords) {
    if (!passwords[field]) return;
    setVisiblePasswords(current => current.includes(field) ? current.filter(value => value !== field) : [...current, field]);
  }
  function setPinDigits(value: string) { values.current.digits = value; setDigits(value); }
  async function pressKey(key: string) {
    if (pending.current || success) return;
    setError("");
    const next = key === "delete" ? values.current.digits.slice(0, -1) : (values.current.digits + key).slice(0, 6);
    setPinDigits(next);
    if (next.length !== 6 || key === "delete") return;
    if (step === "new") {
      if (next === values.current.current) { setPinDigits(""); setError("Choose a different PIN from your current PIN."); return; }
      values.current.next = next; setPinDigits(""); setStep("confirm"); return;
    }
    if (step === "confirm" && next !== values.current.next) { setPinDigits(""); setError("PINs do not match. Enter your new PIN again to confirm."); return; }
    pending.current = true; setBusy(true);
    try {
      if (step === "current") {
        const grant = await beginPatientAccountPinChange(session, next);
        if (!mounted.current) return;
        values.current = { digits: "", current: next, next: "", token: grant.changeToken, expiresAt: grant.expiresAt };
        setDigits(""); setStep("new");
      } else {
        // The server checks expiry; a phone with an incorrect clock must not
        // reject a freshly verified PIN approval on its own.
        await changePatientAccountPin(session, next, values.current.token);
        if (!mounted.current) return;
        // The server is authoritative. A device cache error must not imply the
        // successful account change failed or invite another reset.
        try { await patientPin.set(session.uid, next); }
        catch { if (mounted.current) setWarning("Your account PIN is saved. This phone will refresh its PIN cache at your next login."); }
        if (!mounted.current) return;
        clearSecrets(); setSuccess("Your PIN was successfully changed.");
      }
    } catch (cause) {
      if (!mounted.current) return;
      setPinDigits("");
      if ((cause as { code?: string })?.code === "PATIENT_PIN_CHANGE_REQUIRED") { clearSecrets(); setStep("current"); }
      setError(cause instanceof Error ? cause.message : "Unable to change your PIN. Please try again.");
    } finally { pending.current = false; if (mounted.current) setBusy(false); }
  }

  async function sendPasswordCode(resend = false) {
    if (pending.current || !passwordAccount || !canSendPasswordCode || success || (resend && deadlines.current.resendAt > Date.now())) return;
    setResending(resend);
    pending.current = true; setBusy(true); setError(""); Keyboard.dismiss();
    try {
      const result = await beginPatientPasswordChange(session, passwords.current, passwords.next, passwords.confirm);
      if (!mounted.current) return;
      // Relative server durations avoid errors when the phone clock is wrong.
      deadlines.current = { expiresAt: Date.now() + result.expiresIn * 1000, resendAt: Date.now() + Math.max(30, result.resendAfterSeconds || 30) * 1000 };
      setCode(""); setChallenge(result); setVisiblePasswords([]); setPage("passwordOtp");
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : "Unable to send your verification code. Please try again.");
    } finally { pending.current = false; if (mounted.current) { setBusy(false); setResending(false); } }
  }

  async function savePassword() {
    if (pending.current || !passwordAccount || !challenge || success) return;
    if (!/^\d{6}$/.test(code)) { setError("Enter the complete 6-digit verification code."); codeInput.current?.focus(); return; }
    if (deadlines.current.expiresAt <= Date.now()) { setError("This code expired. Please request a new code."); return; }
    pending.current = true; setBusy(true); setError(""); Keyboard.dismiss();
    try {
      // Persist replacement Firebase tokens before reporting success, without
      // changing the patient UID, profile, PIN or saved information.
      await onChangePassword(passwords.current, passwords.next, passwords.confirm, { challengeToken: challenge.challengeToken, code });
      if (mounted.current) { clearSecrets(); setSuccess("Your password was successfully changed."); }
    } catch (cause) {
      if (mounted.current) { setCode(""); setError(cause instanceof Error ? cause.message : "Unable to change your password. Please try again."); codeInput.current?.focus(); }
    } finally { pending.current = false; if (mounted.current) setBusy(false); }
  }

  const pinTitle = step === "current" ? "Enter your current PIN" : step === "new" ? "Enter your new PIN" : "Confirm your new PIN";
  return <SafeAreaView style={s.page} edges={["top", "bottom", "left", "right"]}>
    <StatusBar style="dark" />
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={page === "menu" ? "Back to Profile" : "Back to Security Settings"} disabled={busy} hitSlop={8} onPress={back} style={({ pressed }) => [s.back, pressed && s.backPressed]}>
        <AppIcon name="chevron-left" size={24} color="#111827" />
      </Pressable>
      <Text accessibilityRole="header" allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={s.headerTitle}>Security Settings</Text>
    </View>
    {page === "authenticator" && onAuthenticatorChange ? <AuthenticatorSettings session={session} onChange={onAuthenticatorChange} onSignInAgain={onSignInAgain} /> : pinPage ? <ScrollView contentContainerStyle={[s.pinContent, { paddingBottom: Math.max(24, insets.bottom) }]} showsVerticalScrollIndicator={false}>
      <View style={s.progress} accessibilityLabel={`Change PIN, step ${step === "current" ? 1 : step === "new" ? 2 : 3} of 3`}>
        <View style={[s.progressFill, { width: step === "current" ? "33.33%" : step === "new" ? "66.67%" : "100%" }]} />
      </View>
      <View style={s.pinBody}>
        <Text accessibilityRole="header" style={s.pinTitle}>{pinTitle}</Text>
        <Text style={s.pinHint}>{step === "current" ? "Make sure it’s correct." : step === "new" ? "Choose a private 6-digit combination." : "Enter the same 6 digits to confirm."}</Text>
        <View style={s.dots} accessibilityLabel={`${digits.length} of 6 PIN digits entered`}>
          {Array.from({ length: 6 }, (_, index) => <View key={index} style={[s.dot, index < digits.length && s.dotFilled]} />)}
        </View>
        <View style={s.feedback} accessibilityLiveRegion="polite">{busy ? <ActivityIndicator color={colors.accent} accessibilityLabel="Checking PIN" /> : <Text style={s.pinError}>{error || " "}</Text>}</View>
        <View style={[s.keypad, { width: keySize * 3 + 36 }]}>
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "delete"].map((key, index) => key ? <Pressable
            key={key} accessibilityRole="button" accessibilityLabel={key === "delete" ? "Delete last PIN digit" : key} disabled={busy || Boolean(success)}
            onPress={() => void pressKey(key)} style={({ pressed }) => [s.key, { width: keySize, height: keySize, borderRadius: keySize / 2 }, pressed && s.keyPressed, busy && { opacity: 0.5 }]}>
            {key === "delete" ? <AppIcon name="arrow-left" size={28} color={colors.accent} /> : <Text style={s.keyText}>{key}</Text>}
          </Pressable> : <View key={`space-${index}`} style={{ width: keySize, height: keySize }} />)}
        </View>
        {step === "confirm" && <Pressable disabled={busy} style={s.linkButton} onPress={() => { values.current.next = ""; setPinDigits(""); setError(""); setStep("new"); }}><Text style={s.link}>Choose a different PIN</Text></Pressable>}
      </View>
    </ScrollView> : <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView ref={keyboard.scrollRef} onFocus={keyboard.onFocus} onBlur={keyboard.onBlur} onScroll={keyboard.onScroll} scrollEventThrottle={16}
        onLayout={keyboard.keepFocusedVisible} onContentSizeChange={keyboard.keepFocusedVisible} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingBottom: Math.max(24, insets.bottom) + keyboard.bottomInset }]}>
        {page === "menu" ? <View style={s.menuCard}>
          {[{ label: "Change PIN", page: "pin" as Page }, ...(passwordAccount ? [{ label: "Change password", page: "password" as Page }] : []), ...(onAuthenticatorChange ? [{ label: "Authenticator app", page: "authenticator" as Page }] : [])].map((item, index, items) => <Pressable key={item.page} accessibilityRole="button" accessibilityLabel={item.page === "authenticator" && authenticatorNoticeUnread ? `${item.label}, new option` : item.label} onPress={() => open(item.page)} style={({ pressed }) => [s.menuRow, index < items.length - 1 && s.divider, pressed && s.rowPressed]}>
            <Text style={s.menuText}>{item.label}</Text>
            <View style={s.menuTrailing}>
              {item.page === "authenticator" && authenticatorNoticeUnread && <View testID="authenticator-notice-dot" pointerEvents="none" accessible={false} style={s.noticeDot} />}
              <AppIcon name="chevron-right" size={25} color="#a4bdb5" />
            </View>
          </Pressable>)}
        </View> : page === "passwordOtp" ? <View style={s.otpBody}>
          <View style={s.otpHero}><AppIcon name="mail" size={36} color={colors.accent} /></View>
          <Text accessibilityRole="header" style={s.otpTitle}>Verify Your Email</Text>
          <Text style={s.otpHint}>We sent a one-time code to {challenge?.maskedEmail || session.email}.</Text>
          <Text style={s.otpLabel}>Enter OTP</Text>
          <View style={s.codeRow}>
            {Array.from({ length: 6 }, (_, index) => <View pointerEvents="none" key={index} style={[s.codeCell, { width: codeCellWidth }, index === code.length && s.codeCellActive]}><Text style={s.codeDigit}>{code[index] || ""}</Text></View>)}
            <TextInput ref={codeInput} accessibilityLabel="6-digit password verification code" value={code} editable={!busy && !success}
              autoComplete="one-time-code" keyboardType="number-pad" caretHidden showSoftInputOnFocus autoFocus
              selectionColor="transparent" underlineColorAndroid="transparent" maxLength={6} returnKeyType="done"
              onChangeText={value => { setCode(value.replace(/\D/g, "").slice(0, 6)); setError(""); }} onSubmitEditing={() => void savePassword()} style={s.codeInput} />
          </View>
          <Text style={s.otpTimer}>{expiresIn > 0 ? `Code expires in ${countdown(expiresIn)}` : "Code expired"}</Text>
          {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel="Verify OTP and change password" accessibilityState={{ busy: busy && !resending, disabled: busy || code.length !== 6 || expiresIn <= 0 || Boolean(success) }} disabled={busy || code.length !== 6 || expiresIn <= 0 || Boolean(success)} onPress={() => void savePassword()} style={[s.primary, (busy || code.length !== 6 || expiresIn <= 0) && { opacity: 0.6 }, busy && !resending && s.pendingAction]}>
            {busy && !resending && <ActivityIndicator size="small" color="white" />}
            <Text style={s.primaryText}>{busy && !resending ? "Verifying OTP…" : "Verify OTP"}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Resend password verification code" accessibilityState={{ busy: resending, disabled: busy || resendIn > 0 || Boolean(success) }} disabled={busy || resendIn > 0 || Boolean(success)} onPress={() => void sendPasswordCode(true)} style={[s.resend, resending && s.pendingAction]}>
            {resending && <ActivityIndicator size="small" color={colors.accent} />}
            <Text style={[s.link, (busy || resendIn > 0) && { color: colors.muted }]}>{resending ? "Resending code…" : resendIn > 0 ? `Resend code in ${countdown(resendIn)}` : "Resend code"}</Text>
          </Pressable>
        </View> : <View style={s.passwordCard}>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.3} style={s.passwordHeading}>Change password</Text>
          {([ ["current", "Current password"], ["next", "New password"], ["confirm", "Confirm new password"] ] as const).map(([field, label], index) => <View key={field} style={s.field}>
            <Text style={s.label}>{label}</Text>
            <View style={s.inputRow}>
              <View style={s.lock}><AppIcon name="lock" size={22} color="#0f8f82" /></View>
              <TextInput ref={input => { passwordInputs.current[index] = input; }} accessibilityLabel={label} value={passwords[field]} editable={!busy} secureTextEntry={!visiblePasswords.includes(field)}
                // Use Login's native transformation: every character is masked
                // before drawing, with no Android last-character reveal.
                nativeID={visiblePasswords.includes(field) ? "alphastar-password-visible" : "alphastar-password"}
                keyboardType={visiblePasswords.includes(field) && Platform.OS === "android" ? "visible-password" : "default"}
                autoComplete="off" importantForAutofill="no" textContentType="none" autoCapitalize="none" autoCorrect={false} maxLength={128}
                caretHidden={false} cursorColor="#0f8f82" selectionColor="#0f8f82" selectionHandleColor="#0f8f82"
                underlineColorAndroid="transparent" spellCheck={false} disableFullscreenUI showSoftInputOnFocus
                placeholder={label} placeholderTextColor="#78928d" maxFontSizeMultiplier={1.3}
                returnKeyType={index === 2 ? "done" : "next"} submitBehavior={index === 2 ? "blurAndSubmit" : "submit"}
                onSubmitEditing={index === 2 ? () => void sendPasswordCode() : () => passwordInputs.current[index + 1]?.focus()}
                onChangeText={value => setPasswordValue(field, value)} style={s.input} />
              <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel={`${visiblePasswords.includes(field) ? "Hide" : "Show"} ${label.toLowerCase()}`} onPress={() => togglePasswordVisibility(field)} style={s.eye}>
                <AppIcon name={visiblePasswords.includes(field) ? "eye-off" : "eye"} size={22} color="#8fa5a1" />
              </Pressable>
            </View>
          </View>)}
          <View style={s.passwordChecklist} accessibilityLabel="New password requirements">
            {checks.map(({ label, met }) => <View key={label} style={s.passwordCheck} accessible accessibilityLabel={label + (met ? ", met" : ", not met")}>
              <AppIcon name={met ? "check-circle" : "circle"} color={met ? "#087365" : "#64837a"} size={16} />
              <Text style={[s.passwordHelp, met && s.passwordCheckMet]}>{label}</Text>
            </View>)}
          </View>
          {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
          <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy || !canSendPasswordCode || Boolean(success) }} disabled={busy || !canSendPasswordCode || Boolean(success)} onPress={() => void sendPasswordCode()} style={[s.primary, s.passwordPrimary, busy && s.pendingAction, (busy || !canSendPasswordCode) && { opacity: 0.6 }]}>
            {busy && <ActivityIndicator size="small" color="white" />}
            <Text style={[s.primaryText, s.passwordPrimaryText]}>{busy ? "Sending OTP…" : "Send OTP"}</Text>
          </Pressable>
        </View>}
      </ScrollView>
    </KeyboardAvoidingView>}
    <PatientModal visible={Boolean(success)} transparent animationType="fade" onRequestClose={menu}>
      <View style={popup.backdrop}><View accessibilityViewIsModal style={popup.card}>
        <Text accessibilityRole="header" style={popup.title}>{page === "pin" ? "PIN updated" : "Password updated"}</Text>
        {!!warning && <Text accessibilityRole="alert" style={popup.copy}>{warning}</Text>}
        <Pressable accessibilityRole="button" style={[popup.button, popup.primary, { flex: 0 }]} onPress={menu}><Text style={[popup.buttonText, popup.primaryText]}>Done</Text></Pressable>
      </View></View>
    </PatientModal>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  pendingAction: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  flex: { flex: 1 }, page: { flex: 1, backgroundColor: "#c2ece3" },
  header: { ...headerDividerShadow, flexShrink: 0, minHeight: 64, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 10, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#abdace" },
  back: { width: 38, height: 38, marginRight: 8, borderRadius: 16, backgroundColor: "transparent", justifyContent: "center", alignItems: "center" }, backPressed: { opacity: 0.55 },
  headerTitle: { ...typography.medicalPageTitle, flex: 1, minWidth: 0, textAlign: "left" },
  content: { padding: 18, alignItems: "center" }, menuCard: { ...cardSurface, width: "100%", maxWidth: 560, paddingHorizontal: 18 },
  menuRow: { minHeight: 72, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  menuText: { flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 17, color: colors.text }, divider: { borderBottomWidth: 1, borderBottomColor: colors.border }, rowPressed: { backgroundColor: colors.accentSoft },
  menuTrailing: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 9 }, noticeDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#d92d20" },
  pinContent: { flexGrow: 1, paddingHorizontal: 22, alignItems: "center" }, progress: { width: "100%", maxWidth: 500, height: 5, backgroundColor: "#8ed8c7", borderRadius: 4, overflow: "hidden", marginTop: 12 }, progressFill: { height: "100%", backgroundColor: colors.accent },
  pinBody: { width: "100%", maxWidth: 440, flexGrow: 1, alignItems: "center", justifyContent: "center", paddingTop: 24 },
  pinTitle: { color: "#123e36", fontFamily: "Inter_700Bold", fontSize: 25, lineHeight: 34, textAlign: "center" }, pinHint: { color: "#526e66", fontFamily: "Inter_500Medium", fontSize: 15, lineHeight: 23, textAlign: "center", marginTop: 12 },
  linkButton: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 4 }, link: { color: "#087f73", fontFamily: "Inter_700Bold", fontSize: 15, textDecorationLine: "underline" },
  dots: { width: "100%", maxWidth: 340, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 14, marginTop: 28 }, dot: { width: 15, height: 15, borderRadius: 8, borderWidth: 2, borderColor: colors.accent }, dotFilled: { backgroundColor: colors.accent },
  feedback: { minHeight: 54, justifyContent: "center", paddingVertical: 10 }, pinError: { color: colors.danger, fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 19, textAlign: "center" },
  keypad: { flexDirection: "row", flexWrap: "wrap", gap: 18, rowGap: 16 }, key: { borderWidth: 1.5, borderColor: "#439c8e", alignItems: "center", justifyContent: "center", backgroundColor: "#ffffff30" }, keyPressed: { backgroundColor: "#9bddd1" }, keyText: { color: "#164d43", fontFamily: "Inter_500Medium", fontSize: 26 },
  passwordCard: { width: "100%", maxWidth: 440, minWidth: 0, paddingTop: 8 }, passwordTitle: { fontFamily: "Inter_700Bold", fontSize: 23, lineHeight: 31, color: colors.text, marginBottom: 8 },
  passwordHeading: { fontFamily: "Poppins_600SemiBold", fontSize: 26, lineHeight: 36, color: "#173f3c", textAlign: "center", marginBottom: 4 },
  field: { marginTop: 16 }, label: { fontFamily: "Poppins_500Medium", fontSize: 14, lineHeight: 21, color: "#173f3c", marginBottom: 8 },
  inputRow: { minHeight: 60, borderRadius: 16, borderWidth: 0, flexDirection: "row", alignItems: "center", backgroundColor: "#e7f8f6", paddingLeft: 18, paddingRight: 8 },
  lock: { width: 26, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, minWidth: 0, minHeight: 60, fontFamily: "Poppins_400Regular", fontWeight: "normal", fontSize: 16, lineHeight: 24, color: "#6f8782", includeFontPadding: false, textAlignVertical: "center", paddingHorizontal: 14, paddingVertical: 12 },
  eye: { width: 44, minHeight: 60, alignItems: "center", justifyContent: "center" },
  passwordPrimary: { backgroundColor: "#18b6a8", borderRadius: 16, minHeight: 58 }, passwordPrimaryText: { fontFamily: "Poppins_600SemiBold", fontWeight: "normal" },
  passwordChecklist: { gap: 8, padding: 14, marginTop: 14, borderRadius: 14, borderWidth: 1, borderColor: "#cde9de", backgroundColor: "#f0faf6" },
  passwordCheck: { alignItems: "center", flexDirection: "row", gap: 8 },
  passwordCheckMet: { color: "#087365" },
  passwordHelp: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, color: colors.muted }, error: { fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 20, color: colors.danger, marginTop: 12 }, primary: { minHeight: 52, width: "100%", marginTop: 20, backgroundColor: "#15b4a8", borderRadius: 16, alignItems: "center", justifyContent: "center", padding: 14 }, primaryText: { fontFamily: "Inter_700Bold", fontSize: 16, color: "white", textAlign: "center" },
  otpBody: { width: "100%", maxWidth: 440, alignItems: "center", paddingTop: 24 }, otpHero: { width: 80, height: 80, borderRadius: 40, backgroundColor: "#e6fff4", alignItems: "center", justifyContent: "center", marginBottom: 22 }, otpTitle: { color: "#123e36", fontFamily: "Inter_700Bold", fontSize: 26, lineHeight: 35, textAlign: "center" }, otpHint: { color: colors.muted, fontFamily: "Inter_400Regular", fontSize: 15, lineHeight: 24, textAlign: "center", marginTop: 12, marginBottom: 26 }, otpLabel: { color: colors.text, fontFamily: "Inter_600SemiBold", fontSize: 16, marginBottom: 12 }, codeRow: { flexDirection: "row", gap: 7, position: "relative", minHeight: 52 }, codeCell: { height: 52, borderRadius: 10, backgroundColor: "#ffffffb8", borderWidth: 1, borderColor: "#c7dfd7", alignItems: "center", justifyContent: "center" }, codeCellActive: { borderColor: colors.accent, borderWidth: 1.5 }, codeDigit: { color: "#164d43", fontFamily: "Inter_700Bold", fontSize: 20 }, codeInput: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, color: "transparent", backgroundColor: "transparent", padding: 0, fontSize: 1 }, otpTimer: { color: colors.muted, fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 14 }, resend: { minHeight: 48, justifyContent: "center", marginTop: 12 },
});
