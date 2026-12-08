export const PID = {
  rpm: 0x0c,
  speed: 0x0d,
  coolant: 0x05,
  voltage: 0x42,
  fuel: 0x2f,
} as const;

export type Mode01Reading = {
  pid: number;
  data: number[];
};

/** Pull the mode 01 response (0x41) out of an ELM327 line. Headers and prompts are ignored. */
export function parseMode01(raw: string): Mode01Reading | null {
  const compact = raw.toUpperCase().replace(/[^0-9A-F]/g, "");
  const marker = compact.indexOf("41");
  if (marker < 0 || compact.length < marker + 4) return null;
  const pid = Number.parseInt(compact.slice(marker + 2, marker + 4), 16);
  if (Number.isNaN(pid)) return null;
  const data: number[] = [];
  for (let index = marker + 4; index + 2 <= compact.length; index += 2) {
    const byte = Number.parseInt(compact.slice(index, index + 2), 16);
    if (Number.isNaN(byte)) break;
    data.push(byte);
  }
  if (data.length === 0) return null;
  return { pid, data };
}

/** SAE J1979 formulas. Returns null when the payload is too short for that PID. */
export function decodePidValue(pid: number, data: number[]): number | null {
  const a = data[0];
  const b = data[1];
  if (a === undefined) return null;
  switch (pid) {
    case PID.rpm:
      if (b === undefined) return null;
      return (a * 256 + b) / 4;
    case PID.speed:
      return a;
    case PID.coolant:
      return a - 40;
    case PID.fuel:
      return (a * 100) / 255;
    case PID.voltage:
      if (b === undefined) return null;
      return (a * 256 + b) / 1000;
    default:
      return null;
  }
}

export function decodeMode01(raw: string): { pid: number; value: number } | null {
  const reading = parseMode01(raw);
  if (!reading) return null;
  const value = decodePidValue(reading.pid, reading.data);
  if (value == null) return null;
  return { pid: reading.pid, value };
}
