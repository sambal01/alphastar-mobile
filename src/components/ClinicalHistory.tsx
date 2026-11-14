import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import type { MedicalRecord, Session } from "../lib/api";
import { examinationApplicationStatus, examinationForms, examinationType, type ExaminationType } from "../lib/examinations";
import { clinicalNoteLabels, clinicalVitalLabels, loadClinicalHistory, type ReleasedMedicalRecord } from "../lib/clinicalHistory";
import { typography } from "../theme/typography";

const date = (value: string) => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(new Date(value)) : "Not recorded";
const month = (value: string) => new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "Asia/Manila" }).format(new Date(value));
export default function ClinicalHistory({ session, bottomInset, onBack, onOpenForms, onOpenPrivacy, forms = [], onEditForm }: { session: Session; bottomInset: number; onBack: () => void; onOpenForms: () => void; onOpenPrivacy: () => void; forms?: MedicalRecord[]; onEditForm: (type: ExaminationType) => void }) {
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
    <View style={styles.header}><Pressable accessibilityRole="button" onPress={() => selected ? choose(null) : onBack()} style={styles.back}><Text style={styles.backText}>‹ Back</Text></Pressable><Text accessibilityRole="header" style={styles.title}>Medical Records</Text></View>
    <ScrollView ref={scroll} contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]} refreshControl={<RefreshControl refreshing={visible.loading && visible.records.length > 0} onRefresh={() => void refresh()} tintColor="#0f766e" />}>
      {!selected && <>
        {(["smape","mape"] as const).map(type=>{
          const saved=forms.filter(row=>row.userId===session.uid && row.patientSubmitted && examinationType(row)===type).sort((a,b)=>Date.parse(b.submittedAt||b.recordedAt||"")-Date.parse(a.submittedAt||a.recordedAt||""))[0];
          return saved ? <View key={type} style={styles.card}><Text style={styles.service}>{examinationForms[type].title}</Text><View style={styles.row}><Text style={styles.badge}>{examinationApplicationStatus(saved)}</Text><Pressable accessibilityRole="button" accessibilityLabel={"View or edit "+type.toUpperCase()+" form"} onPress={()=>onEditForm(type)} style={styles.button}><Text style={styles.buttonText}>View / edit</Text></Pressable></View></View> : null;
        })}
        <Pressable accessibilityRole="button" onPress={onOpenForms} style={styles.card}><Text style={styles.service}>Medical Forms History</Text><Text style={styles.muted}>View your submitted forms, review status, and previous forms.</Text><Text style={styles.link}>View forms ›</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Keep your records safe. Learn more about privacy" onPress={onOpenPrivacy} style={{backgroundColor:"#fff",borderRadius:18,overflow:"hidden"}}><Image accessible={false} source={require("../../assets/safeicon.jpg")} resizeMode="contain" style={{width:"100%",height:190}} /></Pressable>
        <Text accessibilityRole="header" style={styles.month}>Medical Results History</Text>
      </>}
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
        {!visible.error && !visible.records.length && <View style={styles.card}><Text style={styles.service}>No released medical records yet</Text><Text style={styles.muted}>Your results will appear here after the clinic reviews and releases them. Your submitted SMAPE and MAPE forms remain in Medical Forms History.</Text></View>}
      </>}
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  host: { flex: 1, backgroundColor: "#eff9f5" }, header: { paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#c8e6dd", gap: 8 }, back: { minHeight: 38, justifyContent: "center", alignSelf: "flex-start", paddingRight: 20 }, backText: { ...typography.medium, color: "#0f766e", fontSize: 16 }, title: { ...typography.section, color: "#164d43", fontSize: 21 },
  content: { padding: 16, gap: 12 }, card: { backgroundColor: "#fff", borderColor: "#c8e6dd", borderWidth: 1, borderRadius: 18, padding: 18, gap: 12 }, empty: { minHeight: 180, alignItems: "center", justifyContent: "center", gap: 14 }, service: { ...typography.section, color: "#164d43", fontSize: 17 }, muted: { ...typography.body, color: "#627d75", fontSize: 13, lineHeight: 21, flexShrink: 1 }, badge: { ...typography.medium, backgroundColor: "#e2f6ed", color: "#0f766e", paddingVertical: 5, paddingHorizontal: 12, borderRadius: 12, alignSelf: "flex-start" },
  section: { borderTopColor: "#e0eeea", borderTopWidth: 1, paddingTop: 14, gap: 8 }, label: { ...typography.medium, color: "#245e51", fontSize: 14 }, value: { ...typography.body, color: "#203e36", lineHeight: 24 }, row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }, measurement: { ...typography.medium, color: "#203e36" }, link: { ...typography.medium, color: "#0f766e" }, month: { ...typography.section, color: "#245e51", marginBottom: 10, marginTop: 8 }, button: { minHeight: 44, alignSelf: "flex-start", paddingHorizontal: 18, justifyContent: "center", borderRadius: 12, backgroundColor: "#e2f6ed" }, buttonText: { ...typography.medium, color: "#0f766e" }, error: { ...typography.body, color: "#a43528" },
});
