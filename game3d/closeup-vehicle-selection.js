// Meter thresholds with hysteresis keep cars from popping back and forth.
export const CLOSEUP_ENTER = 18;
export const CLOSEUP_EXIT = 24;
export const MAX_CLOSEUP_CARS = 4;

export function selectCloseupVehicles(vehicles, focus, driven, supports, previous) {
  const candidates = [];
  for (const vehicle of vehicles) {
    if (!supports(vehicle.carId) || vehicle.damage?.exploded || vehicle.sinking) continue;
    if (vehicle === driven) {
      candidates.push({ vehicle, rank: -1 });
      continue;
    }
    const distance = (vehicle.x - focus.x) ** 2 + (vehicle.z - focus.z) ** 2;
    const current = previous.has(vehicle);
    if (distance <= (current ? CLOSEUP_EXIT : CLOSEUP_ENTER) ** 2) {
      candidates.push({ vehicle, rank: distance * (current ? 0.72 : 1) });
    }
  }
  candidates.sort((a, b) => a.rank - b.rank);
  return candidates.slice(0, MAX_CLOSEUP_CARS).map(item => item.vehicle);
}
