export interface AdapterFeature {
  id: string;
  name: string;
  status: "adapter-required" | "not-offered";
  detail: string;
}

export const ADAPTER_DEPENDENT_FEATURES: readonly AdapterFeature[] = [
  {
    id: "scope-probe",
    name: "Physical 4-channel oscilloscope probe",
    status: "adapter-required",
    detail: "On-screen traces are simulator references, or samples a connected adapter supplies. CanHelm has no built-in probe.",
  },
  {
    id: "multimeter",
    name: "Multimeter",
    status: "adapter-required",
    detail: "Voltage, resistance, and current need an external meter or a capable adapter. The workbench does not invent meter readings.",
  },
  {
    id: "j2534",
    name: "J2534 pass-thru flashing",
    status: "adapter-required",
    detail: "Module flashing needs a J2534 device, the correct calibration, and the safety gate. This build does not contain flash payloads.",
  },
  {
    id: "rp1210",
    name: "RP1210 pass-thru",
    status: "adapter-required",
    detail: "Heavy-duty pass-thru traffic needs an RP1210 adapter behind the local bridge. The simulator is not an RP1210 device.",
  },
  {
    id: "sgw",
    name: "OEM security gateway unlock",
    status: "not-offered",
    detail: "CanHelm does not bypass or unlock an OEM security gateway, even if a bridge claims that ability.",
  },
];

export type BridgeTransport = "wifi-tcp" | "j2534" | "rp1210";

export interface BridgeAdvertisement {
  name: string;
  transports: BridgeTransport[];
  scopeProbe: boolean;
  multimeter: boolean;
  flashing: boolean;
  sgwUnlock: false;
}

const TRANSPORTS = new Set<BridgeTransport>(["wifi-tcp", "j2534", "rp1210"]);

export function normalizeBridge(raw: {
  name?: string;
  transports?: string[];
  scopeProbe?: boolean;
  multimeter?: boolean;
  flashing?: boolean;
  sgwUnlock?: boolean;
}): BridgeAdvertisement {
  const transports = (raw.transports ?? []).filter((item): item is BridgeTransport => TRANSPORTS.has(item as BridgeTransport));
  return {
    name: raw.name?.slice(0, 80) || "Local bridge",
    transports,
    scopeProbe: raw.scopeProbe === true,
    multimeter: raw.multimeter === true,
    flashing: raw.flashing === true,
    sgwUnlock: false,
  };
}
