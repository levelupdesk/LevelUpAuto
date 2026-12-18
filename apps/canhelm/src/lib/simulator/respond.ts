import { bytesFrom } from "@/lib/bytes";
import { decodeDoip, DOIP, encodeDiagnosticMessage, encodeRoutingActivationResponse, encodeVehicleIdentificationResponse, ROUTING_SUCCESS, ROUTING_UNSUPPORTED_TYPE, type DoipMessage } from "@/lib/protocols/doip";
import { decodeJ1939Id, encodeCcvs, encodeDm1, encodeEec1, encodeEt1, encodePgnRequest, idForPgn, j1939Pgn, PGN } from "@/lib/protocols/j1939";
import { encodeEngineSpeed, encodeFaults, encodeJ1708, encodeRoadSpeedKph } from "@/lib/protocols/j1708";
import { encodeMode01Response, encodeStoredDtcPayload, encodeVinResponse, obdPayloadIsWrite, pidById } from "@/lib/protocols/obdii";
import { encodeReadDid, encodeUds, negativeResponse, UDS_SID, udsRequestIsWrite } from "@/lib/protocols/uds";
import { samplePids } from "@/lib/simulator/sample";
import type { VehicleProfile } from "@/lib/simulator/types";
import { vehicleDtcs } from "@/lib/simulator/vehicles";

export class ControlledFrameRefused extends Error {
  constructor() {
    super("Simulator refused a controlled frame. A safety permit is required, and this build does not program a physical module.");
    this.name = "ControlledFrameRefused";
  }
}

function pidValue(vehicle: VehicleProfile, tick: number, id: string): number {
  return samplePids(vehicle, tick).find((item) => item.id === id)?.value ?? 0;
}

export function answerObd(vehicle: VehicleProfile, payload: Uint8Array, tick = 0, permit = false): Uint8Array {
  if (obdPayloadIsWrite(payload)) {
    if (!permit) {
      throw new ControlledFrameRefused();
    }
    return bytesFrom([((payload[0] ?? 0) + 0x40) & 0xff]);
  }
  const mode = payload[0] ?? 0;
  const pid = payload[1];
  if (mode === 0x03 || mode === 0x07 || mode === 0x0a) {
    const service = mode === 0x03 ? 0x43 : mode === 0x07 ? 0x47 : 0x4a;
    const stored = encodeStoredDtcPayload(vehicleDtcs(vehicle));
    const copy = new Uint8Array(stored);
    copy[0] = service;
    return copy;
  }
  if (mode === 0x09 && pid === 0x02) {
    return encodeVinResponse(vehicle.vin);
  }
  if (mode === 0x01 && pid !== undefined) {
    const definition = pidById(pid);
    if (!definition) {
      return bytesFrom([0x7f, 0x01, 0x12]);
    }
    const value = obdValueForPid(vehicle, tick, pid);
    return encodeMode01Response(pid, value);
  }
  return bytesFrom([0x7f, mode, 0x11]);
}

function obdValueForPid(vehicle: VehicleProfile, tick: number, pid: number): number {
  const map: Record<number, string> = {
    0x04: "throttle",
    0x05: "coolant",
    0x06: "stft",
    0x07: "ltft",
    0x0b: "map",
    0x0c: "engine-speed",
    0x0d: "vehicle-speed",
    0x0f: "coolant",
    0x10: "maf",
    0x11: "throttle",
    0x2f: "fuel",
    0x42: "module-voltage",
    0x5c: "oil-temp",
  };
  const id = map[pid];
  if (!id) {
    return 0;
  }
  return pidValue(vehicle, tick, id);
}

export function answerUds(vehicle: VehicleProfile, payload: Uint8Array, tick = 0, permit = false): Uint8Array {
  if (udsRequestIsWrite(payload)) {
    if (!permit) {
      return negativeResponse(payload[0] ?? 0, 0x22);
    }
    return bytesFrom([((payload[0] ?? 0) + 0x40) & 0xff, payload[1] ?? 0]);
  }
  if (payload[0] === UDS_SID.readDataByIdentifier) {
    const did = ((payload[1] ?? 0) << 8) | (payload[2] ?? 0);
    if (did === 0xf190) {
      return encodeUds(0x62, [0xf1, 0x90, ...Array.from(vehicle.vin).map((char) => char.charCodeAt(0))]);
    }
    if (did === 0xf186) {
      return encodeUds(0x62, [0xf1, 0x86, 0x01]);
    }
    if (did === 0xdd01) {
      const volts = Math.round(pidValue(vehicle, tick, "pack-voltage") * 10);
      return encodeUds(0x62, [0xdd, 0x01, (volts >> 8) & 0xff, volts & 0xff]);
    }
    return negativeResponse(UDS_SID.readDataByIdentifier, 0x31);
  }
  if (payload[0] === UDS_SID.readDtcInformation) {
    const records: number[] = [0x02];
    for (const code of vehicleDtcs(vehicle)) {
      records.push(0x00, code.charCodeAt(0) & 0xff, code.charCodeAt(1) & 0xff, 0x2f);
    }
    return encodeUds(0x59, records);
  }
  if (payload[0] === UDS_SID.testerPresent) {
    return encodeUds(0x7e, [payload[1] ?? 0]);
  }
  if (payload[0] === UDS_SID.diagnosticSessionControl) {
    return encodeUds(0x50, [payload[1] ?? 0x01]);
  }
  return negativeResponse(payload[0] ?? 0, 0x11);
}

export function answerDoip(vehicle: VehicleProfile, buffer: Uint8Array, tick = 0, permit = false): Uint8Array {
  const message: DoipMessage = decodeDoip(buffer);
  if (message.payloadType === DOIP.vehicleIdentificationRequest) {
    return encodeVehicleIdentificationResponse(vehicle.vin, 0x10e0);
  }
  if (message.payloadType === DOIP.routingActivationRequest) {
    const source = ((message.payload[0] ?? 0) << 8) | (message.payload[1] ?? 0);
    const activation = message.payload[2] ?? 0xff;
    const code = activation === 0x00 ? ROUTING_SUCCESS : ROUTING_UNSUPPORTED_TYPE;
    return encodeRoutingActivationResponse(source, 0x10e0, code);
  }
  if (message.payloadType === DOIP.diagnosticMessage && message.payload.length >= 4) {
    const source = ((message.payload[0] ?? 0) << 8) | (message.payload[1] ?? 0);
    const target = ((message.payload[2] ?? 0) << 8) | (message.payload[3] ?? 0);
    const uds = answerUds(vehicle, message.payload.slice(4), tick, permit);
    return encodeDiagnosticMessage(target, source, uds);
  }
  throw new Error("Unsupported DoIP payload");
}

export interface J1939Reply {
  id: number;
  data: Uint8Array;
}

export function answerJ1939(vehicle: VehicleProfile, id: number, data: Uint8Array, tick = 0): J1939Reply[] {
  const decoded = decodeJ1939Id(id);
  const pgn = j1939Pgn(decoded);
  if (pgn === PGN.request) {
    const requested = (data[0] ?? 0) | ((data[1] ?? 0) << 8) | ((data[2] ?? 0) << 16);
    if (requested === PGN.dm1) {
      const dtcs = vehicle.vehicleClass === "truck" ? [{ spn: 100, fmi: 1, oc: 2, cm: 0 }] : [];
      return [{ id: idForPgn(PGN.dm1, 0x00, 6), data: encodeDm1(dtcs, { amberWarning: dtcs.length ? 1 : 0 }) }];
    }
    if (requested === PGN.eec1) {
      return [{ id: idForPgn(PGN.eec1, 0x00, 3), data: encodeEec1(pidValue(vehicle, tick, "engine-speed")) }];
    }
  }
  return [];
}

export function j1939Broadcast(vehicle: VehicleProfile, tick = 0): J1939Reply[] {
  const rpm = pidValue(vehicle, tick, "engine-speed");
  const coolant = pidValue(vehicle, tick, "coolant");
  const speed = pidValue(vehicle, tick, "vehicle-speed");
  return [
    { id: idForPgn(PGN.eec1, 0x00, 3), data: encodeEec1(rpm) },
    { id: idForPgn(PGN.et1, 0x00, 6), data: encodeEt1(coolant) },
    { id: idForPgn(PGN.ccvs, 0x00, 6), data: encodeCcvs(speed) },
  ];
}

export function answerJ1708(vehicle: VehicleProfile, tick = 0): Uint8Array {
  const rpm = encodeEngineSpeed(pidValue(vehicle, tick, "engine-speed") || 650);
  const speed = encodeRoadSpeedKph(pidValue(vehicle, tick, "vehicle-speed"));
  const faults = encodeFaults(vehicle.vehicleClass === "truck" ? [{ id: 100, fmi: 1, occurrence: 2 }] : []);
  return encodeJ1708(128, [
    { pid: 190, data: rpm },
    { pid: 84, data: bytesFrom([speed]) },
    { pid: 194, data: faults.length > 0 ? faults : bytesFrom([0x00, 0x00]) },
  ]);
}

export function pgnRequestFrame(pgn: number): { id: number; data: Uint8Array } {
  return { id: idForPgn(PGN.request, 0xf9, 6, 0x00), data: encodePgnRequest(pgn) };
}

export function readOnlyScan(vehicle: VehicleProfile, tick = 0) {
  return {
    readOnly: true as const,
    vehicleId: vehicle.id,
    vin: vehicle.vin,
    pids: samplePids(vehicle, tick),
    dtcs: vehicleDtcs(vehicle),
    pings: vehicle.ecus.map((node) => ({
      ecuId: node.id,
      bus: node.bus,
    })),
    emittedFrames: [] as Uint8Array[],
  };
}

export { encodeReadDid };
