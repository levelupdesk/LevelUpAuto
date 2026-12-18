export type VehicleClass = "ice" | "ev" | "truck";

export type BusKind = "hs-can" | "ms-can" | "can-fd" | "doip" | "lin" | "j1939" | "j1708";

export type ModuleStatus = "online" | "degraded" | "offline" | "fault";

export interface EcuNode {
  id: string;
  name: string;
  address: string;
  bus: BusKind;
  status: ModuleStatus;
  dtcs: string[];
  location: { zone: string; detail: string; x: number; y: number };
  graph: { x: number; y: number };
}

export interface BusDefinition {
  id: BusKind;
  label: string;
  bitrate: string;
  health: "ok" | "error-frames" | "down";
  errorFramesPerSec: number;
  loadPercent: number;
}

export interface VehicleProfile {
  id: string;
  vehicleClass: VehicleClass;
  name: string;
  vin: string;
  systemVoltage: 12 | 24;
  buses: BusDefinition[];
  ecus: EcuNode[];
}

export interface LivePid {
  id: string;
  name: string;
  unit: string;
  group: string;
  value: number;
}

export interface PingResult {
  ecuId: string;
  ok: boolean;
  rttMs: number;
  busLoadPercent: number;
  errorFramesPerSec: number;
}
