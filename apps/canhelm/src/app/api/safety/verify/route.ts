import { toErrorResponse } from "@/server/errors";
import { readJson } from "@/server/http";
import { rateLimitResponse } from "@/server/rate-limit";
import { verifyPresentedPermit } from "@/server/safety-flow";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = rateLimitResponse(request, "safety", 30);
  if (limited) {
    return limited;
  }
  try {
    return await verifyPresentedPermit(request, await readJson(request));
  } catch (error) {
    return toErrorResponse(error);
  }
}
