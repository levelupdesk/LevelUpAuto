import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { toHex } from "@/lib/bytes";
import { assessWrite, type WriteRequest } from "@/lib/safety/gate";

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
}

const entries: AuditEntry[] = [];
let counter = 0;
let fallbackSecret: string | null = null;

function secret(): string {
  if (process.env.CANHELM_PERMIT_SECRET) {
    return process.env.CANHELM_PERMIT_SECRET;
  }
  if (!fallbackSecret) {
    fallbackSecret = randomBytes(32).toString("hex");
  }
  return fallbackSecret;
}

export function issuePermit(auditId: string): string {
  const mac = createHmac("sha256", secret()).update(auditId).digest("hex");
  return `v1.${auditId}.${mac}`;
}

export function verifyPermit(permit: string, auditId: string): boolean {
  const expected = issuePermit(auditId);
  const left = Buffer.from(permit);
  const right = Buffer.from(expected);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

export function commitWrite(request: WriteRequest, at = new Date().toISOString()): CommitResult {
  const assessment = assessWrite(request);
  counter += 1;
  const audit = Object.freeze({
    id: `audit-${counter}`,
    at,
    actionId: request.actionId,
    source: request.source,
    dryRun: assessment.dryRun,
    emitted: assessment.emit,
    reasons: Object.freeze([...assessment.reasons]),
    technicianName: request.confirmation?.technicianName.trim() ?? null,
    frameSummaries: Object.freeze(request.frames.map((frame) => `${frame.bus}:${toHex(frame.bytes)}`)),
  });
  entries.push(audit);
  return {
    emit: assessment.emit,
    dryRun: assessment.dryRun,
    reasons: assessment.reasons,
    permit: assessment.emit ? issuePermit(audit.id) : null,
    audit,
    emittedFrames: assessment.emit ? request.frames : [],
  };
}

export function readAudit(): AuditEntry[] {
  return [...entries];
}

export function resetAuditForTests(): void {
  entries.length = 0;
  counter = 0;
}
