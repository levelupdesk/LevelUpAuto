import assert from "node:assert/strict";
import { test } from "node:test";

import { DEFAULT_THRESHOLDS } from "../alerts/thresholds";
import type { VehicleSample } from "../types";
import { runAlertCycle, type AlertCycleState } from "./runAlertCycle";

function sample(overrides: Partial<VehicleSample> = {}): VehicleSample {
  return {
    capturedAt: "2026-12-08T12:00:00.000Z",
    sourceId: "demo",
    rpm: 900,
    speedKph: 0,
    coolantTempC: 90,
    batteryVoltageV: 14,
    fuelLevelPercent: 50,
    storedCodes: [],
    pendingCodes: [],
    ...overrides,
  };
}

test("a background cycle records a new fault once and keeps later history", () => {
  const initial: AlertCycleState = {
    thresholds: DEFAULT_THRESHOLDS,
    previous: null,
    knownCodes: [],
    history: [],
  };
  const fault = {
    code: "P0562",
    description: "System voltage is low.",
    severity: "critical" as const,
    status: "stored" as const,
  };
  const first = runAlertCycle(initial, sample({ storedCodes: [fault], batteryVoltageV: 11.2 }));
  assert.equal(first.alerts.length, 2);
  assert.equal(first.state.history.length, 2);

  const second = runAlertCycle(
    first.state,
    sample({
      capturedAt: "2026-12-08T12:00:05.000Z",
      storedCodes: [fault],
      batteryVoltageV: 11.1,
    }),
  );
  assert.equal(second.alerts.length, 0);
  assert.equal(second.state.history.length, 2);
});
