import { bytesFrom, toHex } from "@/lib/bytes";
import { payloadIsControlled } from "@/lib/protocols/elm";
import { emissionAllowed } from "@/lib/safety/emission-gate";
import { normalizeBridge, type BridgeAdvertisement } from "@/lib/transport/capabilities";
import type { VciTransport } from "@/lib/transport/vci";

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function assertLoopbackBridgeUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error("Bridge URL is invalid.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Bridge URL must use http or https.");
  }
  if (!LOOPBACK.has(url.hostname) && !LOOPBACK.has(url.host)) {
    throw new Error("Bridge URL must stay on loopback.");
  }
  if (url.username !== "" || url.password !== "") {
    throw new Error("Bridge URL cannot include credentials.");
  }
  if (url.search !== "" || url.hash !== "") {
    throw new Error("Bridge URL cannot include a query or hash.");
  }
  return url;
}

export async function readBridgeAdvertisement(baseUrl: string, fetchImpl: typeof fetch = fetch): Promise<BridgeAdvertisement> {
  const url = assertLoopbackBridgeUrl(baseUrl);
  const response = await fetchImpl(new URL("/v1/capabilities", url), { signal: AbortSignal.timeout(4000) });
  if (!response.ok) {
    throw new Error("Local bridge did not answer a capabilities request.");
  }
  const body = (await response.json()) as Partial<BridgeAdvertisement>;
  return normalizeBridge(body);
}

export function createLocalBridgeTransport(baseUrl: string, fetchImpl: typeof fetch = fetch): VciTransport {
  let advertisement: BridgeAdvertisement | null = null;
  const root = () => assertLoopbackBridgeUrl(baseUrl);
  return {
    kind: "local-bridge",
    label: "Local bridge",
    adapterDependent: true,
    async connect() {
      advertisement = await readBridgeAdvertisement(root().toString(), fetchImpl);
    },
    async disconnect() {
      advertisement = null;
    },
    request(payload) {
      return exchange(root(), payload, false, null, fetchImpl, advertisement);
    },
    async commitControlled(payload, permit) {
      if (!permit || !(await emissionAllowed(permit, [{ bus: "local-bridge", bytes: payload }]))) {
        throw new Error("A verified safety permit is required before the bridge can send a controlled frame.");
      }
      return exchange(root(), payload, true, permit, fetchImpl, advertisement);
    },
  };
}

async function exchange(
  root: URL,
  payload: Uint8Array,
  allowControlled: boolean,
  permit: string | null,
  fetchImpl: typeof fetch,
  advertisement: BridgeAdvertisement | null,
): Promise<Uint8Array> {
  if (!advertisement) {
    throw new Error("Local bridge is not connected.");
  }
  if (!allowControlled && payloadIsControlled(payload)) {
    throw new Error("Refusing a write-class frame on the local bridge without a safety permit.");
  }
  const response = await fetchImpl(new URL("/v1/exchange", root), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ hex: toHex(payload), controlled: allowControlled, permit }),
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) {
    throw new Error("Local bridge exchange failed.");
  }
  const body = (await response.json()) as { hex?: string };
  if (!body.hex) {
    throw new Error("Local bridge returned no data.");
  }
  return bytesFrom(body.hex);
}
