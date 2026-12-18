import { payloadIsControlled } from "@/lib/protocols/elm";
import { toHex } from "@/lib/bytes";
import { bytesFrom } from "@/lib/bytes";
import { normalizeBridge, type BridgeAdvertisement } from "@/lib/transport/capabilities";
import type { VciTransport } from "@/lib/transport/vci";

export async function readBridgeAdvertisement(baseUrl: string, fetchImpl: typeof fetch = fetch): Promise<BridgeAdvertisement> {
  const response = await fetchImpl(`${baseUrl.replace(/\/$/, "")}/v1/capabilities`);
  if (!response.ok) {
    throw new Error("Local bridge did not answer a capabilities request.");
  }
  const body = (await response.json()) as Partial<BridgeAdvertisement>;
  return normalizeBridge(body);
}

export function createLocalBridgeTransport(baseUrl: string, fetchImpl: typeof fetch = fetch): VciTransport {
  let advertisement: BridgeAdvertisement | null = null;
  return {
    kind: "local-bridge",
    label: "Local bridge",
    adapterDependent: true,
    async connect() {
      advertisement = await readBridgeAdvertisement(baseUrl, fetchImpl);
    },
    async disconnect() {
      advertisement = null;
    },
    request(payload) {
      return exchange(baseUrl, payload, false, fetchImpl, advertisement);
    },
    commitControlled(payload, permit) {
      if (!permit) {
        return Promise.reject(new Error("A safety permit is required before the bridge can send a controlled frame."));
      }
      return exchange(baseUrl, payload, true, fetchImpl, advertisement);
    },
  };
}

async function exchange(
  baseUrl: string,
  payload: Uint8Array,
  allowControlled: boolean,
  fetchImpl: typeof fetch,
  advertisement: BridgeAdvertisement | null,
): Promise<Uint8Array> {
  if (!advertisement) {
    throw new Error("Local bridge is not connected.");
  }
  if (!allowControlled && payloadIsControlled(payload)) {
    throw new Error("Refusing a write-class frame on the local bridge without a safety permit.");
  }
  const response = await fetchImpl(`${baseUrl.replace(/\/$/, "")}/v1/exchange`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ hex: toHex(payload), controlled: allowControlled }),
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
