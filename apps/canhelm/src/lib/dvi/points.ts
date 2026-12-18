import type { VehicleClass } from "@/lib/simulator/types";

export interface DviPoint {
  id: string;
  label: string;
  kind: "panel" | "tire" | "component";
  vehicles: VehicleClass[] | "all";
}

const SHARED: DviPoint[] = [
  { id: "front-bumper", label: "Front bumper", kind: "panel", vehicles: "all" },
  { id: "hood", label: "Hood", kind: "panel", vehicles: "all" },
  { id: "lf-fender", label: "Left front fender", kind: "panel", vehicles: "all" },
  { id: "lf-door", label: "Left front door", kind: "panel", vehicles: "all" },
  { id: "lr-door", label: "Left rear door", kind: "panel", vehicles: "all" },
  { id: "lr-quarter", label: "Left quarter", kind: "panel", vehicles: "all" },
  { id: "rear-bumper", label: "Rear bumper", kind: "panel", vehicles: "all" },
  { id: "rr-quarter", label: "Right quarter", kind: "panel", vehicles: "all" },
  { id: "rr-door", label: "Right rear door", kind: "panel", vehicles: "all" },
  { id: "rf-door", label: "Right front door", kind: "panel", vehicles: "all" },
  { id: "rf-fender", label: "Right front fender", kind: "panel", vehicles: "all" },
  { id: "windshield", label: "Windshield", kind: "panel", vehicles: "all" },
  { id: "tire-lf", label: "Left front tire tread", kind: "tire", vehicles: "all" },
  { id: "tire-rf", label: "Right front tire tread", kind: "tire", vehicles: "all" },
  { id: "tire-lr", label: "Left rear tire tread", kind: "tire", vehicles: "all" },
  { id: "tire-rr", label: "Right rear tire tread", kind: "tire", vehicles: "all" },
  { id: "aux-battery", label: "Auxiliary battery", kind: "component", vehicles: "all" },
  { id: "leak-visible", label: "Visible fluid leak", kind: "component", vehicles: "all" },
];

const EXTRA: DviPoint[] = [
  { id: "air-filter", label: "Air filter housing", kind: "component", vehicles: ["ice"] },
  { id: "def-cap", label: "DEF tank cap", kind: "component", vehicles: ["truck"] },
  { id: "charge-port", label: "Charge port", kind: "component", vehicles: ["ev"] },
];

export function dviPoints(vehicleClass: VehicleClass): DviPoint[] {
  return [...SHARED, ...EXTRA.filter((point) => point.vehicles === "all" || point.vehicles.includes(vehicleClass))];
}

export type DviRating = "unchecked" | "ok" | "noted" | "damaged";
