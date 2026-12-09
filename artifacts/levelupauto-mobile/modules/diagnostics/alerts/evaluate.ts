import type { Severity, Thresholds, VehicleAlert, VehicleSample } from "@/modules/diagnostics/types";

export type AlertEvaluation = {
  alerts: VehicleAlert[];
  knownCodes: string[];
};

const RANK: Record<Severity | "ok", number> = {
  ok: 0,
  info: 1,
  warning: 2,
  critical: 3,
};

export function evaluateAlerts(input: {
  sample: VehicleSample;
  previous: VehicleSample | null;
  thresholds: Thresholds;
  knownCodes: ReadonlySet<string>;
}): AlertEvaluation {
  const { sample, previous, thresholds, knownCodes } = input;
  const alerts: VehicleAlert[] = [];
  const nextCodes = new Set(knownCodes);

  const hot = sample.coolantTempC != null && sample.coolantTempC >= thresholds.maxCoolantTempC;
  const wasHot =
    previous?.coolantTempC != null && previous.coolantTempC >= thresholds.maxCoolantTempC;
  if (hot && !wasHot && sample.coolantTempC != null) {
    alerts.push({
      id: `coolant:${sample.capturedAt}`,
      at: sample.capturedAt,
      kind: "coolant",
      severity: "critical",
      title: "Engine temperature is high",
      detail: `Coolant is at the alert threshold. Pull over when it is safe and let the engine cool. This app cannot change engine operation.`,
    });
  }

  const low =
    sample.batteryVoltageV != null && sample.batteryVoltageV <= thresholds.minBatteryVoltageV;
  const wasLow =
    previous?.batteryVoltageV != null &&
    previous.batteryVoltageV <= thresholds.minBatteryVoltageV;
  if (low && !wasLow && sample.batteryVoltageV != null) {
    alerts.push({
      id: `battery:${sample.capturedAt}`,
      at: sample.capturedAt,
      kind: "battery",
      severity: "warning",
      title: "Battery voltage is low",
      detail: `System voltage is at or below ${thresholds.minBatteryVoltageV.toFixed(1)} V. The reading stays on this phone.`,
    });
  }

  for (const fault of [...sample.storedCodes, ...sample.pendingCodes]) {
    if (nextCodes.has(fault.code)) continue;
    nextCodes.add(fault.code);
    alerts.push({
      id: `fault:${fault.code}:${sample.capturedAt}`,
      at: sample.capturedAt,
      kind: "fault",
      severity: fault.severity,
      title: `New fault ${fault.code}`,
      detail: fault.description,
      code: fault.code,
    });
  }

  return { alerts, knownCodes: [...nextCodes] };
}

export function glanceableStatus(
  sample: VehicleSample,
  thresholds: Thresholds,
): { severity: Severity | "ok"; label: string } {
  const faults = [...sample.storedCodes, ...sample.pendingCodes];
  const hot = sample.coolantTempC != null && sample.coolantTempC >= thresholds.maxCoolantTempC;
  const low =
    sample.batteryVoltageV != null && sample.batteryVoltageV <= thresholds.minBatteryVoltageV;
  if (hot) return { severity: "critical", label: "Hot" };
  if (low) return { severity: "critical", label: "Low battery" };
  if (faults.some((fault) => fault.severity === "critical")) {
    return { severity: "critical", label: "Fault" };
  }
  if (faults.some((fault) => fault.severity === "warning")) {
    return { severity: "warning", label: "Check" };
  }
  if (faults.length > 0) return { severity: "info", label: "Notice" };
  return { severity: "ok", label: "OK" };
}

export function topFault(sample: VehicleSample) {
  const faults = [...sample.storedCodes, ...sample.pendingCodes];
  return faults.sort((left, right) => RANK[right.severity] - RANK[left.severity])[0] ?? null;
}
