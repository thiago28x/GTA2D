import {GROCERY_JUICE_MACHINE,GROCERY_PRODUCE_STAND} from "./collection-venues.js";
import { ITEMS, resolveMenu } from "./items-catalog.js";
import { BAR_LAYOUTS } from "./bar-layouts.js";
import { SERVICE_INTERIORS, isServiceInterior } from "./service-interiors.js";
import { SERVICE_EXTERIOR_LINKS, serviceExteriorType, serviceDoorLocal } from "./service-exterior-entries.js";
import { PELICAN_BANK, PELICAN_BANK_ROOM } from "./pelican-bank.js";
import { GATOR_GALS_ROOM } from "./gator-gals-room.js";
import { TEARDROP_INTERIOR, TEARDROP_PRESET } from "./teardrop-interior.js";
import { GULFSTREAM_ENTRY, GULFSTREAM_INTERIOR, GULFSTREAM_PRESET } from "./gulfstream-interior.js";
import { estatePlans } from "./estate-interiors.js";
import { MAGNOLIA_INTERIOR, MAGNOLIA_PRESET } from "./magnolia-interior.js";
import { AZULEJO_INTERIOR, AZULEJO_PRESET } from "./azulejo-interior.js";
import { HOME_INTERIOR_PLANS } from "./home-interior-plans.js";
import { JAKE_STILT_INTERIOR, JAKE_STILT_PRESET } from "./jake-stilt-interior.js";
import { jakeUpperSlider } from "./stilt-house-layout.js";
import { TRAVIS_INTERIOR, TRAVIS_MOTORHOME_ENTRY, TRAVIS_MOTORHOME_PRESET, TRAVIS_MOTORHOME_SCALE } from "./travis-interior-layout.js";

// Private shops. The client predicts movement and the server replays batched inputs.
//
// Only the visiting player receives the cast, dialogue and transaction results.
//
// Rooms live in local pocket coordinates around the origin. The outdoor
// world is hidden client-side while inside, so local coords never collide
// with street coords on the wire (the server keeps the player parked at
// the return anchor and sends them no snapshots).

export const INTERIOR_ENTER_RADIUS = 2.4;
// Server tolerance on top of the client prompt radius (latency + prediction).
export const INTERIOR_ENTER_TOLERANCE = 0.8;

// Leave a full staff aisle behind the counter. The donut cases need side access.
export const SHOP_COUNTER = Object.freeze({
  z: -3.07, depth: .76, height: .88, stoolZ: -2.31,
  cashier: Object.freeze({x:1, z:-3.94, halfW:.25, halfD:.21}),
  halfWidths: Object.freeze({grocery:2.6, diner:2.95, ammuNation:3.2, donut:2.74, barber:2.2, bar:3.6, surf:2.6}),
});

export const GROCERY_LAYOUT = Object.freeze({
  bins: Object.freeze([-4.8,4.8]), rackZ:.64, rackDepth:3.92,
});

export const INTERIOR_ROOM = Object.freeze({
  width: 12,
  depth: 9,
  wallHeight: 2.6,
  spawn: Object.freeze({ x: 0, z: 3.3, heading: Math.PI }),
  exit: Object.freeze({ x: 0, z: 3.9, radius: 1.5 }),
});

const MIDNIGHT_BAR_ROOM = Object.freeze({
  width: 12,
  depth: 12,
  wallHeight: 2.6,
  centerZ: 1.5,
  spawn: Object.freeze({ x: 0, z: 6.3, heading: Math.PI }),
  exit: Object.freeze({ x: 0, z: 6.9, radius: 1.5 }),
});

// Stockroom shares the shop coordinate system. The partition is the old back wall.
const partitionZ = -INTERIOR_ROOM.depth / 2;
const doorX = -3.32, opening = 1.4;
const backZ = partitionZ - 4.5;
const halfWidth = INTERIOR_ROOM.width / 2;
const partition = [[-halfWidth,doorX-opening/2],[doorX+opening/2,halfWidth]]
  .map(([a,b]) => ({x:(a+b)/2,z:partitionZ-.15,halfW:(b-a)/2,halfD:.15}));
const walls = [
  {x:0,z:backZ-.15,halfW:halfWidth+.3,halfD:.15},
  ...[-1,1].map(side => ({x:side*(halfWidth+.15),z:(backZ+partitionZ)/2,halfW:.15,halfD:(partitionZ-backZ)/2})),
];
// Each pallet footprint includes all the cartons stacked on it.
const pallets = [
  [-5.2,-8.24,3],[-3.85,-8.24,2],[-2.5,-8.24,3],[-1.15,-8.24,2],
  [1.95,-8.24,2],[3.3,-8.24,3],[4.65,-8.24,2],
  [-5.2,-5.6,1],[-1.35,-5.55,1],[.05,-5.55,1],[3.8,-5.55,1],[5.15,-5.55,1],
].map(([x,z,tiers]) => ({x,z,tiers,halfW:.64,halfD:.59}));
export const STOCKROOM = {partitionZ,backZ,doorX,opening,partition,walls,pallets};
const groceryRoom = Object.freeze({...INTERIOR_ROOM,depth:INTERIOR_ROOM.depth+partitionZ-backZ,centerZ:(backZ-partitionZ)/2});

const barMenu = resolveMenu("bar");

const estates = {
  ...estatePlans,
  [MAGNOLIA_PRESET]: {label:MAGNOLIA_INTERIOR.label,room:MAGNOLIA_INTERIOR},
  [AZULEJO_PRESET]: {label:AZULEJO_INTERIOR.label,room:AZULEJO_INTERIOR},
};

export function isHomeInterior(type) {
  return Object.hasOwn(estates,type) || type === TEARDROP_PRESET || type === GULFSTREAM_PRESET || type === JAKE_STILT_PRESET || type === TRAVIS_MOTORHOME_PRESET || Object.hasOwn(HOME_INTERIOR_PLANS, type);
}

export function interiorRoom(type) {
  if (Object.hasOwn(estates,type)) return estates[type].room;
  if (type === TEARDROP_PRESET) return TEARDROP_INTERIOR;
  if (type === GULFSTREAM_PRESET) return GULFSTREAM_INTERIOR;
  if (type === JAKE_STILT_PRESET) return JAKE_STILT_INTERIOR;
  if (type === TRAVIS_MOTORHOME_PRESET) return TRAVIS_INTERIOR;
  if (isHomeInterior(type)) return HOME_INTERIOR_PLANS[type];
  if (type === "grocery") return groceryRoom;
  if (type === "gatorGals") return GATOR_GALS_ROOM;
  if (type === "bar") return MIDNIGHT_BAR_ROOM;
  if (type === "pelicanBank") return PELICAN_BANK_ROOM;
  if (isServiceInterior(type)) return SERVICE_INTERIORS[type];
  return Object.hasOwn(BAR_LAYOUTS, type) ? BAR_LAYOUTS[type] : INTERIOR_ROOM;
}

function venue(label, x, z, specialId) {
  return Object.freeze({ label, counter: Object.freeze({x,z,radius:1.65}),
    transactions: Object.freeze({special: ITEMS[specialId], ...barMenu}) });
}

// Each counter serves a menu from the common items catalog (items-catalog.js).
const homeTypes = Object.fromEntries(Object.entries(HOME_INTERIOR_PLANS).map(([key, plan]) => [key,
  Object.freeze({ label: plan.label, kind: "home", transactions: Object.freeze({}) }),
]));

export const INTERIOR_TYPES = Object.freeze({
  grocery: Object.freeze({
    label: "Grocery",
    counter: Object.freeze({ x: 0, z: -2.6, radius: 2.2 }),
    transactions: resolveMenu("grocery"),
  }),
  pelicanBank: Object.freeze({label:PELICAN_BANK.label,kind:"venue",transactions:Object.freeze({})}),
  gatorGals: Object.freeze({
    label: "Gator Gal’s",
    counter: Object.freeze({ x: GATOR_GALS_ROOM.counter.x, z: -1.94, radius: 1.55 }),
    transactions: resolveMenu("gatorGals"),
  }),
  diner: Object.freeze({
    label: "Diner",
    counter: Object.freeze({ x: 0, z: -2.6, radius: 2.2 }),
    transactions: resolveMenu("diner"),
  }),
  ammuNation: Object.freeze({
    label: "Ammu-Nation",
    counter: Object.freeze({ x: 0, z: -2.6, radius: 2.2 }),
    transactions: resolveMenu("ammuNation"),
  }),
  donut: Object.freeze({
    label: "glazed",
    counter: Object.freeze({ x: 0, z: -2.6, radius: 2.2 }),
    transactions: resolveMenu("donut"),
  }),
  barber: Object.freeze({
    label: "Barber",
    counter: Object.freeze({ x: 0, z: -2.6, radius: 2.2 }),
    transactions: resolveMenu("barber"),
  }),
  bar: Object.freeze({
    label: "Midnight Bar",
    counter: Object.freeze({ x: 0, z: -2.6, radius: 2.2 }),
    transactions: barMenu,
  }),
  tikiBar: venue("Salty Parrot Tiki Bar", 0, -.83, "limeCooler"),
  neonBar: venue("Rusty Anchor", -1.7, -2.42, "gingerAle"),
  fishBar: venue("Snapper Jack", -.58, -1.55, "catchOfDay"),
  surf: Object.freeze({
    label: "Surf Shop",
    counter: Object.freeze({ x: 0, z: -2.6, radius: 2.2 }),
    transactions: resolveMenu("surf"),
  }),
  ...Object.fromEntries(Object.entries(SERVICE_INTERIORS).map(([type,plan])=>[type,Object.freeze({label:plan.label,kind:"service",transactions:Object.freeze({})})])),
  ...homeTypes,
  ...Object.fromEntries(Object.entries(estates).map(([type,{label}])=>[type,
    Object.freeze({label,kind:"home",premiumHome:true,transactions:Object.freeze({})})])),
  [TEARDROP_PRESET]: Object.freeze({label:TEARDROP_INTERIOR.label,kind:"home",transactions:Object.freeze({})}),
  [GULFSTREAM_PRESET]: Object.freeze({label:GULFSTREAM_INTERIOR.label,kind:"home",transactions:Object.freeze({})}),
  [JAKE_STILT_PRESET]: Object.freeze({label:JAKE_STILT_INTERIOR.label,kind:"home",storyHome:true,transactions:Object.freeze({})}),
  [TRAVIS_MOTORHOME_PRESET]: Object.freeze({label:TRAVIS_INTERIOR.label,kind:"home",storyHome:true,transactions:Object.freeze({})}),
});

/** A missing override preserves the building preset's automatic behavior. */
export function normalizeInteriorConfig(value) {
  if (!value || typeof value !== "object" || typeof value.enabled !== "boolean") return null;
  const type = typeof value.type === "string" && Object.hasOwn(INTERIOR_TYPES, value.type) ? value.type : null;
  if (value.enabled && !type) return null;
  return { enabled: value.enabled, ...(type ? { type } : {}) };
}

// Looks the barber cycles through (player-mesh preset ids, see
// data/player-meshes.js). Buying again moves to the next look.
export const BARBER_LOOKS = Object.freeze([
  "skater_kid", "afro_groove", "artist_bob", "retro_rocker", "beach_surfer",
  "jogger_woman", "barista_girl", "night_clubber", "neon_club", "diva_noite",
  "musa_dia", "garota_cidade", "downtown_exec", "lifeguard_ray",
  "sailor_girl", "coral_breeze",
]);

// Building preset key -> interior type.
const PRESET_INTERIORS = Object.freeze({
  groceryStore: "grocery",
  sevenEleven: "grocery",
  diner: "diner",
  gatorGals: "gatorGals",
  pelicanBank: "pelicanBank",
  ammuNation: "ammuNation",
  donutShop: "donut",
  barberShop: "barber",
  surfShop: "surf",
  midnightBar: "bar",
  tikiBar: "tikiBar",
  neonBar: "neonBar",
  fishBar: "fishBar",
});

export const GROCERY_SIGN_NAMES = Object.freeze([
  "GROCERY",
  "K-MART",
  "LAWSON",
  "7 ELEVEN",
  "FAMILY MART",
  "CORNER MART",
  "SUNNY MART",
  "QUICK STOP",
  "PALM MARKET",
  "BAY MARKET",
]);

export const DINER_SIGN_NAMES = Object.freeze([
  "DINER",
  "STARLIGHT",
  "MEL'S DINER",
  "BLUE MOON",
  "SUNNY SIDE",
  "PALM DINER",
  "HIGHWAY 95",
  "COASTAL BITE",
]);

export const BARBER_SIGN_NAMES = Object.freeze([
  "BARBER",
  "FRESH CUTS",
  "KING'S FADE",
  "RAZOR CLUB",
  "PALM CUTS",
  "CLIP & SHAVE",
]);

export const SURF_SIGN_NAMES = Object.freeze([
  "SURF",
  "WAVE CO.",
  "REEF SHOP",
  "SALT & SAND",
  "TIDE LINE",
  "BOARD HOUSE",
]);

// Building sign text (upper-case) -> interior type. Covers default lots and
// procedural commercial halls whose recipe carries a sign but no preset key.
const SIGN_INTERIORS = Object.freeze({
  ...Object.fromEntries(GROCERY_SIGN_NAMES.map((name) => [name, "grocery"])),
  ...Object.fromEntries(DINER_SIGN_NAMES.map((name) => [name, "diner"])),
  ...Object.fromEntries(BARBER_SIGN_NAMES.map((name) => [name, "barber"])),
  ...Object.fromEntries(SURF_SIGN_NAMES.map((name) => [name, "surf"])),
  MARKET: "grocery",
  GROCERY: "grocery",
  DINER: "diner",
  "AMMU-NATION": "ammuNation",
  AMMUNATION: "ammuNation",
  GLAZED: "donut",
  DONUTS: "donut",
  BARBER: "barber",
  SURF: "surf",
  "MIDNIGHT BAR": "bar",
  "SALTY PARROT": "tikiBar",
  "RUSTY ANCHOR": "neonBar",
  "SNAPPER JACK": "fishBar",
});

/** True when a rooftop/gable sign word maps to an enterable interior. */
export function hasEnterableSign(signText) {
  const sign = String(signText || "").trim().toUpperCase();
  return Boolean(sign && Object.hasOwn(SIGN_INTERIORS, sign));
}

/**
 * Which interior (if any) a building anchor opens. An authored override
 * comes first if it fits the exterior. Generic trailers/mobile homes have
 * no automatic interior.
 */
export function canLinkInteriorType(anchor,type) {
  if (!anchor || !Object.hasOwn(INTERIOR_TYPES,type)) return false;
  if (isServiceInterior(type)) return anchor.presetKey === SERVICE_EXTERIOR_LINKS[type]?.presetKey;
  if (type === JAKE_STILT_PRESET) return anchor.presetKey === type && anchor.platformFloorY > 0;
  if (type === "gatorGals" || type === "pelicanBank" || isHomeInterior(type)) return anchor.presetKey === type;
  return true;
}

export function interiorTypeForAnchor(anchor) {
  if (!anchor) return null;
  const override = normalizeInteriorConfig(anchor.interior);
  if (override?.enabled === false) return null;
  if (override && canLinkInteriorType(anchor,override.type)) return override.type;
  const service=serviceExteriorType(anchor);
  if(service) return service;
  if (anchor.presetKey === JAKE_STILT_PRESET && anchor.platformFloorY > 0) return JAKE_STILT_PRESET;
  if (anchor.presetKey === TRAVIS_MOTORHOME_PRESET) return TRAVIS_MOTORHOME_PRESET;
  if (anchor.presetKey === TEARDROP_PRESET) return TEARDROP_PRESET;
  if (anchor.presetKey === GULFSTREAM_PRESET) return GULFSTREAM_PRESET;
  if (anchor.category === "trailer" || anchor.archetype === "mobileHome" || anchor.archetype === "trailerHome") {
    return null;
  }
  if (isHomeInterior(anchor.presetKey)) return anchor.presetKey;
  const byPreset = PRESET_INTERIORS[anchor.presetKey];
  if (byPreset) return byPreset;
  if (Object.hasOwn(BAR_LAYOUTS, anchor.archetype)) return anchor.archetype;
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
  neonBar: -1.6 / 10.4,
  fishBar: -1.9 / 9.8,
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
  const serviceType=interiorTypeForAnchor(anchor);
  const service=isServiceInterior(serviceType) ? serviceDoorLocal(serviceType,anchor,pad) : null;
  if(service) return {
    x:anchor.x+Math.cos(rotY)*service.x+Math.sin(rotY)*service.z,
    z:anchor.z-Math.sin(rotY)*service.x+Math.cos(rotY)*service.z,
  };
  if (anchor.presetKey === JAKE_STILT_PRESET) {
    const slider = jakeUpperSlider();
    const x = slider.x * scale, z = slider.porchZ * scale;
    return {
      x: anchor.x + Math.cos(rotY) * x + Math.sin(rotY) * z,
      z: anchor.z - Math.sin(rotY) * x + Math.cos(rotY) * z,
    };
  }
  if (isHomeInterior(anchor.presetKey)) {
    const travis = anchor.presetKey === TRAVIS_MOTORHOME_PRESET;
    const entry = travis ? TRAVIS_MOTORHOME_ENTRY : anchor.presetKey === GULFSTREAM_PRESET ? GULFSTREAM_ENTRY : interiorRoom(anchor.presetKey).exteriorEntry;
    const modelScale = scale * (travis ? TRAVIS_MOTORHOME_SCALE : 1);
    const lateral = entry.x * modelScale;
    const approachPad = travis ? Math.min(pad,.72) : entry.elevY ? pad * modelScale : pad;
    const dist = (entry.approachZ ?? entry.z) * modelScale + approachPad;
    return {
      x: anchor.x + Math.sin(rotY) * dist + Math.cos(rotY) * lateral,
      z: anchor.z + Math.cos(rotY) * dist - Math.sin(rotY) * lateral,
    };
  }
  const halfW = anchor.bodyHalfW
    ?? (anchor.archetype === "commercialHall"
      ? Math.max(0.5, (anchor.radiusX || 5) - 0.8 * scale)
      : anchor.radiusX || 3);
  const halfD = anchor.bodyHalfD
    ?? (anchor.archetype === "commercialHall"
      ? Math.max(0.5, (anchor.radiusZ || 3.4) - 0.4 * scale)
      : anchor.radiusZ || 2.8);
  const lateral = (DOOR_LATERAL_FRACTION[anchor.archetype] ?? 0) * halfW * 2;
  // The tiki counter and the fish shack's raised porch extend beyond the
  // rectangular shell. Place the ring on the ground at the deck edge.
  let front = halfD;
  if (anchor.archetype === "tikiBar") front = halfD * (5.9 * Math.cos(Math.PI / 8) / 3);
  if (anchor.archetype === "fishBar") front = halfD * (1 + 2.25 / 2.9);
  const dist = (anchor.bodyOffsetZ || 0) + front + pad;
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
    const entryY = isHomeInterior(type) && interiorRoom(type).exteriorEntry?.elevY;
    const facing = (anchor.rotY || 0) + (isServiceInterior(type) ? serviceDoorLocal(type,anchor)?.yaw ?? 0 : 0);
    doors.push({
      doorId: `door:${anchor.id}`,
      buildingId: anchor.id,
      type,
      label: INTERIOR_TYPES[type].label,
      x: point.x,
      z: point.z,
      ...(entryY ? {elevY:entryY * (anchor.scale || 1)} : {}),
      ...(anchor.presetKey === JAKE_STILT_PRESET && anchor.platformFloorY > 0
        ? {elevY:anchor.platformFloorY, enterRadius:1.35} : {}),
      // Heading that faces the building from the doorstep / faces the street.
      heading: normalizeAngle(facing + Math.PI),
      exitHeading: normalizeAngle(facing),
    });
  }
  return doors;
}

export function matchesInteriorDoorHeight(door, elevY = 0) {
  return door.elevY == null || Math.abs(elevY - door.elevY) <= .24;
}

/**
 * Wall + furniture colliders in room-local coords. The front wall is
 * solid: leaving is the exit ring interact, never walking through geometry.
 * Furniture colliders match the themed room visuals in
 * game3d/interior-world.js exactly.
 */
export function interiorColliders(type) {
  if (isHomeInterior(type)) return interiorRoom(type).colliders;
  if (type === "gatorGals") return GATOR_GALS_ROOM.colliders;
  if (type === "pelicanBank") return PELICAN_BANK_ROOM.colliders;
  if (isServiceInterior(type)) return SERVICE_INTERIORS[type].colliders;
  if (Object.hasOwn(BAR_LAYOUTS, type)) return BAR_LAYOUTS[type].colliders;
  const { width, depth, centerZ = 0 } = type === "grocery" ? INTERIOR_ROOM : interiorRoom(type);
  const hw = width / 2;
  const hd = depth / 2;
  const t = 0.3;
  const colliders = [
    ...(type === "grocery" ? [...partition,...walls,...pallets] :
      [{ x: 0, z: centerZ - hd - t / 2, halfW: hw + t, halfD: t / 2 }]), // back
    { x: 0, z: centerZ + hd + t / 2, halfW: hw + t, halfD: t / 2 }, // front (door wall)
    { x: -hw - t / 2, z: centerZ, halfW: t / 2, halfD: hd + t }, // left
    { x: hw + t / 2, z: centerZ, halfW: t / 2, halfD: hd + t }, // right
  ];
  const {z,depth:counterDepth,halfWidths} = SHOP_COUNTER;
  if (halfWidths[type]) colliders.push({x:0,z,halfW:halfWidths[type],halfD:counterDepth/2}, SHOP_COUNTER.cashier);
  if (type === "grocery") {
    // Entrance bins, coolers and four long aisles.
    for (const x of GROCERY_LAYOUT.bins) colliders.push({x,z:3.3,halfW:.56,halfD:.46});
    for(const fixture of [GROCERY_JUICE_MACHINE,GROCERY_PRODUCE_STAND])colliders.push({x:fixture.x,z:fixture.z,halfW:fixture.w/2,halfD:fixture.d/2});
    for (const sx of [-4.4, -2.2, 2.2, 4.4]) {
      colliders.push({ x: sx, z: GROCERY_LAYOUT.rackZ, halfW: 0.55, halfD: GROCERY_LAYOUT.rackDepth/2 });
    }
    colliders.push({ x: -4.9, z: -3.4, halfW: 0.9, halfD: 0.45 });
    colliders.push({ x: 4.9, z: -3.4, halfW: 0.9, halfD: 0.45 });
  } else if (type === "diner") {
    // Counter across the back, booths along both side walls, cafe tables.
    for (const sx of [-4.9, 4.9]) {
      for (const sz of [-1.2, 1.4]) {
        colliders.push({ x: sx, z: sz, halfW: 0.95, halfD: 1.05 });
      }
    }
    for (const sx of [-2.4, 0, 2.4]) {
      colliders.push({ x: sx, z: 0.9, halfW: 0.55, halfD: 0.55 });
    }
  } else if (type === "ammuNation") {
    // Counter + glass display cases either side, armor rack mid-room.
    for (const sx of [-4.4, 4.4]) {
      colliders.push({ x: sx, z: 0.2, halfW: 0.7, halfD: 1.8 });
    }
    colliders.push({ x: 0, z: 1.6, halfW: 0.8, halfD: 0.5 });
  } else if (type === "donut") {
    // Counter, display cases flanking it, cafe tables mid-room.
    for (const sx of [-4.9, 4.9]) {
      colliders.push({ x: sx, z: -3.4, halfW: 0.9, halfD: 0.45 });
    }
    for (const sx of [-2.4, 0, 2.4]) {
      colliders.push({ x: sx, z: 0.9, halfW: 0.55, halfD: 0.55 });
    }
  } else if (type === "barber") {
    // Reception counter, row of barber chairs, waiting bench.
    for (const sx of [-3.6, -1.2, 1.2, 3.6]) {
      colliders.push({ x: sx, z: -0.6, halfW: 0.6, halfD: 0.6 });
    }
    colliders.push({ x: 0, z: 2.2, halfW: 1.4, halfD: 0.4 });
  } else if (type === "bar") {
    // Long counter, rotated snooker table mid-room, booths on side walls, jukebox front-left.
    colliders.push({ x: 0, z: 1.5, halfW: 0.95, halfD: 1.6 });
    for (const sx of [-4.9, 4.9]) {
      colliders.push({ x: sx, z: 1.5, halfW: 0.8, halfD: 1.6 });
    }
    colliders.push({ x: -5.35, z: 5.0, halfW: 0.6, halfD: 0.7 });
  } else if (type === "surf") {
    // Counter, surfboard racks on side walls, clothing racks mid-room.
    for (const sx of [-4.9, 4.9]) {
      colliders.push({ x: sx, z: 0.2, halfW: 0.6, halfD: 2.0 });
    }
    for (const sx of [-2.2, 2.2]) {
      colliders.push({ x: sx, z: 0.6, halfW: 0.55, halfD: 1.6 });
    }
  }
  return colliders;
}
