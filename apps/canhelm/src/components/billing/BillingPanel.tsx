"use client";

import { useState } from "react";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { TIERS } from "@/lib/billing/tiers";

export function BillingPanel() {
  const [message, setMessage] = useState("Stripe stays in test mode. A live secret key is refused.");

  async function checkout(tier: "pro" | "shop") {
    const response = await fetch("/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tier }),
    });
    const body = (await response.json()) as { url?: string; error?: { message: string } };
    setMessage(body.url ? `Test checkout: ${body.url}` : body.error?.message ?? "Checkout did not start.");
  }

  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <p className="kicker">Subscriptions</p>
        <h1 className="mt-2 text-3xl font-semibold">CanHelm plans</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">Prices are monthly. Checkout uses Stripe test mode only, and only when a test secret is configured. Builds and tests leave that secret unset.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {TIERS.map((tier) => (
            <article key={tier.id} className="panel p-5">
              <h2 className="text-xl font-semibold">{tier.name}</h2>
              <p className="mt-2 font-mono text-3xl text-amber">{tier.priceMonthly === 0 ? "$0" : `$${tier.priceMonthly}`}</p>
              <p className="text-sm text-muted">per month</p>
              <p className="mt-3 text-sm">{tier.detail}</p>
              {tier.id === "free" ? (
                <p className="mt-4 text-sm text-teal">Current default</p>
              ) : (
                <button className="btn btn-amber mt-4" type="button" onClick={() => void checkout(tier.id)}>
                  Start test checkout
                </button>
              )}
            </article>
          ))}
        </div>
        <p className="mt-4 text-sm">{message}</p>
      </main>
    </div>
  );
}
