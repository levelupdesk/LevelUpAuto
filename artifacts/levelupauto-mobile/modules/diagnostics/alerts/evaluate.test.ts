import assert from "node:assert/strict";
import { test } from "node:test";

import { isVehicleMoving } from "../safety";
import type { VehicleSample } from "../types";
import { DEFAULT_THRESHOLDS } from "./thresholds";
import { evaluateAlerts, glanceableStatus } from "./evaluate";

function sample(overrides: Partial<VehicleSample> = {}): VehicleSample {
  return {
    capturedAt: "2026-12-08T12:00:00.000Z",
    sourceId: "demo",
    rpm: 800,
    speedKph: 0,
    coolantTempC: 90,
    batteryVoltageV: 13.8,
    fuelLevelPercent: 60,
    storedCodes: [],
    pendingCodes: [],
    ...overrides,
  };
}

test("alerts once when coolant crosses the threshold", () => {
  const thresholds = { ...DEFAULT_THRESHOLDS, maxCoolantTempC: 110 };
  const first = evaluateAlerts({
    sample: sample({ coolantTempC: 109 }),
    previous: sample({ capturedAt: "2026-12-08T11:59:00.000Z", coolantTempC: 100 }),
    thresholds,
    knownCodes: new Set(),
  });
  assert.equal(first.alerts.length, 0);

  const crossed = evaluateAlerts({
    sample: sample({ capturedAt: "2026-12-08T12:01:00.000Z", coolantTempC: 111 }),
    previous: sample({ coolantTempC: 109 }),
    thresholds,
    knownCodes: new Set(),
  });
  assert.equal(crossed.alerts.length, 1);
  assert.equal(crossed.alerts[0]?.kind, "coolant");
  assert.equal(crossed.alerts[0]?.severity, "critical");

  const stillHot = evaluateAlerts({
    sample: sample({ capturedAt: "2026-12-08T12:02:00.000Z", coolantTempC: 116 }),
    previous: sample({ capturedAt: "2026-12-08T12:01:00.000Z", coolantTempC: 111 }),
    thresholds,
    knownCodes: new Set(),
  });
  assert.equal(stillHot.alerts.length, 0);
});

test("alerts when battery voltage falls to the threshold and not on every later sample", () => {
  const thresholds = { ...DEFAULT_THRESHOLDS, minBatteryVoltageV: 11.8 };
  const crossed = evaluateAlerts({
    sample: sample({ batteryVoltageV: 11.5 }),
    previous: sample({ batteryVoltageV: 12.6 }),
    thresholds,
    knownCodes: new Set(),
  });
  assert.equal(crossed.alerts[0]?.kind, "battery");

  const stillLow = evaluateAlerts({
    sample: sample({ capturedAt: "2026-12-08T12:05:00.000Z", batteryVoltageV: 11.4 }),
    previous: sample({ batteryVoltageV: 11.5 }),
    thresholds,
    knownCodes: new Set(),
  });
  assert.equal(stillLow.alerts.length, 0);
});

test("alerts on a new fault code once and remembers it", () => {
  const fault = {
    code: "P0420",
    description: "Catalyst efficiency is below the threshold, bank 1.",
    severity: "warning" as const,
    status: "stored" as const,
  };
  const first = evaluateAlerts({
    sample: sample({ storedCodes: [fault] }),
    previous: sample(),
    thresholds: DEFAULT_THRESHOLDS,
    knownCodes: new Set(),
  });
  assert.equal(first.alerts.length, 1);
  assert.equal(first.alerts[0]?.code, "P0420");
  assert.ok(first.knownCodes.includes("P0420"));

  const again = evaluateAlerts({
    sample: sample({ capturedAt: "2026-12-08T12:10:00.000Z", storedCodes: [fault] }),
    previous: sample({ storedCodes: [fault] }),
    thresholds: DEFAULT_THRESHOLDS,
    knownCodes: new Set(first.knownCodes),
  });
  assert.equal(again.alerts.length, 0);
});

test("glanceable status prefers an overheat label and treats motion separately", () => {
  const hot = glanceableStatus(
    sample({ coolantTempC: 120, speedKph: 40 }),
    DEFAULT_THRESHOLDS,
  );
  assert.equal(hot.label, "Hot");
  assert.equal(hot.severity, "critical");
  assert.equal(isVehicleMoving(40), true);
  assert.equal(isVehicleMoving(0), false);
  assert.equal(isVehicleMoving(null), false);
});
