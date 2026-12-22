import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/billing/checkout/route";
import { GET as health } from "@/app/api/health/route";
import { assertTestStripeKey, inspectStripeKey } from "@/server/stripe";

const live = `${"sk_"}${"live_"}unitkeyvalue`;
const restricted = `${"rk_"}${"live_"}unitkeyvalue`;
const testKey = `${"sk_"}${"test_"}unitkeyvalue`;

afterEach(() => {
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.DATABASE_URL;
  delete process.env.XAI_API_KEY;
});

describe("Stripe test mode", () => {
  it("refuses live secrets and accepts only test keys", () => {
    expect(inspectStripeKey(undefined).mode).toBe("unconfigured");
    expect(inspectStripeKey(live).mode).toBe("refused");
    expect(inspectStripeKey(restricted).mode).toBe("refused");
    expect(inspectStripeKey("not-a-key").mode).toBe("refused");
    expect(inspectStripeKey(testKey).mode).toBe("test");
    expect(() => assertTestStripeKey(live)).toThrow(/test-mode/i);
  });

  it("does not call Stripe when a live key is configured", async () => {
    process.env.STRIPE_SECRET_KEY = live;
    let called = false;
    const original = global.fetch;
    global.fetch = (async () => {
      called = true;
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    const response = await POST(new Request("http://canhelm.test/api/billing/checkout", { method: "POST", body: JSON.stringify({ tier: "pro" }) }));
    expect(response.status).toBe(403);
    expect(called).toBe(false);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("stripe-live-refused");
    global.fetch = original;
  });

  it("reports health without a database or stripe secret", async () => {
    const response = await health();
    const body = (await response.json()) as { status: string; checks: { database: string; stripe: string; ai: string; email: string; store: string } };
    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.checks.database).toBe("unconfigured");
    expect(body.checks.stripe).toBe("unconfigured");
    expect(body.checks.ai).toBe("offline-fallback");
    expect(body.checks.email).toBe("unconfigured");
    expect(body.checks.store).toBe("memory");
  });
});
