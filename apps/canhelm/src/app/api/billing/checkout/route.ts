import type { TierId } from "@/lib/billing/tiers";
import { createCheckout } from "@/server/stripe";
import { toErrorResponse } from "@/server/errors";
import { AppError } from "@/server/errors";
import { isRecord, readJson } from "@/server/http";
import { track } from "@/server/analytics";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (!isRecord(body) || (body.tier !== "pro" && body.tier !== "shop")) {
      throw new AppError("invalid-tier", "Choose Pro or Shop Team.", 400);
    }
    const checkout = await createCheckout(body.tier as TierId);
    track("billing.checkout", { tier: body.tier, mode: "test" });
    return Response.json(checkout);
  } catch (error) {
    return toErrorResponse(error);
  }
}
