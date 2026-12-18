export type CommandSource = "technician-ui" | "voice" | "ai" | "automation" | "job";

export type Gear = "P" | "N" | "R" | "D" | "unknown";
export type Ignition = "off" | "accessory" | "on" | "crank" | "run" | "unknown";

export interface VehicleState {
  gear: Gear;
  speedKph: number;
  ignition: Ignition;
  batteryVoltage: number;
  systemVoltage: 12 | 24;
  parkingBrakeSet: boolean;
  hvContactorsClosed?: boolean;
}

export interface TechnicianConfirmation {
  technicianName: string;
  actionId: string;
  phrase: string;
  acknowledgedRisk: boolean;
}

export interface DiagnosticFrame {
  bus: string;
  description: string;
  bytes: Uint8Array;
}

export interface WriteRequest {
  source: CommandSource;
  actionId: string;
  dryRun?: boolean;
  vehicleState: VehicleState;
  confirmation: TechnicianConfirmation | null;
  frames: DiagnosticFrame[];
  requiresHvIsolated?: boolean;
}

export interface WriteAssessment {
  emit: boolean;
  dryRun: boolean;
  reasons: string[];
}

const ACTION_ID = /^[a-z0-9-]{3,80}$/;
const VOLTAGE = {
  12: { min: 11.8, max: 15.2 },
  24: { min: 24.5, max: 29.5 },
} as const;

export function confirmationPhrase(actionId: string): string {
  return `CONFIRM ${actionId}`;
}

export function safeStateBlockers(state: VehicleState, requiresHvIsolated = false): string[] {
  const reasons: string[] = [];
  if (state.gear !== "P" && state.gear !== "N") {
    reasons.push("gear-not-park-or-neutral");
  }
  if (state.speedKph !== 0) {
    reasons.push("vehicle-not-stationary");
  }
  if (state.ignition !== "on" && state.ignition !== "run") {
    reasons.push("ignition-not-ready");
  }
  if (!state.parkingBrakeSet) {
    reasons.push("parking-brake-not-set");
  }
  const range = VOLTAGE[state.systemVoltage];
  if (!Number.isFinite(state.batteryVoltage) || state.batteryVoltage < range.min || state.batteryVoltage > range.max) {
    reasons.push("battery-voltage-out-of-range");
  }
  if (requiresHvIsolated && state.hvContactorsClosed !== false) {
    reasons.push("hv-contactors-not-open");
  }
  return reasons;
}

export function writeBlockers(request: WriteRequest): string[] {
  const reasons: string[] = [];
  if (request.source !== "technician-ui") {
    reasons.push(`source-${request.source}-cannot-authorize-writes`);
  }
  if (request.dryRun !== false) {
    reasons.push("dry-run");
  }
  if (!ACTION_ID.test(request.actionId)) {
    reasons.push("invalid-action");
  }
  if (request.frames.length === 0 || request.frames.length > 8) {
    reasons.push("frame-count");
  }
  for (const frame of request.frames) {
    if (frame.bytes.length === 0 || frame.bytes.length > 4096) {
      reasons.push("frame-size");
      break;
    }
  }
  const confirmation = request.confirmation;
  if (!confirmation) {
    reasons.push("missing-confirmation");
  } else {
    const name = confirmation.technicianName.trim();
    if (name.length < 2 || name.length > 80 || /[\r\n]/.test(name)) {
      reasons.push("invalid-technician");
    }
    if (confirmation.actionId !== request.actionId || confirmation.phrase !== confirmationPhrase(request.actionId)) {
      reasons.push("confirmation-mismatch");
    }
    if (confirmation.acknowledgedRisk !== true) {
      reasons.push("risk-not-acknowledged");
    }
  }
  reasons.push(...safeStateBlockers(request.vehicleState, request.requiresHvIsolated === true));
  return reasons;
}

export function assessWrite(request: WriteRequest): WriteAssessment {
  const reasons = writeBlockers(request);
  return {
    emit: reasons.length === 0,
    dryRun: request.dryRun !== false,
    reasons,
  };
}

export const SAFE_12V: VehicleState = {
  gear: "P",
  speedKph: 0,
  ignition: "run",
  batteryVoltage: 12.6,
  systemVoltage: 12,
  parkingBrakeSet: true,
  hvContactorsClosed: false,
};

export const SAFE_24V: VehicleState = {
  gear: "N",
  speedKph: 0,
  ignition: "on",
  batteryVoltage: 27.2,
  systemVoltage: 24,
  parkingBrakeSet: true,
  hvContactorsClosed: false,
};
