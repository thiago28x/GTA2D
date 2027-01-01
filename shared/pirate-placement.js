import { isOnLandOrBridge, onCustomLand } from "./island-math.js";

/** Geometry checks stay out of structural map validation: moving a coastline
 * may disable a stranded anchor, but must never make a region unavailable. */
export function dryPirateChest(p,map) {
  return map?.terrain?.polygon ? onCustomLand(p.x,p.z,.7,map.terrain)
    : isOnLandOrBridge(p.x,p.z,.7,map);
}
