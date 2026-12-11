import type { FaultCode, FaultStatus, Severity } from "@/modules/diagnostics/types";

const PREFIX = ["P", "C", "B", "U"] as const;

const KNOWN: Record<string, { description: string; severity: Severity }> = {
  P0100: { description: "Mass air flow sensor circuit fault.", severity: "warning" },
  P0101: { description: "Mass air flow sensor range or performance fault.", severity: "warning" },
  P0115: { description: "Engine coolant temperature sensor circuit fault.", severity: "warning" },
  P0116: { description: "Engine coolant temperature sensor range or performance fault.", severity: "warning" },
  P0117: { description: "Engine coolant temperature sensor circuit low.", severity: "warning" },
  P0118: { description: "Engine coolant temperature sensor circuit high.", severity: "warning" },
  P0128: {
    description: "Coolant temperature is below the temperature the thermostat should hold.",
    severity: "warning",
  },
  P0133: { description: "Upstream oxygen sensor response is slow, bank 1.", severity: "warning" },
  P0171: { description: "Fuel system is too lean, bank 1.", severity: "warning" },
  P0172: { description: "Fuel system is too rich, bank 1.", severity: "warning" },
  P0217: { description: "Engine coolant temperature is above the safe limit.", severity: "critical" },
  P0300: { description: "Random or multiple cylinder misfire detected.", severity: "critical" },
  P0301: { description: "Cylinder 1 misfire detected.", severity: "critical" },
  P0302: { description: "Cylinder 2 misfire detected.", severity: "critical" },
  P0303: { description: "Cylinder 3 misfire detected.", severity: "critical" },
  P0304: { description: "Cylinder 4 misfire detected.", severity: "critical" },
  P0420: { description: "Catalyst efficiency is below the threshold, bank 1.", severity: "warning" },
  P0442: { description: "Evaporative emission system small leak detected.", severity: "info" },
  P0455: { description: "Evaporative emission system large leak detected.", severity: "warning" },
  P0500: { description: "Vehicle speed sensor fault.", severity: "warning" },
  P0562: { description: "System voltage is low.", severity: "critical" },
  P0563: { description: "System voltage is high.", severity: "warning" },
  P0700: { description: "Transmission control system fault. The transmission controller stored its own code.", severity: "warning" },
};

export function decodeDtcBytes(first: number, second: number): string {
  const prefix = PREFIX[(first >> 6) & 0x03] ?? "P";
  const digit = (first >> 4) & 0x03;
  const hex = `${(first & 0x0f).toString(16)}${second.toString(16).padStart(2, "0")}`.toUpperCase();
  return `${prefix}${digit}${hex}`;
}

export function describeDtc(code: string): { description: string; severity: Severity } {
  const known = KNOWN[code];
  if (known) return known;
  const family = code[0];
  const kind =
    family === "P" ? "Powertrain" : family === "C" ? "Chassis" : family === "B" ? "Body" : "Network";
  return {
    description: `${kind} fault ${code}. The adapter reported this code. It does not say which part to replace.`,
    severity: "warning",
  };
}

function hexBytes(raw: string): number[] {
  const compact = raw.toUpperCase().replace(/[^0-9A-F]/g, "");
  const bytes: number[] = [];
  for (let index = 0; index + 2 <= compact.length; index += 2) {
    bytes.push(Number.parseInt(compact.slice(index, index + 2), 16));
  }
  return bytes;
}

/**
 * Stored responses start with 0x43. Pending responses start with 0x47.
 * CAN frames put a count byte after the mode. Older frames are pairs only.
 */
export function parseDtcResponse(raw: string, status: FaultStatus): FaultCode[] {
  const bytes = hexBytes(raw);
  const mode = status === "stored" ? 0x43 : 0x47;
  const start = bytes.indexOf(mode);
  if (start < 0) return [];
  const rest = bytes.slice(start + 1);
  // A CAN count byte makes the bytes after the mode an odd length.
  const pairs = rest.length % 2 === 1 ? rest.slice(1) : rest;

  const faults: FaultCode[] = [];
  for (let index = 0; index + 1 < pairs.length; index += 2) {
    const first = pairs[index] ?? 0;
    const second = pairs[index + 1] ?? 0;
    if (first === 0 && second === 0) break;
    const code = decodeDtcBytes(first, second);
    const described = describeDtc(code);
    faults.push({ code, status, ...described });
  }
  return faults;
}
