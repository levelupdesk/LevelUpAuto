import type { VehicleSample } from "@/modules/diagnostics/types";

export type BleScanDevice = {
  id: string;
  label: string;
};

export interface ObdRadio {
  readonly available: boolean;
  prepare(): Promise<"ready" | "unavailable" | "powered_off">;
  scan(onDevice: (device: BleScanDevice) => void): Promise<void>;
  connect(deviceId: string, onSample: (sample: VehicleSample) => void): Promise<void>;
  disconnect(): Promise<void>;
}
