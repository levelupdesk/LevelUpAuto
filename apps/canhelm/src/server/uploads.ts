import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { planUpload, type UploadIntent } from "@/lib/uploads/policy";
import { AppError } from "@/server/errors";

interface Grant extends UploadIntent {
  exp: number;
}

const blobs = new Map<string, { contentType: string; bytes: Uint8Array }>();

function secret(): string {
  return process.env.CANHELM_PERMIT_SECRET || "canhelm-upload-dev";
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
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
  const plan = planUpload(intent);
  const exp = now + 10 * 60 * 1000;
  const payload = JSON.stringify({ ...intent, exp });
  const token = `${Buffer.from(payload).toString("base64url")}.${sign(payload)}`;
  const endpoint = process.env.CANHELM_UPLOAD_ENDPOINT?.replace(/\/$/, "") || "/api/uploads/raw";
  const url = `${endpoint}?token=${encodeURIComponent(token)}`;
  return {
    mode: "presigned",
    method: "PUT",
    url,
    headers: { "content-type": intent.contentType },
    token,
    maxBytes: plan.maxBytes,
    expiresAt: new Date(exp).toISOString(),
    jsonPost: false,
  };
}

export function verifyUploadToken(token: string, now = Date.now()): Grant {
  const [body, mac] = token.split(".");
  if (!body || !mac) {
    throw new AppError("invalid-upload", "Upload token is invalid.", 400);
  }
  const payload = Buffer.from(body, "base64url").toString("utf8");
  const expected = sign(payload);
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new AppError("invalid-upload", "Upload token is invalid.", 400);
  }
  const grant = JSON.parse(payload) as Grant;
  if (grant.exp < now) {
    throw new AppError("expired-upload", "Upload token expired.", 400);
  }
  planUpload(grant);
  return grant;
}

export function saveRawUpload(token: string, bytes: Uint8Array, contentType: string): { id: string } {
  if (contentType.includes("application/json")) {
    throw new AppError("json-not-allowed", "Direct uploads are raw bytes, not JSON.", 415);
  }
  const grant = verifyUploadToken(token);
  if (bytes.byteLength !== grant.byteLength) {
    throw new AppError("size-mismatch", "Upload size does not match the grant.", 400);
  }
  if (contentType !== grant.contentType) {
    throw new AppError("type-mismatch", "Upload content type does not match the grant.", 415);
  }
  const id = `blob-${blobs.size + 1}`;
  blobs.set(id, { contentType, bytes });
  return { id };
}

export function resetUploadsForTests(): void {
  blobs.clear();
}
