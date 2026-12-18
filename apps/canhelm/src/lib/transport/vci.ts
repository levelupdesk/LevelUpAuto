import type { ByteLink } from "@/lib/protocols/elm";
import { elmExchange, initializeElm } from "@/lib/protocols/elm";
import { emissionAllowed } from "@/lib/safety/emission-gate";

export type TransportKind = "web-bluetooth" | "web-serial" | "local-bridge" | "simulator";

export interface VciTransport {
  kind: TransportKind;
  label: string;
  adapterDependent: boolean;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  request(payload: Uint8Array): Promise<Uint8Array>;
  commitControlled(payload: Uint8Array, permit: string | null): Promise<Uint8Array>;
}

export function elmReadLink(link: ByteLink): Pick<VciTransport, "request" | "commitControlled"> {
  return {
    request(payload) {
      return elmExchange(link, payload, { allowControlled: false });
    },
    async commitControlled(payload, permit) {
      if (!permit || !(await emissionAllowed(permit, [{ bus: "vci", bytes: payload }]))) {
        throw new Error("A verified safety permit is required before a controlled frame can be sent.");
      }
      return elmExchange(link, payload, { allowControlled: true });
    },
  };
}

export async function openElmSession(link: ByteLink): Promise<void> {
  await initializeElm(link);
}

export const BLE_SERVICE = "0000fff0-0000-1000-8000-00805f9b34fb";

export interface GattCharacteristic {
  uuid: string;
  properties: { write?: boolean; writeWithoutResponse?: boolean; notify?: boolean };
  startNotifications(): Promise<void>;
  writeValue(value: Uint8Array): Promise<void>;
  addEventListener(type: "characteristicvaluechanged", listener: (event: Event) => void): void;
  removeEventListener(type: "characteristicvaluechanged", listener: (event: Event) => void): void;
  value?: DataView | null;
}

export interface BluetoothLike {
  requestDevice(options: { filters: { services: string[] }[]; optionalServices?: string[] }): Promise<{
    gatt?: {
      connect(): Promise<{
        getPrimaryService(uuid: string): Promise<{ getCharacteristics(): Promise<GattCharacteristic[]> }>;
      }>;
    };
  }>;
}

export function missingBluetoothError(): Error {
  return new Error("Web Bluetooth is not available in this browser. A BLE ELM327 or STN adapter is required. CanHelm will not pretend the simulator is that adapter.");
}

export function missingSerialError(): Error {
  return new Error("Web Serial is not available in this browser. A USB adapter is required. CanHelm will not pretend the simulator is that adapter.");
}
