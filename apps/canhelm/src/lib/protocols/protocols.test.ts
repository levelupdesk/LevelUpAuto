import { describe, expect, it } from "vitest";
import { bytesFrom, toHex } from "@/lib/bytes";
import { dlcToLength, lengthToDlc, packCanFrame, unpackCanFrame } from "@/lib/protocols/canfd";
import { decodeDoip, decodeDiagnosticMessage, decodeVinFromIdentification, encodeDiagnosticMessage, encodeDoip, encodeRoutingActivation, vehicleIdentificationRequest } from "@/lib/protocols/doip";
import { elmInitCommands, parseElmResponse, payloadIsControlled } from "@/lib/protocols/elm";
import { decodeJ1708, encodeEngineSpeed, encodeJ1708, encodeRoadSpeedKph, j1708Checksum, scaleEngineSpeed, scaleRoadSpeedKph } from "@/lib/protocols/j1708";
import { decodeCcvsSpeed, decodeDm1, decodeEec1Rpm, decodeEt1Coolant, decodeJ1939Id, encodeCcvs, encodeDm1, encodeEec1, encodeEt1, encodeJ1939Id, idForPgn, j1939Pgn, PGN } from "@/lib/protocols/j1939";
import { decodeObdPayload, decodeDtc, decodeVinResponse, encodeDtc, encodeObdCanFrame, encodeVinResponse, obdPayloadIsWrite, pidById } from "@/lib/protocols/obdii";
import { decodeFlowControl, encodeFlowControl, reassembleIsoTp, segmentIsoTp } from "@/lib/protocols/isotp";
import { decodeUds, encodeReadDid, encodeRoutineStart, negativeResponse, udsRequestIsWrite } from "@/lib/protocols/uds";

describe("OBD-II and ISO-TP", () => {
  it("encodes a mode 01 PID request as a classic single frame", () => {
    expect(toHex(encodeObdCanFrame(0x01, 0x0c))).toBe("02010c0000000000");
  });

  it("round-trips a multi-frame VIN", () => {
    const vin = "CANHELMICE0000001";
    const payload = encodeVinResponse(vin);
    const segmented = segmentIsoTp(payload);
    expect(segmented.flowControlRequired).toBe(true);
    expect(decodeVinResponse(reassembleIsoTp(segmented.frames))).toBe(vin);
  });

  it("decodes P0420 and C0035", () => {
    expect(decodeDtc(...encodeDtc("P0420"))).toBe("P0420");
    expect(decodeDtc(...encodeDtc("C0035"))).toBe("C0035");
  });

  it("scales engine speed and coolant", () => {
    const rpm = pidById(0x0c);
    const coolant = pidById(0x05);
    expect(rpm?.decode(bytesFrom([0x1a, 0xf8]))).toBeCloseTo(1726);
    expect(coolant?.decode(bytesFrom([0x82]))).toBe(90);
    expect(decodeObdPayload(encodeObdCanFrame(0x03))[0]).toBe(0x03);
  });

  it("marks clear and control modes as writes", () => {
    expect(obdPayloadIsWrite(bytesFrom([0x01, 0x0c]))).toBe(false);
    expect(obdPayloadIsWrite(bytesFrom([0x04]))).toBe(true);
    expect(obdPayloadIsWrite(bytesFrom([0x08, 0x01]))).toBe(true);
  });

  it("parses flow control separation time", () => {
    expect(decodeFlowControl(encodeFlowControl("cts", 0, 0x0a)).separationTimeMs).toBe(10);
    expect(decodeFlowControl(encodeFlowControl("wait", 0, 0xf3)).separationTimeMs).toBeCloseTo(0.3);
  });
});

describe("UDS", () => {
  it("decodes a positive identifier read and a negative response", () => {
    const positive = decodeUds(bytesFrom([0x62, 0xf1, 0x90]));
    expect(positive.kind).toBe("positive");
    const negative = decodeUds(negativeResponse(0x22, 0x31));
    expect(negative).toMatchObject({ kind: "negative", service: 0x22, nrcName: "requestOutOfRange" });
  });

  it("classifies writes fail-closed", () => {
    expect(udsRequestIsWrite(encodeReadDid(0xf190))).toBe(false);
    expect(udsRequestIsWrite(encodeRoutineStart(0x1001))).toBe(true);
    expect(udsRequestIsWrite(bytesFrom([0x2e, 0xf1, 0x90]))).toBe(true);
    expect(udsRequestIsWrite(bytesFrom([0x10, 0x02]))).toBe(true);
    expect(udsRequestIsWrite(bytesFrom([0x10, 0x03]))).toBe(false);
    expect(udsRequestIsWrite(bytesFrom([]))).toBe(true);
  });
});

describe("CAN-FD", () => {
  it("maps DLC 9-15 onto the CAN-FD lengths", () => {
    expect(dlcToLength(9)).toBe(12);
    expect(dlcToLength(15)).toBe(64);
    expect(lengthToDlc(20, true)).toBe(11);
    expect(() => lengthToDlc(9, false)).toThrow(/Classic CAN/);
  });

  it("round-trips a CAN-FD frame with bit-rate switch", () => {
    const packed = packCanFrame({ id: 0x123, extended: false, fd: true, brs: true, esi: false, data: bytesFrom("0102030405060708090a0b0c") });
    const unpacked = unpackCanFrame(packed);
    expect(unpacked.fd).toBe(true);
    expect(unpacked.brs).toBe(true);
    expect(toHex(unpacked.data)).toBe("0102030405060708090a0b0c");
    expect(() => packCanFrame({ id: 1, extended: false, fd: false, brs: true, esi: false, data: bytesFrom([1]) })).toThrow(/Bit-rate switch/);
  });
});

describe("DoIP", () => {
  it("rejects a bad version inverse and round-trips a diagnostic message", () => {
    const message = encodeDiagnosticMessage(0x0e00, 0x10e0, bytesFrom([0x22, 0xf1, 0x90]));
    const decoded = decodeDiagnosticMessage(decodeDoip(message));
    expect(decoded).toMatchObject({ source: 0x0e00, target: 0x10e0 });
    expect(toHex(decoded.userdata)).toBe("22f190");
    const broken = encodeDoip(0x0001, bytesFrom([]));
    broken[1] = 0x00;
    expect(() => decodeDoip(broken)).toThrow(/inverse/);
  });

  it("builds a vehicle identification request and routing activation", () => {
    expect(decodeDoip(vehicleIdentificationRequest()).payloadType).toBe(0x0001);
    const activation = decodeDoip(encodeRoutingActivation(0x0e00, 0x00));
    expect(activation.payloadType).toBe(0x0005);
    expect(activation.payload[2]).toBe(0x00);
  });
});

describe("J1939 and J1708", () => {
  it("decodes EEC1, ET1, CCVS, and DM1", () => {
    const id = encodeJ1939Id({ priority: 3, edp: 0, dp: 0, pf: 0xf0, ps: 0x04, sa: 0x00 });
    expect(j1939Pgn(decodeJ1939Id(id))).toBe(PGN.eec1);
    expect(decodeEec1Rpm(encodeEec1(2000))).toBeCloseTo(2000);
    expect(decodeEt1Coolant(encodeEt1(90))).toBe(90);
    expect(decodeCcvsSpeed(encodeCcvs(80))).toBeCloseTo(80);
    const dm1 = decodeDm1(encodeDm1([{ spn: 190, fmi: 1, oc: 3, cm: 0 }], { amberWarning: 1 }));
    expect(dm1.dtcs[0]).toMatchObject({ spn: 190, fmi: 1, oc: 3 });
    expect(dm1.amberWarning).toBe(1);
    expect(idForPgn(PGN.dm1, 0x00) >>> 0).toBeGreaterThan(0);
  });

  it("checks a J1708 checksum and scales speed and rpm", () => {
    const frame = encodeJ1708(128, [
      { pid: 84, data: bytesFrom([encodeRoadSpeedKph(40)]) },
      { pid: 190, data: encodeEngineSpeed(2000) },
    ]);
    const sum = [...frame].reduce((total, value) => (total + value) & 0xff, 0);
    expect(sum).toBe(0);
    expect(j1708Checksum(frame.slice(0, -1))).toBe(frame[frame.length - 1]);
    const decoded = decodeJ1708(frame);
    expect(decoded.checksumValid).toBe(true);
    expect(scaleRoadSpeedKph(decoded.parameters[0]?.data[0] ?? 0)).toBeCloseTo(40, 0);
    expect(scaleEngineSpeed(decoded.parameters[1]?.data ?? bytesFrom([]))).toBeCloseTo(2000);
  });
});

describe("ELM", () => {
  it("reassembles a headed multi-frame response and passes a bare payload through", () => {
    const headed = parseElmResponse("7E8 04 41 0C 1A F8 \r>");
    expect(headed).toMatchObject({ header: 0x7e8 });
    if ("payload" in headed) {
      expect(toHex(headed.payload)).toBe("410c1af8");
    }
    const bare = parseElmResponse("41 0C 1A F8\r>");
    if ("payload" in bare) {
      expect(toHex(bare.payload)).toBe("410c1af8");
    }
    expect(elmInitCommands()).toContain("ATSP6");
    expect(payloadIsControlled(bytesFrom([0x22, 0xf1, 0x90]))).toBe(false);
    expect(payloadIsControlled(bytesFrom([0x31, 0x01, 0x10, 0x01]))).toBe(true);
  });

  it("reads a VIN out of an identification response", () => {
    const vin = "CANHELMEV00000001";
    const encoded = encodeDoip(0x0004, bytesFrom(Array.from(vin).map((char) => char.charCodeAt(0))));
    expect(decodeVinFromIdentification(decodeDoip(encoded))).toBe(vin);
  });
});
