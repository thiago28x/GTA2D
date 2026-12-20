import { isOnLandOrBridge } from "./island-math.js";
import { canPlayerMoveTo } from "./player-physics.js";
import { createRoadPavementTest } from "./road-furniture.js";

const CLEARANCE = .55;
const FRONT_PADS = [1.45, 2.3, 3.3, 4.6, 6.2];
const SIDE_STEPS = [0, -.85, .85, -1.7, 1.7, -2.55, 2.55];

function publicEntranceOffset(anchor, outcome) {
  // Local +Z is the public-facing wall; X offsets match the actual meshes
  // (hospital public lobby, not the emergency bay; precinct, not the garage).
  if (outcome === "WASTED" && anchor.presetKey === "hospital") return -3.03;
  if (outcome === "BUSTED") {
    if (anchor.presetKey === "policeStation") return -1.92;
    // The Morrow cell wings have no public frontage. Use the intake building.
    if (anchor.assetType === "house:rh-intake") return 0;
  }
  return null;
}

/** Resolve a walkable position outside a real civic building on this room's map. */
export function findCivicRespawn(room, player, outcome) {
  const sites = (room.buildingAnchors ?? []).flatMap(anchor => {
    const doorX = publicEntranceOffset(anchor, outcome);
    if (doorX === null || ![anchor.x, anchor.z, anchor.bodyHalfD].every(Number.isFinite)) return [];
    return [{ anchor, doorX, distance: Math.hypot(anchor.x - player.x, anchor.z - player.z) }];
  }).sort((a, b) => a.distance - b.distance || a.anchor.id.localeCompare(b.anchor.id));
  if (!sites.length) return null;

  const onRoad = createRoadPavementTest(room.map);
  for (const { anchor, doorX } of sites) {
    const { x, z, rotY = 0, scale = 1, bodyHalfD, bodyOffsetZ = 0 } = anchor;
    const sin = Math.sin(rotY), cos = Math.cos(rotY);
    for (const pad of FRONT_PADS) {
      const front = bodyOffsetZ + bodyHalfD + pad * Math.max(1, scale);
      for (const side of SIDE_STEPS) {
        const lateral = doorX * scale + side;
        if (Math.abs(lateral) > (anchor.bodyHalfW ?? Infinity) - .25) continue;
        const sx = x + cos * lateral + sin * front;
        const sz = z - sin * lateral + cos * front;
        if (!isOnLandOrBridge(sx, sz, CLEARANCE, room.map) || onRoad(sx, sz, CLEARANCE)) continue;
        const colliders = room.colliderGrid.query(sx, sz, 3);
        const vehicles = room.vehicles.getNearbyObstacles(sx, sz, 8);
        if (!canPlayerMoveTo(sx, sz, colliders, vehicles, CLEARANCE, CLEARANCE, { map: room.map })) continue;
        return { x: sx, z: sz, heading: rotY };
      }
    }
  }
  return null;
}
