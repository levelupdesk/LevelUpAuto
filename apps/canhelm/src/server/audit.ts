import "server-only";
import { randomBytes } from "node:crypto";
import { toHex } from "@/lib/bytes";
import { assessWrite, type WriteRequest } from "@/lib/safety/gate";
import { PERMIT_TTL_MS, signPermit, type PermitClaims } from "@/lib/safety/permit";
import { permitSecret } from "@/server/secret";
import { assertProcessStore } from "@/server/store";

export interface AuditEntry {
  id: string;
  at: string;
  actionId: string;
  source: string;
  dryRun: boolean;
  emitted: boolean;
  reasons: readonly string[];
  technicianName: string | null;
  frameSummaries: readonly string[];
}

export interface CommitResult {
  emit: boolean;
  dryRun: boolean;
  reasons: string[];
  permit: string | null;
  audit: AuditEntry;
  emittedFrames: WriteRequest["frames"];
  frameDigest: string;
}

export interface CommitContext {
  sessionId: string;
  frameDigest: string;
  bus: string;
  at?: string;
}

const MAX_AUDIT = 200;
const entries: AuditEntry[] = [];
let counter = 0;

export async function commitWrite(request: WriteRequest, context: CommitContext): Promise<CommitResult> {
  assertProcessStore();
  const assessment = assessWrite(request);
  counter += 1;
  const audit = Object.freeze({
    id: `audit-${counter}`,
    at: context.at ?? new Date().toISOString(),
    actionId: request.actionId,
    source: request.source,
    dryRun: assessment.dryRun,
    emitted: assessment.emit,
    reasons: Object.freeze([...assessment.reasons]),
    technicianName: request.confirmation?.technicianName.trim() ?? null,
    frameSummaries: Object.freeze(request.frames.map((frame) => `${frame.bus}:${toHex(frame.bytes)}`)),
  });
  entries.push(audit);
  if (entries.length > MAX_AUDIT) {
    entries.shift();
  }
  const permit = assessment.emit
    ? await signPermit(claimsFor(request, context, audit.at), permitSecret())
    : null;
  return {
    emit: assessment.emit,
    dryRun: assessment.dryRun,
    reasons: assessment.reasons,
    permit,
    audit,
    emittedFrames: assessment.emit ? request.frames : [],
    frameDigest: context.frameDigest,
  };
}

function claimsFor(request: WriteRequest, context: CommitContext, at: string): PermitClaims {
  const issued = Date.parse(at);
  return {
    actionId: request.actionId,
    frameDigest: context.frameDigest,
    sessionId: context.sessionId,
    jti: randomBytes(16).toString("hex"),
    exp: (Number.isFinite(issued) ? issued : Date.now()) + PERMIT_TTL_MS,
    bus: context.bus,
  };
}

export function readAudit(): AuditEntry[] {
  assertProcessStore();
  return [...entries];
}

export function resetAuditForTests(): void {
  entries.length = 0;
  counter = 0;
}
