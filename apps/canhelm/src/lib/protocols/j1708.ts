export interface J1708Parameter {
  pid: number;
  data: Uint8Array;
}

export interface J1708Message {
  mid: number;
  parameters: J1708Parameter[];
  checksumValid: boolean;
}

export const J1708_PID_LENGTH: Record<number, number> = {
  84: 1,
  91: 1,
  92: 1,
  96: 1,
  100: 1,
  110: 1,
  168: 2,
  175: 2,
  190: 2,
  194: -1,
};

export function j1708Checksum(payload: Uint8Array): number {
  let sum = 0;
  for (const value of payload) {
    sum = (sum + value) & 0xff;
  }
  return (0x100 - sum) & 0xff;
}

export function encodeJ1708(mid: number, parameters: readonly J1708Parameter[]): Uint8Array {
  const body: number[] = [mid];
  for (const parameter of parameters) {
    const expected = J1708_PID_LENGTH[parameter.pid];
    if (expected === undefined) {
      throw new Error(`Unsupported J1708 PID ${parameter.pid}`);
    }
    if (expected >= 0 && parameter.data.length !== expected) {
      throw new Error(`PID ${parameter.pid} expects ${expected} data bytes`);
    }
    body.push(parameter.pid, ...parameter.data);
  }
  const without = Uint8Array.from(body);
  return Uint8Array.from([...body, j1708Checksum(without)]);
}

export function decodeJ1708(frame: Uint8Array): J1708Message {
  if (frame.length < 3) {
    throw new Error("Truncated J1708 frame");
  }
  const checksum = frame[frame.length - 1] ?? 0;
  const body = frame.slice(0, -1);
  const valid = j1708Checksum(body) === checksum;
  const mid = body[0] ?? 0;
  const parameters: J1708Parameter[] = [];
  let index = 1;
  while (index < body.length) {
    const pid = body[index] ?? 0;
    const expected = J1708_PID_LENGTH[pid];
    if (expected === undefined) {
      throw new Error(`Unknown J1708 PID ${pid}`);
    }
    index += 1;
    const length = expected < 0 ? body.length - index : expected;
    const data = body.slice(index, index + length);
    if (data.length !== length) {
      throw new Error(`Truncated data for PID ${pid}`);
    }
    parameters.push({ pid, data });
    index += length;
  }
  return { mid, parameters, checksumValid: valid };
}

export function scaleRoadSpeedKph(byte: number): number {
  return byte * 0.805;
}

export function encodeRoadSpeedKph(kph: number): number {
  return Math.round(kph / 0.805) & 0xff;
}

export function scaleEngineSpeed(data: Uint8Array): number {
  const raw = ((data[0] ?? 0) << 8) | (data[1] ?? 0);
  return raw * 0.25;
}

export function encodeEngineSpeed(rpm: number): Uint8Array {
  const raw = Math.round(rpm / 0.25);
  return Uint8Array.from([(raw >> 8) & 0xff, raw & 0xff]);
}

export function scaleCoolantF(byte: number): number {
  return byte;
}

export interface J1708Fault {
  id: number;
  fmi: number;
  occurrence: number;
}

export function encodeFaults(faults: readonly J1708Fault[]): Uint8Array {
  const out = new Uint8Array(faults.length * 2);
  faults.forEach((fault, index) => {
    out[index * 2] = fault.id & 0xff;
    out[index * 2 + 1] = ((fault.occurrence & 0x0f) << 4) | (fault.fmi & 0x0f);
  });
  return out;
}

export function decodeFaults(data: Uint8Array): J1708Fault[] {
  const faults: J1708Fault[] = [];
  for (let i = 0; i + 1 < data.length; i += 2) {
    const id = data[i] ?? 0;
    const second = data[i + 1] ?? 0;
    faults.push({ id, fmi: second & 0x0f, occurrence: (second >> 4) & 0x0f });
  }
  return faults;
}
