import { track } from "@/server/analytics";
import { toErrorResponse } from "@/server/errors";
import { isRecord, readJson } from "@/server/http";
import { rateLimitResponse } from "@/server/rate-limit";
import { beginChallenge, finishCommit } from "@/server/safety-flow";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = rateLimitResponse(request, "safety", 30);
  if (limited) {
    return limited;
  }
  try {
    const body = await readJson(request);
    if (isRecord(body) && body.step === "challenge") {
      const actionId = typeof body.actionId === "string" ? body.actionId : "";
      const response = await beginChallenge(request, actionId);
      track("safety.challenge", { action: actionId });
      return response;
    }
    const response = await finishCommit(request, body);
    track("safety.commit", { challenged: true });
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
