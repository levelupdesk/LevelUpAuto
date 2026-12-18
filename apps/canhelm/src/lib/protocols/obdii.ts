import { bytesFrom } from "@/lib/bytes";
import { reassembleIsoTp, segmentIsoTp } from "@/lib/protocols/isotp";

const SYSTEMS = ["P", "C", "B", "U"] as const;

export interface ObdPidDefinition {
  pid: number;
  name: string;
  unit: string;
  group: string;
  bytes: number;
  decode: (data: Uint8Array) => number;
}

export function encodeDtc(code: string): [number, number] {
  const match = /^([PCBU])([0-3])([0-9A-F])([0-9A-F])([0-9A-F])$/i.exec(code.trim());
  if (!match) {
    throw new Error(`Invalid DTC ${code}`);
  }
  const system = SYSTEMS.indexOf(match[1]!.toUpperCase() as (typeof SYSTEMS)[number]);
  const d1 = Number.parseInt(match[2]!, 16);
  const d2 = Number.parseInt(match[3]!, 16);
  const d3 = Number.parseInt(match[4]!, 16);
  const d4 = Number.parseInt(match[5]!, 16);
  return [(system << 6) | (d1 << 4) | d2, (d3 << 4) | d4];
}

export function decodeDtc(first: number, second: number): string {
  const system = SYSTEMS[(first >> 6) & 0x03] ?? "P";
  const d1 = (first >> 4) & 0x03;
  const d2 = (first & 0x0f).toString(16).toUpperCase();
  const d3 = ((second >> 4) & 0x0f).toString(16).toUpperCase();
  const d4 = (second & 0x0f).toString(16).toUpperCase();
  return `${system}${d1}${d2}${d3}${d4}`;
}

export function decodeDtcs(payload: Uint8Array): string[] {
  const service = payload[0] ?? 0;
  if (service !== 0x43 && service !== 0x47 && service !== 0x4a) {
    throw new Error("Not a DTC response");
  }
  const codes: string[] = [];
  for (let i = 1; i + 1 < payload.length; i += 2) {
    const a = payload[i] ?? 0;
    const b = payload[i + 1] ?? 0;
    if (a === 0 && b === 0) {
      continue;
    }
    codes.push(decodeDtc(a, b));
  }
  return codes;
}

export function encodeStoredDtcPayload(codes: readonly string[]): Uint8Array {
  const out = [0x43];
  if (codes.length === 0) {
    out.push(0x00, 0x00);
  }
  for (const code of codes) {
    out.push(...encodeDtc(code));
  }
  return bytesFrom(out);
}

export function obdRequestPayload(mode: number, pid?: number): Uint8Array {
  if (!Number.isInteger(mode) || mode < 0x01 || mode > 0x0a) {
    throw new Error("OBD mode out of range");
  }
  if (pid === undefined) {
    return bytesFrom([mode]);
  }
  return bytesFrom([mode, pid]);
}

export function encodeObdCanFrame(mode: number, pid?: number): Uint8Array {
  return segmentIsoTp(obdRequestPayload(mode, pid)).frames[0] ?? bytesFrom([]);
}

export function decodeObdPayload(frameOrFrames: Uint8Array | readonly Uint8Array[]): Uint8Array {
  if (frameOrFrames instanceof Uint8Array) {
    return reassembleIsoTp([frameOrFrames]);
  }
  return reassembleIsoTp(frameOrFrames);
}

export const OBD_WRITE_MODES = new Set([0x04, 0x08]);

export function obdPayloadIsWrite(payload: Uint8Array): boolean {
  const mode = payload[0] ?? 0;
  return OBD_WRITE_MODES.has(mode);
}

function word(data: Uint8Array): number {
  return ((data[0] ?? 0) << 8) | (data[1] ?? 0);
}

export const OBD_PIDS: readonly ObdPidDefinition[] = [
  { pid: 0x04, name: "Calculated load", unit: "%", group: "engine", bytes: 1, decode: (d) => ((d[0] ?? 0) * 100) / 255 },
  { pid: 0x05, name: "Coolant temperature", unit: "°C", group: "thermal", bytes: 1, decode: (d) => (d[0] ?? 0) - 40 },
  { pid: 0x06, name: "Short term fuel trim", unit: "%", group: "fuel", bytes: 1, decode: (d) => ((d[0] ?? 0) - 128) * (100 / 128) },
  { pid: 0x07, name: "Long term fuel trim", unit: "%", group: "fuel", bytes: 1, decode: (d) => ((d[0] ?? 0) - 128) * (100 / 128) },
  { pid: 0x0b, name: "Intake manifold pressure", unit: "kPa", group: "engine", bytes: 1, decode: (d) => d[0] ?? 0 },
  { pid: 0x0c, name: "Engine speed", unit: "rpm", group: "engine", bytes: 2, decode: (d) => word(d) / 4 },
  { pid: 0x0d, name: "Vehicle speed", unit: "km/h", group: "engine", bytes: 1, decode: (d) => d[0] ?? 0 },
  { pid: 0x0f, name: "Intake air temperature", unit: "°C", group: "thermal", bytes: 1, decode: (d) => (d[0] ?? 0) - 40 },
  { pid: 0x10, name: "Mass air flow", unit: "g/s", group: "engine", bytes: 2, decode: (d) => word(d) / 100 },
  { pid: 0x11, name: "Throttle position", unit: "%", group: "engine", bytes: 1, decode: (d) => ((d[0] ?? 0) * 100) / 255 },
  { pid: 0x2f, name: "Fuel level", unit: "%", group: "fuel", bytes: 1, decode: (d) => ((d[0] ?? 0) * 100) / 255 },
  { pid: 0x42, name: "Control module voltage", unit: "V", group: "electrical", bytes: 2, decode: (d) => word(d) / 1000 },
  { pid: 0x5c, name: "Engine oil temperature", unit: "°C", group: "thermal", bytes: 1, decode: (d) => (d[0] ?? 0) - 40 },
];

export function pidById(pid: number): ObdPidDefinition | undefined {
  return OBD_PIDS.find((item) => item.pid === pid);
}

export function encodePidValue(pid: number, value: number): Uint8Array {
  const definition = pidById(pid);
  if (!definition) {
    throw new Error(`Unsupported PID ${pid.toString(16)}`);
  }
  if (pid === 0x04 || pid === 0x11 || pid === 0x2f) {
    return bytesFrom([Math.round((value / 100) * 255)]);
  }
  if (pid === 0x05 || pid === 0x0f || pid === 0x5c) {
    return bytesFrom([Math.round(value + 40)]);
  }
  if (pid === 0x06 || pid === 0x07) {
    return bytesFrom([Math.round(value / (100 / 128) + 128)]);
  }
  if (pid === 0x0b || pid === 0x0d) {
    return bytesFrom([Math.round(value)]);
  }
  if (pid === 0x0c) {
    const raw = Math.round(value * 4);
    return bytesFrom([(raw >> 8) & 0xff, raw & 0xff]);
  }
  if (pid === 0x10) {
    const raw = Math.round(value * 100);
    return bytesFrom([(raw >> 8) & 0xff, raw & 0xff]);
  }
  if (pid === 0x42) {
    const raw = Math.round(value * 1000);
    return bytesFrom([(raw >> 8) & 0xff, raw & 0xff]);
  }
  throw new Error(`No encoder for PID ${pid.toString(16)}`);
}

export function encodeMode01Response(pid: number, value: number): Uint8Array {
  const encoded = encodePidValue(pid, value);
  return bytesFrom([0x41, pid, ...encoded]);
}

export function encodeVinResponse(vin: string): Uint8Array {
  if (vin.length !== 17) {
    throw new Error("VIN must be 17 characters");
  }
  const payload = [0x49, 0x02, 0x01];
  for (let i = 0; i < vin.length; i += 1) {
    payload.push(vin.charCodeAt(i));
  }
  return bytesFrom(payload);
}

export function decodeVinResponse(payload: Uint8Array): string {
  if (payload[0] !== 0x49 || payload[1] !== 0x02) {
    throw new Error("Not a VIN response");
  }
  const vinBytes = payload.slice(3, 20);
  if (vinBytes.length !== 17) {
    throw new Error("Incomplete VIN");
  }
  return String.fromCharCode(...vinBytes);
}
