import type { DiagnosticFrame } from "@/lib/safety/gate";
import type { VehicleClass } from "@/lib/simulator/types";
import { encodeRoutineStart, encodeUds, UDS_SID } from "@/lib/protocols/uds";
import { idForPgn } from "@/lib/protocols/j1939";

export interface ServiceTask {
  id: string;
  name: string;
  category: "engine" | "brake" | "chassis" | "ev" | "truck" | "body" | "safety" | "transmission";
  vehicles: VehicleClass[];
  summary: string;
  risk: "low" | "medium" | "high";
  requiresHvIsolated: boolean;
  protocol: "uds" | "j1939";
  routineId: number;
}

interface Seed {
  id: string;
  name: string;
  category: ServiceTask["category"];
  vehicles: VehicleClass[];
  summary: string;
  risk: ServiceTask["risk"];
  requiresHvIsolated?: boolean;
  protocol?: "uds" | "j1939";
}

const SEEDS: Seed[] = [
  { id: "oil-service-reset", name: "Oil service life reset", category: "engine", vehicles: ["ice", "truck"], summary: "Reset the oil-life monitor after an oil change.", risk: "low" },
  { id: "epb-service-mode", name: "Electronic parking brake service mode", category: "brake", vehicles: ["ice", "ev"], summary: "Retract the parking-brake motors so the pads can be serviced.", risk: "high" },
  { id: "battery-registration", name: "12 V battery registration", category: "body", vehicles: ["ice", "ev"], summary: "Tell the charging system a new auxiliary battery was fitted.", risk: "medium" },
  { id: "dpf-regeneration", name: "Diesel particulate filter regeneration", category: "engine", vehicles: ["ice", "truck"], summary: "Request a stationary regeneration. Exhaust becomes extremely hot.", risk: "high", protocol: "j1939" },
  { id: "steering-angle-calibration", name: "Steering angle sensor calibration", category: "chassis", vehicles: ["ice", "ev", "truck"], summary: "Learn straight-ahead after an alignment.", risk: "medium" },
  { id: "tpms-relearn", name: "TPMS sensor relearn", category: "chassis", vehicles: ["ice", "ev", "truck"], summary: "Learn sensor IDs to the corner positions.", risk: "low" },
  { id: "abs-brake-bleed", name: "ABS hydraulic bleed", category: "brake", vehicles: ["ice", "ev", "truck"], summary: "Cycle ABS valves during a pressure bleed.", risk: "high" },
  { id: "injector-coding", name: "Injector coding", category: "engine", vehicles: ["ice", "truck"], summary: "Write injector trim codes after replacement.", risk: "high" },
  { id: "throttle-adaptation", name: "Throttle body adaptation", category: "engine", vehicles: ["ice"], summary: "Relearn the closed-throttle stop.", risk: "medium" },
  { id: "idle-relearn", name: "Idle air relearn", category: "engine", vehicles: ["ice"], summary: "Relearn idle airflow after throttle or intake work.", risk: "low" },
  { id: "crankshaft-relearn", name: "Crankshaft position relearn", category: "engine", vehicles: ["ice", "truck"], summary: "Relearn crankshaft tone-wheel adaptation.", risk: "medium" },
  { id: "camshaft-relearn", name: "Camshaft position relearn", category: "engine", vehicles: ["ice", "truck"], summary: "Relearn camshaft correlation after timing work.", risk: "medium" },
  { id: "transmission-adaptive-reset", name: "Transmission adaptive reset", category: "transmission", vehicles: ["ice", "truck"], summary: "Clear shift adapts after internal transmission work.", risk: "medium" },
  { id: "clutch-adaptation", name: "Clutch adaptation", category: "transmission", vehicles: ["ice"], summary: "Learn clutch kiss point on an automated manual or dual-clutch unit.", risk: "medium" },
  { id: "gear-position-calibration", name: "Gear position sensor calibration", category: "transmission", vehicles: ["ice", "truck"], summary: "Learn the range-sensor end stops.", risk: "medium" },
  { id: "hvac-actuator-calibration", name: "HVAC actuator calibration", category: "body", vehicles: ["ice", "ev", "truck"], summary: "Sweep blend and mode doors to their stops.", risk: "low" },
  { id: "window-initialization", name: "Window one-touch initialization", category: "body", vehicles: ["ice", "ev"], summary: "Learn window travel limits.", risk: "low" },
  { id: "sunroof-initialization", name: "Sunroof initialization", category: "body", vehicles: ["ice", "ev"], summary: "Learn sunroof travel and pinch limits.", risk: "medium" },
  { id: "headlamp-leveling", name: "Headlamp leveling calibration", category: "body", vehicles: ["ice", "ev", "truck"], summary: "Set the lamp leveling reference.", risk: "low" },
  { id: "occupant-classification-reset", name: "Occupant classification reset", category: "safety", vehicles: ["ice", "ev"], summary: "Reset the seat-occupancy classification after seat service.", risk: "high" },
  { id: "fuel-pump-learn", name: "Fuel pump learn", category: "engine", vehicles: ["ice"], summary: "Learn the low-pressure pump duty after pump replacement.", risk: "medium" },
  { id: "evap-seal-test", name: "EVAP seal test", category: "engine", vehicles: ["ice"], summary: "Command a sealed-system vacuum check. The cap must be fitted.", risk: "medium" },
  { id: "o2-heater-test", name: "Oxygen sensor heater test", category: "engine", vehicles: ["ice"], summary: "Command heater current so it can be measured.", risk: "medium" },
  { id: "def-quality-reset", name: "DEF quality reset", category: "truck", vehicles: ["truck"], summary: "Reset inducement after a verified DEF repair.", risk: "high", protocol: "j1939" },
  { id: "egr-adaptation", name: "EGR valve adaptation", category: "engine", vehicles: ["ice", "truck"], summary: "Learn the EGR valve stops.", risk: "medium" },
  { id: "turbo-actuator-calibration", name: "Turbo actuator calibration", category: "engine", vehicles: ["ice", "truck"], summary: "Learn VGT actuator end stops.", risk: "medium" },
  { id: "maf-reset", name: "Mass airflow learned-value reset", category: "engine", vehicles: ["ice"], summary: "Clear airflow corrections after intake repairs.", risk: "low" },
  { id: "battery-sensor-reset", name: "Battery current-sensor reset", category: "body", vehicles: ["ice", "ev"], summary: "Reset the intelligent battery sensor after replacement.", risk: "low" },
  { id: "alternator-load-request", name: "Alternator load request", category: "body", vehicles: ["ice", "truck"], summary: "Request a charging-system load so voltage regulation can be watched.", risk: "medium" },
  { id: "purge-valve-test", name: "Purge valve command", category: "engine", vehicles: ["ice"], summary: "Open the purge valve briefly so flow can be heard or graphed.", risk: "medium" },
  { id: "cooling-fan-test", name: "Cooling fan command", category: "engine", vehicles: ["ice", "ev"], summary: "Run the fan so current and noise can be checked.", risk: "medium" },
  { id: "clear-dtc", name: "Clear diagnostic trouble codes", category: "safety", vehicles: ["ice", "ev", "truck"], summary: "Erase stored codes. Freeze frame and monitors will be lost.", risk: "high" },
  { id: "hv-battery-health", name: "HV battery health request", category: "ev", vehicles: ["ev"], summary: "Request the pack's stored health counters. High voltage stays isolated.", risk: "high", requiresHvIsolated: true },
  { id: "hv-contactor-cycle", name: "HV contactor cycle test", category: "ev", vehicles: ["ev"], summary: "Cycle contactors only under the vehicle procedure, with the pack isolated from the drive unit.", risk: "high", requiresHvIsolated: true },
  { id: "isolation-resistance-test", name: "Isolation resistance test", category: "ev", vehicles: ["ev"], summary: "Start the approved isolation measurement. Do not touch orange cables.", risk: "high", requiresHvIsolated: true },
  { id: "ev-coolant-bleed", name: "EV coolant bleed", category: "ev", vehicles: ["ev"], summary: "Run the electric pumps to purge air from the pack and drive-unit loops.", risk: "medium", requiresHvIsolated: true },
  { id: "cabin-heater-calibration", name: "Cabin heater calibration", category: "ev", vehicles: ["ev"], summary: "Learn the high-voltage cabin heater after replacement.", risk: "medium", requiresHvIsolated: true },
  { id: "charge-port-lock-calibration", name: "Charge port lock calibration", category: "ev", vehicles: ["ev"], summary: "Learn the charge-port latch travel.", risk: "low" },
  { id: "onboard-charger-self-test", name: "Onboard charger self-test", category: "ev", vehicles: ["ev"], summary: "Run the charger internal check with the coupler removed.", risk: "medium" },
  { id: "resolver-offset-learn", name: "Resolver offset learn", category: "ev", vehicles: ["ev"], summary: "Learn resolver offset. The drive unit must be safe to rotate.", risk: "high", requiresHvIsolated: true },
  { id: "inverter-coolant-purge", name: "Inverter coolant purge", category: "ev", vehicles: ["ev"], summary: "Purge the inverter cooling plate.", risk: "medium", requiresHvIsolated: true },
  { id: "aux-battery-registration", name: "EV auxiliary battery registration", category: "ev", vehicles: ["ev"], summary: "Register the 12 V battery with the DC-DC converter.", risk: "medium" },
  { id: "dpf-park-regen", name: "Parked DPF regeneration", category: "truck", vehicles: ["truck"], summary: "Hold a parked regen. Keep the exhaust clear of anything that can burn.", risk: "high", protocol: "j1939" },
  { id: "aftertreatment-doser-prime", name: "Aftertreatment doser prime", category: "truck", vehicles: ["truck"], summary: "Prime the DEF doser after a component replacement.", risk: "high", protocol: "j1939" },
  { id: "idle-shutdown-config", name: "Idle shutdown configuration", category: "truck", vehicles: ["truck"], summary: "Change the idle-shutdown timer. This writes a parameter.", risk: "medium", protocol: "j1939" },
  { id: "retarder-test", name: "Compression retarder test", category: "truck", vehicles: ["truck"], summary: "Command the retarder so cylinder braking can be heard.", risk: "high", protocol: "j1939" },
  { id: "air-governor-test", name: "Air governor cut-out test", category: "truck", vehicles: ["truck"], summary: "Observe governor cut-out. The reservoirs must be healthy.", risk: "medium", protocol: "j1939" },
  { id: "abs-modulator-test", name: "ABS modulator solenoid test", category: "truck", vehicles: ["truck"], summary: "Click each modulator. Wheels must be off the ground or the brake released as the procedure requires.", risk: "high", protocol: "j1939" },
  { id: "fifth-wheel-calibration", name: "Fifth-wheel sensor calibration", category: "truck", vehicles: ["truck"], summary: "Learn the coupling sensor after replacement.", risk: "medium", protocol: "j1939" },
  { id: "trailer-abs-lamp-check", name: "Trailer ABS lamp check", category: "truck", vehicles: ["truck"], summary: "Command the trailer ABS lamp. A trailer may need to be coupled.", risk: "low", protocol: "j1939" },
  { id: "def-doser-leak-test", name: "DEF doser leak test", category: "truck", vehicles: ["truck"], summary: "Pressurize the doser circuit and watch for leaks.", risk: "high", protocol: "j1939" },
  { id: "engine-fan-clutch-test", name: "Engine fan clutch test", category: "truck", vehicles: ["truck"], summary: "Engage the fan clutch. Keep hands and tools out of the fan.", risk: "high", protocol: "j1939" },
  { id: "transmission-oil-life-reset", name: "Transmission oil life reset", category: "truck", vehicles: ["truck"], summary: "Reset transmission oil life after a fluid service.", risk: "low", protocol: "j1939" },
  { id: "wheel-speed-sensor-test", name: "Wheel speed sensor test", category: "truck", vehicles: ["truck"], summary: "Read each wheel-speed channel while the wheel is turned by hand.", risk: "medium", protocol: "j1939" },
  { id: "suspension-height-calibration", name: "Suspension height calibration", category: "truck", vehicles: ["truck"], summary: "Learn ride height on an air-suspended chassis.", risk: "medium", protocol: "j1939" },
  { id: "power-divider-test", name: "Power divider lock test", category: "truck", vehicles: ["truck"], summary: "Command the power-divider lock. Wheels must be unloaded.", risk: "high", protocol: "j1939" },
];

export const SERVICE_TASKS: readonly ServiceTask[] = SEEDS.map((seed, index) => ({
  id: seed.id,
  name: seed.name,
  category: seed.category,
  vehicles: seed.vehicles,
  summary: seed.summary,
  risk: seed.risk,
  requiresHvIsolated: seed.requiresHvIsolated === true,
  protocol: seed.protocol ?? "uds",
  routineId: 0x1000 + index,
}));

export function serviceById(id: string): ServiceTask | undefined {
  return SERVICE_TASKS.find((task) => task.id === id);
}

export function intendedFrame(task: ServiceTask): DiagnosticFrame {
  if (task.id === "clear-dtc") {
    return {
      bus: "uds",
      description: "ClearDiagnosticInformation group 0xFFFFFF",
      bytes: encodeUds(UDS_SID.clearDiagnosticInformation, [0xff, 0xff, 0xff]),
    };
  }
  if (task.protocol === "j1939") {
    const data = Uint8Array.from([0x01, (task.routineId >> 8) & 0xff, task.routineId & 0xff, 0x00, 0x00, 0x00, 0x00, 0x00]);
    return {
      bus: "j1939",
      description: `${task.name} proprietary PDU1 request`,
      bytes: Uint8Array.from([...uint32(idForPgn(0x00ef00, 0xf9, 6, 0x00)), ...data]),
    };
  }
  return {
    bus: "uds",
    description: `${task.name} routine start`,
    bytes: encodeRoutineStart(task.routineId),
  };
}

function uint32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}
