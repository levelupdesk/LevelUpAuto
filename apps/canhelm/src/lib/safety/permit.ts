import { toHex } from "@/lib/bytes";

export const PERMIT_TTL_MS = 60_000;
const MAX_JTI = 5_000;

export interface DigestFrame {
  bus: string;
  bytes: Uint8Array;
  arbId?: string;
}

export interface PermitClaims {
  actionId: string;
  frameDigest: string;
  sessionId: string;
  jti: string;
  exp: number;
  bus: string;
}

const consumed = new Map<string, number>();

export async function frameDigest(frames: readonly DigestFrame[]): Promise<string> {
  const material = frames.map((frame) => `${frame.bus}|${frame.arbId ?? ""}|${toHex(frame.bytes)}`).join("\n");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(material));
  return toHex(new Uint8Array(digest));
}

export async function signPermit(claims: PermitClaims, secret: string): Promise<string> {
  const payload = JSON.stringify(claims);
  const mac = await hmac(secret, payload);
  return `v2.${encodeB64Url(payload)}.${encodeB64UrlBytes(mac)}`;
}

export async function verifySignedPermit(
  token: string,
  secret: string,
  expected: { actionId: string; frameDigest: string },
  now = Date.now(),
): Promise<PermitClaims | null> {
  const claims = await openPermit(token, secret, now);
  if (!claims) {
    return null;
  }
  if (claims.actionId !== expected.actionId || claims.frameDigest !== expected.frameDigest) {
    return null;
  }
  if (!consumeJti(claims.jti, claims.exp, now)) {
    return null;
  }
  return claims;
}

export async function openPermit(token: string, secret: string, now = Date.now()): Promise<PermitClaims | null> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v2" || !parts[1] || !parts[2]) {
    return null;
  }
  let payload = "";
  try {
    payload = decodeB64Url(parts[1]);
  } catch {
    return null;
  }
  const mac = await hmac(secret, payload);
  const presented = decodeB64UrlBytes(parts[2]);
  if (!presented || !timingSafeEqual(mac, presented)) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!isClaims(parsed) || parsed.exp <= now) {
    return null;
  }
  return parsed;
}

export function consumeJti(jti: string, exp: number, now = Date.now()): boolean {
  pruneJti(now);
  if (consumed.has(jti)) {
    return false;
  }
  if (consumed.size >= MAX_JTI) {
    const oldest = consumed.keys().next().value;
    if (oldest) {
      consumed.delete(oldest);
    }
  }
  consumed.set(jti, exp);
  return true;
}

export function resetPermitReplayForTests(): void {
  consumed.clear();
}

async function hmac(secret: string, payload: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return new Uint8Array(signature);
}

function isClaims(value: unknown): value is PermitClaims {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.actionId === "string" &&
    typeof record.frameDigest === "string" &&
    typeof record.sessionId === "string" &&
    typeof record.jti === "string" &&
    typeof record.bus === "string" &&
    typeof record.exp === "number" &&
    Number.isFinite(record.exp)
  );
}

function timingSafeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) {
    return false;
  }
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return diff === 0;
}

function encodeB64Url(value: string): string {
  return encodeB64UrlBytes(new TextEncoder().encode(value));
}

function encodeB64UrlBytes(bytes: Uint8Array): string {
  let binary = "";
  for (const value of bytes) {
    binary += String.fromCharCode(value);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function decodeB64Url(value: string): string {
  const bytes = decodeB64UrlBytes(value);
  if (!bytes) {
    throw new Error("Invalid base64url");
  }
  return new TextDecoder().decode(bytes);
}

function decodeB64UrlBytes(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    return null;
  }
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function pruneJti(now: number): void {
  for (const [jti, exp] of consumed) {
    if (exp <= now) {
      consumed.delete(jti);
    }
  }
}
