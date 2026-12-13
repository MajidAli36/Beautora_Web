import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { registerPushTokenWithServer } from "../api/client";

/** Show banner/alert even while the app is open. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

function getEasProjectId(): string | null {
  const extra = Constants.expoConfig?.extra as
    | { eas?: { projectId?: string } }
    | undefined;
  return extra?.eas?.projectId || null;
}

async function ensureAndroidChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("salon-alerts", {
    name: "Salon alerts",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#4A0A12",
    sound: "default",
  });
}

/**
 * Ask OS permission, get Expo push token, register with Beautora API.
 * Safe to call repeatedly (upserts). Soft-fails on web / simulators.
 */
export async function registerForPushNotifications(
  authToken?: string | null
): Promise<string | null> {
  try {
    if (Platform.OS === "web") return null;
    if (!Device.isDevice) return null;

    await ensureAndroidChannel();

    const current = await Notifications.getPermissionsAsync();
    let status = current.status;
    if (status !== "granted") {
      const asked = await Notifications.requestPermissionsAsync();
      status = asked.status;
    }
    if (status !== "granted") return null;

    const projectId = getEasProjectId();
    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenRes.data?.trim();
    if (!token) return null;

    await registerPushTokenWithServer({
      token,
      platform: Platform.OS,
      deviceId: Device.modelName || Device.deviceName || null,
      authToken: authToken || null,
    });

    return token;
  } catch {
    return null;
  }
}

export function addNotificationResponseListener(
  onOpen: (data: Record<string, unknown>) => void
) {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const data = (response.notification.request.content.data || {}) as Record<
      string,
      unknown
    >;
    onOpen(data);
  });
}

export function addForegroundNotificationListener(
  onReceive: (
    title: string | null,
    body: string | null,
    data?: Record<string, unknown>
  ) => void
) {
  return Notifications.addNotificationReceivedListener((notification) => {
    onReceive(
      notification.request.content.title ?? null,
      notification.request.content.body ?? null,
      (notification.request.content.data || {}) as Record<string, unknown>
    );
  });
}
