import { isOnLandOrBridge } from "./island-math.js";
import { getSeatedVehicleConfig } from "./rider-config.js";
import { getYacht } from "./yachts.js";
import { canMoveTo } from "./vehicle-physics.js";

export const BOAT_OVERBOARD = "boat_overboard";
export const BOAT_OVERBOARD_FLIGHT = .64;
export const BOAT_OVERBOARD_SINK = 2.88;
export const BOAT_OVERBOARD_DURATION = 3.58;

const oldClientEjection = {
  dur: BOAT_OVERBOARD_DURATION, fallSplit: BOAT_OVERBOARD_FLIGHT / BOAT_OVERBOARD_DURATION,
  arc: .65, tilt: 1.1, sideKick: 0, spins: 0,
};

// Anchor at the real helm, then look for a clear patch of water on the side
// opposite the boarding player. Never put a struggling actor on a pier or bank.
export function makeBoatOverboard(vehicle, approach, map, colliders) {
  const modelId = vehicle.modelId ?? vehicle.carId ?? vehicle.spec?.id;
  const seat = getSeatedVehicleConfig({ carId: modelId }, { allowFallback: true })?.seatLocal;
  if (!seat || isOnLandOrBridge(vehicle.x, vehicle.z, 0, map)) return null;

  const h = vehicle.heading || 0;
  const rx = Math.cos(h), rz = -Math.sin(h);
  const fx = Math.sin(h), fz = Math.cos(h);
  const side = approach && ((approach.x - vehicle.x) * rx + (approach.z - vehicle.z) * rz) < 0 ? 1 : -1;
  const startX = vehicle.x + seat.x * fx - seat.z * rx;
  const startZ = vehicle.z + seat.x * fz - seat.z * rz;
  const halfBeam = getYacht(modelId)?.width / 2 || vehicle.halfW || vehicle.spec?.radius || 1;
  const carry = Math.min(1, Math.abs(vehicle.speed || 0) * .13) * Math.sign(vehicle.speed || 0);
  for (const lateral of [side, -side]) {
    for (const along of [seat.x + carry, seat.x - .65, 0]) {
      const distance = halfBeam + 1.10;
      const x = vehicle.x + rx * lateral * distance + fx * along;
      const z = vehicle.z + rz * lateral * distance + fz * along;
      const isWater = !isOnLandOrBridge(x, z, 0, map) &&
        !isOnLandOrBridge(x + rx * .32, z + rz * .32, 0, map) &&
        !isOnLandOrBridge(x - rx * .32, z - rz * .32, 0, map);
      if (!isWater || !canMoveTo(x, z, colliders, .38, 0, map, { allowWater: true })) continue;
      return {
        x, z, heading: Math.atan2(-rx * lateral, -rz * lateral),
        ejection: {
          variant: BOAT_OVERBOARD, cfg: oldClientEjection, t: 0,
          startDx: startX - x, startDz: startZ - z, startHeading: h,
          turnDelta: 0, rollSide: lateral, sx: 0, sz: 0, fx: 0, fz: 0, backCarry: 0,
          modelId, seatY: seat.y, vehicleNetId: vehicle.netId,
        },
      };
    }
  }
  return null;
}
