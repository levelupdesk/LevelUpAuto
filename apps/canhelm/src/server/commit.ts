import "server-only";
import type { CommandSource, Gear, Ignition, TechnicianConfirmation, VehicleState, WriteRequest } from "@/lib/safety/gate";
import { intendedFrame, serviceById } from "@/lib/services/catalog";
import { AppError } from "@/server/errors";
import { isRecord } from "@/server/http";

const SOURCES: readonly CommandSource[] = ["technician-ui", "voice", "ai", "automation", "job"];
const GEARS: readonly Gear[] = ["P", "N", "R", "D", "unknown"];
const IGNITIONS: readonly Ignition[] = ["off", "accessory", "on", "crank", "run", "unknown"];

export function parseWriteRequest(value: unknown): WriteRequest {
  if (!isRecord(value)) {
    throw new AppError("invalid-body", "Expected a JSON object.", 400);
  }
  const source = SOURCES.find((item) => item === value.source);
  if (!source) {
    throw new AppError("invalid-source", "Unknown command source.", 400);
  }
  const actionId = typeof value.actionId === "string" ? value.actionId : "";
  const task = serviceById(actionId);
  if (!task) {
    throw new AppError("unknown-service", "Unknown service task.", 404);
  }
  const vehicleState = parseState(value.vehicleState);
  let confirmation: TechnicianConfirmation | null = null;
  if (value.confirmation !== null && value.confirmation !== undefined) {
    if (!isRecord(value.confirmation)) {
      throw new AppError("invalid-confirmation", "Confirmation must be an object.", 400);
    }
    confirmation = {
      technicianName: typeof value.confirmation.technicianName === "string" ? value.confirmation.technicianName : "",
      actionId: typeof value.confirmation.actionId === "string" ? value.confirmation.actionId : "",
      phrase: typeof value.confirmation.phrase === "string" ? value.confirmation.phrase : "",
      acknowledgedRisk: value.confirmation.acknowledgedRisk === true,
    };
  }
  return {
    source,
    actionId,
    dryRun: value.dryRun === false ? false : true,
    vehicleState,
    confirmation,
    frames: [intendedFrame(task)],
    requiresHvIsolated: task.requiresHvIsolated,
  };
}

function parseState(value: unknown): VehicleState {
  if (!isRecord(value)) {
    throw new AppError("invalid-state", "Vehicle state is required.", 400);
  }
  const gear = GEARS.find((item) => item === value.gear);
  const ignition = IGNITIONS.find((item) => item === value.ignition);
  if (!gear || !ignition) {
    throw new AppError("invalid-state", "Gear or ignition is invalid.", 400);
  }
  if (typeof value.speedKph !== "number" || typeof value.batteryVoltage !== "number") {
    throw new AppError("invalid-state", "Speed and battery voltage are required.", 400);
  }
  if (value.systemVoltage !== 12 && value.systemVoltage !== 24) {
    throw new AppError("invalid-state", "System voltage must be 12 or 24.", 400);
  }
  return {
    gear,
    ignition,
    speedKph: value.speedKph,
    batteryVoltage: value.batteryVoltage,
    systemVoltage: value.systemVoltage,
    parkingBrakeSet: value.parkingBrakeSet === true,
    hvContactorsClosed: typeof value.hvContactorsClosed === "boolean" ? value.hvContactorsClosed : undefined,
  };
}
