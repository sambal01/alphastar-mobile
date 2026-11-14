import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Session } from "../lib/api";
import { clinicalNoteLabels, clinicalVitalLabels, loadClinicalHistory, type ReleasedMedicalRecord } from "../lib/clinicalHistory";
import { typography } from "../theme/typography";

const date = (value: string) => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(new Date(value)) : "Not recorded";
const month = (value: string) => new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "Asia/Manila" }).format(new Date(value));
export default function ClinicalHistory({ session, bottomInset, onBack, onOpenForm }: { session: Session; bottomInset: number; onBack: () => void; onOpenForm: () => void }) {
  const [state, setState] = useState<{ uid: string; records: ReleasedMedicalRecord[]; loading: boolean; error: string }>({ uid: session.uid, records: [], loading: true, error: "" });
  const [selected, setSelected] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const request = useRef(0);
  const sessionRef = useRef(session); sessionRef.current = session;
  const backRef = useRef(() => true);
  backRef.current = () => {
    if (selected) { setSelected(null); scroll.current?.scrollTo({ y: 0, animated: false }); } else onBack();
    return true;
  };
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => backRef.current());
    return () => listener.remove();
  }, []);
  useEffect(() => {
    let alive = true, busy = false;
    setSelected(null);
    setState({ uid: session.uid, records: [], loading: true, error: "" });
    const read = async () => {
      if (busy || AppState.currentState === "background" || AppState.currentState === "inactive") return;
      busy = true; const sequence = ++request.current;
      try {
        const records = await loadClinicalHistory(sessionRef.current);
        if (alive && sequence === request.current) setState({ uid: session.uid, records, loading: false, error: "" });
      } catch (error) {
        if (alive && sequence === request.current) setState(previous => ({ ...previous, uid: session.uid, loading: false, error: error instanceof Error ? error.message : "Medical records could not be loaded." }));
      } finally { busy = false; }
    };
    void read();
    const timer = setInterval(() => void read(), 30_000);
    const listener = AppState.addEventListener("change", value => { if (value === "active") void read(); });
    return () => { alive = false; request.current++; clearInterval(timer); listener.remove(); };
  }, [session.uid]);
  const visible = state.uid === session.uid ? state : { uid: session.uid, records: [], loading: true, error: "" };
  const record = visible.records.find(row => row.id === selected);
  const refresh = async () => {
    const uid = session.uid, sequence = ++request.current;
    setState(previous => ({ ...previous, loading: true }));
    try {
      const records = await loadClinicalHistory(session);
      if (sequence === request.current && sessionRef.current.uid === uid) setState({ uid, records, loading: false, error: "" });
    } catch (error) { if (sequence === request.current && sessionRef.current.uid === uid) setState(previous => ({ ...previous, loading: false, error: error instanceof Error ? error.message : "Please retry." })); }
  };
  const choose = (id: string | null) => { setSelected(id); scroll.current?.scrollTo({ y: 0, animated: false }); };
  let previousMonth = "";
  return <View style={styles.host}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => selected ? choose(null) : onBack()} style={styles.back}><Text style={styles.backText}>‹</Text></Pressable><Text accessibilityRole="header" style={styles.title}>Medical Records</Text></View>
    <ScrollView ref={scroll} contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]} refreshControl={<RefreshControl refreshing={visible.loading && visible.records.length > 0} onRefresh={() => void refresh()} tintColor="#0f766e" />}>
      {!selected && visible.records.length > 0 && <Text accessibilityRole="header" style={styles.month}>Medical Results History</Text>}
      {visible.loading && !visible.records.length ? <View style={styles.empty}><ActivityIndicator color="#0f766e"/><Text style={styles.muted}>Loading medical records…</Text></View> : <>
        {!!visible.error && <View style={styles.card}><Text accessibilityRole="alert" style={styles.error}>{visible.error}</Text><Pressable accessibilityRole="button" style={styles.button} onPress={() => void refresh()}><Text style={styles.buttonText}>Retry</Text></Pressable></View>}
        {record ? <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.service}>{record.serviceName}</Text><Text style={styles.muted}>Visit: {date(record.visitAt)}</Text><Text style={styles.badge}>Released</Text>
          {Object.entries(clinicalNoteLabels).filter(([key]) => record.notes[key]).map(([key, label]) => <View key={key} style={styles.section}><Text style={styles.label}>{label}</Text><Text selectable style={styles.value}>{record.notes[key]}</Text></View>)}
          {Object.entries(clinicalVitalLabels).some(([key]) => record.vitals[key]) && <View style={styles.section}><Text style={styles.label}>Vital signs</Text>{Object.entries(clinicalVitalLabels).filter(([key]) => record.vitals[key]).map(([key, label]) => <View key={key} style={styles.row}><Text style={styles.muted}>{label}</Text><Text selectable style={styles.measurement}>{record.vitals[key]}</Text></View>)}</View>}
          <View style={styles.section}><Text style={styles.muted}>Released: {date(record.releasedAt)}</Text><Text style={styles.muted}>Reviewed by: {record.reviewerName}</Text></View>
        </View> : visible.records.map(row => {
          const heading = month(row.visitAt), showHeading = heading !== previousMonth; previousMonth = heading;
          return <View key={row.id}>{showHeading && <Text accessibilityRole="header" style={styles.month}>{heading}</Text>}<Pressable accessibilityRole="button" accessibilityLabel={"View " + row.serviceName + " result from " + date(row.visitAt)} onPress={() => choose(row.id)} style={styles.card}><Text style={styles.service}>{row.serviceName}</Text><View style={styles.row}><Text style={styles.muted}>{date(row.visitAt)}</Text><Text style={styles.link}>View result ›</Text></View></Pressable></View>;
        })}
        {!visible.error && !visible.records.length && <View style={styles.emptyCard}>
          <Image accessible={false} source={require("../../assets/medical history.png")} resizeMode="contain" style={styles.illustration} />
          <Text style={styles.emptyTitle}>No medical results yet</Text>
          <Text style={styles.emptyCopy}>Your results will appear here after the clinic reviews and releases them. To complete your patient information, <Text accessibilityRole="link" accessibilityLabel="Open Medical Form" onPress={onOpenForm} style={styles.emptyLink}>open Medical Form.</Text></Text>
        </View>}
      </>}
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  host: { flex: 1, backgroundColor: "#c9f7e9" }, header: { backgroundColor: "#c9f7e9", flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#abdace", gap: 10, minHeight: 56 }, back: { width: 38, minHeight: 38, alignItems: "center", justifyContent: "center" }, backText: { ...typography.medium, color: "#0f766e", fontSize: 30, lineHeight: 34 }, title: { ...typography.section, color: "#0f766e", fontSize: 20, lineHeight: 28, flexShrink: 1, textTransform: "uppercase" },
  emptyCard: { backgroundColor: "#fff", borderColor: "#c8e6dd", borderWidth: 1, borderRadius: 24, paddingHorizontal: 22, paddingVertical: 28, alignItems: "center", gap: 18, shadowColor: "#164d43", shadowOffset: { width: 0, height: 3 }, shadowOpacity: .1, shadowRadius: 7, elevation: 2 },
  illustration: { width: "65%", maxWidth: 220, aspectRatio: 1 }, emptyTitle: { ...typography.section, color: "#164d43", fontSize: 20, lineHeight: 28, textAlign: "center" },
  emptyCopy: { ...typography.body, color: "#627d75", fontSize: 14, lineHeight: 23, textAlign: "center" }, emptyLink: { color: "#0f766e", textDecorationLine: "underline" },
  content: { padding: 16, gap: 12 }, card: { backgroundColor: "#fff", borderColor: "#c8e6dd", borderWidth: 1, borderRadius: 18, padding: 18, gap: 12 }, empty: { minHeight: 180, alignItems: "center", justifyContent: "center", gap: 14 }, service: { ...typography.section, color: "#164d43", fontSize: 17 }, muted: { ...typography.body, color: "#627d75", fontSize: 13, lineHeight: 21, flexShrink: 1 }, badge: { ...typography.medium, backgroundColor: "#e2f6ed", color: "#0f766e", paddingVertical: 5, paddingHorizontal: 12, borderRadius: 12, alignSelf: "flex-start" },
  section: { borderTopColor: "#e0eeea", borderTopWidth: 1, paddingTop: 14, gap: 8 }, label: { ...typography.medium, color: "#245e51", fontSize: 14 }, value: { ...typography.body, color: "#203e36", lineHeight: 24 }, row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }, measurement: { ...typography.medium, color: "#203e36" }, link: { ...typography.medium, color: "#0f766e" }, month: { ...typography.section, color: "#245e51", marginBottom: 10, marginTop: 8 }, button: { minHeight: 44, alignSelf: "flex-start", paddingHorizontal: 18, justifyContent: "center", borderRadius: 12, backgroundColor: "#e2f6ed" }, buttonText: { ...typography.medium, color: "#0f766e" }, error: { ...typography.body, color: "#a43528" },
});
