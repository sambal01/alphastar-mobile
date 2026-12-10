import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Session } from "../lib/api";
import { clinicalNoteLabels, clinicalVitalLabels, clinicalRecordKind, loadClinicalHistory, loadClinicalAttachment, type ClinicalAttachment, type ReleasedMedicalRecord } from "../lib/clinicalHistory";
import { downloadClinicalPdf } from "../lib/medicalPdfDownload";
import { typography } from "../theme/typography";
import { colors } from "../theme/layout";
import AppIcon from "./AppIcon";
import LoadingLine from "./LoadingLine";

const date = (value: string) => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(new Date(value)) : "Not recorded";
const dateTime = (value: string) => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }).format(new Date(value)) : "Not recorded";
const month = (value: string) => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "Asia/Manila" }).format(new Date(value)) : "Undated records";
export default function ClinicalHistory({ session, bottomInset, onBack, onOpenForm, onDetailPatientChange }: { session: Session; bottomInset: number; onBack: () => void; onOpenForm: () => void; onDetailPatientChange?: (patientUid: string | null) => void }) {
  const [state, setState] = useState<{ uid: string; records: ReleasedMedicalRecord[]; loading: boolean; error: string }>({ uid: session.uid, records: [], loading: true, error: "" });
  const [selected, setSelected] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<(ClinicalAttachment & { base64: string; uid: string; recordId: string }) | null>(null);
  const [fileBusy, setFileBusy] = useState("");
  const [fileMessage, setFileMessage] = useState("");
  const fileRequest = useRef(0);
  const filePending = useRef(false);
  const refreshPending = useRef(false);
  const selectionRef = useRef(selected); selectionRef.current = selected;
  const scroll = useRef<ScrollView>(null);
  const request = useRef(0);
  const sessionRef = useRef(session); sessionRef.current = session;
  const backRef = useRef(() => true);
  backRef.current = () => {
    if (attachment) { setAttachment(null); fileRequest.current++; }
    else if (selected) { choose(null); } else onBack();
    return true;
  };
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => backRef.current());
    return () => listener.remove();
  }, []);
  useEffect(() => {
    let alive = true, busy = false;
    setSelected(null);
    setAttachment(null); setFileBusy(""); setFileMessage(""); fileRequest.current++; filePending.current = false;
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
    const listener = AppState.addEventListener("change", value => { if (value === "active") void read(); else { fileRequest.current++; filePending.current = false; setAttachment(null); setFileBusy(""); } });
    return () => { alive = false; request.current++; fileRequest.current++; clearInterval(timer); listener.remove(); };
  }, [session.uid]);
  const visible = state.uid === session.uid ? state : { uid: session.uid, records: [], loading: true, error: "" };
  const record = visible.records.find(row => row.id === selected);
  const detailPatientUid = record ? session.uid : null;
  useEffect(() => {
    onDetailPatientChange?.(detailPatientUid);
    return () => onDetailPatientChange?.(null);
  }, [detailPatientUid, onDetailPatientChange]);
  const refresh = async () => {
    if (refreshPending.current) return;
    refreshPending.current = true;
    const uid = session.uid, sequence = ++request.current;
    setState(previous => ({ ...previous, loading: true }));
    try {
      const records = await loadClinicalHistory(session);
      if (sequence === request.current && sessionRef.current.uid === uid) setState({ uid, records, loading: false, error: "" });
    } catch (error) { if (sequence === request.current && sessionRef.current.uid === uid) setState(previous => ({ ...previous, loading: false, error: error instanceof Error ? error.message : "Please retry." })); }
    finally { refreshPending.current = false; }
  };
  const choose = (id: string | null) => {
    fileRequest.current++; filePending.current = false; setAttachment(null); setFileBusy(""); setFileMessage(""); setSelected(id);
    onDetailPatientChange?.(id && visible.records.some(row => row.id === id) ? session.uid : null);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const openFile = async (row: ReleasedMedicalRecord, file: ClinicalAttachment) => {
    if (filePending.current) return;
    filePending.current = true;
    const sequence = ++fileRequest.current, uid = session.uid;
    setFileBusy(file.id); setFileMessage(""); setAttachment(null);
    const current = () => fileRequest.current === sequence && sessionRef.current.uid === uid && selectionRef.current === row.id && AppState.currentState === "active";
    try {
      const result = await loadClinicalAttachment(session, row.id, file.id);
      if (!current()) return;
      if (result.mime === "application/pdf") {
        const message = await downloadClinicalPdf(result.base64, result.name);
        if (current() && message) setFileMessage(message);
      } else setAttachment({ ...result, uid, recordId: row.id });
    } catch (error) { if (current()) setFileMessage(error instanceof Error ? error.message : "This result file could not be opened. Please retry."); }
    finally { if (current()) { filePending.current = false; setFileBusy(""); } }
  };
  const notes = record ? Object.entries(clinicalNoteLabels).filter(([key]) => record.notes?.[key]?.trim()) : [];
  const measurements = record ? Object.entries(clinicalVitalLabels).filter(([key]) => record.vitals?.[key]?.trim()) : [];
  let previousMonth = "";
  return <View style={styles.host}>
    <View style={styles.header} testID="medical-records-header">
      {record && <Pressable accessibilityRole="button" accessibilityLabel="Back to Medical Records" hitSlop={8} onPress={() => choose(null)} style={({ pressed }) => [styles.headerBack, pressed && styles.headerBackPressed]} testID="medical-record-header-back">
        <AppIcon name="chevron-left" size={24} color="#0f766e" />
      </Pressable>}
      <Text accessibilityRole="header" style={styles.title}>Medical Records</Text>
    </View>
    {visible.loading && <LoadingLine label="Loading medical records" />}
    <ScrollView ref={scroll} contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]} refreshControl={<RefreshControl refreshing={visible.loading && visible.records.length > 0} onRefresh={() => void refresh()} tintColor="#0f766e" />}>
      <>
        {!!visible.error && <View style={styles.card}><Text accessibilityRole="alert" style={styles.error}>{visible.error}</Text><Pressable accessibilityRole="button" accessibilityState={{ busy: visible.loading, disabled: visible.loading }} disabled={visible.loading} style={[styles.button, visible.loading && styles.progress]} onPress={() => void refresh()}>{visible.loading && <ActivityIndicator size="small" color="#0f766e" />}<Text style={styles.buttonText}>{visible.loading ? "Retrying…" : "Retry"}</Text></Pressable></View>}
        {record ? <>
          <View style={styles.card} testID="medical-record-detail">
            <Text accessibilityRole="header" style={styles.service}>{record.serviceName}</Text>
            <Text style={styles.kind}>{clinicalRecordKind(record)}</Text>
            <View style={styles.metadata}><Text style={styles.muted}>Visit: {dateTime(record.visitAt)}</Text><Text style={styles.muted}>Sent: {dateTime(record.releasedAt)}</Text></View>
            {!!record.services?.length && <View style={styles.serviceList}>{record.services.map(service => <View key={service.id} style={styles.serviceChip}><Text style={styles.serviceChipText}>{service.name}</Text></View>)}</View>}
            <Text style={styles.readOnly}>Read-only · Sent by the clinic</Text>
            {record.documentationMode === "vitals_only" && !notes.length && !record.attachments?.length && <Text style={styles.muted}>This is a vital-sign record, not a diagnostic test report.</Text>}
          </View>
          <View style={styles.card} testID="medical-record-vitals"><Text accessibilityRole="header" style={styles.sectionTitle}>Vital Signs</Text>
            {measurements.length ? measurements.map(([key, label]) => <View key={key} style={styles.measurementRow}><Text style={styles.measurementLabel}>{label}</Text><Text selectable style={styles.measurement}>{record.vitals[key]}</Text></View>) : <Text style={styles.muted}>No vital signs were included in this record.</Text>}
          </View>
          {notes.length > 0 && <View style={styles.card} testID="medical-record-notes"><Text accessibilityRole="header" style={styles.sectionTitle}>Clinical Notes</Text>
            {notes.map(([key, label]) => <View key={key} style={styles.section}><Text style={styles.label}>{label}</Text><Text selectable style={styles.value}>{record.notes[key]}</Text></View>)}
          </View>}
          {!!record.attachments?.length && <View style={styles.card} testID="medical-record-files">
            <Text accessibilityRole="header" style={styles.sectionTitle}>Result Files</Text>
            <Text style={styles.muted}>Each file is linked to the service provided. Images open below; PDFs download to your device.</Text>
            {record.attachments.map(file => <View key={file.id} style={styles.fileRow}>
              <View style={styles.fileDetails}><Text style={styles.label}>{file.name}</Text><Text style={styles.muted}>{record.services?.find(service => service.id === file.serviceId)?.name || record.serviceName}</Text><Text style={styles.muted}>{Math.max(1, Math.ceil(file.size / 1024))} KB</Text></View>
              <Pressable accessibilityRole="button" accessibilityLabel={(file.mime === "application/pdf" ? "Download PDF " : "View image ") + file.name} accessibilityState={{ busy: fileBusy === file.id, disabled: Boolean(fileBusy) }} disabled={!!fileBusy} style={[styles.button, fileBusy === file.id && styles.progress]} onPress={() => void openFile(record, file)}>{fileBusy === file.id && <ActivityIndicator size="small" color="#0f766e" />}<Text style={styles.buttonText}>{fileBusy === file.id ? file.mime === "application/pdf" ? "Downloading…" : "Opening…" : file.mime === "application/pdf" ? "Download PDF" : "View Image"}</Text></Pressable>
            </View>)}
            {!!fileMessage && <Text accessibilityLiveRegion="polite" style={styles.muted}>{fileMessage}</Text>}
            {attachment?.uid === session.uid && attachment.recordId === record.id && <View style={styles.filePreview}>
              <Text style={styles.label}>{attachment.name}</Text>
              <Image accessibilityLabel={attachment.name} source={{ uri: "data:" + attachment.mime + ";base64," + attachment.base64 }} resizeMode="contain" resizeMethod="resize" onError={() => { setAttachment(null); setFileMessage("This image could not be displayed. Please try again."); }} style={styles.resultImage} />
              <Pressable accessibilityRole="button" style={styles.button} onPress={() => setAttachment(null)}><Text style={styles.buttonText}>Close Image</Text></Pressable>
            </View>}
          </View>}
          <View style={styles.card}><Text style={styles.muted}>Reviewed by: {record.reviewerName || "Clinic reviewer"}</Text><Text style={styles.muted}>Only authorized clinic personnel can create and send these records. You cannot edit them.</Text></View>
        </> : visible.records.map(row => {
          const heading = month(row.visitAt), showHeading = heading !== previousMonth; previousMonth = heading;
          return <View key={row.id}>{showHeading && <Text accessibilityRole="header" style={styles.month}>{heading}</Text>}<Pressable accessibilityRole="button" accessibilityLabel={"View " + row.serviceName + " record from " + date(row.visitAt)} onPress={() => choose(row.id)} style={styles.card} testID="medical-record-card"><Text style={styles.service}>{row.serviceName}</Text><Text style={styles.kind}>{clinicalRecordKind(row)}</Text><View style={styles.row}><Text style={styles.recordDate}>{dateTime(row.visitAt)}</Text><View style={styles.viewButton}><Text style={styles.buttonText}>View</Text></View></View></Pressable></View>;
        })}
        {visible.loading && !visible.error && !visible.records.length && <View accessibilityLiveRegion="polite" style={styles.progress} testID="medical-records-loading"><Text style={styles.muted}>Loading medical records…</Text></View>}
        {!visible.loading && !visible.error && !visible.records.length && <View style={styles.emptyCard} testID="medical-records-empty">
          <Image accessible={false} source={require("../../assets/Folder.png")} resizeMode="contain" style={styles.illustration} testID="medical-records-empty-image" />
          <Text style={styles.emptyTitle}>No medical records yet</Text>
          <Text style={styles.emptyCopy}>Your visit records and result files will appear here after the clinic reviews and sends them. Open Medical Form to <Text accessibilityRole="link" accessibilityLabel="Open Medical Form" onPress={onOpenForm} style={styles.emptyLink}>get started.</Text></Text>
        </View>}
      </>
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  progress: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  serviceList: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, serviceChip: { maxWidth: "100%", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: "#e2f6ed" }, serviceChipText: { ...typography.medium, color: "#245e51", fontSize: 13, lineHeight: 20, flexShrink: 1 },
  fileRow: { borderTopWidth: 1, borderTopColor: "#e0eeea", paddingTop: 12, gap: 10, minWidth: 0 }, fileDetails: { gap: 4, minWidth: 0 }, filePreview: { gap: 10, borderTopWidth: 1, borderTopColor: "#e0eeea", paddingTop: 14 }, resultImage: { width: "100%", height: 320, maxWidth: "100%", backgroundColor: "#f2faf6", borderRadius: 12 },
  host: { flex: 1, backgroundColor: "#c9f7e9" }, header: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#c9f7e9", paddingHorizontal: 26, paddingTop: 24, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: "#abdace", minHeight: 70, flexShrink: 0 }, title: { ...typography.medicalPageTitle, flex: 1, flexShrink: 1 },
  headerBack: { width: 44, minHeight: 44, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: 12 }, headerBackPressed: { backgroundColor: "#aee8d9" },
  emptyCard: { minHeight: 350, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 30, alignItems: "center" },
  illustration: { alignSelf: "center", backgroundColor: "transparent", height: 210, marginBottom: 18, maxWidth: "100%", width: 210 }, emptyTitle: { ...typography.sectionLarge, color: colors.text, textAlign: "center" },
  emptyCopy: { ...typography.body, color: colors.muted, textAlign: "center", marginTop: 10, maxWidth: 500 }, emptyLink: { ...typography.medium, color: colors.accent, textDecorationLine: "underline" },
  content: { padding: 16, gap: 14, width: "100%", maxWidth: 720, alignSelf: "center" }, card: { backgroundColor: "#fff", borderColor: "#c8e6dd", borderWidth: 1, borderRadius: 18, padding: 16, gap: 10, minWidth: 0 }, service: { ...typography.section, color: "#164d43", fontSize: 17, lineHeight: 25, flexShrink: 1 }, muted: { ...typography.body, color: "#627d75", fontSize: 13, lineHeight: 21, flexShrink: 1 }, kind: { ...typography.medium, color: "#0f766e", fontSize: 12, lineHeight: 19, flexShrink: 1 },
  metadata: { gap: 3 }, readOnly: { ...typography.medium, color: "#0f766e", backgroundColor: "#e2f6ed", borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, fontSize: 12, lineHeight: 19, alignSelf: "flex-start", flexShrink: 1 },
  section: { borderTopColor: "#e0eeea", borderTopWidth: 1, paddingTop: 12, gap: 6 }, sectionTitle: { ...typography.section, color: "#164d43", fontSize: 17, lineHeight: 25 }, label: { ...typography.medium, color: "#245e51", fontSize: 14, lineHeight: 22 }, value: { ...typography.body, color: "#203e36", lineHeight: 24, flexShrink: 1 }, row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }, recordDate: { ...typography.body, color: "#627d75", fontSize: 13, lineHeight: 21, flexGrow: 1, flexShrink: 1 },
  measurementRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12, borderTopColor: "#e0eeea", borderTopWidth: 1, paddingTop: 10 }, measurementLabel: { ...typography.body, color: "#627d75", fontSize: 13, lineHeight: 22, flex: 1, minWidth: 0 }, measurement: { ...typography.medium, color: "#203e36", fontSize: 14, lineHeight: 22, textAlign: "right", flexShrink: 1, maxWidth: "48%" },
  month: { ...typography.section, color: "#245e51", marginBottom: 10, marginTop: 8, flexShrink: 1 }, button: { minHeight: 44, alignSelf: "flex-start", paddingHorizontal: 18, justifyContent: "center", borderRadius: 12, backgroundColor: "#e2f6ed" }, viewButton: { minHeight: 44, minWidth: 68, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#bce2d5", borderRadius: 12, backgroundColor: "#fff", flexShrink: 0 }, buttonText: { ...typography.medium, color: "#0f766e", fontSize: 14, lineHeight: 22 }, error: { ...typography.body, color: "#a43528" },
});
