"use client";

import { toHex } from "@/lib/bytes";
import { registerEmissionVerifier } from "@/lib/safety/emission-gate";

registerEmissionVerifier(async (permit, frames) => {
  const bytes = frames[0]?.bytes;
  if (!bytes) {
    return false;
  }
  const response = await fetch("/api/safety/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ permit, bytesHex: toHex(bytes) }),
    signal: AbortSignal.timeout(4000),
  });
  return response.ok;
});

export function InstallPermitGate() {
  return null;
}
