export function bytesFrom(input: string | readonly number[]): Uint8Array {
  if (typeof input === "string") {
    const clean = input.replace(/\s+/g, "");
    if (clean.length % 2 !== 0 || /[^0-9a-f]/i.test(clean)) {
      throw new Error("Invalid hex");
    }
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i += 1) {
      out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }
  const out = new Uint8Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    const value = input[i] ?? 0;
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new Error("Byte out of range");
    }
    out[i] = value;
  }
  return out;
}

export function toHex(data: Uint8Array, separator = ""): string {
  const parts: string[] = [];
  for (const value of data) {
    parts.push(value.toString(16).padStart(2, "0"));
  }
  return parts.join(separator);
}

export function concat(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code > 127) {
      throw new Error("ASCII only");
    }
    out[i] = code;
  }
  return out;
}

export function fromAscii(data: Uint8Array): string {
  let text = "";
  for (const value of data) {
    text += String.fromCharCode(value);
  }
  return text;
}

export function u16be(value: number): Uint8Array {
  return bytesFrom([(value >> 8) & 0xff, value & 0xff]);
}

export function readU16be(data: Uint8Array, offset: number): number {
  const hi = data[offset];
  const lo = data[offset + 1];
  if (hi === undefined || lo === undefined) {
    throw new Error("Truncated uint16");
  }
  return (hi << 8) | lo;
}

export function readU32be(data: Uint8Array, offset: number): number {
  let value = 0;
  for (let i = 0; i < 4; i += 1) {
    const byte = data[offset + i];
    if (byte === undefined) {
      throw new Error("Truncated uint32");
    }
    value = value * 256 + byte;
  }
  return value >>> 0;
}
