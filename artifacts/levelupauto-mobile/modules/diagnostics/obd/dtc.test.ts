import assert from "node:assert/strict";
import { test } from "node:test";

import { decodeDtcBytes, describeDtc, parseDtcResponse } from "./dtc";

test("decodes the SAE prefix and digits from two bytes", () => {
  assert.equal(decodeDtcBytes(0x01, 0x33), "P0133");
  assert.equal(decodeDtcBytes(0x41, 0x23), "C0123");
  assert.equal(decodeDtcBytes(0x92, 0x34), "B1234");
  assert.equal(decodeDtcBytes(0xc1, 0x00), "U0100");
});

test("reads a stored code and stops at the zero padding", () => {
  const faults = parseDtcResponse("43 01 33 00 00", "stored");
  assert.equal(faults.length, 1);
  assert.equal(faults[0]?.code, "P0133");
  assert.equal(faults[0]?.status, "stored");
  assert.match(faults[0]?.description ?? "", /oxygen sensor/i);
});

test("reads a CAN frame that includes a count byte", () => {
  const faults = parseDtcResponse("43 02 01 33 04 20", "stored");
  assert.deepEqual(
    faults.map((fault) => fault.code),
    ["P0133", "P0420"],
  );
});

test("reads a pending misfire and marks it critical", () => {
  const faults = parseDtcResponse("47 03 00", "pending");
  assert.equal(faults.length, 1);
  assert.equal(faults[0]?.code, "P0300");
  assert.equal(faults[0]?.status, "pending");
  assert.equal(faults[0]?.severity, "critical");
});

test("describes an unknown code without inventing a repair", () => {
  const described = describeDtc("P0999");
  assert.equal(described.severity, "warning");
  assert.match(described.description, /P0999/);
  assert.match(described.description, /does not say which part/i);
});
