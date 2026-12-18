import { chunkUtf8, commandText } from "@/lib/protocols/elm";
import type { ByteLink } from "@/lib/protocols/elm";
import { BLE_SERVICE, elmReadLink, missingBluetoothError, openElmSession, type BluetoothLike, type GattCharacteristic, type VciTransport } from "@/lib/transport/vci";

export function createWebBluetoothTransport(getBluetooth: () => BluetoothLike | undefined): VciTransport {
  let link: ByteLink | null = null;
  const api = elmReadLink({
    transact(payload) {
      if (!link) {
        return Promise.reject(new Error("Bluetooth adapter is not connected."));
      }
      return link.transact(payload);
    },
  });
  return {
    kind: "web-bluetooth",
    label: "Web Bluetooth",
    adapterDependent: true,
    async connect() {
      const bluetooth = getBluetooth();
      if (!bluetooth) {
        throw missingBluetoothError();
      }
      const device = await bluetooth.requestDevice({
        filters: [{ services: [BLE_SERVICE] }],
        optionalServices: [BLE_SERVICE],
      });
      if (!device.gatt) {
        throw new Error("The selected BLE adapter did not expose GATT.");
      }
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(BLE_SERVICE);
      const characteristics = await service.getCharacteristics();
      const writer = characteristics.find((item) => item.properties.write || item.properties.writeWithoutResponse);
      const reader = characteristics.find((item) => item.properties.notify) ?? writer;
      if (!writer || !reader) {
        throw new Error("The BLE adapter has no write or notify characteristic.");
      }
      link = characteristicLink(writer, reader);
      await openElmSession(link);
    },
    async disconnect() {
      link = null;
    },
    request: (payload) => api.request(payload),
    commitControlled: (payload, permit) => api.commitControlled(payload, permit),
  };
}

export function characteristicLink(writer: GattCharacteristic, reader: GattCharacteristic): ByteLink {
  return {
    transact(payload: Uint8Array) {
      const text = new TextDecoder().decode(payload);
      const chunks = chunkUtf8(commandText(text));
      return new Promise<Uint8Array>((resolve, reject) => {
        const pieces: Uint8Array[] = [];
        let settled = false;
        const onValue = (event: Event) => {
          const target = event.target as GattCharacteristic | null;
          const view = target?.value;
          if (!view) {
            return;
          }
          pieces.push(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
          if (new TextDecoder().decode(concat(pieces)).includes(">")) {
            finish();
          }
        };
        const finish = (error?: Error) => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timeout);
          reader.removeEventListener("characteristicvaluechanged", onValue);
          if (error) {
            reject(error);
            return;
          }
          resolve(concat(pieces));
        };
        const timeout = setTimeout(() => finish(new Error("BLE adapter timed out.")), 4000);
        reader.addEventListener("characteristicvaluechanged", onValue);
        void (async () => {
          try {
            await reader.startNotifications();
            for (const chunk of chunks) {
              await writer.writeValue(chunk);
            }
          } catch (error) {
            finish(error instanceof Error ? error : new Error("BLE write failed."));
          }
        })();
      });
    },
  };
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
