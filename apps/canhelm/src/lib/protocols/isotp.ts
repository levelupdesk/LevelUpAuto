import { concat, readU32be } from "@/lib/bytes";

export const MAX_ISOTP_PAYLOAD = 1024 * 1024;

export type FlowStatus = "cts" | "wait" | "overflow";

export interface FlowControl {
  status: FlowStatus;
  blockSize: number;
  separationTimeMs: number;
}

export interface IsoTpSegment {
  frames: Uint8Array[];
  flowControlRequired: boolean;
}

const FLOW_STATUS: Record<number, FlowStatus> = {
  0: "cts",
  1: "wait",
  2: "overflow",
};

function frame(length: number, fill = 0): Uint8Array {
  return new Uint8Array(length).fill(fill);
}

export function encodeFlowControl(status: FlowStatus, blockSize = 0, stMinByte = 0): Uint8Array {
  const code = status === "cts" ? 0x30 : status === "wait" ? 0x31 : 0x32;
  const out = frame(8);
  out[0] = code;
  out[1] = blockSize & 0xff;
  out[2] = stMinByte & 0xff;
  return out;
}

export function decodeFlowControl(data: Uint8Array): FlowControl {
  const pci = data[0];
  if (pci === undefined || (pci & 0xf0) !== 0x30) {
    throw new Error("Not a flow-control frame");
  }
  const status = FLOW_STATUS[pci & 0x0f];
  if (!status) {
    throw new Error("Unknown flow status");
  }
  const blockSize = data[1] ?? 0;
  const st = data[2] ?? 0;
  return {
    status,
    blockSize,
    separationTimeMs: separationTimeMs(st),
  };
}

export function separationTimeMs(stMin: number): number {
  if (stMin <= 0x7f) {
    return stMin;
  }
  if (stMin >= 0xf1 && stMin <= 0xf9) {
    return (stMin - 0xf0) * 0.1;
  }
  return 0x7f;
}

export function segmentIsoTp(payload: Uint8Array, frameLength = 8): IsoTpSegment {
  if (payload.length === 0 || payload.length > MAX_ISOTP_PAYLOAD) {
    throw new Error("ISO-TP payload length is out of range");
  }
  if (frameLength < 8) {
    throw new Error("ISO-TP frame must be at least 8 bytes");
  }
  if (frameLength === 8 && payload.length <= 7) {
    const single = frame(8);
    single[0] = payload.length;
    single.set(payload, 1);
    return { frames: [single], flowControlRequired: false };
  }
  if (payload.length <= frameLength - 2 && frameLength > 8) {
    const single = frame(frameLength);
    single[0] = 0x00;
    single[1] = payload.length;
    single.set(payload, 2);
    return { frames: [single], flowControlRequired: false };
  }

  const frames: Uint8Array[] = [];
  const first = frame(frameLength);
  let offset = 0;
  if (payload.length > 0x0fff) {
    first[0] = 0x10;
    first[1] = 0x00;
    const length = payload.length;
    first[2] = (length >>> 24) & 0xff;
    first[3] = (length >>> 16) & 0xff;
    first[4] = (length >>> 8) & 0xff;
    first[5] = length & 0xff;
    const take = Math.min(frameLength - 6, payload.length);
    first.set(payload.subarray(0, take), 6);
    offset = take;
  } else {
    first[0] = 0x10 | ((payload.length >> 8) & 0x0f);
    first[1] = payload.length & 0xff;
    const take = Math.min(frameLength - 2, payload.length);
    first.set(payload.subarray(0, take), 2);
    offset = take;
  }
  frames.push(first);

  let sequence = 1;
  while (offset < payload.length) {
    const next = frame(frameLength);
    next[0] = 0x20 | (sequence & 0x0f);
    const take = Math.min(frameLength - 1, payload.length - offset);
    next.set(payload.subarray(offset, offset + take), 1);
    frames.push(next);
    offset += take;
    sequence = (sequence + 1) & 0x0f;
  }
  return { frames, flowControlRequired: true };
}

export class IsoTpReassembler {
  private expected = 0;
  private chunks: Uint8Array[] = [];
  private nextSequence = 1;
  private seen = 0;

  push(frameBytes: Uint8Array): Uint8Array | null {
    const pci = frameBytes[0];
    if (pci === undefined) {
      throw new Error("Empty CAN frame");
    }
    const kind = pci & 0xf0;
    if (kind === 0x00) {
      if (pci === 0x00) {
        const length = frameBytes[1] ?? 0;
        return frameBytes.slice(2, 2 + length);
      }
      const length = pci & 0x0f;
      return frameBytes.slice(1, 1 + length);
    }
    if (kind === 0x10) {
      const shortLength = ((pci & 0x0f) << 8) | (frameBytes[1] ?? 0);
      if (shortLength === 0) {
        this.expected = readU32be(frameBytes, 2);
        if (this.expected === 0 || this.expected > MAX_ISOTP_PAYLOAD) {
          throw new Error("ISO-TP payload length is out of range");
        }
        const first = frameBytes.slice(6);
        this.chunks = [first];
        this.seen = first.length;
      } else {
        this.expected = shortLength;
        const first = frameBytes.slice(2);
        this.chunks = [first];
        this.seen = first.length;
      }
      this.nextSequence = 1;
      return this.finish();
    }
    if (kind === 0x20) {
      const sequence = pci & 0x0f;
      if (sequence !== this.nextSequence) {
        throw new Error(`ISO-TP sequence gap: expected ${this.nextSequence}, got ${sequence}`);
      }
      const chunk = frameBytes.slice(1, 1 + Math.max(0, this.expected - this.seen));
      this.chunks.push(chunk);
      this.seen += chunk.length;
      this.nextSequence = (this.nextSequence + 1) & 0x0f;
      return this.finish();
    }
    throw new Error("Unsupported ISO-TP PCI");
  }

  private finish(): Uint8Array | null {
    if (this.expected === 0 || this.seen < this.expected) {
      return null;
    }
    const joined = concat(this.chunks).slice(0, this.expected);
    this.expected = 0;
    this.chunks = [];
    this.seen = 0;
    return joined;
  }
}

export function reassembleIsoTp(frames: readonly Uint8Array[]): Uint8Array {
  const receiver = new IsoTpReassembler();
  let result: Uint8Array | null = null;
  for (const item of frames) {
    result = receiver.push(item);
  }
  if (!result) {
    throw new Error("Incomplete ISO-TP message");
  }
  return result;
}
