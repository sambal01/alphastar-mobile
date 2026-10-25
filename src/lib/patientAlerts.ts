import type { AlertButton } from "react-native";

export type PatientAlert = { title: string; message: string; buttons: AlertButton[] };
type Listener = (notice: PatientAlert) => void;
let listener: Listener | null = null;

// No native Alert windows: messages use the same privacy-covered app dialog as logout.
// Hosts are scoped to a signed-in account/auth screen; unmount discards old prompts.
export const Alert = {
  alert(title: string, message = "", buttons: AlertButton[] = [{ text: "OK" }]) {
    listener?.({ title, message, buttons: buttons.length ? buttons : [{ text: "OK" }] });
  },
};
export function listenForPatientAlerts(next: Listener) {
  listener = next;
  return () => { if (listener === next) listener = null; };
}
