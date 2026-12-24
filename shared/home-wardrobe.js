import { interiorRoom, isHomeInterior } from "./interiors.js";
import { homePropSpec } from "./home-prop-catalog.js";

export const WARDROBE_ACTION = "change_outfit";
export const WARDROBE_DEFAULT_LOOK = "jason_coastal";
const wardrobeCache = new WeakMap();

// Compact trailers have a bedside clothes drawer instead of a tall cabinet.
// Keep the same front-of-fixture, wall and distance checks for both.
export function isWardrobeFixture(room,placement){
  return placement.type==="wardrobe" || (placement.type==="nightstand" &&
    !room.props.some(p=>p.type==="wardrobe") && room.props.some(p=>p.type==="bed"));
}

function crossesWall(from, to, wall) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const wx = wall.x2 - wall.x1, wz = wall.z2 - wall.z1;
  const det = dx * wz - dz * wx;
  if (Math.abs(det) < 1e-7) return false;
  const x = wall.x1 - from.x, z = wall.z1 - from.z;
  const t = (x * wz - z * wx) / det, u = (x * dz - z * dx) / det;
  return t > 0 && t < 1 && u >= 0 && u <= 1;
}

// The approach is in front of the physical wardrobe, not behind a partition
// or on the other side of a wall. Shared by prompt and authoritative check.
export function wardrobeAt(type, pos) {
  if (!isHomeInterior(type) || !Number.isFinite(pos?.x) || !Number.isFinite(pos?.z)) return null;
  const room = interiorRoom(type);
  if (!wardrobeCache.has(room)) wardrobeCache.set(room,(room.props??[]).flatMap(placement=>{
    if(!isWardrobeFixture(room,placement))return [];
    const p=homePropSpec(placement);
    return p?[{placement,p}]:[];
  }));
  for (const {placement,p} of wardrobeCache.get(room)) {
    const a = p.heading ?? 0, c = Math.cos(a), s = Math.sin(a);
    const dx = pos.x - p.x, dz = pos.z - p.z;
    const x = dx*c - dz*s, front = dx*s + dz*c - p.d/2;
    if (Math.abs(x) > p.w/2 + .18 || front < .15 || front > 1.35) continue;
    const face = {x:p.x + s*(p.d/2+.02), z:p.z + c*(p.d/2+.02)};
    if ((room.walls ?? []).some(wall => crossesWall(pos, face, wall))) continue;
    return placement;
  }
  return null;
}
