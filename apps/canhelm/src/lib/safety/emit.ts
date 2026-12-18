import { emissionAllowed } from "@/lib/safety/emission-gate";
import { assessWrite, type DiagnosticFrame, type WriteRequest } from "@/lib/safety/gate";
import { frameDigest, verifySignedPermit } from "@/lib/safety/permit";

export interface EmissionLog {
  frames: DiagnosticFrame[];
}

export async function emitAuthorized(
  request: WriteRequest,
  permit: string | null,
  log: EmissionLog,
  options?: { secret?: string; now?: number },
): Promise<{ emitted: number; reasons: string[] }> {
  const assessment = assessWrite(request);
  if (!assessment.emit) {
    return { emitted: 0, reasons: assessment.reasons };
  }
  const digest = await frameDigest(request.frames.map((frame) => ({ bus: frame.bus, bytes: frame.bytes })));
  if (options?.secret) {
    const claims = await verifySignedPermit(permit ?? "", options.secret, { actionId: request.actionId, frameDigest: digest }, options.now);
    if (!claims) {
      return { emitted: 0, reasons: ["permit-rejected"] };
    }
  } else if (!(await emissionAllowed(permit, request.frames.map((frame) => ({ bus: frame.bus, bytes: frame.bytes }))))) {
    return { emitted: 0, reasons: ["permit-rejected"] };
  }
  for (const frame of request.frames) {
    log.frames.push(frame);
  }
  return { emitted: request.frames.length, reasons: [] };
}
