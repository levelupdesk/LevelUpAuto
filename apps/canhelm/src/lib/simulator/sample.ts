import type { LivePid, PingResult, VehicleProfile } from "@/lib/simulator/types";

function wobble(tick: number, center: number, amplitude: number, period: number): number {
  return center + amplitude * Math.sin((tick / period) * Math.PI * 2);
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function samplePids(vehicle: VehicleProfile, tick: number): LivePid[] {
  if (vehicle.vehicleClass === "truck") {
    return [
      { id: "engine-speed", name: "Engine speed", unit: "rpm", group: "engine", value: round(wobble(tick, 650, 12, 36), 0) },
      { id: "vehicle-speed", name: "Vehicle speed", unit: "km/h", group: "engine", value: 0 },
      { id: "coolant", name: "Coolant temperature", unit: "°C", group: "thermal", value: round(wobble(tick, 88, 0.3, 90), 1) },
      { id: "oil-pressure", name: "Oil pressure", unit: "kPa", group: "engine", value: round(wobble(tick, 240, 8, 24), 0) },
      { id: "fuel-rate", name: "Fuel rate", unit: "L/h", group: "fuel", value: round(wobble(tick, 2.4, 0.15, 30), 2) },
      { id: "def", name: "DEF level", unit: "%", group: "aftertreatment", value: 64 },
      { id: "boost", name: "Boost pressure", unit: "kPa", group: "engine", value: round(wobble(tick, 104, 2, 28), 0) },
      { id: "module-voltage", name: "System voltage", unit: "V", group: "electrical", value: round(wobble(tick, 27.2, 0.05, 50), 2) },
    ];
  }
  if (vehicle.vehicleClass === "ev") {
    return [
      { id: "soc", name: "State of charge", unit: "%", group: "hv", value: round(wobble(tick, 72, 0.05, 200), 2) },
      { id: "pack-voltage", name: "Pack voltage", unit: "V", group: "hv", value: round(wobble(tick, 388.4, 0.6, 40), 1) },
      { id: "pack-current", name: "Pack current", unit: "A", group: "hv", value: round(wobble(tick, 0.6, 0.2, 18), 2) },
      { id: "cell-delta", name: "Cell voltage delta", unit: "V", group: "hv", value: round(wobble(tick, 0.014, 0.001, 55), 3) },
      { id: "isolation", name: "Isolation resistance", unit: "kΩ", group: "hv", value: round(wobble(tick, 120, 2, 70), 0) },
      { id: "inverter-temp", name: "Inverter temperature", unit: "°C", group: "thermal", value: round(wobble(tick, 36, 0.4, 60), 1) },
      { id: "coolant", name: "Coolant temperature", unit: "°C", group: "thermal", value: round(wobble(tick, 28, 0.3, 80), 1) },
      { id: "aux-voltage", name: "12 V auxiliary", unit: "V", group: "electrical", value: round(wobble(tick, 12.8, 0.04, 45), 2) },
    ];
  }
  return [
    { id: "engine-speed", name: "Engine speed", unit: "rpm", group: "engine", value: round(wobble(tick, 780, 18, 32), 0) },
    { id: "vehicle-speed", name: "Vehicle speed", unit: "km/h", group: "engine", value: 0 },
    { id: "coolant", name: "Coolant temperature", unit: "°C", group: "thermal", value: round(wobble(tick, 91, 0.4, 70), 1) },
    { id: "stft", name: "Short term fuel trim", unit: "%", group: "fuel", value: round(wobble(tick, 8.5, 1.2, 16), 1) },
    { id: "ltft", name: "Long term fuel trim", unit: "%", group: "fuel", value: 6.2 },
    { id: "maf", name: "Mass air flow", unit: "g/s", group: "engine", value: round(wobble(tick, 2.8, 0.15, 20), 2) },
    { id: "map", name: "Manifold pressure", unit: "kPa", group: "engine", value: round(wobble(tick, 34, 1, 22), 0) },
    { id: "throttle", name: "Throttle position", unit: "%", group: "engine", value: round(wobble(tick, 4.2, 0.3, 26), 1) },
    { id: "fuel", name: "Fuel level", unit: "%", group: "fuel", value: 61 },
    { id: "module-voltage", name: "Control module voltage", unit: "V", group: "electrical", value: round(wobble(tick, 12.6, 0.04, 40), 2) },
    { id: "oil-temp", name: "Engine oil temperature", unit: "°C", group: "thermal", value: round(wobble(tick, 98, 0.3, 90), 1) },
  ];
}

export function pingEcu(vehicle: VehicleProfile, ecuId: string, tick = 0): PingResult {
  const node = vehicle.ecus.find((item) => item.id === ecuId);
  const bus = vehicle.buses.find((item) => item.id === node?.bus);
  if (!node || !bus || node.status === "offline" || bus.health === "down") {
    return { ecuId, ok: false, rttMs: -1, busLoadPercent: bus?.loadPercent ?? 0, errorFramesPerSec: bus?.errorFramesPerSec ?? 0 };
  }
  const base = node.bus === "lin" || node.bus === "j1708" ? 14 : node.status === "degraded" ? 9 : 3;
  return {
    ecuId,
    ok: true,
    rttMs: Math.round((base + (tick % 3) * 0.2) * 10) / 10,
    busLoadPercent: bus.loadPercent,
    errorFramesPerSec: bus.errorFramesPerSec + (node.status === "fault" ? 1 : 0),
  };
}

export function pingNetwork(vehicle: VehicleProfile, tick = 0): PingResult[] {
  return vehicle.ecus.map((node) => pingEcu(vehicle, node.id, tick));
}
