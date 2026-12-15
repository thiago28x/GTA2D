// Private, client-simulated shop interiors (system #6).
//
// Performance contract (Thiago, 2026-12-14): interiors are solo. The client
// owns movement/camera/NPCs inside; the server only tracks
// player.interior { type, doorId, returnAnchor } and validates enter/exit
// and transactions. No other player is ever simulated or rendered inside.
//
// Rooms live in local pocket coordinates around the origin. The outdoor
// world is hidden client-side while inside, so local coords never collide
// with street coords on the wire (the server keeps the player parked at
// the return anchor and sends them no snapshots).

export const INTERIOR_ENTER_RADIUS = 2.4;
// Server tolerance on top of the client prompt radius (latency + prediction).
export const INTERIOR_ENTER_TOLERANCE = 0.8;

export const INTERIOR_ROOM = Object.freeze({
  width: 12,
  depth: 9,
  wallHeight: 2.6,
  spawn: Object.freeze({ x: 0, z: 3.3, heading: Math.PI }),
  exit: Object.freeze({ x: 0, z: 3.9, radius: 1.5 }),
});

// One entry per enterable shop type. #3 (Ammu-Nation) plugs in by adding a
// type here plus its preset/sign mapping below; the enter/exit/transaction
// plumbing is generic.
export const INTERIOR_TYPES = Object.freeze({
  grocery: Object.freeze({
    label: "Grocery",
    counter: Object.freeze({ x: 0, z: -2.6, radius: 2.2 }),
    transactions: Object.freeze({
      snack: Object.freeze({ label: "Snack", price: 10, heal: 30 }),
    }),
  }),
  diner: Object.freeze({
    label: "Diner",
    counter: Object.freeze({ x: 0, z: -2.6, radius: 2.2 }),
    transactions: Object.freeze({
      meal: Object.freeze({ label: "Meal", price: 20, heal: "full" }),
    }),
  }),
  // Reserved for #3: no building preset exists yet, so no door maps here
  // until the Ammu-Nation mesh lands and a preset/sign is registered.
  ammuNation: Object.freeze({
    label: "Ammu-Nation",
    counter: Object.freeze({ x: 0, z: -2.6, radius: 2.2 }),
    transactions: Object.freeze({}),
  }),
});

// Building preset key -> interior type.
const PRESET_INTERIORS = Object.freeze({
  groceryStore: "grocery",
  diner: "diner",
  ammuNation: "ammuNation",
});

// Building sign text (upper-case) -> interior type. Covers default lots and
// procedural commercial halls whose recipe carries a sign but no preset key.
const SIGN_INTERIORS = Object.freeze({
  MARKET: "grocery",
  GROCERY: "grocery",
  DINER: "diner",
  "AMMU-NATION": "ammuNation",
  AMMUNATION: "ammuNation",
});

/**
 * Which interior (if any) a building anchor opens. Trailers/mobile homes
 * deliberately map to nothing: safehouse is deferred (Thiago, 2026-12-14),
 * trailers stay decoration.
 */
export function interiorTypeForAnchor(anchor) {
  if (!anchor) return null;
  if (anchor.category === "trailer" || anchor.archetype === "mobileHome" || anchor.archetype === "trailerHome") {
    return null;
  }
  const byPreset = PRESET_INTERIORS[anchor.presetKey];
  if (byPreset) return byPreset;
  const sign = String(anchor.signText || "").trim().toUpperCase();
  return SIGN_INTERIORS[sign] || null;
}

function normalizeAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

// Actual front-door lateral offset per archetype, as a fraction of building
// width, matching the builders in buildings3d/archetypes/*.js (commercialHall
// door sits at -w*0.22, left of center — the ring must sit on the door, not
// the building centerline). Unknown archetypes default to centered.
const DOOR_LATERAL_FRACTION = Object.freeze({
  commercialHall: -0.22,
  bungalow: -0.22,
  porchCottage: -0.24,
  civicStation: -0.22,
});

/**
 * Front-face door point for a building anchor, aligned with the mesh's real
 * door. Buildings face local +Z (world.js POI convention: rotY 0 -> door at
 * +Z, rotY PI -> door at -Z), so the outward normal is (sin rotY, cos rotY)
 * and local +X (building right) is (cos rotY, -sin rotY).
 */
export function doorPointForAnchor(anchor, pad = 1.15) {
  const rotY = anchor.rotY || 0;
  // Exact body extents when the layout provides them; radiusX/Z are inflated
  // lot bounds, so strip the known commercialHall inflation as a fallback.
  const scale = anchor.scale || 1;
  const halfW = anchor.bodyHalfW
    ?? (anchor.archetype === "commercialHall"
      ? Math.max(0.5, (anchor.radiusX || 5) - 0.8 * scale)
      : anchor.radiusX || 3);
  const halfD = anchor.bodyHalfD
    ?? (anchor.archetype === "commercialHall"
      ? Math.max(0.5, (anchor.radiusZ || 3.4) - 0.4 * scale)
      : anchor.radiusZ || 2.8);
  const lateral = (DOOR_LATERAL_FRACTION[anchor.archetype] ?? 0) * halfW * 2;
  const dist = (anchor.bodyOffsetZ || 0) + halfD + pad;
  return {
    x: anchor.x + Math.sin(rotY) * dist + Math.cos(rotY) * lateral,
    z: anchor.z + Math.cos(rotY) * dist - Math.sin(rotY) * lateral,
  };
}

/** Back-face point (pickups/collectibles hide behind buildings). */
export function backPointForAnchor(anchor, pad = 1.2, lateral = 0) {
  const rotY = anchor.rotY || 0;
  const dist = (anchor.radiusZ || 2.8) + pad;
  // Local +X (right when facing +Z) in world space.
  const rightX = Math.cos(rotY);
  const rightZ = -Math.sin(rotY);
  return {
    x: anchor.x - Math.sin(rotY) * dist + rightX * lateral,
    z: anchor.z - Math.cos(rotY) * dist + rightZ * lateral,
  };
}

/**
 * Derive enterable doors from building anchors (shared/island-layout.js).
 * Editor move/delete flows through the anchors, so doors follow for free.
 */
export function deriveDoors(buildingAnchors = []) {
  const doors = [];
  for (const anchor of buildingAnchors) {
    const type = interiorTypeForAnchor(anchor);
    if (!type) continue;
    const point = doorPointForAnchor(anchor);
    doors.push({
      doorId: `door:${anchor.id}`,
      buildingId: anchor.id,
      type,
      label: INTERIOR_TYPES[type].label,
      x: point.x,
      z: point.z,
      // Heading that faces the building from the doorstep / faces the street.
      heading: normalizeAngle((anchor.rotY || 0) + Math.PI),
      exitHeading: normalizeAngle(anchor.rotY || 0),
    });
  }
  return doors;
}

/**
 * Wall + furniture AABB colliders in room-local coords. The front wall is
 * solid: leaving is the exit ring interact, never walking through geometry.
 * Furniture colliders match the themed room visuals in
 * game3d/interior-world.js exactly.
 */
export function interiorColliders(type) {
  const { width, depth } = INTERIOR_ROOM;
  const hw = width / 2;
  const hd = depth / 2;
  const t = 0.3;
  const colliders = [
    { x: 0, z: -hd - t / 2, halfW: hw + t, halfD: t / 2 }, // back
    { x: 0, z: hd + t / 2, halfW: hw + t, halfD: t / 2 }, // front (door wall)
    { x: -hw - t / 2, z: 0, halfW: t / 2, halfD: hd + t }, // left
    { x: hw + t / 2, z: 0, halfW: t / 2, halfD: hd + t }, // right
  ];
  if (type === "grocery") {
    // Counter across the back, shelf rows either side of a center aisle.
    colliders.push({ x: 0, z: -3.4, halfW: 2.6, halfD: 0.45 });
    for (const sx of [-4.4, -2.2, 2.2, 4.4]) {
      colliders.push({ x: sx, z: 0.4, halfW: 0.55, halfD: 2.2 });
    }
    colliders.push({ x: -4.9, z: -3.4, halfW: 0.9, halfD: 0.45 });
    colliders.push({ x: 4.9, z: -3.4, halfW: 0.9, halfD: 0.45 });
  } else if (type === "diner") {
    // Counter across the back, booths along both side walls, cafe tables.
    colliders.push({ x: 0, z: -3.4, halfW: 3.2, halfD: 0.45 });
    for (const sx of [-4.9, 4.9]) {
      for (const sz of [-1.2, 1.4]) {
        colliders.push({ x: sx, z: sz, halfW: 0.95, halfD: 1.05 });
      }
    }
    for (const sx of [-2.4, 0, 2.4]) {
      colliders.push({ x: sx, z: 0.9, halfW: 0.55, halfD: 0.55 });
    }
  } else if (type === "ammuNation") {
    colliders.push({ x: 0, z: -3.4, halfW: 3.2, halfD: 0.45 });
  }
  return colliders;
}
