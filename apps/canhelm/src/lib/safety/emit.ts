import { assessWrite, type DiagnosticFrame, type WriteRequest } from "@/lib/safety/gate";

export interface EmissionLog {
  frames: DiagnosticFrame[];
}

export function emitAuthorized(request: WriteRequest, permit: string | null, log: EmissionLog): { emitted: number; reasons: string[] } {
  const assessment = assessWrite(request);
  if (!assessment.emit || !permit) {
    return { emitted: 0, reasons: assessment.emit ? ["missing-permit"] : assessment.reasons };
  }
  for (const frame of request.frames) {
    log.frames.push(frame);
  }
  return { emitted: request.frames.length, reasons: [] };
}
