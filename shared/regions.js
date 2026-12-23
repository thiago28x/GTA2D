export const DEFAULT_REGION_ID = "vice-key-1";

/**
 * Island progression map. Each island is an isolated regionId backed by
 * its own <=30-player GameRoom instances so sync & physics stay O(30).
 * Level gating is unlock-based (minLevel only: higher-level players can revisit earlier islands).
 * Crime leveling gates for the 5 live islands: Lv 1 / 3 / 6 / 10 / 15
 * (level derives from banked crime points, shared/crime-levels.js).
 * Islands 6-10 are parked for now; their gates are placeholders.
 */
export const REGIONS = [
  {
    id: "vice-key-1",
    index: 1,
    name: "Vice Key",
    tagline: "Stilt houses, bait shacks & cheap rides on the starter key.",
    minLevel: 1,
    maxPlayers: 30,
    trafficCount: 30,
    mapScale: 1.0,
    layoutKey: "vice-key",
    vehicleTier: "Cheap Sedans & Hatchbacks",
    housingStyle: "Stilt Houses & Trailer Lots",
    bridgeLinks: { prev: null, next: "mangrove-bay-2" },
  },
  {
    id: "mangrove-bay-2",
    index: 2,
    name: "Mangrove Bay",
    tagline: "Muddy docks, boardwalk shacks & beat-up coastal pickups.",
    minLevel: 3,
    maxPlayers: 30,
    trafficCount: 30,
    mapScale: 1.15,
    layoutKey: "vice-key",
    vehicleTier: "Beaters & Pickups",
    housingStyle: "Waterfront Shacks",
    bridgeLinks: { prev: "vice-key-1", next: "rust-harbor-3" },
  },
  {
    id: "rust-harbor-3",
    index: 3,
    name: "Rust Harbor",
    tagline: "Container yards, dry docks & heavy street muscle.",
    minLevel: 6,
    maxPlayers: 30,
    trafficCount: 30,
    mapScale: 1.3,
    layoutKey: "vice-key",
    vehicleTier: "Utility Vans & Muscle",
    housingStyle: "Industrial Docks & Lofts",
    bridgeLinks: { prev: "mangrove-bay-2", next: "pelican-strip-4" },
  },
  {
    id: "pelican-strip-4",
    index: 4,
    name: "Pelican Strip",
    tagline: "Neon motels, midnight diners & fast coastal coupes.",
    minLevel: 10,
    maxPlayers: 30,
    trafficCount: 32,
    mapScale: 1.45,
    layoutKey: "vice-key",
    vehicleTier: "Street Coupes",
    housingStyle: "Motels & Diners",
    bridgeLinks: { prev: "rust-harbor-3", next: "coral-heights-5" },
  },
  {
    id: "coral-heights-5",
    index: 5,
    name: "Coral Heights",
    tagline: "Pastel bungalows, palm boulevards & armored SUVs.",
    minLevel: 15,
    maxPlayers: 30,
    trafficCount: 32,
    mapScale: 1.6,
    layoutKey: "vice-key",
    vehicleTier: "Sedans & SUVs",
    housingStyle: "Suburban Bungalows",
    bridgeLinks: { prev: "pelican-strip-4", next: "neon-marina-6" },
  },
  {
    id: "neon-marina-6",
    index: 6,
    name: "Neon Marina",
    tagline: "Yacht slips, synth bars, street bikes & turbo sports cars.",
    minLevel: 26,
    maxPlayers: 30,
    trafficCount: 34,
    mapScale: 1.75,
    layoutKey: "vice-key",
    vehicleTier: "Sports Cars & Bikes",
    housingStyle: "Yacht Clubs & Condos",
    bridgeLinks: { prev: "coral-heights-5", next: "sunset-blvd-7" },
  },
  {
    id: "sunset-blvd-7",
    index: 7,
    name: "Sunset Blvd",
    tagline: "Oceanfront strips, nightclubs & drift convertibles.",
    minLevel: 31,
    maxPlayers: 30,
    trafficCount: 34,
    mapScale: 1.9,
    layoutKey: "vice-key",
    vehicleTier: "Tuners & Convertibles",
    housingStyle: "Palm Avenues & Clubs",
    bridgeLinks: { prev: "neon-marina-6", next: "starlight-isle-8" },
  },
  {
    id: "starlight-isle-8",
    index: 8,
    name: "Starlight Isle",
    tagline: "Gated bridges, hillside villas & roaring supercars.",
    minLevel: 36,
    maxPlayers: 30,
    trafficCount: 36,
    mapScale: 2.1,
    layoutKey: "vice-key",
    vehicleTier: "Luxury & Supercars",
    housingStyle: "Hillside Villas",
    bridgeLinks: { prev: "sunset-blvd-7", next: "emerald-keys-9" },
  },
  {
    id: "emerald-keys-9",
    index: 9,
    name: "Emerald Keys",
    tagline: "Private island estates, helipads & exotic collector fleets.",
    minLevel: 41,
    maxPlayers: 30,
    trafficCount: 36,
    mapScale: 2.3,
    layoutKey: "vice-key",
    vehicleTier: "Exotic Fleet",
    housingStyle: "Private Estates",
    bridgeLinks: { prev: "starlight-isle-8", next: "miami-core-10" },
  },
  {
    id: "miami-core-10",
    index: 10,
    name: "Miami Core",
    tagline: "Downtown skyline, penthouses, hypercars & top-tier bikes.",
    minLevel: 46,
    maxPlayers: 30,
    trafficCount: 32,
    mapScale: 2.5,
    layoutKey: "vice-key",
    vehicleTier: "Hypercars & Top Bikes",
    housingStyle: "Downtown Skyline & Penthouses",
    bridgeLinks: { prev: "emerald-keys-9", next: null },
  },
];

export const REGIONS_BY_ID = Object.freeze(
  Object.assign(Object.create(null), Object.fromEntries(REGIONS.map((r) => [r.id, r])))
);

export function getRegion(regionId) {
  return typeof regionId === "string" && Object.hasOwn(REGIONS_BY_ID, regionId) ? REGIONS_BY_ID[regionId] : null;
}

export function isRegionUnlocked(regionId, playerLevel = 1) {
  const region = getRegion(regionId);
  if (!region) return false;
  const lvl = Math.max(1, Math.floor(Number(playerLevel) || 1));
  return lvl >= region.minLevel;
}

export function getUnlockedRegions(playerLevel = 1) {
  const lvl = Math.max(1, Math.floor(Number(playerLevel) || 1));
  return REGIONS.filter((r) => lvl >= r.minLevel);
}

export function getHighestUnlockedRegion(playerLevel = 1) {
  const unlocked = getUnlockedRegions(playerLevel);
  return unlocked.length > 0 ? unlocked[unlocked.length - 1] : REGIONS[0];
}
