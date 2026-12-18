import { readU32be } from "@/lib/bytes";

export const CAN_FD_DLC_LENGTHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 20, 24, 32, 48, 64] as const;

export interface CanFrame {
  id: number;
  extended: boolean;
  fd: boolean;
  brs: boolean;
  esi: boolean;
  data: Uint8Array;
}

export function dlcToLength(dlc: number): number {
  if (!Number.isInteger(dlc) || dlc < 0 || dlc > 15) {
    throw new Error("DLC out of range");
  }
  return CAN_FD_DLC_LENGTHS[dlc] ?? 0;
}

export function lengthToDlc(length: number, fd: boolean): number {
  if (!fd) {
    if (length < 0 || length > 8) {
      throw new Error("Classic CAN payload must be 0-8 bytes");
    }
    return length;
  }
  const dlc = CAN_FD_DLC_LENGTHS.findIndex((value) => value >= length);
  if (dlc < 0) {
    throw new Error("CAN-FD payload exceeds 64 bytes");
  }
  return dlc;
}

export function packCanFrame(frame: CanFrame): Uint8Array {
  if (frame.brs && !frame.fd) {
    throw new Error("Bit-rate switch requires CAN-FD");
  }
  if (frame.esi && !frame.fd) {
    throw new Error("ESI requires CAN-FD");
  }
  if (!Number.isInteger(frame.id) || frame.id < 0) {
    throw new Error("CAN ID is out of range");
  }
  if (!frame.extended && frame.id > 0x7ff) {
    throw new Error("Standard ID exceeds 11 bits");
  }
  if (frame.extended && frame.id > 0x1fffffff) {
    throw new Error("Extended ID exceeds 29 bits");
  }
  const dlc = lengthToDlc(frame.data.length, frame.fd);
  const padded = dlcToLength(dlc);
  const out = new Uint8Array(6 + padded);
  out[0] =
    (frame.extended ? 0x01 : 0) |
    (frame.fd ? 0x02 : 0) |
    (frame.brs ? 0x04 : 0) |
    (frame.esi ? 0x08 : 0);
  out[1] = (frame.id >>> 24) & 0xff;
  out[2] = (frame.id >>> 16) & 0xff;
  out[3] = (frame.id >>> 8) & 0xff;
  out[4] = frame.id & 0xff;
  out[5] = dlc;
  out.set(frame.data, 6);
  return out;
}

export function unpackCanFrame(data: Uint8Array): CanFrame {
  if (data.length < 6) {
    throw new Error("Truncated CAN envelope");
  }
  const flags = data[0] ?? 0;
  const id = readU32be(data, 1);
  const dlc = data[5] ?? 0;
  const length = dlcToLength(dlc);
  const payload = data.slice(6, 6 + length);
  if (payload.length !== length) {
    throw new Error("CAN envelope shorter than DLC");
  }
  const fd = (flags & 0x02) !== 0;
  return {
    id,
    extended: (flags & 0x01) !== 0,
    fd,
    brs: (flags & 0x04) !== 0,
    esi: (flags & 0x08) !== 0,
    data: trimPadding(payload, fd, dlc),
  };
}

function trimPadding(payload: Uint8Array, fd: boolean, dlc: number): Uint8Array {
  if (!fd || dlc <= 8) {
    return payload;
  }
  return payload;
}
