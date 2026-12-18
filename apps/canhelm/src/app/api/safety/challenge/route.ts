import { track } from "@/server/analytics";
import { toErrorResponse } from "@/server/errors";
import { AppError } from "@/server/errors";
import { isRecord, readJson } from "@/server/http";
import { rateLimitResponse } from "@/server/rate-limit";
import { beginChallenge } from "@/server/safety-flow";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = rateLimitResponse(request, "safety", 30);
  if (limited) {
    return limited;
  }
  try {
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.actionId !== "string") {
      throw new AppError("invalid-body", "Action id is required.", 400);
    }
    track("safety.challenge", { action: body.actionId });
    return await beginChallenge(request, body.actionId);
  } catch (error) {
    return toErrorResponse(error);
  }
}
