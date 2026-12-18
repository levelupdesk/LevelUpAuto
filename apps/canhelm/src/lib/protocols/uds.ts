import { bytesFrom, readU16be } from "@/lib/bytes";

export const UDS_SID = {
  diagnosticSessionControl: 0x10,
  ecuReset: 0x11,
  clearDiagnosticInformation: 0x14,
  readDtcInformation: 0x19,
  readDataByIdentifier: 0x22,
  securityAccess: 0x27,
  writeDataByIdentifier: 0x2e,
  routineControl: 0x31,
  testerPresent: 0x3e,
  negativeResponse: 0x7f,
} as const;

export const NRC: Record<number, string> = {
  0x10: "generalReject",
  0x11: "serviceNotSupported",
  0x12: "subFunctionNotSupported",
  0x13: "incorrectMessageLength",
  0x22: "conditionsNotCorrect",
  0x31: "requestOutOfRange",
  0x33: "securityAccessDenied",
  0x35: "invalidKey",
  0x72: "generalProgrammingFailure",
  0x7e: "subFunctionNotSupportedInActiveSession",
  0x7f: "serviceNotSupportedInActiveSession",
};

export type UdsMessage =
  | { kind: "positive"; service: number; payload: Uint8Array }
  | { kind: "negative"; service: number; nrc: number; nrcName: string };

export function encodeUds(service: number, payload: readonly number[] = []): Uint8Array {
  return bytesFrom([service, ...payload]);
}

export function decodeUds(data: Uint8Array): UdsMessage {
  const sid = data[0];
  if (sid === undefined) {
    throw new Error("Empty UDS message");
  }
  if (sid !== UDS_SID.negativeResponse && sid < 0x40) {
    throw new Error("UDS response service id is not a positive response");
  }
  if (sid === UDS_SID.negativeResponse) {
    const service = data[1] ?? 0;
    const nrc = data[2] ?? 0;
    return { kind: "negative", service, nrc, nrcName: NRC[nrc] ?? "unknown" };
  }
  return { kind: "positive", service: sid - 0x40, payload: data.slice(1) };
}

export function negativeResponse(service: number, nrc: number): Uint8Array {
  return encodeUds(UDS_SID.negativeResponse, [service, nrc]);
}

export function udsRequestIsWrite(payload: Uint8Array): boolean {
  if (payload.length === 0) {
    return true;
  }
  const sid = payload[0] ?? 0;
  if (sid === UDS_SID.diagnosticSessionControl) {
    const session = payload[1];
    return session !== 0x01 && session !== 0x03;
  }
  if (sid === UDS_SID.testerPresent || sid === UDS_SID.readDtcInformation || sid === UDS_SID.readDataByIdentifier) {
    return false;
  }
  if (sid === UDS_SID.routineControl) {
    return payload[1] !== 0x03;
  }
  return true;
}

export function encodeReadDid(did: number): Uint8Array {
  return encodeUds(UDS_SID.readDataByIdentifier, [(did >> 8) & 0xff, did & 0xff]);
}

export function decodeReadDid(message: UdsMessage): { did: number; data: Uint8Array } {
  if (message.kind !== "positive" || message.service !== UDS_SID.readDataByIdentifier) {
    throw new Error("Not a ReadDataByIdentifier response");
  }
  return { did: readU16be(message.payload, 0), data: message.payload.slice(2) };
}

export function encodeRoutineStart(routineId: number): Uint8Array {
  return encodeUds(UDS_SID.routineControl, [0x01, (routineId >> 8) & 0xff, routineId & 0xff]);
}

export interface UdsDtcRecord {
  code: number;
  status: number;
}

export function encodeReadDtcByStatus(mask = 0xff): Uint8Array {
  return encodeUds(UDS_SID.readDtcInformation, [0x02, mask]);
}

export function decodeDtcInformation(message: UdsMessage): UdsDtcRecord[] {
  if (message.kind !== "positive" || message.service !== UDS_SID.readDtcInformation) {
    throw new Error("Not a DTC information response");
  }
  const records: UdsDtcRecord[] = [];
  const body = message.payload.slice(1);
  for (let i = 0; i + 3 < body.length; i += 4) {
    const a = body[i] ?? 0;
    const b = body[i + 1] ?? 0;
    const c = body[i + 2] ?? 0;
    const status = body[i + 3] ?? 0;
    records.push({ code: (a << 16) | (b << 8) | c, status });
  }
  return records;
}
