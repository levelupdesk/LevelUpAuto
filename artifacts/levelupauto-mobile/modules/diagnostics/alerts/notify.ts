import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { createLogger } from "@/modules/diagnostics/logging";
import { NOTIFICATION_PURPOSE } from "@/modules/diagnostics/purpose";
import type { VehicleAlert } from "@/modules/diagnostics/types";

const logger = createLogger("notify");
const CHANNEL_ID = "vehicle-alerts";

let handlerReady = false;

function ensureHandler(): void {
  if (handlerReady) return;
  handlerReady = true;
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const severity = notification.request.content.data?.severity;
      return {
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: severity === "critical",
        shouldSetBadge: false,
      };
    },
  });
}

export async function ensureLocalAlertsEnabled(): Promise<boolean> {
  try {
    ensureHandler();
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: "Vehicle alerts",
        description: NOTIFICATION_PURPOSE,
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const next = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
    logger.info("local notification permission", { granted: next.granted });
    return next.granted;
  } catch (error) {
    logger.warn("notification permission unavailable", {
      reason: error instanceof Error ? error.name : "unknown",
    });
    return false;
  }
}

/** Local notification only. This never requests a push token. */
export async function deliverLocalAlerts(alerts: VehicleAlert[], granted: boolean): Promise<void> {
  if (!granted || alerts.length === 0) return;
  try {
    ensureHandler();
    for (const alert of alerts) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: alert.title,
          body: alert.detail,
          sound: alert.severity === "critical" ? "default" : undefined,
          data: { kind: alert.kind, severity: alert.severity },
        },
        trigger: null,
      });
    }
  } catch (error) {
    logger.warn("local notification skipped", {
      reason: error instanceof Error ? error.name : "unknown",
    });
  }
}
