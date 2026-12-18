import { commitWrite } from "@/server/audit";
import { parseWriteRequest } from "@/server/commit";
import { toErrorResponse } from "@/server/errors";
import { readJson } from "@/server/http";
import { track } from "@/server/analytics";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const result = commitWrite(parseWriteRequest(await readJson(request)));
    track("safety.commit", { emit: result.emit, source: result.audit.source, dryRun: result.dryRun });
    return Response.json({
      emit: result.emit,
      dryRun: result.dryRun,
      reasons: result.reasons,
      permit: result.permit,
      auditId: result.audit.id,
      frames: result.emittedFrames.map((frame) => ({
        bus: frame.bus,
        description: frame.description,
        byteLength: frame.bytes.length,
      })),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
