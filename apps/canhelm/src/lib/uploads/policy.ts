export const MAX_JSON_BYTES = Math.floor(4.5 * 1024 * 1024);
export const MAX_DIRECT_BYTES = 20 * 1024 * 1024;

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
  if (intent.purpose === "dvi-photo" && !intent.contentType.startsWith("image/")) {
    throw new Error("Photo DVI uploads must be images.");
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

export function assertJsonSize(byteLength: number, limit = 256_000): void {
  if (byteLength > MAX_JSON_BYTES || byteLength > limit) {
    throw new Error("JSON body exceeds the limit. Send photos and waveforms as a direct upload.");
  }
}
