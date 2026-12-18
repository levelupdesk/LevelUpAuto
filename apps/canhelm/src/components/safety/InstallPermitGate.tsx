"use client";

import { toHex } from "@/lib/bytes";
import { registerEmissionVerifier, type EmissionVerifier } from "@/lib/safety/emission-gate";

export const verifySingleFramePermit: EmissionVerifier = async (permit, frames) => {
  if (frames.length !== 1) {
    return false;
  }
  const frame = frames[0];
  if (!frame) {
    return false;
  }
  const response = await fetch("/api/safety/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ permit, bytesHex: toHex(frame.bytes), bus: frame.bus }),
    signal: AbortSignal.timeout(4000),
  });
  return response.ok;
};

registerEmissionVerifier(verifySingleFramePermit);

export function InstallPermitGate() {
  return null;
}
