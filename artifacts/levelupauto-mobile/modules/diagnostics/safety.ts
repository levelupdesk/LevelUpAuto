/** Any real motion hides controls. A stopped vehicle (or unknown speed) stays interactive. */
export const MOVING_SPEED_KPH = 1;

export function isVehicleMoving(speedKph: number | null): boolean {
  return speedKph != null && speedKph >= MOVING_SPEED_KPH;
}
