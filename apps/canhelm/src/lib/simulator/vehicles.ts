import type { EcuNode, VehicleProfile } from "@/lib/simulator/types";

function ecu(partial: EcuNode): EcuNode {
  return partial;
}

const ice: VehicleProfile = {
  id: "ice-sedan",
  vehicleClass: "ice",
  name: "Passenger ICE sedan",
  vin: "CANHELMICE0000001",
  systemVoltage: 12,
  buses: [
    { id: "hs-can", label: "HS-CAN", bitrate: "500 kbit/s", health: "ok", errorFramesPerSec: 0, loadPercent: 28 },
    { id: "ms-can", label: "MS-CAN", bitrate: "125 kbit/s", health: "ok", errorFramesPerSec: 0, loadPercent: 12 },
    { id: "lin", label: "LIN", bitrate: "19.2 kbit/s", health: "ok", errorFramesPerSec: 0, loadPercent: 8 },
  ],
  ecus: [
    ecu({ id: "ecm", name: "Engine control", address: "7E0", bus: "hs-can", status: "fault", dtcs: ["P0171"], location: { zone: "Engine bay", detail: "Rear of the engine, near the firewall", x: 50, y: 28 }, graph: { x: 12, y: 28 } }),
    ecu({ id: "tcm", name: "Transmission", address: "7E1", bus: "hs-can", status: "online", dtcs: [], location: { zone: "Engine bay", detail: "Left side of the transmission case", x: 38, y: 40 }, graph: { x: 30, y: 28 } }),
    ecu({ id: "abs", name: "ABS / stability", address: "7E2", bus: "hs-can", status: "fault", dtcs: ["C0035", "C0040"], location: { zone: "Engine bay", detail: "Hydraulic unit on the left rail", x: 28, y: 22 }, graph: { x: 48, y: 28 } }),
    ecu({ id: "srs", name: "Restraint", address: "7E3", bus: "hs-can", status: "online", dtcs: [], location: { zone: "Cabin", detail: "Under the center console", x: 50, y: 58 }, graph: { x: 66, y: 28 } }),
    ecu({ id: "eps", name: "Electric power steering", address: "7E4", bus: "hs-can", status: "online", dtcs: [], location: { zone: "Cabin", detail: "Steering column", x: 50, y: 46 }, graph: { x: 84, y: 28 } }),
    ecu({ id: "bcm", name: "Body control", address: "740", bus: "ms-can", status: "online", dtcs: ["U0140"], location: { zone: "Cabin", detail: "Left kick panel", x: 22, y: 52 }, graph: { x: 32, y: 62 } }),
    ecu({ id: "ipc", name: "Instrument cluster", address: "760", bus: "ms-can", status: "online", dtcs: [], location: { zone: "Cabin", detail: "Instrument panel", x: 50, y: 48 }, graph: { x: 68, y: 62 } }),
    ecu({ id: "hvac", name: "Climate actuator bus", address: "3A", bus: "lin", status: "degraded", dtcs: [], location: { zone: "Cabin", detail: "HVAC housing behind the glove box", x: 68, y: 50 }, graph: { x: 50, y: 86 } }),
  ],
};

const truck: VehicleProfile = {
  id: "hd-class8",
  vehicleClass: "truck",
  name: "Class 8 tractor",
  vin: "CANHELMTRK0000001",
  systemVoltage: 24,
  buses: [
    { id: "j1939", label: "J1939", bitrate: "250 kbit/s", health: "error-frames", errorFramesPerSec: 3, loadPercent: 41 },
    { id: "j1708", label: "J1708 / J1587", bitrate: "9600 bit/s", health: "ok", errorFramesPerSec: 0, loadPercent: 18 },
  ],
  ecus: [
    ecu({ id: "eng", name: "Engine #1", address: "SA 00", bus: "j1939", status: "fault", dtcs: ["SPN 100 FMI 1"], location: { zone: "Engine", detail: "Left side of the engine block", x: 48, y: 24 }, graph: { x: 14, y: 32 } }),
    ecu({ id: "trans", name: "Transmission", address: "SA 03", bus: "j1939", status: "online", dtcs: [], location: { zone: "Driveline", detail: "Transmission ECU on the case", x: 48, y: 46 }, graph: { x: 32, y: 32 } }),
    ecu({ id: "brakes", name: "Brake controller", address: "SA 0B", bus: "j1939", status: "online", dtcs: [], location: { zone: "Frame", detail: "Left frame rail behind the cab", x: 30, y: 58 }, graph: { x: 50, y: 32 } }),
    ecu({ id: "aft", name: "Aftertreatment", address: "SA 3D", bus: "j1939", status: "degraded", dtcs: ["SPN 3226 FMI 2"], location: { zone: "Exhaust", detail: "DEF tank and doser, left frame", x: 24, y: 70 }, graph: { x: 68, y: 32 } }),
    ecu({ id: "body", name: "Cab controller", address: "SA 21", bus: "j1939", status: "online", dtcs: [], location: { zone: "Cab", detail: "Under the dash panel", x: 55, y: 40 }, graph: { x: 86, y: 32 } }),
    ecu({ id: "j1708-eng", name: "J1708 engine gateway", address: "MID 128", bus: "j1708", status: "online", dtcs: [], location: { zone: "Engine", detail: "Legacy data link at the engine harness", x: 62, y: 30 }, graph: { x: 36, y: 74 } }),
    ecu({ id: "cluster", name: "Instrument cluster", address: "MID 140", bus: "j1708", status: "online", dtcs: [], location: { zone: "Cab", detail: "Gauge cluster", x: 50, y: 36 }, graph: { x: 68, y: 74 } }),
  ],
};

const ev: VehicleProfile = {
  id: "ev-crossover",
  vehicleClass: "ev",
  name: "Electric crossover",
  vin: "CANHELMEV00000001",
  systemVoltage: 12,
  buses: [
    { id: "can-fd", label: "CAN-FD", bitrate: "2 Mbit/s data", health: "ok", errorFramesPerSec: 0, loadPercent: 33 },
    { id: "doip", label: "DoIP", bitrate: "100 Mbit/s", health: "ok", errorFramesPerSec: 0, loadPercent: 6 },
    { id: "lin", label: "LIN", bitrate: "19.2 kbit/s", health: "ok", errorFramesPerSec: 0, loadPercent: 5 },
  ],
  ecus: [
    ecu({ id: "vcu", name: "Vehicle control", address: "7E0", bus: "can-fd", status: "online", dtcs: [], location: { zone: "Cabin", detail: "Under the right front seat", x: 62, y: 48 }, graph: { x: 12, y: 30 } }),
    ecu({ id: "bms", name: "HV battery", address: "7E5", bus: "can-fd", status: "fault", dtcs: ["P0AA6"], location: { zone: "Floor", detail: "Battery pack, center of the floor", x: 50, y: 62 }, graph: { x: 32, y: 30 } }),
    ecu({ id: "inv", name: "Drive inverter", address: "7E6", bus: "can-fd", status: "online", dtcs: [], location: { zone: "Front drive unit", detail: "Inverter on the drive unit", x: 50, y: 22 }, graph: { x: 52, y: 30 } }),
    ecu({ id: "obc", name: "Onboard charger", address: "7E7", bus: "can-fd", status: "online", dtcs: [], location: { zone: "Front", detail: "Charger assembly behind the nose", x: 42, y: 16 }, graph: { x: 72, y: 30 } }),
    ecu({ id: "dcdc", name: "DC-DC converter", address: "7E8", bus: "can-fd", status: "online", dtcs: [], location: { zone: "Front", detail: "Next to the 12 V battery", x: 30, y: 18 }, graph: { x: 88, y: 30 } }),
    ecu({ id: "charge", name: "Charge controller", address: "DoIP 00E0", bus: "doip", status: "online", dtcs: [], location: { zone: "Charge port", detail: "Behind the charge-port door", x: 18, y: 40 }, graph: { x: 30, y: 64 } }),
    ecu({ id: "thermal", name: "Thermal management", address: "DoIP 00E1", bus: "doip", status: "online", dtcs: [], location: { zone: "Front", detail: "Coolant valves and radiator", x: 58, y: 14 }, graph: { x: 62, y: 64 } }),
    ecu({ id: "resolver", name: "Resolver sensor", address: "LIN 2C", bus: "lin", status: "online", dtcs: [], location: { zone: "Drive unit", detail: "Motor resolver at the shaft end", x: 50, y: 30 }, graph: { x: 48, y: 88 } }),
  ],
};

export const VEHICLES: readonly VehicleProfile[] = [ice, truck, ev];

export function vehicleById(id: string): VehicleProfile | undefined {
  return VEHICLES.find((vehicle) => vehicle.id === id);
}

export function vehicleDtcs(vehicle: VehicleProfile): string[] {
  return vehicle.ecus.flatMap((node) => node.dtcs);
}
