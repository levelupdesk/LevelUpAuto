export const MAX_JSON_BYTES = Math.floor(4.5 * 1024 * 1024);
export const MAX_DIRECT_BYTES = 20 * 1024 * 1024;
export const RAW_ROUTE_LIMIT = 4_500_000;
export const RASTER_MIME = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

export type UploadPurpose = "dvi-photo" | "waveform";

export interface UploadIntent {
  filename: string;
  contentType: string;
  byteLength: number;
  purpose: UploadPurpose;
}

export interface UploadPlan {
  mode: "presigned";
  method: "PUT";
  jsonPost: false;
  maxBytes: number;
  purpose: UploadPurpose;
}

export function planUpload(intent: UploadIntent): UploadPlan {
  if (!Number.isInteger(intent.byteLength) || intent.byteLength <= 0 || intent.byteLength > MAX_DIRECT_BYTES) {
    throw new Error("Upload size is outside the direct-upload limit.");
  }
  if (intent.purpose === "dvi-photo" && !(RASTER_MIME as readonly string[]).includes(intent.contentType)) {
    throw new Error("Photo DVI uploads must be jpeg, png, webp, or avif.");
  }
  if (intent.purpose === "waveform" && intent.contentType !== "application/octet-stream") {
    throw new Error("Waveform captures must be raw bytes.");
  }
  if (intent.filename.length < 1 || intent.filename.length > 120 || /[\\/\0]/.test(intent.filename)) {
    throw new Error("Upload filename is not usable.");
  }
  return {
    mode: "presigned",
    method: "PUT",
    jsonPost: false,
    maxBytes: intent.byteLength,
    purpose: intent.purpose,
  };
}

export function matchesMagic(contentType: string, bytes: Uint8Array): boolean {
  if (contentType === "application/octet-stream") {
    return true;
  }
  if (contentType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (contentType === "image/png") {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return signature.every((value, index) => bytes[index] === value);
  }
  if (contentType === "image/webp") {
    return readAscii(bytes, 0, 4) === "RIFF" && readAscii(bytes, 8, 4) === "WEBP";
  }
  if (contentType === "image/avif") {
    const brand = readAscii(bytes, 8, 4);
    return readAscii(bytes, 4, 4) === "ftyp" && (brand === "avif" || brand === "avis");
  }
  return false;
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let text = "";
  for (let index = 0; index < length; index += 1) {
    const value = bytes[offset + index];
    if (value === undefined) {
      return "";
    }
    text += String.fromCharCode(value);
  }
  return text;
}

export function assertJsonSize(byteLength: number, limit = 256_000): void {
  if (byteLength > MAX_JSON_BYTES || byteLength > limit) {
    throw new Error("JSON body exceeds the limit. Send photos and waveforms as a direct upload.");
  }
}
