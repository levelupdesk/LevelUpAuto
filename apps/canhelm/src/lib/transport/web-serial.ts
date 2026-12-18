import type { ByteLink } from "@/lib/protocols/elm";
import { elmReadLink, missingSerialError, openElmSession, type VciTransport } from "@/lib/transport/vci";

export interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

export interface SerialLike {
  requestPort(): Promise<SerialPortLike>;
}

export function createWebSerialTransport(getSerial: () => SerialLike | undefined, baudRate = 38400): VciTransport {
  let link: ByteLink | null = null;
  let port: SerialPortLike | null = null;
  const api = elmReadLink({
    transact(payload) {
      if (!link) {
        return Promise.reject(new Error("Serial adapter is not connected."));
      }
      return link.transact(payload);
    },
  });
  return {
    kind: "web-serial",
    label: "Web Serial",
    adapterDependent: true,
    async connect() {
      const serial = getSerial();
      if (!serial) {
        throw missingSerialError();
      }
      port = await serial.requestPort();
      await port.open({ baudRate });
      if (!port.readable || !port.writable) {
        throw new Error("The serial port did not open readable and writable streams.");
      }
      link = serialLink(port.readable, port.writable);
      await openElmSession(link);
    },
    async disconnect() {
      link = null;
      if (port) {
        await port.close();
      }
      port = null;
    },
    request: (payload) => api.request(payload),
    commitControlled: (payload, permit) => api.commitControlled(payload, permit),
  };
}

export function serialLink(readable: ReadableStream<Uint8Array>, writable: WritableStream<Uint8Array>): ByteLink {
  const reader = readable.getReader();
  const writer = writable.getWriter();
  return {
    async transact(payload: Uint8Array) {
      await writer.write(payload);
      const pieces: Uint8Array[] = [];
      const deadline = Date.now() + 4000;
      while (Date.now() < deadline) {
        const next = await reader.read();
        if (next.done) {
          break;
        }
        pieces.push(next.value);
        if (new TextDecoder().decode(concat(pieces)).includes(">")) {
          return concat(pieces);
        }
      }
      throw new Error("Serial adapter timed out.");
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
