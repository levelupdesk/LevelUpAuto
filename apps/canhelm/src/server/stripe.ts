import "server-only";
import { TIERS, type TierId } from "@/lib/billing/tiers";
import { AppError } from "@/server/errors";

export const LIVE_SECRET_PREFIX = "sk_" + "live_";
export const LIVE_RESTRICTED_PREFIX = "rk_" + "live_";
export const TEST_SECRET_PREFIX = "sk_" + "test_";
export const TEST_RESTRICTED_PREFIX = "rk_" + "test_";

export type StripeMode = "unconfigured" | "test" | "refused";

export interface StripeInspection {
  mode: StripeMode;
}

export function inspectStripeKey(key: string | undefined): StripeInspection {
  if (!key) {
    return { mode: "unconfigured" };
  }
  if (key.startsWith(LIVE_SECRET_PREFIX) || key.startsWith(LIVE_RESTRICTED_PREFIX)) {
    return { mode: "refused" };
  }
  if (key.startsWith(TEST_SECRET_PREFIX) || key.startsWith(TEST_RESTRICTED_PREFIX)) {
    return { mode: "test" };
  }
  return { mode: "refused" };
}

export function assertTestStripeKey(key: string | undefined): string {
  const inspection = inspectStripeKey(key);
  if (inspection.mode === "refused") {
    throw new AppError("stripe-live-refused", "Live Stripe keys are refused. CanHelm accepts test-mode keys only.", 403);
  }
  if (inspection.mode === "unconfigured" || !key) {
    throw new AppError("stripe-unconfigured", "STRIPE_SECRET_KEY is unset. Checkout stays disabled.", 409);
  }
  return key;
}

export async function createCheckout(tierId: TierId, fetchImpl: typeof fetch = fetch): Promise<{ mode: "test"; url: string }> {
  const tier = TIERS.find((item) => item.id === tierId);
  if (!tier || tier.priceMonthly <= 0) {
    throw new AppError("invalid-tier", "Choose Pro or Shop Team for a test checkout.", 400);
  }
  const key = assertTestStripeKey(process.env.STRIPE_SECRET_KEY);
  const body = new URLSearchParams({
    mode: "subscription",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(tier.priceMonthly * 100),
    "line_items[0][price_data][recurring][interval]": "month",
    "line_items[0][price_data][product_data][name]": `CanHelm ${tier.name}`,
    success_url: "https://canhelm.com/billing?status=success",
    cancel_url: "https://canhelm.com/billing?status=cancel",
  });
  const response = await fetchImpl("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new AppError("stripe-error", "Stripe test checkout was rejected.", 502);
  }
  const payload = (await response.json()) as { url?: string };
  if (!payload.url) {
    throw new AppError("stripe-error", "Stripe test checkout did not return a URL.", 502);
  }
  return { mode: "test", url: payload.url };
}
