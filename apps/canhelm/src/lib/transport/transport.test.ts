import { describe, expect, it } from "vitest";
import { bytesFrom } from "@/lib/bytes";
import { chunkUtf8 } from "@/lib/protocols/elm";
import { answerDoip, answerJ1708, answerJ1939, answerObd, answerUds, ControlledFrameRefused, j1939Broadcast, pgnRequestFrame, readOnlyScan } from "@/lib/simulator/respond";
import { vehicleById } from "@/lib/simulator/vehicles";
import { decodeCcvsSpeed, decodeEec1Rpm, PGN } from "@/lib/protocols/j1939";
import { decodeJ1708, scaleEngineSpeed } from "@/lib/protocols/j1708";
import { decodeDoip, decodeVinFromIdentification, DOIP } from "@/lib/protocols/doip";
import { decodeUds } from "@/lib/protocols/uds";
import { normalizeBridge } from "@/lib/transport/capabilities";
import { characteristicLink } from "@/lib/transport/web-bluetooth";
import { createWebBluetoothTransport } from "@/lib/transport/web-bluetooth";
import { createWebSerialTransport, serialLink } from "@/lib/transport/web-serial";
import { createLocalBridgeTransport } from "@/lib/transport/local-bridge";
import type { GattCharacteristic } from "@/lib/transport/vci";
import { missingBluetoothError } from "@/lib/transport/vci";

const ice = vehicleById("ice-sedan");
const truck = vehicleById("hd-class8");
const ev = vehicleById("ev-crossover");

describe("deterministic simulator", () => {
  it("answers OBD, UDS, DoIP, J1939, and J1708 reads", () => {
    expect(ice && truck && ev).toBeTruthy();
    if (!ice || !truck || !ev) {
      return;
    }
    const rpm = answerObd(ice, bytesFrom([0x01, 0x0c]), 0);
    expect(rpm[0]).toBe(0x41);
    expect(() => answerObd(ice, bytesFrom([0x04]))).toThrow(ControlledFrameRefused);
    const vin = answerUds(ice, bytesFrom([0x22, 0xf1, 0x90]));
    expect(decodeUds(vin).kind).toBe("positive");
    const blocked = answerUds(ice, bytesFrom([0x2e, 0xf1, 0x90, 0x41]));
    expect(decodeUds(blocked)).toMatchObject({ kind: "negative", nrc: 0x22 });
    const identified = decodeDoip(answerDoip(ev, vehicleIdRequest()));
    expect(decodeVinFromIdentification(identified)).toBe(ev.vin);
    const activation = decodeDoip(answerDoip(ev, routingRequest(0xe0)));
    expect(activation.payload[4]).not.toBe(0x10);
    const request = pgnRequestFrame(PGN.eec1);
    const [reply] = answerJ1939(truck, request.id, request.data, 0);
    expect(reply && decodeEec1Rpm(reply.data)).toBeCloseTo(650);
    const broadcast = j1939Broadcast(truck, 0);
    expect(decodeCcvsSpeed(broadcast[2]?.data ?? new Uint8Array())).toBe(0);
    const j1708 = decodeJ1708(answerJ1708(truck, 0));
    expect(j1708.checksumValid).toBe(true);
    expect(scaleEngineSpeed(j1708.parameters[0]?.data ?? new Uint8Array())).toBeCloseTo(650);
    const scan = readOnlyScan(truck, 0);
    expect(scan.emittedFrames).toEqual([]);
    expect(scan.readOnly).toBe(true);
  });
});

function vehicleIdRequest(): Uint8Array {
  const payload = new Uint8Array(8);
  payload[0] = DOIP.version;
  payload[1] = DOIP.version ^ 0xff;
  payload[2] = 0x00;
  payload[3] = 0x01;
  return payload;
}

function routingRequest(type: number): Uint8Array {
  const payload = new Uint8Array(8 + 7);
  payload[0] = 0x02;
  payload[1] = 0xfd;
  payload[2] = 0x00;
  payload[3] = 0x05;
  payload[7] = 7;
  payload[8] = 0x0e;
  payload[9] = 0x00;
  payload[10] = type;
  return payload;
}

describe("browser and bridge transports", () => {
  it("chunks BLE writes and refuses to invent a Bluetooth adapter", async () => {
    expect(chunkUtf8("ATZ\r", 3).length).toBeGreaterThan(1);
    const transport = createWebBluetoothTransport(() => undefined);
    await expect(transport.connect()).rejects.toThrow(missingBluetoothError().message);
    const writes: string[] = [];
    const listeners: Array<(event: Event) => void> = [];
    const characteristic: GattCharacteristic = {
      uuid: "fff1",
      properties: { write: true, notify: true },
      async startNotifications() {
        return undefined;
      },
      async writeValue(value: Uint8Array) {
        const bytes = Uint8Array.from(value);
        writes.push(new TextDecoder().decode(bytes));
        const response = new TextEncoder().encode("OK\r>");
        const event = { target: { value: new DataView(response.buffer) } } as unknown as Event;
        for (const listener of listeners) {
          listener(event);
        }
      },
      addEventListener(_type, listener) {
        listeners.push(listener);
      },
      removeEventListener(_type, listener) {
        const index = listeners.indexOf(listener);
        if (index >= 0) {
          listeners.splice(index, 1);
        }
      },
    };
    const link = characteristicLink(characteristic, characteristic);
    const reply = await link.transact(new TextEncoder().encode("ATE0\r"));
    expect(new TextDecoder().decode(reply)).toContain("OK");
    expect(writes.join("")).toContain("ATE0");
    expect(listeners).toHaveLength(0);
  });

  it("talks to a serial double and a local bridge without enabling gateway unlock", async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const readable = new ReadableStream<Uint8Array>({
      start(control) {
        controller = control;
      },
    });
    const writable = new WritableStream<Uint8Array>({
      write(chunk) {
        const text = new TextDecoder().decode(chunk);
        const reply = text.startsWith("ATZ") ? "ELM327 v1.5\r>" : text.startsWith("AT") ? "OK\r>" : "41 0C 0C 00\r>";
        controller.enqueue(new TextEncoder().encode(reply));
      },
    });
    const link = serialLink(readable, writable);
    const banner = new TextDecoder().decode(await link.transact(new TextEncoder().encode("ATZ\r")));
    expect(banner).toContain("ELM");
    const serial = createWebSerialTransport(() => undefined);
    await expect(serial.connect()).rejects.toThrow(/Web Serial/);

    const bridge = normalizeBridge({ name: "Shop bridge", transports: ["j2534", "rp1210", "wifi-tcp"], sgwUnlock: true, flashing: true });
    expect(bridge.sgwUnlock).toBe(false);
    expect(bridge.flashing).toBe(true);
    const transport = createLocalBridgeTransport("http://127.0.0.1:27110", async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/capabilities")) {
        return Response.json({ name: "Shop bridge", transports: ["rp1210"], sgwUnlock: true, scopeProbe: false });
      }
      return Response.json({ hex: "410c0c00" });
    });
    await transport.connect();
    const payload = await transport.request(bytesFrom([0x01, 0x0c]));
    expect([...payload]).toEqual([0x41, 0x0c, 0x0c, 0x00]);
    await expect(transport.commitControlled(bytesFrom([0x31, 0x01, 0x10, 0x00]), null)).rejects.toThrow(/permit/);
  });
});
