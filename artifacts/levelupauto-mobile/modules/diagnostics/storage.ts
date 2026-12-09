import AsyncStorage from "@react-native-async-storage/async-storage";

import { DEFAULT_THRESHOLDS, clampThresholds } from "@/modules/diagnostics/alerts/thresholds";
import type { AlertCycleState } from "@/modules/diagnostics/background/runAlertCycle";
import { createLogger } from "@/modules/diagnostics/logging";
import type { Thresholds, VehicleAlert, VehicleSample } from "@/modules/diagnostics/types";

const KEY = "levelupauto.diagnostics.v1";
const logger = createLogger("storage");

type Persisted = {
  thresholds: Thresholds;
  knownCodes: string[];
  history: VehicleAlert[];
  previous: VehicleSample | null;
  alertsEnabled: boolean;
};

function empty(): Persisted {
  return {
    thresholds: DEFAULT_THRESHOLDS,
    knownCodes: [],
    history: [],
    previous: null,
    alertsEnabled: false,
  };
}

export async function loadDiagnostics(): Promise<Persisted> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Partial<Persisted>;
    return {
      thresholds: clampThresholds({
        maxCoolantTempC: numberOr(parsed.thresholds?.maxCoolantTempC, DEFAULT_THRESHOLDS.maxCoolantTempC),
        minBatteryVoltageV: numberOr(
          parsed.thresholds?.minBatteryVoltageV,
          DEFAULT_THRESHOLDS.minBatteryVoltageV,
        ),
      }),
      knownCodes: Array.isArray(parsed.knownCodes) ? parsed.knownCodes.filter(isString) : [],
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 50) : [],
      previous: parsed.previous ?? null,
      alertsEnabled: parsed.alertsEnabled === true,
    };
  } catch (error) {
    logger.warn("ignored unreadable diagnostics store", {
      reason: error instanceof Error ? error.name : "unknown",
    });
    return empty();
  }
}

export async function saveDiagnostics(state: Persisted): Promise<void> {
  const cycle: AlertCycleState = {
    thresholds: state.thresholds,
    previous: state.previous,
    knownCodes: state.knownCodes,
    history: state.history.slice(0, 50),
  };
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({
      ...cycle,
      alertsEnabled: state.alertsEnabled,
    }),
  );
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && !Number.isNaN(value) ? value : fallback;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}
