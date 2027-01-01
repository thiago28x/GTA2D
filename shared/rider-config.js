import { YACHTS } from "./yachts.js";

/**
 * Seat offsets (in vehicle.bodyGroup local space: +X forward, +Y up, +Z right)
 * and procedural pose names for open-top / straddle vehicles where the rider is visible.
 */
export const SEATED_VEHICLE_CONFIGS = {
  ...Object.fromEntries(Object.values(YACHTS).map(({ id, seatLocal }) => [id, {
    seatLocal, poseActive: "sit_speedboat", poseIdle: "sit_speedboat_idle", tagOffsetY: seatLocal.y + .60,
  }])),
  // Watercraft
  jetSki: {
    seatLocal: { x: -0.10, y: 0.72, z: 0 },
    poseActive: "sit_jetski",
    poseIdle: "sit_jetski_idle",
    tagOffsetY: 1.55,
  },
  speedboat: {
    seatLocal: { x: -0.08, y: 0.98, z: -0.32 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.65,
  },
  sailboat: {
    seatLocal: { x: -1.35, y: 0.98, z: 0 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.65,
  },

  airboat: {
    // Raised operator seat behind the passenger benches.
    seatLocal: { x: -0.66, y: 0.97, z: 0 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.56,
  },

  // Quads, scooters, bicycles & motorcycles (centered on z = 0)
  quadBike: {
    seatLocal: { x: -0.10, y: 0.90, z: 0 },
    poseActive: "sit_quad",
    poseIdle: "sit_quad_idle",
    tagOffsetY: 1.65,
  },
  scooter: {
    seatLocal: { x: -0.14, y: 0.80, z: 0 },
    poseActive: "sit_scooter",
    poseIdle: "sit_scooter_idle",
    tagOffsetY: 1.60,
  },
  bicycle: {
    seatLocal: { x: -0.26, y: 0.96, z: 0 },
    poseActive: "sit_bicycle",
    poseIdle: "sit_bicycle_idle",
    tagOffsetY: 1.60,
  },
  bmxBike: {
    seatLocal: { x: -0.22, y: 0.82, z: 0 },
    poseActive: "sit_bicycle",
    poseIdle: "sit_bicycle_idle",
    tagOffsetY: 1.55,
  },
  harleyCruiser: {
    seatLocal: { x: -0.24, y: 0.72, z: 0 },
    poseActive: "sit_motorcycle",
    poseIdle: "sit_motorcycle_idle",
    tagOffsetY: 1.60,
  },
  dirtBike: {
    seatLocal: { x: -0.14, y: 0.98, z: 0 },
    poseActive: "sit_motorcycle",
    poseIdle: "sit_motorcycle_idle",
    tagOffsetY: 1.65,
  },
  sportBike: {
    seatLocal: { x: -0.28, y: 0.88, z: 0 },
    poseActive: "sit_sportbike",
    poseIdle: "sit_sportbike_idle",
    tagOffsetY: 1.55,
  },

  // Open-cockpit 4-wheel & utility vehicles
  golfCart: {
    seatLocal: { x: -0.20, y: 0.48, z: -0.26 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.75,
  },
  sandBuggy: {
    seatLocal: { x: -0.20, y: 0.34, z: -0.22 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.65,
  },
  goKart: {
    seatLocal: { x: -0.26, y: 0.32, z: 0 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.50,
  },
  forklift: {
    seatLocal: { x: -0.24, y: 0.88, z: 0 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.95,
  },

  // Open cabins without bespoke driver rigs.
  ...Object.fromEntries(["batmobile66","jurassicJeep","mach5","shelbyCobra"].map(id=>[id,{
    seatLocal:{x:-.10,y:id==="jurassicJeep" ? .68 : .48,z:-.32},
    poseActive:"sit_speedboat",poseIdle:"sit_speedboat_idle",tagOffsetY:1.65,
  }])),
  // Open-top regular cars
  redConvertible: {
    seatLocal: { x: -0.05, y: 0.54, z: -0.32 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.60,
  },
  homerPinkSedan: {
    seatLocal: { x: -0.06, y: 0.56, z: -0.32 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.62,
  },
  beachBuggy: {
    seatLocal: { x: -0.20, y: 0.48, z: -0.24 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.55,
  },
  offroadJeep: {
    seatLocal: { x: -0.20, y: 0.68, z: -0.32 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.75,
  },
};

const FALLBACK_SEATED_CONFIG = {
  seatLocal: { x: -0.10, y: 0.56, z: -0.28 },
  poseActive: "sit_speedboat",
  poseIdle: "sit_speedboat_idle",
  tagOffsetY: 1.65,
};

/**
 * Returns true for enclosed aircraft (helicopters, seaplanes, any plane)
 * where the rider character must remain hidden.
 */
export function isHiddenRiderVehicle(vehicle) {
  if (!vehicle) return true;
  const category = vehicle.category ?? vehicle.spec?.category;
  if (category==="air" || category==="aircraft" || vehicle.spec?.enclosedCabin===true) return true;
  const id = String(vehicle.carId || vehicle.modelId || vehicle.spec?.id || "").toLowerCase();
  if (!id) return false;
  return id.includes("heli") || id.includes("plane") || id.includes("aircraft") || id.includes("jet_plane");
}

export function getSeatedVehicleConfig(vehicle, { allowFallback = false } = {}) {
  if (!vehicle || isHiddenRiderVehicle(vehicle)) return null;
  const model = vehicle.carId || vehicle.modelId || vehicle.spec?.id || null;
  const carId = model === "wakeComplaint" ? "jetSki" : model;
  if (carId && SEATED_VEHICLE_CONFIGS[carId]) {
    return SEATED_VEHICLE_CONFIGS[carId];
  }
  return allowFallback ? FALLBACK_SEATED_CONFIG : null;
}

export function isSeatedOpenVehicle(vehicle) {
  return Boolean(getSeatedVehicleConfig(vehicle));
}

// Model coordinates match the driver rig. Tandem riders sit aft, never at the controls.
const tandem = new Set(["jetSki","wakeComplaint","quadBike","harleyCruiser","sportBike","dirtBike","scooter"]);
const passengerSeats = {
  airboat:{x:.48,y:.67,z:.32}, sailboat:{x:-.42,y:.98,z:.48},
  slipHappens:{x:-.22,y:1.31,z:.51},
};
for (const id of tandem) {
  const seat = SEATED_VEHICLE_CONFIGS[id==="wakeComplaint"?"jetSki":id].seatLocal;
  passengerSeats[id] = {x:seat.x-.55,y:seat.y+.05,z:0,tandem:true};
}
for (const [id,{seatLocal}] of Object.entries(SEATED_VEHICLE_CONFIGS)) {
  if (seatLocal.z < 0 && !passengerSeats[id]) passengerSeats[id] = {...seatLocal,z:-seatLocal.z};
}
export function openPassengerSeat(vehicle) {
  const id = vehicle.carId ?? vehicle.modelId ?? vehicle.spec?.id;
  return passengerSeats[id] ?? null;
}
