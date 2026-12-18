import { bytesFrom, readU16be, readU32be } from "@/lib/bytes";

export const DOIP = {
  version: 0x02,
  vehicleIdentificationRequest: 0x0001,
  vehicleIdentificationResponse: 0x0004,
  routingActivationRequest: 0x0005,
  routingActivationResponse: 0x0006,
  aliveCheckRequest: 0x0007,
  aliveCheckResponse: 0x0008,
  diagnosticMessage: 0x8001,
  diagnosticAck: 0x8002,
  diagnosticNack: 0x8003,
} as const;

export const ROUTING_SUCCESS = 0x10;
export const ROUTING_UNSUPPORTED_TYPE = 0x06;

export interface DoipMessage {
  version: number;
  payloadType: number;
  payload: Uint8Array;
}

export interface DoipDiagnostic {
  source: number;
  target: number;
  userdata: Uint8Array;
}

export function encodeDoip(payloadType: number, payload: Uint8Array, version = DOIP.version): Uint8Array {
  const out = new Uint8Array(8 + payload.length);
  out[0] = version;
  out[1] = version ^ 0xff;
  out[2] = (payloadType >> 8) & 0xff;
  out[3] = payloadType & 0xff;
  out[4] = (payload.length >>> 24) & 0xff;
  out[5] = (payload.length >>> 16) & 0xff;
  out[6] = (payload.length >>> 8) & 0xff;
  out[7] = payload.length & 0xff;
  out.set(payload, 8);
  return out;
}

export function decodeDoip(buffer: Uint8Array): DoipMessage {
  if (buffer.length < 8) {
    throw new Error("Truncated DoIP header");
  }
  const version = buffer[0] ?? 0;
  const inverse = buffer[1] ?? 0;
  if ((version ^ 0xff) !== inverse) {
    throw new Error("DoIP version inverse mismatch");
  }
  const payloadType = readU16be(buffer, 2);
  const length = readU32be(buffer, 4);
  if (buffer.length < 8 + length) {
    throw new Error("Truncated DoIP payload");
  }
  return { version, payloadType, payload: buffer.slice(8, 8 + length) };
}

export function encodeRoutingActivation(source: number, activationType = 0x00): Uint8Array {
  const payload = new Uint8Array(7);
  payload[0] = (source >> 8) & 0xff;
  payload[1] = source & 0xff;
  payload[2] = activationType;
  return encodeDoip(DOIP.routingActivationRequest, payload);
}

export function encodeRoutingActivationResponse(source: number, logical: number, code: number): Uint8Array {
  const payload = new Uint8Array(9);
  payload[0] = (source >> 8) & 0xff;
  payload[1] = source & 0xff;
  payload[2] = (logical >> 8) & 0xff;
  payload[3] = logical & 0xff;
  payload[4] = code;
  return encodeDoip(DOIP.routingActivationResponse, payload);
}

export function encodeDiagnosticMessage(source: number, target: number, userdata: Uint8Array): Uint8Array {
  const payload = new Uint8Array(4 + userdata.length);
  payload[0] = (source >> 8) & 0xff;
  payload[1] = source & 0xff;
  payload[2] = (target >> 8) & 0xff;
  payload[3] = target & 0xff;
  payload.set(userdata, 4);
  return encodeDoip(DOIP.diagnosticMessage, payload);
}

export function decodeDiagnosticMessage(message: DoipMessage): DoipDiagnostic {
  if (message.payloadType !== DOIP.diagnosticMessage) {
    throw new Error("Not a DoIP diagnostic message");
  }
  if (message.payload.length < 4) {
    throw new Error("Truncated diagnostic message");
  }
  return {
    source: readU16be(message.payload, 0),
    target: readU16be(message.payload, 2),
    userdata: message.payload.slice(4),
  };
}

export function encodeVehicleIdentificationResponse(vin: string, logical: number): Uint8Array {
  if (vin.length !== 17) {
    throw new Error("VIN must be 17 characters");
  }
  const payload = new Uint8Array(17 + 2 + 6 + 6 + 1);
  for (let i = 0; i < 17; i += 1) {
    payload[i] = vin.charCodeAt(i);
  }
  payload[17] = (logical >> 8) & 0xff;
  payload[18] = logical & 0xff;
  payload[32] = 0x00;
  return encodeDoip(DOIP.vehicleIdentificationResponse, payload);
}

export function decodeVinFromIdentification(message: DoipMessage): string {
  if (message.payloadType !== DOIP.vehicleIdentificationResponse || message.payload.length < 17) {
    throw new Error("Not a vehicle identification response");
  }
  return String.fromCharCode(...message.payload.slice(0, 17));
}

export function vehicleIdentificationRequest(): Uint8Array {
  return encodeDoip(DOIP.vehicleIdentificationRequest, bytesFrom([]));
}
