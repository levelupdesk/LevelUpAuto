import "server-only";
import { inspectStripeKey } from "@/server/stripe";
import { databaseStatus } from "@/server/store";
import { jobSummary } from "@/server/jobs";

export function healthReport() {
  const stripe = inspectStripeKey(process.env.STRIPE_SECRET_KEY);
  return {
    status: stripe.mode === "refused" ? "degraded" : "ok",
    service: "canhelm",
    version: "0.1.0",
    time: new Date().toISOString(),
    checks: {
      store: "memory",
      database: databaseStatus(),
      stripe: stripe.mode,
      ai: process.env.XAI_API_KEY ? "configured" : "offline-fallback",
      jobs: jobSummary(),
    },
  };
}
