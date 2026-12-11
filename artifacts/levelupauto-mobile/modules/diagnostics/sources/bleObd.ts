import { DiagnosticsError } from "@/modules/diagnostics/errors";
import { createLogger } from "@/modules/diagnostics/logging";
import { PID, decodeMode01 } from "@/modules/diagnostics/obd/pids";
import { parseDtcResponse } from "@/modules/diagnostics/obd/dtc";
import type { VehicleSample } from "@/modules/diagnostics/types";

import { decodeBase64Ascii, encodeAsciiBase64 } from "./base64";
import type { BleScanDevice, ObdRadio } from "./radio";

const logger = createLogger("ble");

type BleCharacteristic = {
  uuid: string;
  serviceUUID: string;
  isNotifiable: boolean;
  isIndicatable: boolean;
  isWritableWithResponse: boolean;
  isWritableWithoutResponse: boolean;
};

type BleService = {
  uuid: string;
  characteristics(): Promise<BleCharacteristic[]>;
};

type BleDevice = {
  id: string;
  name: string | null;
  localName: string | null;
  discoverAllServicesAndCharacteristics(): Promise<BleDevice>;
  services(): Promise<BleService[]>;
  monitorCharacteristicForService(
    serviceUUID: string,
    characteristicUUID: string,
    listener: (error: Error | null, characteristic: { value: string | null } | null) => void,
  ): { remove: () => void };
  writeCharacteristicWithResponseForService(
    serviceUUID: string,
    characteristicUUID: string,
    value: string,
  ): Promise<unknown>;
  writeCharacteristicWithoutResponseForService(
    serviceUUID: string,
    characteristicUUID: string,
    value: string,
  ): Promise<unknown>;
  cancelConnection(): Promise<BleDevice>;
};

type BleManagerInstance = {
  onStateChange(listener: (state: string) => void, emitCurrent?: boolean): { remove: () => void };
  startDeviceScan(
    uuids: string[] | null,
    options: { allowDuplicates: boolean } | null,
    listener: (error: Error | null, device: BleDevice | null) => void,
  ): void;
  stopDeviceScan(): void;
  connectToDevice(id: string, options?: { timeout?: number }): Promise<BleDevice>;
  destroy(): void;
};

type BleModule = {
  BleManager: new () => BleManagerInstance;
};

function loadBleModule(): BleModule | null {
  try {
    // Loaded only on iOS and Android. Expo Go does not include this native module.
    return require("react-native-ble-plx") as BleModule;
  } catch (error) {
    logger.info("bluetooth module unavailable", {
      reason: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}

const POLL_COMMANDS = ["010C", "010D", "0105", "0142", "012F"] as const;

function emptySample(): VehicleSample {
  return {
    capturedAt: new Date().toISOString(),
    sourceId: "ble",
    rpm: null,
    speedKph: null,
    coolantTempC: null,
    batteryVoltageV: null,
    fuelLevelPercent: null,
    storedCodes: [],
    pendingCodes: [],
  };
}

/**
 * ELM327-compatible BLE adapter. Commands are ASCII terminated with CR.
 * The common cheap adapters notify on FFF1 and accept writes on FFF1 or FFF2.
 * Any writable + notifiable pair is accepted after discovery.
 */
export class BleObdSource implements ObdRadio {
  readonly available: boolean;
  private manager: BleManagerInstance | null = null;
  private device: BleDevice | null = null;
  private subscription: { remove: () => void } | null = null;
  private serviceUUID: string | null = null;
  private notifyUUID: string | null = null;
  private writeUUID: string | null = null;
  private writeWithResponse = true;
  private buffer = "";
  private waiter: ((value: string) => void) | null = null;
  private polling = false;
  private sample = emptySample();
  private onSample: ((sample: VehicleSample) => void) | null = null;

  constructor() {
    const loaded = loadBleModule();
    let manager: BleManagerInstance | null = null;
    if (loaded) {
      try {
        manager = new loaded.BleManager();
      } catch (error) {
        logger.warn("bluetooth manager failed to start", {
          reason: error instanceof Error ? error.name : "unknown",
        });
      }
    }
    this.manager = manager;
    this.available = manager != null;
  }

  async prepare(): Promise<"ready" | "unavailable" | "powered_off"> {
    const manager = this.manager;
    if (!manager) return "unavailable";
    const state = await new Promise<string>((resolve) => {
      const subscription = manager.onStateChange((next) => {
        subscription.remove();
        resolve(next);
      }, true);
    });
    if (state !== "PoweredOn") return "powered_off";
    return "ready";
  }

  async scan(onDevice: (device: BleScanDevice) => void): Promise<void> {
    if (!this.manager) {
      throw new DiagnosticsError(
        "Bluetooth diagnostics need a development or store build. Demo mode is active.",
        "ble_unavailable",
      );
    }
    const ready = await this.prepare();
    if (ready === "powered_off") {
      throw new DiagnosticsError("Turn Bluetooth on to scan for an OBD-II adapter.", "bluetooth_off");
    }
    const seen = new Set<string>();
    logger.info("scan started");
    this.manager.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
      if (error || !device || seen.has(device.id)) return;
      seen.add(device.id);
      onDevice({ id: device.id, label: device.localName || device.name || "OBD adapter" });
    });
    await delay(8000);
    this.manager.stopDeviceScan();
    logger.info("scan finished", { count: seen.size });
  }

  async connect(deviceId: string, onSample: (sample: VehicleSample) => void): Promise<void> {
    if (!this.manager) {
      throw new DiagnosticsError(
        "Bluetooth diagnostics need a development or store build. Demo mode is active.",
        "ble_unavailable",
      );
    }
    this.onSample = onSample;
    this.sample = emptySample();
    try {
      this.manager.stopDeviceScan();
      const device = await this.manager.connectToDevice(deviceId, { timeout: 10000 });
      this.device = await device.discoverAllServicesAndCharacteristics();
      await this.bindCharacteristics(this.device);
      this.subscription = this.device.monitorCharacteristicForService(
        this.serviceUUID ?? "",
        this.notifyUUID ?? "",
        (error, characteristic) => {
          if (error || !characteristic?.value) return;
          this.pushText(decodeBase64Ascii(characteristic.value));
        },
      );
      await this.initializeAdapter();
      this.polling = true;
      void this.poll();
      logger.info("adapter connected");
    } catch (error) {
      await this.disconnect();
      throw new DiagnosticsError(
        "Could not read that adapter. Confirm it is an ELM327-compatible OBD-II device and try again.",
        "ble_connect_failed",
        { cause: error },
      );
    }
  }

  async disconnect(): Promise<void> {
    this.polling = false;
    this.waiter = null;
    this.buffer = "";
    this.subscription?.remove();
    this.subscription = null;
    try {
      this.manager?.stopDeviceScan();
      await this.device?.cancelConnection();
    } catch {
      // The radio may already be gone.
    }
    this.device = null;
    this.onSample = null;
  }

  private async bindCharacteristics(device: BleDevice): Promise<void> {
    const services = await device.services();
    const ranked = [...services].sort((left, right) => scoreService(right.uuid) - scoreService(left.uuid));
    for (const service of ranked) {
      const characteristics = await service.characteristics();
      const notify = characteristics.find((item) => item.isNotifiable || item.isIndicatable);
      const write =
        characteristics.find((item) => item.isWritableWithResponse || item.isWritableWithoutResponse) ??
        notify;
      if (!notify || !write) continue;
      this.serviceUUID = service.uuid;
      this.notifyUUID = notify.uuid;
      this.writeUUID = write.uuid;
      this.writeWithResponse = write.isWritableWithResponse;
      return;
    }
    throw new DiagnosticsError("This adapter has no readable diagnostic channel.", "ble_connect_failed");
  }

  private async initializeAdapter(): Promise<void> {
    for (const command of ["ATZ", "ATE0", "ATL0", "ATS0", "ATH0", "ATSP0"]) {
      await this.exchange(command, command === "ATZ" ? 4000 : 1500);
    }
  }

  private async poll(): Promise<void> {
    let index = 0;
    while (this.polling) {
      const command = POLL_COMMANDS[index % POLL_COMMANDS.length] ?? "010C";
      index += 1;
      try {
        const raw = await this.exchange(command, 1500);
        this.applyPid(raw);
        if (index % POLL_COMMANDS.length === 0) {
          const stored = await this.exchange("03", 2000);
          const pending = await this.exchange("07", 2000);
          this.sample.storedCodes = parseDtcResponse(stored, "stored");
          this.sample.pendingCodes = parseDtcResponse(pending, "pending");
        }
        this.emit();
      } catch (error) {
        logger.warn("poll missed a response", {
          reason: error instanceof Error ? error.name : "unknown",
        });
      }
      await delay(200);
    }
  }

  private applyPid(raw: string): void {
    const decoded = decodeMode01(raw);
    if (!decoded) return;
    if (decoded.pid === PID.rpm) this.sample.rpm = decoded.value;
    if (decoded.pid === PID.speed) this.sample.speedKph = decoded.value;
    if (decoded.pid === PID.coolant) this.sample.coolantTempC = decoded.value;
    if (decoded.pid === PID.voltage) this.sample.batteryVoltageV = decoded.value;
    if (decoded.pid === PID.fuel) this.sample.fuelLevelPercent = decoded.value;
  }

  private emit(): void {
    this.sample = { ...this.sample, capturedAt: new Date().toISOString() };
    this.onSample?.({
      ...this.sample,
      storedCodes: [...this.sample.storedCodes],
      pendingCodes: [...this.sample.pendingCodes],
    });
  }

  private pushText(text: string): void {
    this.buffer += text;
    if (!this.buffer.includes(">")) return;
    const payload = this.buffer;
    this.buffer = "";
    const waiter = this.waiter;
    this.waiter = null;
    waiter?.(payload);
  }

  private async exchange(command: string, timeoutMs: number): Promise<string> {
    if (!this.device || !this.serviceUUID || !this.writeUUID) {
      throw new DiagnosticsError("The adapter is not connected.", "not_connected");
    }
    const response = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = null;
        reject(new DiagnosticsError("The adapter did not answer in time.", "ble_timeout"));
      }, timeoutMs);
      this.waiter = (value) => {
        clearTimeout(timer);
        resolve(value);
      };
    });
    const payload = encodeAsciiBase64(`${command}\r`);
    if (this.writeWithResponse) {
      await this.device.writeCharacteristicWithResponseForService(
        this.serviceUUID,
        this.writeUUID,
        payload,
      );
    } else {
      await this.device.writeCharacteristicWithoutResponseForService(
        this.serviceUUID,
        this.writeUUID,
        payload,
      );
    }
    return response;
  }
}

function scoreService(uuid: string): number {
  const normalized = uuid.toLowerCase();
  if (normalized.includes("fff0")) return 3;
  if (normalized.includes("ffe0")) return 2;
  if (normalized.includes("6e400001")) return 2;
  return 0;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
