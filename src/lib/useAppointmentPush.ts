import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import Constants from "expo-constants";
import type { Session } from "./api";
import { bookingRequest } from "./booking";

let registered: { uid: string; token: string; bindingId: string } | null = null;
let visiblePatient = "";
export async function disableAppointmentPush(session: Session) {
  const device = registered;
  if (!device || device.uid !== session.uid) return;
  visiblePatient = ""; registered = null;
  await bookingRequest(session, "/patient/push-device", { token: device.token, bindingId: device.bindingId, enabled: false });
}

export function useAppointmentPush(session: Session | null, onOpen: () => void) {
  const callback = useRef(onOpen); callback.current = onOpen;
  useEffect(() => {
    if (!session || Platform.OS === "web") return;
    let notifications: typeof import("expo-notifications");
    try { notifications = require("expo-notifications"); } catch { return; }
    let disposed = false, fetching = false;
    const bindingId = `mobile_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    visiblePatient = session.uid;
    notifications.setNotificationHandler({ handleNotification: async notification => {
      const content = notification.request.content;
      const removedFeature = /\b(home[-_ ]?service|appointments?|booking|reschedule|queue|queuing|queueing)\b/i.test(`${content.data?.type || ""} ${content.title || ""}`.replaceAll("_", " "));
      const own = !removedFeature && visiblePatient === session.uid && content.data?.userId === session.uid;
      return { shouldShowBanner: own, shouldShowList: own, shouldPlaySound: own, shouldSetBadge: false };
    } });
    const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
    async function register() {
      if (!projectId || disposed || fetching || AppState.currentState !== "active") return;
      fetching = true;
      try {
        if (Platform.OS === "android") await notifications.setNotificationChannelAsync("appointments", { name: "Clinic updates", importance: notifications.AndroidImportance.HIGH });
        let permission = await notifications.getPermissionsAsync();
        if (permission.status === "undetermined") permission = await notifications.requestPermissionsAsync();
        if (permission.status !== "granted") { await disableAppointmentPush(session!); return; }
        const token = (await notifications.getExpoPushTokenAsync({ projectId })).data;
        if (disposed) return;
        await bookingRequest(session!, "/patient/push-device", { token, bindingId, enabled: true });
        if (disposed) { await bookingRequest(session!, "/patient/push-device", { token, bindingId, enabled: false }); return; }
        registered = { uid: session!.uid, token, bindingId };
      } catch { /* Saved in-app notifications remain available when push is offline. */ }
      finally { fetching = false; }
    }
    const seen = new Set<string>();
    const receive = (response: import("expo-notifications").NotificationResponse | null) => {
      const request = response?.notification.request;
      if (disposed || !request || request.content.data?.userId !== session.uid || seen.has(request.identifier)) return;
      seen.add(request.identifier); callback.current();
      void notifications.clearLastNotificationResponseAsync();
    };
    const response = notifications.addNotificationResponseReceivedListener(receive);
    const tokenChanges = notifications.addPushTokenListener(() => { void register(); });
    const foreground = AppState.addEventListener("change", state => { if (state === "active") void register(); });
    const timer = setInterval(() => { void register(); }, 60000);
    void register();
    receive(notifications.getLastNotificationResponse());
    return () => {
      disposed = true; if (visiblePatient === session.uid) visiblePatient = "";
      response.remove(); tokenChanges.remove(); foreground.remove(); clearInterval(timer);
      void disableAppointmentPush(session).catch(() => {});
    };
  }, [session?.uid, session?.idToken]);
}
