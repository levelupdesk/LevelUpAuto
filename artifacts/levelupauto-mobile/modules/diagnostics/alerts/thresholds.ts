import type { Thresholds } from "@/modules/diagnostics/types";

export const DEFAULT_THRESHOLDS: Thresholds = {
  maxCoolantTempC: 110,
  minBatteryVoltageV: 11.8,
};

export function clampThresholds(input: Thresholds): Thresholds {
  return {
    maxCoolantTempC: clamp(input.maxCoolantTempC, 90, 125),
    minBatteryVoltageV: roundTenth(clamp(input.minBatteryVoltageV, 10.5, 12.8)),
  };
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundTenth(value: number): number {
  return Math.round(value * 10) / 10;
}
