import { VEHICLES } from "@/lib/simulator/vehicles";

export function GET() {
  return Response.json({
    vehicles: VEHICLES.map((vehicle) => ({
      id: vehicle.id,
      name: vehicle.name,
      vehicleClass: vehicle.vehicleClass,
      vin: vehicle.vin,
      systemVoltage: vehicle.systemVoltage,
      buses: vehicle.buses,
      ecus: vehicle.ecus,
    })),
  });
}
