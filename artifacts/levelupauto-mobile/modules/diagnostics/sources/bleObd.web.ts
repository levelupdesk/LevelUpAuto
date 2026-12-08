import { DiagnosticsError } from "@/modules/diagnostics/errors";
import type { VehicleSample } from "@/modules/diagnostics/types";

import type { BleScanDevice, ObdRadio } from "./radio";

/** Web has no BLE radio. Demo mode remains the reviewable path. */
export class BleObdSource implements ObdRadio {
  readonly available = false;

  async prepare(): Promise<"ready" | "unavailable" | "powered_off"> {
    return "unavailable";
  }

  async scan(_onDevice: (device: BleScanDevice) => void): Promise<void> {
    throw new DiagnosticsError(
      "Bluetooth OBD needs the iOS or Android app. Demo mode is available here.",
      "ble_unavailable",
    );
  }

  async connect(_deviceId: string, _onSample: (sample: VehicleSample) => void): Promise<void> {
    throw new DiagnosticsError(
      "Bluetooth OBD needs the iOS or Android app. Demo mode is available here.",
      "ble_unavailable",
    );
  }

  async disconnect(): Promise<void> {}
}
