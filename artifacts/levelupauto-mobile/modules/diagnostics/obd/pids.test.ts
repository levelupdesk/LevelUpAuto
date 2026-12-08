import assert from "node:assert/strict";
import { test } from "node:test";

import { PID, decodeMode01, decodePidValue } from "./pids";

test("decodes engine RPM from a spaced ELM line", () => {
  const reading = decodeMode01("41 0C 1A F8");
  assert.ok(reading);
  assert.equal(reading.pid, PID.rpm);
  assert.equal(reading.value, (0x1a * 256 + 0xf8) / 4);
});

test("decodes coolant temperature as Celsius with the -40 offset", () => {
  const reading = decodeMode01("410578");
  assert.ok(reading);
  assert.equal(reading.value, 0x78 - 40);
});

test("decodes vehicle speed in kilometers per hour", () => {
  const reading = decodeMode01("41 0D 32\r>");
  assert.ok(reading);
  assert.equal(reading.value, 50);
});

test("decodes fuel level as a percent of 255", () => {
  const reading = decodeMode01("41 2F 80");
  assert.ok(reading);
  assert.equal(reading.value, (0x80 * 100) / 255);
});

test("decodes control-module voltage", () => {
  const reading = decodeMode01("41 42 33 90");
  assert.ok(reading);
  assert.equal(reading.value, (0x33 * 256 + 0x90) / 1000);
});

test("ignores searching text and returns null when the adapter has no data", () => {
  assert.equal(decodeMode01("SEARCHING...\rNO DATA\r>"), null);
});

test("rejects a short RPM payload", () => {
  assert.equal(decodePidValue(PID.rpm, [0x1a]), null);
});
