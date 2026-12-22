import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { matchesMagic, planUpload, type UploadIntent } from "@/lib/uploads/policy";
import { AppError } from "@/server/errors";
import { permitSecret } from "@/server/secret";
import { assertProcessStore } from "@/server/store";

interface Grant extends UploadIntent {
  exp: number;
  jti: string;
}

const blobs = new Map<string, { contentType: string; bytes: Uint8Array }>();
const consumed = new Map<string, number>();
const MAX_BLOBS = 24;
const MAX_BLOB_BYTES = 12_000_000;
const MAX_JTI = 5_000;
let totalBytes = 0;
let blobCounter = 0;

function sign(payload: string): string {
  return createHmac("sha256", permitSecret()).update(payload).digest("base64url");
}

export function createUploadGrant(intent: UploadIntent, now = Date.now()): {
  mode: "presigned";
  method: "PUT";
  url: string;
  headers: Record<string, string>;
  token: string;
  maxBytes: number;
  expiresAt: string;
  jsonPost: false;
} {
  assertProcessStore();
  const plan = planUpload(intent);
  const exp = now + 10 * 60 * 1000;
  const jti = randomBytes(16).toString("hex");
  const payload = JSON.stringify({ ...intent, exp, jti });
  const token = `${Buffer.from(payload).toString("base64url")}.${sign(payload)}`;
  const endpoint = process.env.CANHELM_UPLOAD_ENDPOINT?.replace(/\/$/, "") || "/api/uploads/raw";
  return {
    mode: "presigned",
    method: "PUT",
    url: `${endpoint}?token=${encodeURIComponent(token)}`,
    headers: { "content-type": intent.contentType },
    token,
    maxBytes: plan.maxBytes,
    expiresAt: new Date(exp).toISOString(),
    jsonPost: false,
  };
}

export function verifyUploadToken(token: string, now = Date.now()): Grant {
  const [body, mac] = token.split(".");
  if (!body || !mac || token.split(".").length !== 2) {
    throw new AppError("invalid-upload", "Upload token is invalid.", 403);
  }
  const payload = Buffer.from(body, "base64url").toString("utf8");
  const expected = sign(payload);
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new AppError("invalid-upload", "Upload token is invalid.", 403);
  }
  const grant = JSON.parse(payload) as Grant;
  if (!grant.jti || grant.exp < now) {
    throw new AppError("expired-upload", "Upload token expired.", 403);
  }
  planUpload(grant);
  return grant;
}

export function consumeUploadJti(jti: string, exp: number, now = Date.now()): void {
  for (const [key, expiry] of consumed) {
    if (expiry <= now) {
      consumed.delete(key);
    }
  }
  if (consumed.has(jti)) {
    throw new AppError("upload-replay", "Upload token was already used.", 403);
  }
  if (consumed.size >= MAX_JTI) {
    const oldest = consumed.keys().next().value;
    if (oldest) {
      consumed.delete(oldest);
    }
  }
  consumed.set(jti, exp);
}

export function saveVerifiedUpload(grant: Grant, bytes: Uint8Array, contentType: string): { id: string } {
  assertProcessStore();
  if (contentType.includes("application/json")) {
    throw new AppError("json-not-allowed", "Direct uploads are raw bytes, not JSON.", 415);
  }
  if (bytes.byteLength !== grant.byteLength) {
    throw new AppError("size-mismatch", "Upload size does not match the grant.", 400);
  }
  if (contentType !== grant.contentType) {
    throw new AppError("type-mismatch", "Upload content type does not match the grant.", 415);
  }
  if (!matchesMagic(contentType, bytes)) {
    throw new AppError("magic-mismatch", "Upload bytes do not match the declared image type.", 400);
  }
  if (blobs.size >= MAX_BLOBS || totalBytes + bytes.byteLength > MAX_BLOB_BYTES) {
    throw new AppError("storage-full", "Upload storage is full.", 507);
  }
  blobCounter += 1;
  const id = `blob-${blobCounter}`;
  blobs.set(id, { contentType, bytes });
  totalBytes += bytes.byteLength;
  return { id };
}

export async function readLimitedBody(request: Request, max: number): Promise<Uint8Array> {
  const reader = request.body?.getReader();
  if (!reader) {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength > max) {
      throw new AppError("payload-too-large", "Upload exceeds the granted size.", 413);
    }
    return bytes;
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) {
      break;
    }
    total += next.value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new AppError("payload-too-large", "Upload exceeds the granted size.", 413);
    }
    chunks.push(next.value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export function declaredContentLength(request: Request): number {
  const header = request.headers.get("content-length");
  if (header === null || !/^\d+$/.test(header)) {
    throw new AppError("length-required", "Content-Length must be a positive integer.", 411);
  }
  const length = Number(header);
  if (!Number.isSafeInteger(length) || length <= 0) {
    throw new AppError("length-required", "Content-Length must be a positive integer.", 411);
  }
  return length;
}

export function resetUploadsForTests(): void {
  blobs.clear();
  consumed.clear();
  totalBytes = 0;
  blobCounter = 0;
}
