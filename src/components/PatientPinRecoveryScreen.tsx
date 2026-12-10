import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Image, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import AppIcon from "./AppIcon";
import PinRecoveryProgress from "./PinRecoveryProgress";
import { requestPatientPinRecoveryCode, verifyPatientPinRecoveryCode, type Session, type PatientPinRecoverySession } from "../lib/api";

type Props = {
  session?: Session;
  patientUid?: string;
  authProviderId?: Session["authProviderId"];
  initialEmail: string;
  onBack: () => void;
  onVerified: (session: PatientPinRecoverySession) => void;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function expirationTime(value?: string, seconds?: number, from = Date.now()) {
  const parsed = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(parsed) && parsed > from ? parsed : from + Math.max(60, Number(seconds) || 600) * 1000;
}

function countdown(value: number) {
  return `${Math.floor(value / 60).toString().padStart(2, "0")}:${(value % 60).toString().padStart(2, "0")}`;
}

export default function PatientPinRecoveryScreen({ initialEmail, patientUid, authProviderId = "password", session, onBack, onVerified }: Props) {
  const { width, height } = useWindowDimensions();
  const compact = height < 700;
  const codeCellWidth = Math.min(40, (Math.min(width - 48, 420) - 45) / 6);
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState(initialEmail.trim().toLowerCase());
  const [maskedEmail, setMaskedEmail] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [code, setCode] = useState("");
  const [action, setAction] = useState<"send" | "resend" | "verify" | null>(null);
  const pending = useRef(false);
  const busy = Boolean(action);
  const [error, setError] = useState("");
  const [expiresIn, setExpiresIn] = useState(0);
  const [resendIn, setResendIn] = useState(0);
  const expiresAtRef = useRef(0);
  const resendAtRef = useRef(0);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (step !== "otp") return;
    const tick = () => {
      setExpiresIn(Math.max(0, Math.ceil((expiresAtRef.current - Date.now()) / 1000)));
      setResendIn(Math.max(0, Math.ceil((resendAtRef.current - Date.now()) / 1000)));
    };
    tick();
    const timer = setInterval(tick, 1000);
    // Timers can pause while Gmail is open. Recalculate from the original
    // deadlines immediately on return; never extend the code's lifetime.
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") tick();
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [step]);

  async function sendCode(resend = false) {
    if (pending.current) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!emailPattern.test(normalizedEmail)) {
      setError("Enter the email address registered to your patient account.");
      return;
    }
    if (resend && resendIn > 0) return;
    pending.current = true;
    setAction(resend ? "resend" : "send");
    setError("");
    Keyboard.dismiss();
    try {
      const requestedAt = Date.now();
      const result = await requestPatientPinRecoveryCode(normalizedEmail, authProviderId, patientUid);
      const expiresAt = expirationTime(result.expiresAt, result.expiresIn, requestedAt);
      expiresAtRef.current = expiresAt;
      resendAtRef.current = Date.now() + Math.max(30, Number(result.resendAfterSeconds) || 60) * 1000;
      setExpiresIn(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
      setResendIn(Math.max(0, Math.ceil((resendAtRef.current - Date.now()) / 1000)));
      setChallengeToken(result.challengeToken);
      setMaskedEmail(result.maskedEmail || normalizedEmail);
      setEmail(normalizedEmail);
      setCode("");
      setStep("otp");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't send the code. Please try again.");
    } finally {
      pending.current = false;
      setAction(null);
    }
  }

  async function verifyCode() {
    if (pending.current) return;
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the complete 6-digit code sent to your email.");
      return;
    }
    if (expiresAtRef.current <= Date.now()) {
      setError("This code has expired. Request a new code to continue.");
      return;
    }
    pending.current = true;
    setAction("verify");
    setError("");
    Keyboard.dismiss();
    let verifiedSession: Session | null = null;
    try {
      verifiedSession = await verifyPatientPinRecoveryCode({ challengeToken, code, email, authProviderId, patientUid, session });
    } catch (cause) {
      setCode("");
      inputRef.current?.focus();
      setError(cause instanceof Error ? cause.message : "We couldn't verify the code. Please try again.");
    } finally {
      pending.current = false;
      setAction(null);
    }
    if (verifiedSession) onVerified(verifiedSession);
  }

  return (
    <SafeAreaView style={s.page}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={[s.content, compact && s.compactContent]} keyboardShouldPersistTaps="handled" bounces={false}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={s.back} disabled={busy}>
          <AppIcon name="arrow-left" size={25} color="#164d43" />
        </Pressable>

        {step === "email" ? (
          <View style={s.body}>
            <Image
              source={require("../../assets/alphastarlogo.png")}
              resizeMode="contain"
              accessibilityLabel="Alphastar logo"
              style={[s.logo, compact && s.compactLogo]}
            />
            <Text accessibilityRole="header" style={[s.title, compact && s.compactTitle]}>Forgot PIN?</Text>
            <Text style={s.subtitle}>To regain access to your {authProviderId === "google.com" ? "Google" : "email/password"} patient profile, verify its email address.</Text>
            <View style={[s.fieldWrap, compact && s.compactFieldWrap]}>
              <AppIcon name="mail" size={21} color="#0f8f82" />
              <TextInput
                accessibilityLabel="Patient account email"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                onChangeText={value => { setEmail(value); setError(""); }}
                placeholder="Email Address"
                placeholderTextColor="#718982"
                returnKeyType="done"
                style={s.field}
                value={email}
              />
            </View>
            {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
            <Pressable accessibilityRole="button" accessibilityState={{ busy: action === "send", disabled: busy }} disabled={busy} onPress={() => void sendCode()} style={[s.primary, compact && s.compactPrimary, busy && s.disabled, action === "send" && s.progress]}>
              {action === "send" && <ActivityIndicator size="small" color="#ffffff" />}
              <Text style={s.primaryText}>{action === "send" ? "Sending code…" : "Proceed"}</Text>
            </Pressable>
            <Text style={s.footnote}>We’ll email a one-time verification code. Your PIN stays private and is linked to this patient account.</Text>
          </View>
        ) : (
          <View style={[s.body, s.otpBody]}>
            <PinRecoveryProgress activeStep={1} />
            <View style={s.otpHero}><AppIcon name="mail" size={36} color="#0f8f82" /></View>
            <Text accessibilityRole="header" style={s.title}>Verify Your Email</Text>
            <Text style={s.subtitle}>We sent a one-time code to {maskedEmail || email}.</Text>
            <Text style={s.inputLabel}>Enter OTP</Text>
            <View style={s.codeRow}>
              {Array.from({ length: 6 }, (_, index) => (
                <View pointerEvents="none" key={index} style={[s.codeCell, { width: codeCellWidth }, index < code.length && s.codeCellFilled, index === code.length && s.codeCellActive]}>
                  <Text style={s.codeDigit}>{code[index] || ""}</Text>
                </View>
              ))}
            <TextInput
              ref={inputRef}
              accessibilityLabel="6-digit email verification code"
              autoComplete="one-time-code"
              keyboardType="number-pad"
              caretHidden
              showSoftInputOnFocus
              editable={!busy}
              selectionColor="transparent"
              underlineColorAndroid="transparent"
              maxLength={6}
              onChangeText={value => { setCode(value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
              onSubmitEditing={() => void verifyCode()}
              returnKeyType="done"
              style={s.hiddenInput}
              value={code}
            />
            </View>
            <Text style={s.timer}>{expiresIn > 0 ? `Code expires in ${countdown(expiresIn)}` : "Code expired"}</Text>
            {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
            <Pressable accessibilityRole="button" accessibilityState={{ busy: action === "verify", disabled: busy || code.length !== 6 }} disabled={busy || code.length !== 6} onPress={() => void verifyCode()} style={[s.primary, (busy || code.length !== 6) && s.disabled, action === "verify" && s.progress]}>
              {action === "verify" && <ActivityIndicator size="small" color="#ffffff" />}
              <Text style={s.primaryText}>{action === "verify" ? "Verifying OTP…" : "Verify OTP"}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ busy: action === "resend", disabled: busy || resendIn > 0 }} disabled={busy || resendIn > 0} onPress={() => void sendCode(true)} style={[s.secondary, action === "resend" && s.progress]}>
              {action === "resend" && <ActivityIndicator size="small" color="#0f766e" />}
              <Text style={[s.secondaryText, (busy || resendIn > 0) && s.secondaryDisabled]}>{action === "resend" ? "Resending code…" : resendIn > 0 ? `Resend code in ${countdown(resendIn)}` : "Resend code"}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setStep("email"); setCode(""); setError(""); }} style={s.changeEmail}>
              <Text style={s.secondaryText}>Change email address</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  progress: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  page: { flex: 1, backgroundColor: "#c2ece3" },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24 },
  compactContent: { paddingBottom: 16 },
  back: { width: 48, height: 48, alignItems: "center", justifyContent: "center", alignSelf: "flex-start", marginBottom: 12 },
  body: { flexGrow: 1, width: "100%", maxWidth: 420, alignSelf: "center", justifyContent: "center", alignItems: "center", paddingBottom: 28 },
  // Anchor the tracker below the Back row rather than recentering the entire
  // OTP stack as its error messages, timer, or keyboard change height.
  otpBody: { justifyContent: "flex-start" },
  logo: { width: 112, height: 112, marginBottom: 22 },
  compactLogo: { width: 88, height: 88, marginBottom: 16 },
  title: { color: "#123e36", fontFamily: "Inter_700Bold", fontSize: 26, lineHeight: 34, textAlign: "center" },
  compactTitle: { fontSize: 24, lineHeight: 30 },
  subtitle: { marginTop: 12, color: "#526e66", fontFamily: "Inter_400Regular", fontSize: 16, lineHeight: 24, textAlign: "center" },
  fieldWrap: { width: "100%", minHeight: 62, flexDirection: "row", alignItems: "center", paddingHorizontal: 18, marginTop: 30, gap: 14, backgroundColor: "#e9f8f6", borderRadius: 18, borderWidth: 1.5, borderColor: "#a9dbd2" },
  compactFieldWrap: { marginTop: 22 },
  field: { flex: 1, minHeight: 58, paddingVertical: 0, color: "#164d43", fontFamily: "Inter_500Medium", fontSize: 16 },
  primary: { width: "100%", minHeight: 60, marginTop: 28, borderRadius: 18, backgroundColor: "#15b4a8", alignItems: "center", justifyContent: "center" },
  compactPrimary: { minHeight: 56, marginTop: 22 },
  primaryText: { color: "#ffffff", fontFamily: "Inter_700Bold", fontSize: 18 },
  disabled: { opacity: 0.62 },
  footnote: { maxWidth: 340, marginTop: 16, color: "#657872", fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, textAlign: "center" },
  error: { width: "100%", marginTop: 14, color: "#b52a32", fontFamily: "Inter_500Medium", fontSize: 14, lineHeight: 20, textAlign: "center" },
  otpHero: { width: 76, height: 76, borderRadius: 38, marginBottom: 18, backgroundColor: "#e8f8f3", alignItems: "center", justifyContent: "center" },
  inputLabel: { marginTop: 36, marginBottom: 12, color: "#526e66", fontFamily: "Inter_600SemiBold", fontSize: 15 },
  codeRow: { position: "relative", width: "100%", flexDirection: "row", justifyContent: "center", gap: 9 },
  codeCell: { width: 40, height: 50, alignItems: "center", justifyContent: "center", backgroundColor: "#e9f8f6", borderRadius: 10, borderWidth: 1.5, borderColor: "#c4ded8" },
  codeCellFilled: { borderColor: "#0f8f82" },
  codeCellActive: { borderColor: "#0f8f82", backgroundColor: "#f7fffd" },
  codeDigit: { color: "#164d43", fontFamily: "Inter_700Bold", fontSize: 20 },
  hiddenInput: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, color: "transparent", backgroundColor: "transparent", fontSize: 1, padding: 0 },
  timer: { minHeight: 21, marginTop: 12, color: "#526e66", fontFamily: "Inter_500Medium", fontSize: 13 },
  secondary: { minHeight: 44, paddingHorizontal: 14, marginTop: 8, alignItems: "center", justifyContent: "center" },
  secondaryText: { color: "#087f73", fontFamily: "Inter_700Bold", fontSize: 14, textDecorationLine: "underline" },
  secondaryDisabled: { color: "#788b86", textDecorationLine: "none" },
  changeEmail: { minHeight: 44, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
});
