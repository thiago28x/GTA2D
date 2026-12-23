import { COMPANION_SEAT_OVERRIDES, hasCompanionSeat } from "../shared/companions.js";
import { HOLIDAY_CAR_MODELS } from "../shared/holiday-car-models.js";
import { SEATED_VEHICLE_CONFIGS } from "../shared/rider-config.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// These bespoke shells do not have the standard side-window polygons.
// Anchor in the modeled cab (not the truck bed, long hood, or trailer).
const HAND_BUILT_CABS = {
  moonlight: {x: -.22, y: .22, z: .30},
  screaminChicken: {x: -.26, y: .39, z: .34},
  semiTruck: {x: 2.41, y: 1.07, z: .36},
  dumpTruck: {x: 1.11, y: .87, z: .36},
  cementMixer: {x: 1.20, y: .89, z: .36},
  hotRod: {x: -.22, y: .60, z: .30},
};

// Section height directly above the front seat, estimated from the actual
// side outline. This avoids seating the NPC at the peak of a rear spoiler.
function roofAt(points, x) {
  let roof = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (x >= Math.min(a.x,b.x) && x <= Math.max(a.x,b.x)) {
      const y = a.x === b.x ? Math.max(a.y,b.y) : a.y + (b.y-a.y) * (x-a.x) / (b.x-a.x);
      roof = Math.max(roof,y);
    }
  }
  return roof;
}

export function fitCompanionSeat(id, shape, meta) {
  if (!hasCompanionSeat(id)) return null;
  if (Object.hasOwn(HOLIDAY_CAR_MODELS,id)) return HOLIDAY_CAR_MODELS[id].passengerSeat;
  if (Object.hasOwn(COMPANION_SEAT_OVERRIDES,id)) return COMPANION_SEAT_OVERRIDES[id];
  if (Object.hasOwn(HAND_BUILT_CABS,id)) return HAND_BUILT_CABS[id];

  // Reuse the paired seat directly when a visible driver anchor already exists.
  const driver = SEATED_VEHICLE_CONFIGS[id]?.seatLocal;
  if (driver && driver.z < 0) return { ...driver, z: -driver.z };

  const width = shape?.width ?? meta?.width ?? 1.6;
  const height = shape?.height ?? meta?.height ?? 1.32;
  const z = clamp(width * .21, .22, .49);
  const features = shape?.features;
  if (features?.openTop) {
    // Matches the buckets created by cars3d/accessories.js.
    return {x: (features.cabinCenterX ?? -.18) - .14, y:(features.cabinFloorY ?? .52) + .13, z:width * .78 * .24};
  }

  // Choose the front side window, then favor its rear half where the seat
  // backs and headrests sit. Use the real roof, including sloped windscreens.
  let glass;
  for (const pane of shape?.sideWindows ?? []) {
    if (!pane.length) continue;
    const right = Math.max(...pane.map(([x]) => x));
    if (!glass || right > glass.right) {
      glass = { right, left: Math.min(...pane.map(([x]) => x)), bottom: Math.min(...pane.map(([,y]) => y)) };
    }
  }
  const x = glass ? glass.left + .35 * (glass.right - glass.left) : -.12;
  const roof = shape?.profilePoints && roofAt(shape.profilePoints,x);
  const seatHeight = glass ? glass.bottom - .27 : height * .36;
  return {x, y: clamp(seatHeight, .045, Math.max(.045,(roof || height) - .76)), z};
}
