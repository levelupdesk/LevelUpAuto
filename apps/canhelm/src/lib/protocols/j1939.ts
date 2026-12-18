export interface J1939Id {
  priority: number;
  edp: number;
  dp: number;
  pf: number;
  ps: number;
  sa: number;
}

export interface J1939Dtc {
  spn: number;
  fmi: number;
  oc: number;
  cm: number;
}

export interface Dm1 {
  mil: number;
  redStop: number;
  amberWarning: number;
  protect: number;
  dtcs: J1939Dtc[];
}

export const PGN = {
  request: 0xea00,
  eec1: 0xf004,
  et1: 0xfeee,
  ccvs: 0xfef1,
  dm1: 0xfeca,
  lfe1: 0xfef2,
  at1t1i: 0xfe56,
} as const;

export function encodeJ1939Id(id: J1939Id): number {
  return (
    ((id.priority & 7) << 26) |
    ((id.edp & 1) << 25) |
    ((id.dp & 1) << 24) |
    ((id.pf & 0xff) << 16) |
    ((id.ps & 0xff) << 8) |
    (id.sa & 0xff)
  ) >>> 0;
}

export function decodeJ1939Id(canId: number): J1939Id {
  return {
    priority: (canId >>> 26) & 7,
    edp: (canId >>> 25) & 1,
    dp: (canId >>> 24) & 1,
    pf: (canId >>> 16) & 0xff,
    ps: (canId >>> 8) & 0xff,
    sa: canId & 0xff,
  };
}

export function j1939Pgn(id: J1939Id): number {
  const page = ((id.edp & 1) << 1) | (id.dp & 1);
  if (id.pf < 240) {
    return (page << 16) | (id.pf << 8);
  }
  return (page << 16) | (id.pf << 8) | id.ps;
}

export function idForPgn(pgn: number, sa: number, priority = 6, destination = 0): number {
  const dp = (pgn >> 16) & 1;
  const pf = (pgn >> 8) & 0xff;
  const ps = pf < 240 ? destination : pgn & 0xff;
  return encodeJ1939Id({ priority, edp: 0, dp, pf, ps, sa });
}

export function encodeDm1(dtcs: readonly J1939Dtc[], lamps?: Partial<Dm1>): Uint8Array {
  const out = new Uint8Array(2 + dtcs.length * 4);
  out[0] =
    ((lamps?.mil ?? 0) & 3) << 6 |
    ((lamps?.redStop ?? 0) & 3) << 4 |
    ((lamps?.amberWarning ?? 0) & 3) << 2 |
    ((lamps?.protect ?? 0) & 3);
  out[1] = 0xff;
  dtcs.forEach((dtc, index) => {
    const offset = 2 + index * 4;
    const spn = dtc.spn & 0x7ffff;
    out[offset] = spn & 0xff;
    out[offset + 1] = (spn >> 8) & 0xff;
    out[offset + 2] = ((spn >> 11) & 0xe0) | (dtc.fmi & 0x1f);
    out[offset + 3] = ((dtc.cm & 1) << 7) | (dtc.oc & 0x7f);
  });
  return out;
}

export function decodeDm1(data: Uint8Array): Dm1 {
  if (data.length < 2) {
    throw new Error("Truncated DM1");
  }
  const lamps = data[0] ?? 0;
  const dtcs: J1939Dtc[] = [];
  for (let offset = 2; offset + 3 < data.length; offset += 4) {
    const b0 = data[offset] ?? 0;
    const b1 = data[offset + 1] ?? 0;
    const b2 = data[offset + 2] ?? 0;
    const b3 = data[offset + 3] ?? 0;
    const spn = b0 | (b1 << 8) | ((b2 & 0xe0) << 11);
    const fmi = b2 & 0x1f;
    if (spn === 0 && fmi === 0) {
      continue;
    }
    dtcs.push({ spn, fmi, oc: b3 & 0x7f, cm: (b3 >> 7) & 1 });
  }
  return {
    mil: (lamps >> 6) & 3,
    redStop: (lamps >> 4) & 3,
    amberWarning: (lamps >> 2) & 3,
    protect: lamps & 3,
    dtcs,
  };
}

export function encodeEec1(rpm: number, torquePercent = 0): Uint8Array {
  const raw = Math.round(rpm / 0.125);
  const torque = Math.round(torquePercent + 125);
  const data = new Uint8Array(8);
  data[0] = 0xff;
  data[1] = torque & 0xff;
  data[2] = torque & 0xff;
  data[3] = raw & 0xff;
  data[4] = (raw >> 8) & 0xff;
  data[5] = 0x00;
  data[6] = 0xff;
  data[7] = torque & 0xff;
  return data;
}

export function decodeEec1Rpm(data: Uint8Array): number {
  const raw = (data[3] ?? 0) | ((data[4] ?? 0) << 8);
  return raw * 0.125;
}

export function encodeEt1(coolantC: number): Uint8Array {
  const data = new Uint8Array(8).fill(0xff);
  data[0] = Math.round(coolantC + 40) & 0xff;
  return data;
}

export function decodeEt1Coolant(data: Uint8Array): number {
  return (data[0] ?? 0) - 40;
}

export function encodeCcvs(speedKph: number): Uint8Array {
  const raw = Math.round(speedKph * 256);
  const data = new Uint8Array(8).fill(0xff);
  data[1] = raw & 0xff;
  data[2] = (raw >> 8) & 0xff;
  return data;
}

export function decodeCcvsSpeed(data: Uint8Array): number {
  const raw = (data[1] ?? 0) | ((data[2] ?? 0) << 8);
  return raw / 256;
}

export function encodePgnRequest(pgn: number): Uint8Array {
  return Uint8Array.from([pgn & 0xff, (pgn >> 8) & 0xff, (pgn >> 16) & 0xff]);
}
