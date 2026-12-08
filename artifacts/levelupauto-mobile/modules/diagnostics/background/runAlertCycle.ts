import { evaluateAlerts } from "@/modules/diagnostics/alerts/evaluate";
import type { Thresholds, VehicleAlert, VehicleSample } from "@/modules/diagnostics/types";

/**
 * Pure alert pass. A future background task can call this with the last
 * on-device sample. It does not scan Bluetooth, show UI, or leave the device.
 */
export type AlertCycleState = {
  thresholds: Thresholds;
  previous: VehicleSample | null;
  knownCodes: string[];
  history: VehicleAlert[];
};

export function runAlertCycle(
  state: AlertCycleState,
  sample: VehicleSample,
): { state: AlertCycleState; alerts: VehicleAlert[] } {
  const result = evaluateAlerts({
    sample,
    previous: state.previous,
    thresholds: state.thresholds,
    knownCodes: new Set(state.knownCodes),
  });
  return {
    alerts: result.alerts,
    state: {
      thresholds: state.thresholds,
      previous: sample,
      knownCodes: result.knownCodes,
      history: [...result.alerts, ...state.history].slice(0, 50),
    },
  };
}
