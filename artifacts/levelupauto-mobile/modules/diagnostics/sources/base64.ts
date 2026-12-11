const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function encodeAsciiBase64(value: string): string {
  const bytes = Array.from(value, (character) => character.charCodeAt(0) & 0xff);
  let out = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const b0 = bytes[index] ?? 0;
    const b1 = bytes[index + 1] ?? 0;
    const b2 = bytes[index + 2] ?? 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += ALPHABET[(triple >> 18) & 63];
    out += ALPHABET[(triple >> 12) & 63];
    out += index + 1 < bytes.length ? ALPHABET[(triple >> 6) & 63] : "=";
    out += index + 2 < bytes.length ? ALPHABET[triple & 63] : "=";
  }
  return out;
}

export function decodeBase64Ascii(value: string): string {
  const clean = value.replace(/[^A-Za-z0-9+/]/g, "");
  const bytes: number[] = [];
  for (let index = 0; index < clean.length; index += 4) {
    const c0 = ALPHABET.indexOf(clean[index] ?? "A");
    const c1 = ALPHABET.indexOf(clean[index + 1] ?? "A");
    const c2 = ALPHABET.indexOf(clean[index + 2] ?? "A");
    const c3 = ALPHABET.indexOf(clean[index + 3] ?? "A");
    const triple = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
    bytes.push((triple >> 16) & 255);
    if (index + 2 < clean.length) bytes.push((triple >> 8) & 255);
    if (index + 3 < clean.length) bytes.push(triple & 255);
  }
  return String.fromCharCode(...bytes);
}
