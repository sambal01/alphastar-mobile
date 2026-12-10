// Device-only navigation metadata. Never include form answers or credentials.
export type PatientScreen = "schedule" | "dashboard" | "appointments" | "reschedule" | "queue" | "records" | "clinicalHistory" | "payments" | "notifications" | "profile" | "securitySettings" | "privacyPolicy" | "termsAndConditions" | "chat" | "humanSupport";
export type PatientNavigation = {
  screen: PatientScreen;
  previousScreen: PatientScreen;
  profileDetailsOpen: boolean;
  recordsFormOpen: boolean;
  recordsSavedFormOpen: boolean;
  smpeStep: number;
  examinationType: "smape" | "mape";
  bookingStep: number;
  scheduleHistoryOpen: boolean;
  rescheduleAppointmentId: string | null;
  medicalHistoryReturn: "profile" | "notifications" | "clinicalHistory" | "records" | null;
  medicalHistoryNotificationsReturn: PatientScreen;
  medicalHistoryRecordId: string | null;
  scheduleNotificationReturn: PatientScreen | null;
};
const screens: readonly string[] = ["schedule", "dashboard", "appointments", "reschedule", "queue", "records", "clinicalHistory", "payments", "notifications", "profile", "securitySettings", "privacyPolicy", "termsAndConditions", "chat", "humanSupport"];
const screen = (value: unknown): PatientScreen => typeof value === "string" && screens.includes(value) ? value as PatientScreen : "dashboard";
const id = (value: unknown) => typeof value === "string" && value.length > 0 && value.length <= 256 ? value : null;

export function patientNavigation(value: unknown): PatientNavigation {
  const saved = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const savedPage = screen(saved.screen);
  // Old installs may reopen a saved booking/reschedule editor. Route those
  // legacy destinations to the preserved, read-only appointment records.
  const page: PatientScreen = ["appointments", "reschedule", "schedule", "queue"].includes(savedPage) ? "dashboard" : savedPage;
  const savedPrevious = screen(saved.previousScreen);
  const previousPage: PatientScreen = ["appointments", "reschedule", "schedule", "queue"].includes(savedPrevious) ? "dashboard" : savedPrevious;
  const history = page === "records" && (saved.medicalHistoryReturn === "profile" || saved.medicalHistoryReturn === "notifications" || saved.medicalHistoryReturn === "clinicalHistory" || saved.medicalHistoryReturn === "records") ? saved.medicalHistoryReturn : null;
  const formOpen = page === "records" && saved.recordsFormOpen === true;
  return {
    screen: page, previousScreen: previousPage,
    profileDetailsOpen: page === "profile" && saved.profileDetailsOpen === true,
    recordsFormOpen: formOpen, recordsSavedFormOpen: formOpen && saved.recordsSavedFormOpen === true,
    examinationType: saved.examinationType === "mape" ? "mape" : "smape",
    smpeStep: formOpen && Number.isInteger(saved.smpeStep) && Number(saved.smpeStep) >= 1 && Number(saved.smpeStep) <= 6 && saved.smpeStep !== 5 ? !history && saved.smpeStep === 6 ? 1 : Number(saved.smpeStep) : formOpen && !history ? 1 : 0,
    bookingStep: 0,
    scheduleHistoryOpen: page === "schedule" && saved.scheduleHistoryOpen === true,
    rescheduleAppointmentId: page === "reschedule" ? id(saved.rescheduleAppointmentId) : null,
    medicalHistoryReturn: history, medicalHistoryNotificationsReturn: screen(saved.medicalHistoryNotificationsReturn),
    medicalHistoryRecordId: history ? id(saved.medicalHistoryRecordId) : null,
    scheduleNotificationReturn: (page === "schedule" || page === "reschedule") && typeof saved.scheduleNotificationReturn === "string" && screens.includes(saved.scheduleNotificationReturn) ? screen(saved.scheduleNotificationReturn) : null,
  };
}
