import { diagnose, parseDiagnosticInput } from "@/server/grok";
import { toErrorResponse } from "@/server/errors";
import { readJson } from "@/server/http";
import { track } from "@/server/analytics";

export const maxDuration = 60;
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const input = parseDiagnosticInput(await readJson(request));
    const report = await diagnose(input);
    track("dvi.review", { source: report.source, writes: 0 });
    return Response.json({ report, executedWrites: [] });
  } catch (error) {
    return toErrorResponse(error);
  }
}
