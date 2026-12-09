import { describeDtc } from "@/modules/diagnostics/obd/dtc";
import type { FaultCode, VehicleSample } from "@/modules/diagnostics/types";

export type DemoPhase = "parked" | "driving" | "fault";

const DRIVE_TICKS = 12;

function fault(code: string, status: FaultCode["status"]): FaultCode {
  return { code, status, ...describeDtc(code) };
}

export function sampleForPhase(phase: DemoPhase, tick: number, capturedAt: string): VehicleSample {
  const wobble = Math.sin(tick / 2) * 35;
  if (phase === "driving") {
    return {
      capturedAt,
      sourceId: "demo",
      rpm: 1680 + wobble,
      speedKph: Math.min(72, 8 + tick * 6),
      coolantTempC: 96,
      batteryVoltageV: 14.1,
      fuelLevelPercent: 58,
      storedCodes: [],
      pendingCodes: [],
    };
  }
  if (phase === "fault") {
    return {
      capturedAt,
      sourceId: "demo",
      rpm: 760 + wobble / 4,
      speedKph: 0,
      coolantTempC: 118,
      batteryVoltageV: 11.4,
      fuelLevelPercent: 40,
      storedCodes: [fault("P0217", "stored"), fault("P0562", "stored")],
      pendingCodes: [fault("P0300", "pending")],
    };
  }
  return {
    capturedAt,
    sourceId: "demo",
    rpm: 820 + wobble,
    speedKph: 0,
    coolantTempC: 91,
    batteryVoltageV: 13.9,
    fuelLevelPercent: 62,
    storedCodes: [],
    pendingCodes: [],
  };
}

export class DemoVehicleSource {
  phase: DemoPhase = "parked";
  private timer: ReturnType<typeof setInterval> | null = null;
  private tick = 0;
  private listener: ((sample: VehicleSample) => void) | null = null;

  setPhase(phase: DemoPhase): void {
    this.phase = phase;
    this.tick = 0;
    this.emit();
  }

  async start(listener: (sample: VehicleSample) => void): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.listener = listener;
    this.emit();
    this.timer = setInterval(() => {
      this.tick += 1;
      if (this.phase === "driving" && this.tick >= DRIVE_TICKS) {
        this.phase = "parked";
        this.tick = 0;
      }
      this.emit();
    }, 1000);
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.listener = null;
  }

  private emit(): void {
    if (!this.listener) return;
    this.listener(sampleForPhase(this.phase, this.tick, new Date().toISOString()));
  }
}
