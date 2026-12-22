import "server-only";
import { inspectStripeKey } from "@/server/stripe";
import { databaseStatus, persistenceMode } from "@/server/store";
import { jobSummary } from "@/server/jobs";
import { emailStatus } from "@/server/email";

export function healthReport() {
  const stripe = inspectStripeKey(process.env.STRIPE_SECRET_KEY);
  const database = databaseStatus();
  return {
    status: stripe.mode === "refused" || database === "unwired" ? "degraded" : "ok",
    service: "canhelm",
    version: "0.1.0",
    time: new Date().toISOString(),
    checks: {
      store: persistenceMode(),
      database,
      stripe: stripe.mode,
      email: emailStatus(),
      ai: process.env.XAI_API_KEY ? "configured" : "offline-fallback",
      jobs: jobSummary(),
    },
  };
}
