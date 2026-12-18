import { diagnose, parseDiagnosticInput } from "@/server/grok";
import { toErrorResponse } from "@/server/errors";
import { readJson } from "@/server/http";
import { track } from "@/server/analytics";
import { rateLimitResponse } from "@/server/rate-limit";

export const maxDuration = 60;
export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = rateLimitResponse(request, "diagnostics", 20);
  if (limited) {
    return limited;
  }
  try {
    const report = await diagnose(parseDiagnosticInput(await readJson(request)));
    track("diagnostic.triage", { source: report.source, writes: 0 });
    return Response.json({ report, executedWrites: [] });
  } catch (error) {
    return toErrorResponse(error);
  }
}
