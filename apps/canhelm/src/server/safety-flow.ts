import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { toHex } from "@/lib/bytes";
import { consumeJti, frameDigest, openPermit } from "@/lib/safety/permit";
import { intendedFrame, serviceById } from "@/lib/services/catalog";
import { commitWrite } from "@/server/audit";
import { parseWriteRequest } from "@/server/commit";
import { AppError } from "@/server/errors";
import { isRecord } from "@/server/http";
import { permitSecret } from "@/server/secret";

const SESSION_COOKIE = "canhelm_session";
const CHALLENGE_TTL_MS = 120_000;
const MAX_CHALLENGES = 1_000;

interface Challenge {
  id: string;
  sessionId: string;
  actionId: string;
  frameDigest: string;
  bus: string;
  exp: number;
  used: boolean;
}

const challenges = new Map<string, Challenge>();

export function resetChallengesForTests(): void {
  challenges.clear();
}

export async function beginChallenge(request: Request, actionId: string): Promise<Response> {
  const task = serviceById(actionId);
  if (!task) {
    throw new AppError("unknown-service", "Unknown service task.", 404);
  }
  const frame = intendedFrame(task);
  const digest = await frameDigest([{ bus: frame.bus, bytes: frame.bytes }]);
  const session = ensureSession(request);
  pruneChallenges(Date.now());
  const id = randomBytes(16).toString("hex");
  const challenge: Challenge = {
    id,
    sessionId: session.id,
    actionId,
    frameDigest: digest,
    bus: frame.bus,
    exp: Date.now() + CHALLENGE_TTL_MS,
    used: false,
  };
  if (challenges.size >= MAX_CHALLENGES) {
    const oldest = challenges.keys().next().value;
    if (oldest) {
      challenges.delete(oldest);
    }
  }
  challenges.set(id, challenge);
  return json({ challenge: id, actionId, frameDigest: digest, expiresAt: new Date(challenge.exp).toISOString() }, session.cookie);
}

export async function finishCommit(request: Request, body: unknown): Promise<Response> {
  if (!isRecord(body)) {
    throw new AppError("invalid-body", "Expected a JSON object.", 400);
  }
  if (body.technicianConfirmed !== true) {
    throw new AppError("confirmation-required", "Technician confirmation is required.", 403);
  }
  const challengeId = typeof body.challenge === "string" ? body.challenge : "";
  const challenge = challenges.get(challengeId);
  const sessionId = readSession(request);
  if (!challenge || !sessionId || challenge.sessionId !== sessionId || challenge.used || challenge.exp <= Date.now()) {
    throw new AppError("challenge-rejected", "A valid unused safety challenge is required.", 403);
  }
  if (typeof body.frameDigest === "string" && body.frameDigest !== challenge.frameDigest) {
    throw new AppError("challenge-rejected", "Frame digest does not match the challenge.", 403);
  }
  if (typeof body.actionId === "string" && body.actionId !== challenge.actionId) {
    throw new AppError("challenge-rejected", "Action does not match the challenge.", 403);
  }
  challenge.used = true;
  const requestBody = parseWriteRequest({ ...body, actionId: challenge.actionId });
  const result = await commitWrite(requestBody, {
    sessionId,
    frameDigest: challenge.frameDigest,
    bus: challenge.bus,
  });
  return Response.json({
    emit: result.emit,
    dryRun: result.dryRun,
    reasons: result.reasons,
    permit: result.permit,
    auditId: result.audit.id,
    frameDigest: result.frameDigest,
    frames: result.emittedFrames.map((frame) => ({
      bus: frame.bus,
      description: frame.description,
      byteLength: frame.bytes.length,
      hex: toHex(frame.bytes),
    })),
  });
}

export async function verifyPresentedPermit(request: Request, body: unknown, now = Date.now()): Promise<Response> {
  if (!isRecord(body) || typeof body.permit !== "string" || typeof body.bytesHex !== "string" || typeof body.bus !== "string") {
    throw new AppError("invalid-permit", "Permit verification needs a permit, bus, and frame bytes.", 400);
  }
  const claims = await openPermit(body.permit, permitSecret(), now);
  if (!claims) {
    throw new AppError("permit-rejected", "Permit was rejected.", 403);
  }
  const sessionId = readSession(request);
  if (!sessionId) {
    throw new AppError("session-required", "A signed session cookie is required.", 401);
  }
  if (sessionId !== claims.sessionId) {
    throw new AppError("session-mismatch", "Session does not match the permit.", 403);
  }
  if (body.bus !== claims.bus) {
    throw new AppError("bus-mismatch", "Bus does not match the permit.", 403);
  }
  const digest = await frameDigest([{ bus: claims.bus, bytes: hexToBytes(body.bytesHex) }]);
  if (digest !== claims.frameDigest) {
    throw new AppError("permit-rejected", "Permit was rejected.", 403);
  }
  if (!consumeJti(claims.jti, claims.exp, now)) {
    throw new AppError("permit-replay", "Permit was already used.", 403);
  }
  return Response.json({ verified: true, actionId: claims.actionId, frameDigest: digest });
}

function ensureSession(request: Request): { id: string; cookie?: string } {
  const existing = readSession(request);
  if (existing) {
    return { id: existing };
  }
  const id = randomBytes(16).toString("hex");
  const token = signSession(id);
  return { id, cookie: `${SESSION_COOKIE}=${token}; ${cookieAttributes(request)}` };
}

function readSession(request: Request): string | null {
  const header = request.headers.get("cookie") ?? "";
  const match = /(?:^|;\s*)canhelm_session=([a-f0-9]{32}\.[a-f0-9]{64})(?:;|$)/.exec(header);
  const token = match?.[1];
  if (!token) {
    return null;
  }
  const [id, mac] = token.split(".");
  if (!id || !mac) {
    return null;
  }
  const expected = createHmac("sha256", permitSecret()).update(id).digest("hex");
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return null;
  }
  return id;
}

function signSession(id: string): string {
  const mac = createHmac("sha256", permitSecret()).update(id).digest("hex");
  return `${id}.${mac}`;
}

function cookieAttributes(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
  const secure = process.env.NODE_ENV === "production" || request.url.startsWith("https:") || forwarded;
  return `HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${secure ? "; Secure" : ""}`;
}

function pruneChallenges(now: number): void {
  for (const [id, challenge] of challenges) {
    if (challenge.exp <= now) {
      challenges.delete(id);
    }
  }
}

function json(body: unknown, cookie?: string): Response {
  const headers = new Headers();
  if (cookie) {
    headers.set("set-cookie", cookie);
  }
  return Response.json(body, { headers });
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) {
    throw new AppError("invalid-permit", "Frame hex is invalid.", 400);
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}
