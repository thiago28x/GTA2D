import { REDBAN_PERSONNEL_DOOR } from "../shared/service-exterior-entries.js";
import { JAKE_BLUE_STILT_SHELL } from "../shared/stilt-house-layout.js";
import { FOAM_SCALE } from "../shared/sudden-foam.js";
import savedModelScales from "./model-scales-data.js";
import { depotParking, depotSpots } from "../shared/taxi-depot.js";
import { luxuryEstateSpec } from "../shared/luxury-estates.js";
import { FLORIDA_HOME_LAYOUTS } from "../shared/florida-suburban.js";
import { almostNewAutoSpots } from "../shared/almost-new-auto.js";
import { TRAVIS_MOTORHOME_PRESET, TRAVIS_MOTORHOME_SCALE } from "../shared/travis-interior-layout.js";

import { LUCKY_TIDE_CASINO } from "../shared/lucky-tide-casino.js";
import { VICE_LANDMARKS } from "../shared/vice-landmarks.js";

function makeRng(seed) {
  let s = (Math.floor(Number(seed)) >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function range(rng, min, max) {
  return min + rng() * (max - min);
}

/**
 * Curated cozy coastal/suburban color palettes matching all 7 reference images.
 */
export const PALETTES = {
  ref6Coastal: {
    name: "Coastal Coral & Teal",
    wall: "#f09f84",
    roof: "#318264",
    roofTrim: "#224a3e",
    carportRoof: "#505a64",
    carportPost: "#237872",
    door: "#e8762c",
    awning: "#248076",
    awningTrim: "#19524d",
    shutter: "#99613c",
    chimney: "#f0ece0",
    foundation: "#968a80",
    porchWood: "#ad7042",
    porchRoof: "#d8dcde",
    railColor: "#8c5733",
    deckWood: "#ab7245",
    stiltWood: "#7d4f2f",
    rustPatch: "#b5663a",
    bumpWood: "#b37342",
    signBg: "#f5c84c",
    signText: "#282238",
    signBorder: "#282238",
    chairSeat: "#f2f4f6",
  },
  ref1BlueCottage: {
    name: "Sky Blue & Slate",
    wall: "#a6d5e6",
    roof: "#686a78",
    roofTrim: "#3d3f4a",
    carportRoof: "#5c646e",
    carportPost: "#f2efe6",
    door: "#d46a40",
    awning: "#f06589",
    awningTrim: "#b53f5e",
    shutter: "#8a5634",
    chimney: "#575b66",
    foundation: "#8b8f96",
    porchWood: "#b37444",
    porchRoof: "#dbe0e3",
    railColor: "#f2efe6",
    deckWood: "#ab7245",
    stiltWood: "#7d4f2f",
    rustPatch: "#b5663a",
    bumpWood: "#b37342",
    signBg: "#f5c84c",
    signText: "#282238",
    signBorder: "#282238",
    chairSeat: "#f2f4f6",
  },
  ref3BayouTeal: {
    name: "Seafoam Teal & Silver",
    wall: "#78c2c7",
    roof: "#d4dadf",
    roofTrim: "#525a63",
    carportRoof: "#6c757e",
    carportPost: "#8c5c3b",
    door: "#e57644",
    awning: "#bd6a3d",
    awningTrim: "#753c1f",
    shutter: "#875334",
    chimney: "#f0ece0",
    foundation: "#8a827a",
    porchWood: "#b37444",
    porchRoof: "#dbe0e3",
    railColor: "#9c663d",
    deckWood: "#ab7245",
    stiltWood: "#7d4f2f",
    rustPatch: "#b8683d",
    bumpWood: "#aa6c40",
    signBg: "#f7edd0",
    signText: "#cf4434",
    signBorder: "#cf4434",
    chairSeat: "#e88a64",
  },
  jakeBlue: {
    name: "Faded Teal Keys (jake_blue_stilt)",
    wall: "#6fb3a8",
    roof: "#b8bcc0",
    roofTrim: "#5d646c",
    carportRoof: "#8b939c",
    carportPost: "#8d7a63",
    door: "#5d7a72",
    awning: "#7d8b84",
    awningTrim: "#4d5d57",
    shutter: "#9aa39b",
    chimney: "#c9c2b4",
    foundation: "#8a827a",
    porchWood: "#9a6a42",
    porchRoof: "#c9ced1",
    railColor: "#8a5f3a",
    deckWood: "#9a6a42",
    stiltWood: "#8d7a63",
    rustPatch: "#9a6a4a",
    bumpWood: "#9a6a42",
    signBg: "#f7edd0",
    signText: "#2c5a52",
    signBorder: "#2c5a52",
    chairSeat: "#3ec2b8",
  },
  colonyDeco: {
    name: "colonyDeco", wall: "#f4f1e6", roof: "#2e8a94", roofTrim: "#2e8a94",
    carportRoof: "#d9e0d8", carportPost: "#faf6ec", door: "#2e8a94",
    awning: "#2e8a94", awningTrim: "#2e8a94", shutter: "#2e8a94",
    chimney: "#ebe2cc", foundation: "#949188", porchWood: "#a87043",
    porchRoof: "#e3e6de", railColor: "#faf6ec", deckWood: "#a87043",
    stiltWood: "#734a2b", rustPatch: "#a86239", bumpWood: "#a87043",
    signBg: "#f4f1e6", signText: "#c22e3e", signBorder: "#c22e3e",
    chairSeat: "#f2f4f6",
  },
  boulevardPastel: {
    name: "boulevardPastel", wall: "#f2e39a", roof: "#c22e3e", roofTrim: "#c22e3e",
    carportRoof: "#d9e0d8", carportPost: "#faf6ec", door: "#c22e3e",
    awning: "#c22e3e", awningTrim: "#c22e3e", shutter: "#c22e3e",
    chimney: "#ebe2cc", foundation: "#949188", porchWood: "#a87043",
    porchRoof: "#e3e6de", railColor: "#faf6ec", deckWood: "#a87043",
    stiltWood: "#734a2b", rustPatch: "#a86239", bumpWood: "#a87043",
    signBg: "#f2e39a", signText: "#c22e3e", signBorder: "#c22e3e",
    chairSeat: "#f2f4f6",
  },
  beaconPink: {
    name: "beaconPink", wall: "#f6cdd3", roof: "#2c6ea8", roofTrim: "#2c6ea8",
    carportRoof: "#d9e0d8", carportPost: "#faf6ec", door: "#2c6ea8",
    awning: "#2c6ea8", awningTrim: "#2c6ea8", shutter: "#2c6ea8",
    chimney: "#ebe2cc", foundation: "#949188", porchWood: "#a87043",
    porchRoof: "#e3e6de", railColor: "#faf6ec", deckWood: "#a87043",
    stiltWood: "#734a2b", rustPatch: "#a86239", bumpWood: "#a87043",
    signBg: "#f6cdd3", signText: "#2c4a8a", signBorder: "#2c4a8a",
    chairSeat: "#f2f4f6",
  },
  fontaineWhite: {
    name: "fontaineWhite", wall: "#f6f5f0", roof: "#c9ced1", roofTrim: "#c9ced1",
    carportRoof: "#d9e0d8", carportPost: "#faf6ec", door: "#c9ced1",
    awning: "#2ec8c0", awningTrim: "#c9ced1", shutter: "#c9ced1",
    chimney: "#ebe2cc", foundation: "#949188", porchWood: "#a87043",
    porchRoof: "#e3e6de", railColor: "#faf6ec", deckWood: "#a87043",
    stiltWood: "#734a2b", rustPatch: "#a86239", bumpWood: "#a87043",
    signBg: "#f6f5f0", signText: "#2c5a6e", signBorder: "#2c5a6e",
    chairSeat: "#f2f4f6",
  },
  collinsWhite: {
    name: "collinsWhite", wall: "#f2efe8", roof: "#b8bcc0", roofTrim: "#b8bcc0",
    carportRoof: "#d9e0d8", carportPost: "#faf6ec", door: "#b8bcc0",
    awning: "#f2c230", awningTrim: "#b8bcc0", shutter: "#b8bcc0",
    chimney: "#ebe2cc", foundation: "#949188", porchWood: "#a87043",
    porchRoof: "#e3e6de", railColor: "#faf6ec", deckWood: "#a87043",
    stiltWood: "#734a2b", rustPatch: "#a86239", bumpWood: "#a87043",
    signBg: "#f2efe8", signText: "#2c5a6e", signBorder: "#2c5a6e",
    chairSeat: "#f2f4f6",
  },
  oceanView: {
    name: "Ocean View Cream & Pink", wall: "#f6ecd8", roof: "#e88aa8", roofTrim: "#e88aa8",
    carportRoof: "#d9e0d8", carportPost: "#faf6ec", door: "#c25a7e",
    awning: "#e88aa8", awningTrim: "#c25a7e", shutter: "#c25a7e",
    chimney: "#ebe2cc", foundation: "#949188", porchWood: "#a87043",
    porchRoof: "#e3e6de", railColor: "#faf6ec", deckWood: "#a87043",
    stiltWood: "#734a2b", rustPatch: "#a86239", bumpWood: "#a87043",
    signBg: "#f6ecd8", signText: "#c22e5e", signBorder: "#c22e5e",
    chairSeat: "#f2f4f6",
  },
  ref4Farmhouse: {
    name: "Peach Coral & Forest Green",
    wall: "#f2a794",
    roof: "#3c7c57",
    roofTrim: "#254f37",
    carportRoof: "#d6dade",
    carportPost: "#f5f2ea",
    door: "#b8553e",
    awning: "#3c7c57",
    awningTrim: "#254f37",
    shutter: "#875134",
    chimney: "#b85642",
    foundation: "#968a80",
    porchWood: "#ad7042",
    porchRoof: "#dbe0e3",
    railColor: "#f5f2ea",
    deckWood: "#ad7042",
    stiltWood: "#7d4f2f",
    rustPatch: "#b5663a",
    bumpWood: "#b37342",
    signBg: "#f5c84c",
    signText: "#282238",
    signBorder: "#282238",
    chairSeat: "#f2f4f6",
  },
  ref5HoneyStand: {
    name: "Periwinkle & Tangerine",
    wall: "#b2c7de",
    roof: "#876956",
    roofTrim: "#4a382e",
    carportRoof: "#6e5a4c",
    carportPost: "#5c6573",
    door: "#eb7930",
    awning: "#f2792c",
    awningTrim: "#b8501c",
    shutter: "#8c5a37",
    chimney: "#ede7da",
    foundation: "#9aa1a8",
    porchWood: "#ad7042",
    porchRoof: "#d8dcde",
    railColor: "#f5f2ea",
    deckWood: "#ad7042",
    stiltWood: "#7d4f2f",
    rustPatch: "#b5663a",
    bumpWood: "#b37342",
    signBg: "#f5c84c",
    signText: "#282238",
    signBorder: "#282238",
    chairSeat: "#f2f4f6",
  },
  ref7FruitStand: {
    name: "Butter Cream & Cherry Red",
    wall: "#f5e1a4",
    roof: "#d4d8dc",
    roofTrim: "#505561",
    carportRoof: "#c8ccd1",
    carportPost: "#e34a3c",
    door: "#d64536",
    awning: "#e64737",
    awningTrim: "#9e2b20",
    shutter: "#99653c",
    chimney: "#ede7da",
    foundation: "#9aa1a8",
    porchWood: "#ad7042",
    porchRoof: "#d8dcde",
    railColor: "#f5f2ea",
    deckWood: "#ad7042",
    stiltWood: "#7d4f2f",
    rustPatch: "#b5663a",
    bumpWood: "#b37342",
    signBg: "#faf3dc",
    signText: "#e04434",
    signBorder: "#e04434",
    chairSeat: "#eb6e5e",
  },
  redbanMarina: {
    name: "Redban Marina (Sage & Galvanized)",
    wall: "#8eb7a6",
    roof: "#b8c2c6",
    roofTrim: "#a84432",
    carportRoof: "#b8c2c6",
    carportPost: "#eceae2",
    door: "#c76b3e",
    awning: "#c76b3e",
    awningTrim: "#8c4223",
    shutter: "#a4bdb2",
    chimney: "#ede7da",
    foundation: "#c2b9a7",
    porchWood: "#ad7042",
    porchRoof: "#d8dcde",
    railColor: "#eceae2",
    deckWood: "#ad7042",
    stiltWood: "#7d4f2f",
    rustPatch: "#b5663a",
    bumpWood: "#b37342",
    signBg: "#faf4e4",
    signText: "#d93829",
    signBorder: "#a83226",
    chairSeat: "#e35e2b",
  },
  creamStucco: {
    name: "Warm Off-White & Terracotta",
    wall: "#f5efe0",
    roof: "#c96249",
    roofTrim: "#592d25",
    carportRoof: "#d4d8dc",
    carportPost: "#f2ece0",
    door: "#2c8279",
    awning: "#2c8279",
    awningTrim: "#1c544e",
    shutter: "#8c5a37",
    chimney: "#ede7da",
    foundation: "#9c948b",
    porchWood: "#b37444",
    porchRoof: "#dbe0e3",
    railColor: "#f5f2ea",
    deckWood: "#ab7245",
    stiltWood: "#7d4f2f",
    rustPatch: "#b5663a",
    bumpWood: "#b37342",
    signBg: "#f5c84c",
    signText: "#282238",
    signBorder: "#282238",
    chairSeat: "#f2f4f6",
    bayDoor: "#526378",
  },
  sunnyYellow: {
    name: "Sunny Canary & Coastal Green",
    wall: "#f7e28b",
    roof: "#3c7c57",
    roofTrim: "#254f37",
    carportRoof: "#d4d8dc",
    carportPost: "#f5f2ea",
    door: "#e06d2c",
    awning: "#e06d2c",
    awningTrim: "#9e4416",
    shutter: "#8c5a37",
    chimney: "#f0ece0",
    foundation: "#9c948b",
    porchWood: "#b37444",
    porchRoof: "#dbe0e3",
    railColor: "#f5f2ea",
    deckWood: "#ab7245",
    stiltWood: "#7d4f2f",
    rustPatch: "#b5663a",
    bumpWood: "#b37342",
    signBg: "#faf3dc",
    signText: "#282238",
    signBorder: "#282238",
    chairSeat: "#f2f4f6",
    bayDoor: "#4f6275",
  },
  peachMint: {
    name: "Soft Peach & Ocean Slate",
    wall: "#f7c7ab",
    roof: "#516b7d",
    roofTrim: "#2c3d4a",
    carportRoof: "#d4d8dc",
    carportPost: "#f5f2ea",
    door: "#2c8a84",
    awning: "#2c8a84",
    awningTrim: "#1a5753",
    shutter: "#8c5a37",
    chimney: "#f0ece0",
    foundation: "#9aa0a6",
    porchWood: "#b37444",
    porchRoof: "#dbe0e3",
    railColor: "#f5f2ea",
    deckWood: "#ab7245",
    stiltWood: "#7d4f2f",
    rustPatch: "#b5663a",
    bumpWood: "#b37342",
    signBg: "#f5c84c",
    signText: "#282238",
    signBorder: "#282238",
    chairSeat: "#f2f4f6",
    bayDoor: "#5b6a7a",
  },
  policeCivic: {
    name: "Police Precinct Blue & White",
    wall: "#e4e9f0",
    roof: "#344459",
    roofTrim: "#1c2838",
    carportRoof: "#cfd6df",
    carportPost: "#f2f4f7",
    door: "#26559c",
    awning: "#26559c",
    awningTrim: "#173766",
    shutter: "#3a495c",
    chimney: "#d6dce3",
    foundation: "#88919c",
    porchWood: "#8c96a3",
    porchRoof: "#d9dfe6",
    railColor: "#f2f4f7",
    deckWood: "#8c96a3",
    stiltWood: "#4c5663",
    rustPatch: "#7d8794",
    bumpWood: "#8c96a3",
    signBg: "#1e3a6d",
    signText: "#ffffff",
    signBorder: "#d9e2ef",
    chairSeat: "#f2f4f6",
    bayDoor: "#435975",
  },
  hospitalMedical: {
    name: "Hospital Clinical White & Teal",
    wall: "#f2f5f7",
    roof: "#4e6473",
    roofTrim: "#283945",
    carportRoof: "#e4eaee",
    carportPost: "#ffffff",
    door: "#24968f",
    awning: "#24968f",
    awningTrim: "#165e5a",
    shutter: "#5a7280",
    chimney: "#e3e8ec",
    foundation: "#949da6",
    porchWood: "#98a3ad",
    porchRoof: "#e8edf0",
    railColor: "#ffffff",
    deckWood: "#98a3ad",
    stiltWood: "#5c6975",
    rustPatch: "#8d99a3",
    bumpWood: "#98a3ad",
    signBg: "#ffffff",
    signText: "#d93838",
    signBorder: "#24968f",
    chairSeat: "#f2f4f6",
    bayDoor: "#5a7180",
  },
  firehouseRed: {
    name: "Firehouse Brick Red & Cream",
    wall: "#b8453a",
    roof: "#3b3f47",
    roofTrim: "#23262c",
    carportRoof: "#d6dade",
    carportPost: "#f5efe4",
    door: "#d93838",
    awning: "#d93838",
    awningTrim: "#8a1e1e",
    shutter: "#692822",
    chimney: "#9c3930",
    foundation: "#87847f",
    porchWood: "#a36c46",
    porchRoof: "#e3ded4",
    railColor: "#f5efe4",
    deckWood: "#a36c46",
    stiltWood: "#6e472c",
    rustPatch: "#994533",
    bumpWood: "#a36c46",
    signBg: "#faf1dc",
    signText: "#c92a2a",
    signBorder: "#23262c",
    chairSeat: "#f2f4f6",
    bayDoor: "#c9322c",
  },
  barberRetro: {
    name: "Retro Barber Cream & Navy",
    wall: "#f2e6cf",
    roof: "#2f475e",
    roofTrim: "#1c2b3b",
    carportRoof: "#d9dfe3",
    carportPost: "#faf5eb",
    door: "#2c67c7",
    awning: "#c93838",
    awningTrim: "#1c2b3b",
    shutter: "#3c546b",
    chimney: "#e8dec8",
    foundation: "#948e84",
    porchWood: "#a67046",
    porchRoof: "#e6e0d5",
    railColor: "#faf5eb",
    deckWood: "#a67046",
    stiltWood: "#734b2e",
    rustPatch: "#a6623d",
    bumpWood: "#a67046",
    signBg: "#faf5eb",
    signText: "#1c2b3b",
    signBorder: "#c93838",
    chairSeat: "#f2f4f6",
    bayDoor: "#4a5c6e",
  },
  groceryFresh: {
    name: "Grocery Fresh Cream & Leaf Green",
    wall: "#f5ebd3",
    roof: "#3c7c57",
    roofTrim: "#224a33",
    carportRoof: "#d9e0d8",
    carportPost: "#faf6ec",
    door: "#2d8a5b",
    awning: "#3c945d",
    awningTrim: "#225737",
    shutter: "#7d5434",
    chimney: "#ebe2cc",
    foundation: "#949188",
    porchWood: "#a87043",
    porchRoof: "#e3e6de",
    railColor: "#faf6ec",
    deckWood: "#a87043",
    stiltWood: "#734a2b",
    rustPatch: "#a86239",
    bumpWood: "#a87043",
    signBg: "#f5c84c",
    signText: "#1f4730",
    signBorder: "#1f4730",
    chairSeat: "#f2f4f6",
    bayDoor: "#4d6e5a",
  },
};

const STAND_WORDS = ["HONEY", "FRUIT", "BAIT", "TACOS", "JUICE", "BOATS", "FISH", "CAFE"];

export const BUILDING_CATEGORIES = [
  // Residential zoning, split by class/lifestyle so districts read at a glance.
  { id: "family", label: "Middle Class", zone: "residential", tier: "middle" },
  { id: "stilt", label: "Stilt & Waterfront Homes", zone: "residential", tier: "poor" },
  { id: "trailer", label: "White Trash Trailer Park", zone: "residential", tier: "poor" },
  { id: "rich", label: "Rich Condos & Mansions", zone: "residential", tier: "rich" },
  // Tourism is its own economy: hotels cluster on the beach strip.
  { id: "hotels", label: "Hotel Tourism", zone: "tourism", tier: "rich" },
  // Working waterfront: marinas/boatyards are not retail commercial.
  { id: "marina", label: "Marina & Boatyard", zone: "marina", tier: "middle" },
  { id: "shops", label: "Roadside Stands & Small Shops", zone: "commercial", tier: "poor" },
  { id: "commercial", label: "Commercial Zoning", zone: "commercial", tier: "middle" },
  { id: "landmarks", label: "Landmarks", zone: "civic", tier: "rich" },
  { id: "props", label: "Props", zone: "civic", tier: "middle" },
  { id: "civic", label: "Civic & Emergency", zone: "civic", tier: "middle" },
  { id: "parking", label: "Parking Lots", zone: "commercial", tier: "poor" },
];

export const BAR_CATALOG_CATEGORY = Object.freeze({ id: "bars", label: "Bars" });
export const SMALL_HOMES_CATALOG_CATEGORY = Object.freeze({ id: "smallHomes", label: "Small Homes" });
export const POORS_CATALOG_CATEGORY = Object.freeze({ id: "poors", label: "Poors" });

export function buildingCatalogCategory(preset) {
  if (preset.catalogCategory) return preset.catalogCategory;
  if (preset.category === "trailer" || preset.category === "stilt") return POORS_CATALOG_CATEGORY.id;
  return preset.category;
}

export const BUILDING_CATALOG_CATEGORIES = BUILDING_CATEGORIES.flatMap(category => {
  if (category.id === "family") return [POORS_CATALOG_CATEGORY, SMALL_HOMES_CATALOG_CATEGORY, category];
  if (category.id === "stilt" || category.id === "trailer") return [];
  if (category.id === "commercial") return [category, BAR_CATALOG_CATEGORY];
  return [category];
});

/**
 * Building Presets grouped by zoning subgroup (see BUILDING_CATEGORIES).
 */
// Miami hotel color schemes: every placed hotel picks one by its seed, so
// two of the same preset never populate side by side in the same color.
const HOTEL_SCHEMES = [
  { name: "hotelWhiteTeal", wall: "#f4f1e6", trim: "#2e8a94", sign: "#c22e3e" },
  { name: "hotelYellowRed", wall: "#f2e39a", trim: "#c22e3e", sign: "#c22e3e" },
  { name: "hotelPinkBlue", wall: "#f6cdd3", trim: "#2c6ea8", sign: "#2c4a8a" },
  { name: "hotelCreamPink", wall: "#f6ecd8", trim: "#e88aa8", sign: "#c22e5e" },
  { name: "hotelMintCoral", wall: "#cde8d8", trim: "#e86a5a", sign: "#c23e2e" },
  { name: "hotelPeachTeal", wall: "#f6d3b3", trim: "#1f7a6e", sign: "#1f5a52" },
  { name: "hotelLavender", wall: "#ddd3f0", trim: "#6a4a9e", sign: "#4a2e7a" },
  { name: "hotelSkyNavy", wall: "#c3dff2", trim: "#24507e", sign: "#16365a" },
  { name: "hotelCoralCream", wall: "#f2a794", trim: "#f7edd0", sign: "#8a3a2a" },
  { name: "hotelAquaNavy", wall: "#b8e6e0", trim: "#1e4a6e", sign: "#c22e3e" },
  { name: "hotelSandBrown", wall: "#ead9b8", trim: "#8a5a34", sign: "#6e4526" },
  { name: "hotelWhiteGold", wall: "#f6f5f0", trim: "#c9a227", sign: "#8a6e14" },
];
export const HOTEL_PALETTES = HOTEL_SCHEMES.map((scheme) => ({
  ...PALETTES.colonyDeco,
  name: scheme.name,
  wall: scheme.wall,
  roof: scheme.trim,
  roofTrim: scheme.trim,
  door: scheme.trim,
  awning: scheme.trim,
  awningTrim: scheme.trim,
  shutter: scheme.trim,
  signBg: scheme.wall,
  signText: scheme.sign,
  signBorder: scheme.sign,
}));

function floridaFamilyHome(suburban, label, seed) {
  const colors = FLORIDA_HOME_LAYOUTS[suburban].palette;
  return {
    archetype: "floridaSuburban", category: "family", label, suburban, seed,
    palette: { ...colors, name: colors.name ?? label, roofTrim: colors.trim, foundation: "#c0b5a2" },
    roofStyle: "shingles", features: { yardBase: true },
  };
}


function luxuryMansion(design, variant, label, seed) {
  const recipe = { archetype: "mansion", category: "rich", label, seed,
    mansion: { design, variant }, roofStyle: "flat", features: { yardBase: false } };
  const { palettes } = luxuryEstateSpec(recipe);
  return { ...recipe, palette: { ...palettes[0], roofTrim: palettes[0].trim } };
}

const GATOR_GALS_PALETTE = {
  ...PALETTES.policeCivic,
  name:"Gator Gal’s Cream, Bayou Green & Coral",
  wall:"#e9d8b2", roof:"#338663", roofTrim:"#255349",
  awning:"#df7954", door:"#2b6553", foundation:"#a7a398",
  signBg:"#174239", signText:"#fff1cc",
};

export const PRESETS = {
  ...Object.fromEntries(Object.entries(VICE_LANDMARKS).map(([key, viceLandmark], i)=>[key,{
    archetype:"viceLandmark", category:"landmarks",
    label:viceLandmark.label, signText:viceLandmark.sign, seed:7781+i,
    viceLandmarkKey:key, viceLandmark,
    palette:{name:viceLandmark.label,roof:viceLandmark.roof},
    roofStyle:"flat", features:{yardBase:false},
  }])),
  bad_decisions_deli: {
    archetype: "badDecisionsDeli",
    category: "commercial",
    label: "Bad Decisions Deli",
    signText: "BAD DECISIONS DELI",
    seed: 7131,
    palette: { ...PALETTES.colonyDeco, wall: "#d9c6a7", roof: "#203a42", door: "#126c69" },
    roofStyle: "flat",
    features: { yardBase: false },
  },
  gatorCrossing: {
    archetype: "gatorCrossing", category: "landmarks", catalogCategory: "props",
    label: "Gator Crossing — Bubble Bay Laundry",
    seed: 1928, palette: PALETTES.colonyDeco, roofStyle: "flat",
    features: { yardBase: false },
  },
  hurricanePrep: {
    archetype: "hurricanePrep", category: "landmarks", catalogCategory: "props",
    label: "Hurricane Prep Porch", seed: 1930, palette: PALETTES.colonyDeco,
    roofStyle: "gable", features: { yardBase: false },
  },
  flamingoTurf: {
    archetype: "flamingoTurf", category: "landmarks", catalogCategory: "props",
    label: "Yard Flamingo Turf War", seed: 1931, palette: PALETTES.colonyDeco,
    roofStyle: "gable", features: { yardBase: false },
  },
  biscayne_l_wing: floridaFamilyHome("biscayne", "Biscayne Ranch", 7601),
  coral_split_level: floridaFamilyHome("coral", "Coral Split-Level", 7602),
  suncoast_lanai_court: floridaFamilyHome("suncoast", "Suncoast Lanai Court", 7603),
  palm_bend_garage_house: floridaFamilyHome("palmBend", "Palm Bend", 7604),
  jacaranda_ranch: floridaFamilyHome("jacarandaRanch", "Jacaranda Ranch", 7611),
  cypress_screen_court: floridaFamilyHome("cypressCourt", "Cypress Screen Court", 7612),
  kingfisher_split: floridaFamilyHome("kingfisherSplit", "Kingfisher Split", 7613),
  buttonwood_bend: floridaFamilyHome("buttonwoodBend", "Buttonwood Bend", 7614),
  evergreen_family_house: floridaFamilyHome("evergreenFamilyHouse", "Evergreen", 7615),

  ref6: {
    archetype: "bungalow",
    category: "family",
    catalogCategory: SMALL_HOMES_CATALOG_CATEGORY.id,
    label: "Coastal Bungalow",
    seed: 606,
    palette: PALETTES.ref6Coastal,
    mainWing: {
      width: 4.1,
      depth: 5.4,
      wallHeight: 2.35,
      roofHeight: 1.45,
      ridgeAxis: "z",
    },
    sideWing: {
      enabled: true,
      width: 3.6,
      depth: 3.4,
      wallHeight: 2.25,
      roofHeight: 1.35,
      offsetZ: -0.95,
    },
    carport: {
      enabled: true,
      width: 2.75,
      depth: 3.1,
      height: 2.05,
    },
    roofStyle: "shingles",
    features: {
      doorAwning: true,
      shutteredBay: true,
      acUnit: true,
      skylight: true,
      chimney: true,
      roofVent: true,
      tvAntenna: true,
      waterTank: true,
      pottedShrubs: true,
      mailbox: true,
      yardBase: true,
    },
  },

  ref1: {
    archetype: "porchCottage",
    category: "family",
    catalogCategory: SMALL_HOMES_CATALOG_CATEGORY.id,
    label: "Cottage",
    seed: 101,
    palette: PALETTES.ref1BlueCottage,
    cottage: {
      variant: "recessedPorch",
      width: 5.2,
      depth: 3.5,
      wallHeight: 2.25,
      roofHeight: 1.48,
      porchDepth: 1.35,
    },
    // Every copy gets a real rideable bike/BMX/Wespa parked out back.
    defaultParkingSpots: [
      { id: "bike-spot", offset: [-0.6, -3.4], headingOffset: -Math.PI / 2, label: "Bike Spot", allowedCategories: [], allowedModels: ["bicycle", "bmxBike", "scooter"], spawnChance: 1, respawnDelay: 60 },
    ],
    roofStyle: "shingles",
    features: {
      doorAwning: true,
      acUnit: true,
      chimney: false,
      roofVent: true,
      tvAntenna: false,
      yardBase: true,
    },
  },

  ref2: {
    archetype: "stiltHouse",
    category: "stilt",
    label: "Coastal Stilt",
    seed: 202,
    palette: {
      ...PALETTES.ref1BlueCottage,
      railColor: "#eceae2",
    },
    stilt: {
      variant: "coastalHip",
      width: 4.5,
      depth: 4.3,
      wallHeight: 2.1,
      roofHeight: 1.35,
      stiltHeight: 2.35,
    },
    roofStyle: "shingles",
    features: {
      acUnit: true,
      skylight: true,
      roofVent: true,
      yardBase: true,
    },
  },

  ref3: {
    archetype: "stiltHouse",
    category: "stilt",
    label: "Bayou Stilt Cabin",
    seed: 303,
    palette: PALETTES.ref3BayouTeal,
    stilt: {
      variant: "bayouCabin",
      width: 5.1,
      depth: 3.7,
      wallHeight: 2.15,
      roofHeight: 1.4,
      stiltHeight: 2.05,
    },
    roofStyle: "corrugated",
    features: {
      acUnit: true,
      skylight: false,
      roofVent: true,
      yardBase: true,
    },
    // Every copy gets a real rideable bike/BMX/Wespa parked out back.
    defaultParkingSpots: [
      { id: "bike-spot", offset: [-0.6, -3.4], headingOffset: -Math.PI / 2, label: "Bike Spot", allowedCategories: [], allowedModels: ["bicycle", "bmxBike", "scooter"], spawnChance: 1, respawnDelay: 60 },
    ],
  },

  coastal_stilt: {
    archetype: "stiltHouse",
    category: "stilt",
    label: "Blue Stilt",
    seed: 606,
    palette: PALETTES.jakeBlue,
    stilt: { ...JAKE_BLUE_STILT_SHELL },
    roofStyle: "corrugated",
    features: {
      acUnit: true,
      skylight: false,
      roofVent: true,
      yardBase: true,
    },
  },

  colony_deco: {
    archetype: "miamiHotel",
    category: "hotels",
    modelScale: 1.9,
    label: "Colony Deco Hotel",
    seed: 701,
    palette: { ...PALETTES.colonyDeco, wall: "#f3dfbc", roofTrim: "#4e9a97", signBg: "#253f4b", signText: "#ffeec4", signBorder: "#ffeec4" },
    hotel: {
      design: "colony",
      variant: "deco",
      width: 7.2,
      depth: 4.6,
      floors: 3,
      floorH: 1.55,
      glass: "#2e5866",
      sign: "COLONY", neon: "#ffad9d",
    },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  colony_deco_street: {
    archetype: "miamiHotel",
    category: "hotels",
    modelScale: 1.9,
    label: "Colony Deco Street Hotel",
    seed: 701,
    palette: { ...PALETTES.colonyDeco, wall: "#f3dfbc", roofTrim: "#4e9a97", signBg: "#253f4b", signText: "#ffeec4", signBorder: "#ffeec4" },
    hotel: {
      design: "colony",
      variant: "deco", frontage: "street",
      width: 7.2,
      depth: 4.6,
      floors: 3,
      floorH: 1.55,
      glass: "#2e5866",
      sign: "LAUREL", neon: "#ffad9d",
    },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  boulevard_pastel: {
    archetype: "miamiHotel",
    category: "hotels",
    modelScale: 1.9,
    label: "Boulevard Pastel Hotel",
    seed: 702,
    palette: { ...PALETTES.boulevardPastel, wall: "#ecd7a6", roofTrim: "#b6655e", signBg: "#5c3040", signText: "#ffefc3", signBorder: "#ffefc3" },
    hotel: {
      design: "boulevard",
      variant: "deco",
      width: 6.4,
      depth: 4.4,
      floors: 3,
      floorH: 1.5,
      glass: "#475461",
      sign: "BOULEVARD", neon: "#ffc07b",
    },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  beacon_pink: {
    archetype: "miamiHotel",
    category: "hotels",
    modelScale: 1.9,
    label: "Beacon Pink Hotel",
    seed: 703,
    palette: { ...PALETTES.beaconPink, wall: "#e9b4b7", roofTrim: "#687a9a", signBg: "#2b405f", signText: "#ffe4cd", signBorder: "#ffe4cd" },
    hotel: {
      design: "beacon",
      variant: "deco",
      width: 5.8,
      depth: 4.2,
      floors: 4,
      floorH: 1.45,
      glass: "#435d7b",
      sign: "BEACON", neon: "#ffc38b",
    },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  fontaine_curve: {
    archetype: "miamiHotel",
    category: "hotels",
    modelScale: 1.9,
    label: "Fontaine Curve Resort",
    seed: 704,
    palette: { ...PALETTES.fontaineWhite, wall: "#eee5ce", roofTrim: "#81b5ae", signBg: "#254d59", signText: "#e2f5dc", signBorder: "#e2f5dc" },
    hotel: {
      design: "fontaine",
      variant: "curve",
      width: 11.5,
      depth: 5.2,
      floors: 7,
      floorH: 1.35,
      glass: "#326675", neon: "#9be6c7",
    },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  collins_tower: {
    archetype: "miamiHotel",
    category: "hotels",
    modelScale: 1.9,
    label: "Collins Balcony Tower",
    seed: 705,
    palette: { ...PALETTES.collinsWhite, wall: "#e3d2bd", roofTrim: "#c8a68d", signBg: "#313c58", signText: "#ffdfab", signBorder: "#ffdfab" },
    hotel: {
      design: "collins",
      variant: "tower",
      width: 7.6,
      depth: 5.0,
      floors: 9,
      floorH: 1.3,
      glass: "#374d69", neon: "#ffc892",
    },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  key_lento_water_tower: {
    archetype: "waterTower",
    category: "landmarks",
    label: "Key Lento Water Tower",
    seed: 801,
    palette: { ...PALETTES.colonyDeco, wall: "#ffdf20", roof: "#f8ce18", roofTrim: "#f8ce18" },
    tower: {
      legHeight: 9.5,
      tankRadius: 3.1,
      tankHeight: 3.6,
    },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  ferris_pier: {
    archetype: "landmark",
    category: "landmarks",
    label: "Ferris Wheel Fishing Pier",
    seed: 901,
    palette: PALETTES.colonyDeco,
    landmark: { variant: "ferrisPier" },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  catalan_lighthouse: {
    archetype: "landmark",
    category: "landmarks",
    label: "Catalan Key Lighthouse",
    seed: 902,
    palette: PALETTES.colonyDeco,
    landmark: { variant: "lighthouse" },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  crust_issues: {
    archetype: "crustIssues", category: "commercial", label: "Crust Issues",
    signText: "CRUST ISSUES", seed: 5910, palette: PALETTES.colonyDeco,
    commercial: { width: 11.8, depth: 6.4, wallHeight: 3.62,
      parking: { lotWidth: 16.4, depth: 16.4, stalls: 4 } },
    roofStyle: "flat", features: { yardBase: false },
  },

  last_stop: {
    archetype: "lastStop",
    category: "commercial",
    label: "Last Stop (Probably)",
    signText: "LAST STOP (PROBABLY)",
    seed: 7123,
    palette: { ...PALETTES.colonyDeco, wall: "#c2b798", roof: "#242b47", door: "#136e6c" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  sunburn_depot: {
    archetype: "sunburnDepot",
    category: "commercial",
    label: "Sunburn Depot",
    signText: "SUNBURN DEPOT",
    seed: 7140,
    palette: { ...PALETTES.colonyDeco, wall: "#fac692", roof: "#d45e51", door: "#173b50" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  legal_catch: {
    archetype: "legalCatch",
    category: "commercial",
    label: "The Legal Catch",
    signText: "THE LEGAL CATCH",
    seed: 7150,
    palette: { ...PALETTES.colonyDeco, wall: "#efd1ab", roof: "#224a62", door: "#153245" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  parWars: {
    archetype: "parWars",
    category: "landmarks",
    label: "Par Wars Mini Golf",
    signText: "PAR WARS",
    seed: 1922,
    palette: PALETTES.colonyDeco,
    roofStyle: "flat",
    features: { yardBase: false },
  },

  slipAndSue: {
    archetype: "slipAndSue",
    category: "landmarks",
    label: "Slip & Sue Waterpark",
    signText: "SLIP & SUE",
    seed: 1923,
    palette: PALETTES.colonyDeco,
    roofStyle: "flat",
    features: { yardBase: false },
  },

  gatorEncounter: {
    archetype: "gatorEncounter",
    category: "landmarks",
    label: "Gator Encounter (Probably)",
    signText: "GATOR ENCOUNTER",
    seed: 1924,
    palette: PALETTES.colonyDeco,
    roofStyle: "flat",
    features: { yardBase: false },
  },

  sunshineStuntLot: {
    archetype: "sunshineStuntLot",
    category: "landmarks",
    label: "Sunshine Stunt Lot",
    signText: "SUNSHINE STUNT LOT",
    seed: 1925,
    palette: PALETTES.colonyDeco,
    roofStyle: "flat",
    features: { yardBase: false },
  },

  pondHopperAir: {
    archetype: "pondHopperAir",
    category: "marina",
    label: "Pond Hopper Air",
    signText: "POND HOPPER AIR",
    seed: 1926,
    palette: PALETTES.colonyDeco,
    roofStyle: "corrugated",
    features: { yardBase: false },
  },

  peelStop: {
    archetype: "peelStop",
    category: "landmarks",
    label: "Peel Stop Orange Stand",
    signText: "PEEL STOP",
    seed: 1927,
    palette: PALETTES.colonyDeco,
    roofStyle: "flat",
    features: { yardBase: false },
  },

  bluthsFrozenBanana: {
    archetype: "bluthsFrozenBanana",
    category: "props",
    label: "Bluth's Frozen Banana",
    signText: "BLUTH'S FROZEN BANANA",
    seed: 92034,
    modelScale: 0.67,
    palette: PALETTES.groceryFresh,
    dimensions: { width: 4.55, depth: 3.20, bodyWidth: 2.66, bodyDepth: 2.33 },
    features: { yardBase: false },
  },
  badCoconut: {
    archetype: "badCoconut",
    category: "props",
    label: "Bad Coconut",
    signText: "FRESH CRACK",
    seed: 92111,
    palette: PALETTES.groceryFresh,
    beachKiosk: { width: 3.32, depth: 2.79, bodyWidth: 2.73, bodyDepth: 2.18, bodyOffsetZ: .04 },
    features: { yardBase: false },
  },
  burnNotice: {
    archetype: "burnNotice",
    category: "props",
    label: "Burn Notice",
    signText: "SPF 100 IN THEORY",
    seed: 92112,
    palette: PALETTES.groceryFresh,
    beachKiosk: { width: 3.69, depth: 2.34, bodyWidth: 3.59, bodyDepth: 1.88, bodyOffsetZ: -.04 },
    features: { yardBase: false },
  },
  lastResort: {
    archetype: "lastResort",
    category: "props",
    label: "Last Resort",
    signText: "LIFEGUARD OFF DUTY. RENTALS OPEN.",
    seed: 92113,
    palette: PALETTES.groceryFresh,
    beachKiosk: { width: 2.42, depth: 3.82, bodyWidth: 2.19, bodyDepth: 2.72, bodyOffsetZ: .48 },
    features: { yardBase: false },
  },
  wrongTrailerRamp: {
    archetype: "wrongTrailerRamp",
    category: "props",
    label: "Wrong Trailer — Public Boat Ramp",
    seed: 92032,
    palette: PALETTES.groceryFresh,
    features: { yardBase: false },
  },
  futureLuxuryCondos: {
    archetype: "futureLuxuryCondos",
    category: "props",
    label: "Future Luxury Condos",
    seed: 92035,
    palette: PALETTES.groceryFresh,
    features: { yardBase: false },
  },
  fishermansTrophyWall: {
    archetype: "fishermansTrophyWall",
    category: "props",
    label: "Fisherman's Trophy Wall — Last Cast Bait",
    seed: 92036,
    palette: PALETTES.groceryFresh,
    features: { yardBase: false },
  },
  walkItOff: {
    archetype: "walkItOff",
    category: "commercial",
    label: "Walk It Off — Urgent Care",
    seed: 92038,
    palette: PALETTES.groceryFresh,
    features: { yardBase: false },
  },
  definitelyYours: {
    archetype: "definitelyYours",
    category: "commercial",
    label: "Definitely Yours — Pawn & Trade",
    seed: 92039,
    palette: PALETTES.groceryFresh,
    features: { yardBase: false },
  },
  no_questions_storage: {
    archetype: "noQuestionsStorage",
    category: "commercial",
    label: "No Questions Storage",
    signText: "NO QUESTIONS STORAGE",
    seed: 5940,
    palette: { ...PALETTES.colonyDeco, wall: "#cec3a8", roof: "#6d7471" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  the_human_toast: {
    archetype: "humanToast",
    category: "commercial",
    label: "The Human Toast",
    signText: "THE HUMAN TOAST",
    seed: 6119,
    palette: { ...PALETTES.colonyDeco, wall: "#776195", roof: "#583063" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  refund_pelican: {
    archetype: "refundPelican",
    category: "commercial",
    label: "Refund Pelican",
    signText: "REFUND PELICAN",
    seed: 6142,
    palette: { ...PALETTES.colonyDeco, wall: "#f2bf90", roof: "#135a61" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  almost_new_auto: {
    archetype: "almostNewAuto",
    category: "commercial",
    label: "Almost New Auto",
    signText: "ALMOST NEW AUTO",
    defaultParkingSpots: almostNewAutoSpots,
    seed: 6150,
    palette: { ...PALETTES.colonyDeco, wall: "#d9c8a4", roof: "#296d71" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  sofa_king_tired: {
    archetype: "sofaKingTired",
    category: "commercial",
    label: "Sofa King Tired",
    signText: "SOFA KING TIRED",
    seed: 6151,
    palette: { ...PALETTES.colonyDeco, wall: "#c0a18c", roof: "#625650" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  beige_compliance: {
    archetype: "beigeCompliance",
    category: "commercial",
    label: "Beige Compliance Center",
    signText: "BEIGE COMPLIANCE CENTER",
    seed: 6152,
    palette: { ...PALETTES.colonyDeco, wall: "#e3b57d", roof: "#776b69" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  sudden_foam: {
    archetype: "suddenFoam",
    modelScale: FOAM_SCALE,
    category: "commercial",
    label: "Sudden Foam",
    signText: "SUDDEN FOAM",
    seed: 5946,
    palette: { ...PALETTES.colonyDeco, wall: "#f2c354", roof: "#daa13d" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  cherry_poppers: {
    archetype: "cherryPoppers",
    category: "landmarks",
    label: "Cherry Poppers",
    signText: "CHERRY POPPERS",
    seed: 913,
    palette: { ...PALETTES.colonyDeco, wall: "#525758", roof: "#5b6160" },
    roofStyle: "flat",
    features: { yardBase: false },
    defaultParkingSpots: [
      { id: "dispatch-bay", offset: [-2.61, 5.2], headingOffset: 0, label: "Dispatch Bay", allowedCategories: [], allowedModels: ["iceCreamTruck"], spawnChance: 0.8, respawnDelay: 60 },
    ],
  },

  tidal_wave_mall: {
    archetype: "waveMall",
    category: "landmarks",
    label: "Tidal Wave · Aqua Paradise",
    signText: "TIDAL WAVE",
    seed: 912,
    palette: { ...PALETTES.colonyDeco, wall: "#e0f7ff", roof: "#6ed7dc", door: "#267eae" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  sahara_arena: {
    archetype: "landmark",
    category: "landmarks",
    label: "Sahara Arena",
    seed: 903,
    palette: PALETTES.fontaineWhite,
    landmark: { variant: "arena" },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  partial_ocean_view: {
    archetype: "partialOceanView",
    category: "hotels",
    label: "The Partial Ocean View",
    signText: "THE PARTIAL OCEAN VIEW",
    seed: 7172,
    palette: PALETTES.colonyDeco,
    roofStyle: "flat",
    features: { yardBase: false },
  },

  vacancy_issues: {
    archetype: "vacancyIssues",
    category: "hotels",
    label: "Vacancy Issues",
    signText: "VACANCY ISSUES",
    seed: 7178,
    palette: PALETTES.colonyDeco,
    roofStyle: "flat",
    features: { yardBase: false },
  },

  vacancy_issues_sunfaded: {
    archetype: "vacancyIssues",
    category: "hotels",
    label: "Vacancy Issues (Sunfaded)",
    motelColorway: "sunfaded",
    signText: "VACANCY ISSUES",
    seed: 7178,
    palette: PALETTES.colonyDeco,
    roofStyle: "flat",
    features: { yardBase: false },
  },

  ocean_view_hotel: {
    archetype: "landmark",
    category: "hotels",
    modelScale: 1.9,
    label: "Ocean View Hotel",
    seed: 904,
    palette: { ...PALETTES.oceanView, wall: "#ead4ae", roofTrim: "#ad675e", signBg: "#283f48", signText: "#ffebbc", signBorder: "#ffebbc" },
    landmark: { variant: "oceanView" },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  mansion_mediterranean: {
    archetype: "mansion",
    category: "rich",
    label: "Mediterranean Mansion",
    seed: 1001,
    palette: PALETTES.colonyDeco,
    mansion: { variant: "mediterranean" },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  mansion_colonial: {
    archetype: "mansion",
    category: "rich",
    label: "Colonial Mansion",
    seed: 1002,
    palette: PALETTES.colonyDeco,
    mansion: { variant: "colonial" },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  mansion_spanish: {
    archetype: "mansion",
    category: "rich",
    label: "Spanish Revival Mansion",
    seed: 1003,
    palette: PALETTES.colonyDeco,
    mansion: { variant: "spanish" },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  mansion_modern: {
    archetype: "mansion",
    category: "rich",
    label: "Modern Glass Mansion",
    seed: 1004,
    palette: PALETTES.colonyDeco,
    mansion: { variant: "modern" },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },

  mansion_mega: {
    archetype: "mansion",
    category: "rich",
    label: "Mega Palace Mansion",
    seed: 1005,
    palette: PALETTES.colonyDeco,
    mansion: { variant: "mega" },
    roofStyle: "flat",
    features: { acUnit: false, skylight: false, roofVent: false, yardBase: false },
  },
  mansion_maravilla: luxuryMansion("maravilla", "mediterranean", "Maravilla Terrace", 7641),
  mansion_magnolia: luxuryMansion("magnolia", "colonial", "Magnolia Landing", 7642),
  mansion_azulejo: luxuryMansion("azulejo", "spanish", "Casa del Azulejo", 7643),
  mansion_tidelens: luxuryMansion("tidelens", "modern", "Tidelens House", 7644),
  mansion_aurelia: luxuryMansion("aurelia", "mega", "Aurelia Estate", 7645),
  trailer_single_wide: {
    archetype: "trailerHome",
    category: "trailer",
    label: "Single-Wide",
    seed: 1101,
    palette: PALETTES.colonyDeco,
    trailer: { variant: "singleWide" },
    roofStyle: "flat",
    features: {},
  },
  trailer_double_wide: {
    archetype: "trailerHome",
    category: "trailer",
    label: "Double-Wide",
    seed: 1102,
    palette: PALETTES.colonyDeco,
    trailer: { variant: "doubleWide" },
    roofStyle: "flat",
    features: {},
  },
  trailer_gulfstream: {
    archetype: "trailerHome",
    category: "trailer",
    label: "Gulfstream",
    seed: 1103,
    palette: PALETTES.colonyDeco,
    trailer: { variant: "gulfstream" },
    roofStyle: "flat",
    features: {},
  },
  trailer_airstream: {
    archetype: "trailerHome",
    category: "trailer",
    label: "Airstream",
    seed: 1104,
    palette: PALETTES.colonyDeco,
    trailer: { variant: "airstream" },
    roofStyle: "flat",
    features: {},
  },
  trailer_class_c: {
    archetype: "trailerHome",
    category: "trailer",
    label: "Camper RV",
    seed: 1105,
    palette: PALETTES.colonyDeco,
    trailer: { variant: "classC" },
    roofStyle: "flat",
    features: {},
  },
  trailer_container: {
    archetype: "trailerHome",
    category: "trailer",
    label: "Container Home",
    seed: 1106,
    palette: PALETTES.colonyDeco,
    trailer: { variant: "container" },
    roofStyle: "flat",
    features: {},
  },
  trailer_teardrop: {
    archetype: "trailerHome",
    category: "trailer",
    label: "Teardrop Camper",
    seed: 1107,
    palette: PALETTES.colonyDeco,
    trailer: { variant: "teardrop" },
    roofStyle: "flat",
    features: {},
  },

  ref4: {
    archetype: "porchCottage",
    category: "family",
    catalogCategory: SMALL_HOMES_CATALOG_CATEGORY.id,
    label: "Farmhouse",
    seed: 404,
    palette: PALETTES.ref4Farmhouse,
    cottage: {
      variant: "farmhouse",
      width: 4.9,
      depth: 3.9,
      wallHeight: 2.35,
      roofHeight: 1.55,
      porchDepth: 1.45,
    },
    roofStyle: "corrugated",
    features: {
      doorAwning: false,
      acUnit: false,
      chimney: true,
      roofVent: true,
      tvAntenna: true,
      yardBase: true,
    },
  },

  ref5: {
    archetype: "roadsideStand",
    category: "shops",
    label: "Honey Stand",
    seed: 505,
    palette: PALETTES.ref5HoneyStand,
    stand: {
      width: 3.8,
      depth: 2.7,
      wallHeight: 2.05,
      roofHeight: 1.15,
      signText: "HONEY",
      hasStreetlight: false,
    },
    roofStyle: "corrugated",
    features: {
      doorAwning: true,
      yardBase: true,
    },
  },

  ref7: {
    archetype: "roadsideStand",
    category: "shops",
    label: "Fruit Stand",
    seed: 707,
    palette: PALETTES.ref7FruitStand,
    stand: {
      width: 3.9,
      depth: 2.75,
      wallHeight: 2.05,
      roofHeight: 1.18,
      signText: "FRUIT",
      hasStreetlight: true,
    },
    roofStyle: "corrugated",
    features: {
      doorAwning: true,
      yardBase: true,
    },
  },

  knot_your_yacht: {
    archetype: "knotYourYacht",
    category: "marina",
    label: "Knot Your Yacht",
    signText: "KNOT YOUR YACHT",
    seed: 7190,
    palette: PALETTES.redbanMarina,
    roofStyle: "flat",
    features: { yardBase: false },
  },

  whisper_quiet_airboats: {
    archetype: "whisperQuietAirboats",
    category: "marina",
    label: "Whisper Quiet Airboats",
    signText: "WHISPER QUIET",
    seed: 7200,
    palette: PALETTES.redbanMarina,
    features: { yardBase: false },
  },

  palm_pending: {
    archetype: "palmPending",
    category: "landmarks",
    label: "Palm Pending",
    signText: "PALM PENDING",
    seed: 7211,
    palette: PALETTES.redbanMarina,
    roofStyle: "flat",
    features: { yardBase: false },
  },

  redban: {
    archetype: "redbanMarina",
    category: "marina",
    label: "Redban Marina & Boatyard",
    seed: 808,
    palette: PALETTES.redbanMarina,
    marina: {
      width: 5.2,
      depth: REDBAN_PERSONNEL_DOOR.depth,
      wallHeight: 3.1,
      roofHeight: 1.55,
      signText: "REDBAN",
    },
    roofStyle: "corrugated",
    features: {
      yardBase: true,
    },
  },

  mobileHome: {
    archetype: "mobileHome",
    category: "trailer",
    label: "Coastal Mobile Home",
    seed: 3202,
    palette: PALETTES.peachMint,
    mobile: {
      width: 6.6,
      depth: 2.85,
      wallHeight: 2.04,
      roofHeight: 0.56,
    },
    roofStyle: "corrugated",
    features: { yardBase: false },
  },

  fishStand: {
    archetype: "roadsideStand",
    category: "shops",
    label: "Fish Shack",
    seed: 5202,
    palette: PALETTES.ref1BlueCottage,
    stand: {
      width: 3.85,
      depth: 2.7,
      wallHeight: 2.05,
      roofHeight: 1.15,
      signText: "FISH",
      hasStreetlight: true,
    },
    roofStyle: "corrugated",
    features: { doorAwning: true, yardBase: true },
  },

  baitShop: {
    archetype: "roadsideStand",
    category: "shops",
    label: "Bait & Tackle Stand",
    seed: 3102,
    palette: PALETTES.ref3BayouTeal,
    stand: {
      width: 3.8,
      depth: 2.7,
      wallHeight: 2.05,
      roofHeight: 1.15,
      signText: "BAIT",
      serviceEntrance: true,
      hasStreetlight: false,
    },
    roofStyle: "corrugated",
    features: { doorAwning: true, yardBase: true },
  },

  three_sips: {
    archetype: "threeSips", category: "shops", label: "Three Sips",
    signText: "THREE SIPS", seed: 5911, palette: PALETTES.colonyDeco,
    coffeeWindow: { width: 6.58, depth: 4.12, wallHeight: 3.32, lotWidth: 7.72, lotDepth: 8.52 },
    roofStyle: "flat", features: { yardBase: false },
  },

  brain_freeze_bureau: {
    archetype: "brainFreezeBureau", category: "shops", label: "Brain Freeze Bureau",
    signText: "BRAIN FREEZE BUREAU", seed: 5931, palette: PALETTES.colonyDeco,
    sherbetKiosk: { width: 5.46, depth: 3.82, wallHeight: 2.96, lotWidth: 6.58, lotDepth: 7.92 },
    roofStyle: "flat", features: { yardBase: false },
  },

  tacoStand: {
    archetype: "roadsideStand",
    category: "shops",
    label: "Taco Stand",
    seed: 3110,
    palette: PALETTES.sunnyYellow,
    stand: {
      width: 3.9,
      depth: 2.75,
      wallHeight: 2.08,
      roofHeight: 1.16,
      signText: "TACOS",
      hasStreetlight: true,
    },
    roofStyle: "corrugated",
    features: { doorAwning: true, yardBase: true },
  },

  juiceStand: {
    archetype: "roadsideStand",
    category: "shops",
    label: "Juice Bar Stand",
    seed: 4109,
    palette: PALETTES.peachMint,
    stand: {
      width: 3.75,
      depth: 2.65,
      wallHeight: 2.05,
      roofHeight: 1.14,
      signText: "JUICE",
      hasStreetlight: false,
    },
    roofStyle: "corrugated",
    features: { doorAwning: true, yardBase: true },
  },

  bobMechanicShop: {
    archetype:"commercialHall", category:"commercial", label:"Bob's Garage", seed:6517,
    palette:{...PALETTES.redbanMarina,wall:"#d8cfac",roof:"#65736e",roofTrim:"#477b75",bayDoor:"#838e88",signBg:"#273e42",signText:"#fff0ce"},
    commercial:{variant:"bobMechanic",width:8.2,depth:7.0,wallHeight:3.2,flatRoof:true,signText:"BOB'S GARAGE"},
    features:{yardBase:false},
  },
  viceNetLoft: {
    archetype:"commercialHall", category:"marina", label:"Redban Net Loft & Rigging", seed:6511,
    palette:{...PALETTES.redbanMarina,wall:"#ac7c62",roof:"#445d60",roofTrim:"#294348",bayDoor:"#517473",signBg:"#ead4a0",signText:"#28373a"},
    commercial:{variant:"boatShed",forceSign:true,serviceEntrance:true,width:8.2,depth:5.0,wallHeight:2.95,roofHeight:1.07,signText:"NET & LINE",neon:"#e6bc80"},
    roofStyle:"corrugated",features:{yardBase:false},
  },
  viceFishPacking: {
    archetype:"commercialHall", category:"marina", label:"Citrus Fish Packing", seed:6512,
    palette:{...PALETTES.redbanMarina,wall:"#8ea39a",roof:"#677a78",roofTrim:"#314947",bayDoor:"#4c6570",signBg:"#d3e4d5",signText:"#234f55"},
    commercial:{variant:"boatShed",forceSign:true,width:9.8,depth:5.8,wallHeight:3.15,roofHeight:1.12,signText:"FISH PACKING",neon:"#aae2d8"},
    roofStyle:"corrugated",features:{yardBase:false},
  },
  viceIceHouse: {
    archetype:"commercialHall", category:"marina", label:"Seagrape Ice & Cold Storage", seed:6513,
    palette:{...PALETTES.redbanMarina,wall:"#9fa9ab",roof:"#537080",roofTrim:"#3d515e",bayDoor:"#83939d",signBg:"#d8e9ec",signText:"#284e64"},
    commercial:{variant:"boatShed",width:8.9,depth:5.6,wallHeight:3.02,roofHeight:.87,signText:"ICE STORAGE",neon:"#afdbf8"},
    roofStyle:"corrugated",features:{yardBase:false},
  },
  viceNetMarket: {
    archetype:"commercialHall", category:"shops", label:"Dayboat Fish Market", seed:6514,
    palette:{...PALETTES.redbanMarina,wall:"#c8b88e",roof:"#5b7868",roofTrim:"#3f534c",awning:"#aa513c",signBg:"#f2dcad",signText:"#2d5347"},
    commercial:{variant:"commercial",width:6.5,depth:4.45,wallHeight:2.8,roofHeight:1.02,signText:"DAYBOAT FISH",neon:"#e6d08e"},
    roofStyle:"corrugated",features:{yardBase:false},
  },
  vicePearlBakery: {
    archetype:"commercialHall", category:"shops", label:"Pearl Bakery & Coffee", seed:6515,
    palette:{...PALETTES.creamStucco,wall:"#f1d8c6",roof:"#627b83",roofTrim:"#48616b",awning:"#668384",signBg:"#f4e4c9",signText:"#3c5e64"},
    commercial:{variant:"commercial",width:6.1,depth:4.4,wallHeight:2.85,roofHeight:.85,flatRoof:true,signText:"PEARL BAKERY",neon:"#e9c2aa"},
    roofStyle:"corrugated",features:{yardBase:false},
  },
  viceLaurelBoutique: {
    archetype:"commercialHall", category:"shops", label:"Laurel Bay Outfitters", seed:6516,
    palette:{...PALETTES.creamStucco,wall:"#dccbc2",roof:"#637384",roofTrim:"#354a61",awning:"#873e63",signBg:"#ead6e6",signText:"#4d2647"},
    commercial:{variant:"commercial",width:6.4,depth:4.6,wallHeight:3.0,roofHeight:.88,flatRoof:true,signText:"LAUREL BAY",neon:"#e1a5cd"},
    roofStyle:"corrugated",features:{yardBase:false},
  },

  barberShop: {
    archetype: "commercialHall",
    category: "shops",
    label: "Barber Shop",
    seed: 6301,
    palette: PALETTES.barberRetro,
    commercial: {
      variant: "commercial",
      theme: "barber",
      width: 6.4,
      depth: 4.8,
      wallHeight: 2.85,
      roofHeight: 1.25,
      flatRoof: true,
      signText: "BARBER",
      parking: { stalls: 3, lotWidth: 9.6, depth: 8.8 },
    },
    roofStyle: "shingles",
    features: { yardBase: false },
  },

  groceryStore: {
    archetype: "commercialHall",
    category: "commercial",
    label: "Grocery Store",
    seed: 6101,
    palette: PALETTES.groceryFresh,
    commercial: {
      variant: "commercial",
      theme: "grocery",
      width: 9.2,
      depth: 6.2,
      wallHeight: 3.25,
      roofHeight: 1.35,
      flatRoof: true,
      signText: "GROCERY",
      parking: { stalls: 7, doubleRow: true, lotWidth: 19.4, depth: 13.8 },
    },
    roofStyle: "corrugated",
    features: { yardBase: false },
  },

  sevenEleven: {
    archetype: "commercialHall",
    category: "commercial",
    label: "7 Eleven Convenience Store",
    seed: 6108,
    palette: {
      ...PALETTES.groceryFresh,
      wall: "#e8edf0",
      roof: "#8f98a2",
      roofTrim: "#5b6470",
      foundation: "#b8bdc2",
      awning: "#0f8a4b",
      door: "#9ea7b0",
      signBg: "#f6f8fa",
      signText: "#0b7a3f",
      signBorder: "#545d68",
    },
    commercial: {
      variant: "sevenEleven",
      theme: "grocery",
      width: 9.6,
      depth: 6.0,
      wallHeight: 3.35,
      roofHeight: 0.4,
      flatRoof: true,
      signText: "7 ELEVEN",
      neon: "#44e08a",
      parking: { stalls: 6, doubleRow: false, lotWidth: 17.6, depth: 10.4 },
    },
    roofStyle: "corrugated",
    features: { yardBase: false },
  },

  diner: {
    archetype: "commercialHall",
    category: "commercial",
    label: "Roadside Diner",
    seed: 6102,
    palette: PALETTES.creamStucco,
    commercial: {
      variant: "commercial",
      theme: "diner",
      width: 8.4,
      depth: 5.6,
      wallHeight: 2.95,
      roofHeight: 1.4,
      flatRoof: false,
      signText: "DINER",
      parking: { stalls: 5, lotWidth: 14.6, depth: 9.4 },
    },
    roofStyle: "shingles",
    features: { yardBase: false },
  },

  surfShop: {
    archetype: "commercialHall",
    category: "commercial",
    label: "Surf Shop",
    seed: 6103,
    palette: PALETTES.sunnyYellow,
    commercial: {
      variant: "commercial",
      theme: "surf",
      width: 7.8,
      depth: 5.4,
      wallHeight: 2.9,
      roofHeight: 1.35,
      flatRoof: true,
      signText: "SURF",
      parking: { stalls: 4, lotWidth: 12.2, depth: 9.2 },
    },
    roofStyle: "corrugated",
    features: { yardBase: false },
  },

  hardwareStore: {
    archetype: "commercialHall",
    category: "commercial",
    label: "Hardware Store",
    seed: 6104,
    palette: PALETTES.ref4Farmhouse,
    commercial: {
      variant: "commercial",
      width: 8.8,
      depth: 5.8,
      wallHeight: 3.1,
      roofHeight: 1.45,
      flatRoof: false,
      signText: "HARDWARE",
    },
    roofStyle: "corrugated",
    features: { yardBase: false },
  },

  autoDealership: {
    archetype: "commercialHall",
    category: "commercial",
    label: "Auto Dealership",
    seed: 6200,
    palette: {
      ...PALETTES.policeCivic,
      name: "Vice Key Auto Sales",
      wall: "#fff6e5",
      roof: "#23203a",
      roofTrim: "#12b5a5",
      door: "#f43f7f",
      awning: "#12b5a5",
      awningTrim: "#23203a",
      foundation: "#8e949c",
      signBg: "#ffc61a",
      signText: "#23203a",
      signBorder: "#23203a",
    },
    commercial: {
      variant: "commercial",
      width: 9.4,
      depth: 5.6,
      wallHeight: 3.3,
      roofHeight: 1.35,
      flatRoof: true,
      signText: "AUTO SALES",
    },
    roofStyle: "corrugated",
    features: { yardBase: false },
    defaultDealership: {
      enabled: true,
      label: "Vice Key Auto Sales",
      doorOffset: [0, 5.5],
      spawnOffset: [0, 9.5],
      spawnHeadingOffset: 0,
    },
  },
  enclosedGarageSingle: {
    archetype: "enclosedGarage",
    variant: "single",
    category: "commercial",
    label: "Enclosed 2-Bay Garage",
    seed: 6201,
    wallColor: "#e3dccf",
    roofColor: "#565e68",
    accentColor: "#e8762c",
    features: { yardBase: false },
    defaultGarage: {
      enabled: true, buyable: true, price: 2500, capacity: 4,
      allowedKinds: ["car", "bike", "truck"],
      doorOffset: [0, 5.8], spawnOffset: [0, 9.5], spawnHeadingOffset: 0,
    },
  },
  afterhoursCustoms: {
    archetype: "enclosedGarage", variant:"single", category:"commercial",
    label:"Afterhours Customs", seed:6220, wallColor:"#242336", roofColor:"#121423",
    doorColor:"#424357", accentColor:"#fa7194", features:{yardBase:false}, afterhours:true,
  },
  enclosedGaragePublic: {
    archetype: "enclosedGarage",
    variant: "multiBay",
    category: "commercial",
    label: "Public Multi-Bay Garage",
    seed: 6202,
    wallColor: "#d9d6ce",
    roofColor: "#464f5a",
    accentColor: "#248076",
    features: { yardBase: false },
    defaultGarage: {
      enabled: true, buyable: false, price: 0, capacity: 6,
      allowedKinds: ["car", "bike", "truck"],
      doorOffset: [0, 6.5], spawnOffset: [0, 10.5], spawnHeadingOffset: 0,
    },
  },
  enclosedBoatGarage: {
    archetype: "enclosedGarage",
    variant: "boatHangar",
    category: "commercial",
    label: "Waterfront Boat Garage (Editor Only)",
    seed: 6203,
    wallColor: "#7ea8b0",
    roofColor: "#3b6e68",
    accentColor: "#f5c84c",
    features: { yardBase: false },
    defaultGarage: {
      enabled: true, buyable: true, price: 6500, capacity: 2,
      allowedKinds: ["boat", "seaplane"],
      doorOffset: [0, 8.2], spawnOffset: [0, 12.0], spawnHeadingOffset: 0,
    },
  },
  enclosedHeliGarage: {
    archetype: "enclosedGarage",
    variant: "helipadGarage",
    category: "commercial",
    label: "Helipad Enclosed Garage (Editor Only)",
    seed: 6204,
    wallColor: "#cfd5dc",
    roofColor: "#3f4752",
    accentColor: "#f24d62",
    features: { yardBase: false },
    defaultGarage: {
      enabled: true, buyable: true, price: 12000, capacity: 4,
      allowedKinds: ["car", "bike", "helicopter"],
      doorOffset: [0, 7.5], spawnOffset: [0, 11.2], spawnHeadingOffset: 0,
    },
  },

  ammuNation: {
    archetype: "ammuNation",
    category: "commercial",
    label: "Ammu-Nation Gun Shop",
    seed: 6105,
    palette: {
      ...PALETTES.policeCivic,
      name: "Ammu-Nation Brick & Red",
      wall: "#9a5a48",
      roof: "#3a3f46",
      roofTrim: "#2b2326",
      door: "#7e1a24",
      awning: "#a51f2a",
      awningTrim: "#2b2326",
      foundation: "#8a857e",
      signBg: "#f3ead8",
      signText: "#b3202c",
      signBorder: "#40262a",
    },
    ammu: {
      width: 10.4,
      depth: 5.6,
      wallHeight: 3.3,
      lotWidth: 15.2,
      lotDepth: 15.4,
      stalls: 5,
      signText: "AMMU-NATION",
    },
    roofStyle: "corrugated",
    features: { yardBase: false },
  },

  donutShop: {
    archetype: "donutShop",
    category: "commercial",
    label: "Glazed Donut Shop",
    seed: 6106,
    palette: {
      ...PALETTES.policeCivic,
      name: "Donut Shop Cream, Pink & Teal",
      wall: "#f6e8d8",
      roof: "#2e8a94",
      roofTrim: "#1f6a72",
      door: "#1f6a72",
      awning: "#e86a9a",
      awningTrim: "#fff3e2",
      foundation: "#a89a8c",
      signBg: "#e86a9a",
      signText: "#fff7ee",
      signBorder: "#7a2e4a",
    },
    donut: {
      width: 9.6,
      depth: 5.4,
      wallHeight: 3.1,
      lotWidth: 14.6,
      lotDepth: 14.8,
      stalls: 5,
      signText: "glazed",
    },
    roofStyle: "corrugated",
    features: { yardBase: false },
  },

  collectionMuseum: {
    archetype:"collectionMuseum", category:"commercial", label:"Aster Coast Museum",
    seed:927411, palette:{...PALETTES.policeCivic,wall:"#e3d7b8",roof:"#a8b4a9",roofTrim:"#376e73"},
    signText:"ASTER COAST MUSEUM",roofStyle:"flat",features:{yardBase:false},
  },

  luckyTideCasino: {
    archetype: "luckyTideCasino", category: "commercial", label: LUCKY_TIDE_CASINO.label,
    signText: "LUCKY TIDE", seed: 6523, palette: { ...PALETTES.colonyDeco, wall: "#f5dfbc" },
    casino: LUCKY_TIDE_CASINO, roofStyle: "flat", features: { yardBase: false },
  },

  pelicanBank: {
    archetype:"pelicanBank", category:"commercial", label:"Pelican Federal Bank",
    seed:6153, palette:{...PALETTES.policeCivic, name:"Limestone & Sea Glass", wall:"#e8dfc7", roof:"#c2b9a7", roofTrim:"#285d61"},
    signText:"PELICAN FEDERAL BANK",
    roofStyle:"flat", features:{yardBase:false},
  },

  gatorGals: {
    archetype:"gatorGals",
    category:"commercial",
    label:"Gator Gal’s Drive-Thru",
    seed:6128,
    palette:{ ...GATOR_GALS_PALETTE },
    burger:{ signText:"GATOR GAL'S" },
    roofStyle:"flat",
    features:{ yardBase:false },
  },

  gatorGalsExpress: {
    archetype:"gatorGals",
    category:"commercial",
    label:"Gator Gal’s Express",
    seed:6129,
    palette:{ ...GATOR_GALS_PALETTE },
    burger:{ signText:"GATOR GAL'S", format:"express" },
    roofStyle:"flat",
    features:{ yardBase:false },
  },

  tacoTantrum: {
    archetype:"tacoTantrum",
    category:"commercial",
    label:"Taco Tantrum",
    seed:6141,
    palette:{
      ...PALETTES.policeCivic,
      name:"Taco Tantrum Violet & Lime",
      wall:"#84529f", roof:"#504261", roofTrim:"#45295e",
      awning:"#b6ee76", foundation:"#baa7a5",
    },
    tacos:{ signText:"TACO TANTRUM" },
    roofStyle:"flat",
    features:{ yardBase:false },
  },

  melons: {
    archetype:"melons",
    category:"commercial",
    catalogCategory:BAR_CATALOG_CATEGORY.id,
    label:"Melons Wings & Sports Bar",
    seed:6134,
    palette:{
      ...PALETTES.policeCivic,
      name:"Melons Watermelon & Garden Green",
      wall:"#d49996", roof:"#465f57", roofTrim:"#8a4759",
      awning:"#db7896", door:"#315d4e", foundation:"#ad9f9d",
      signBg:"#294638", signText:"#ff9fba",
    },
    melons:{ signText:"MELONS" },
    roofStyle:"hip",
    features:{ yardBase:false },
  },

  midnightBar: {
    archetype: "midnightBar",
    category: "commercial",
    catalogCategory: BAR_CATALOG_CATEGORY.id,
    label: "Midnight Bar",
    seed: 6113,
    palette: {
      ...PALETTES.policeCivic,
      name: "Midnight Brick & Violet Neon",
      wall: "#3c4053", roof: "#4d4d5c", roofTrim: "#252533",
      door: "#714752", foundation: "#8b8381",
      signBg: "#252134", signText: "#ffe9c6",
    },
    bar: { width: 10.8, depth: 6.5, wallHeight: 3.4, lotWidth: 14.8, lotDepth: 13.6, signText: "MIDNIGHT BAR" },
    roofStyle: "flat",
    features: { yardBase: false },
  },

  tikiBar: {
    archetype: "tikiBar",
    category: "commercial",
    catalogCategory: BAR_CATALOG_CATEGORY.id,
    label: "Salty Parrot Tiki Bar",
    seed: 6107,
    palette: {
      ...PALETTES.policeCivic,
      name: "Tiki Hut Thatch & Bamboo",
      wall: "#c2a05e", roof: "#b08d4f", roofTrim: "#8a6a38", door: "#5e4630",
      awning: "#1f6a4a", awningTrim: "#ffd94a", foundation: "#a89a8c",
      signBg: "#1f6a4a", signText: "#ffd94a", signBorder: "#0f3d2a",
    },
    bar: { width: 10.2, depth: 6.0, wallHeight: 3.1, lotWidth: 15.4, lotDepth: 15.6, stalls: 5, signText: "SALTY PARROT" },
    roofStyle: "thatched",
    features: { yardBase: false },
  },
  neonBar: {
    archetype: "neonBar",
    category: "commercial",
    catalogCategory: BAR_CATALOG_CATEGORY.id,
    label: "Rusty Anchor Dive Bar",
    seed: 6108,
    palette: {
      ...PALETTES.policeCivic,
      name: "Neon Dive Cream, Pink & Teal",
      wall: "#f0e2cc", roof: "#2e4a5a", roofTrim: "#1f3442", door: "#a51f2a",
      awning: "#1f7a7a", awningTrim: "#ff4a9a", foundation: "#a89a8c",
      signBg: "#1d2430", signText: "#ffb02a", signBorder: "#0f141c",
    },
    bar: { width: 10.4, depth: 5.6, wallHeight: 3.4, lotWidth: 15.2, lotDepth: 15.2, stalls: 5, signText: "RUSTY ANCHOR" },
    roofStyle: "flat",
    features: { yardBase: false },
  },
  fishBar: {
    archetype: "fishBar",
    category: "commercial",
    catalogCategory: BAR_CATALOG_CATEGORY.id,
    label: "Snapper Jack Fish Shack Bar",
    seed: 6109,
    palette: {
      ...PALETTES.policeCivic,
      name: "Fish Shack Weathered Teal & Rust",
      wall: "#7a9a94", roof: "#9a6a4a", roofTrim: "#5e4630", door: "#a83a2a",
      awning: "#7a9a94", awningTrim: "#f2ead2", foundation: "#a89a8c",
      signBg: "#f2ead2", signText: "#a83a2a", signBorder: "#6b4a2f",
    },
    bar: { width: 9.8, depth: 5.8, wallHeight: 3.2, lotWidth: 15.0, lotDepth: 15.4, stalls: 5, signText: "SNAPPER JACK" },
    roofStyle: "corrugated",
    features: { yardBase: false },
  },

  policeStation: {
    archetype: "civicStation",
    category: "civic",
    label: "Police Station",
    seed: 9001,
    palette: PALETTES.policeCivic,
    civic: {
      variant: "police",
      width: 9.0,
      depth: 6.0,
      wallHeight: 6.1,
      signText: "POLICE",
    },
    features: { yardBase: false },
    defaultParkingSpots: [
      { id: "patrol-bay", offset: [-1.92, 6.69], headingOffset: 0, label: "Patrol Bay", allowedCategories: ["police"], allowedModels: [], spawnChance: 0.8, respawnDelay: 60 },
    ],
  },

  hospital: {
    archetype: "civicStation",
    category: "civic",
    label: "Hospital & Clinic",
    seed: 9002,
    palette: PALETTES.hospitalMedical,
    civic: {
      variant: "hospital",
      width: 10.6,
      depth: 6.8,
      wallHeight: 6.4,
      signText: "HOSPITAL",
    },
    features: { yardBase: false },
    defaultParkingSpots: [
      { id: "emergency-bay", offset: [2.7, 5.4], headingOffset: 0, label: "Emergency Bay", allowedCategories: ["medical"], allowedModels: [], spawnChance: 0.8, respawnDelay: 60 },
    ],
  },

  fireStation: {
    archetype: "civicStation",
    category: "civic",
    label: "Fire Station",
    seed: 9003,
    palette: PALETTES.firehouseRed,
    civic: {
      variant: "fire",
      width: 9.6,
      depth: 6.0,
      wallHeight: 6.3,
    },
    features: { yardBase: false },
    defaultParkingSpots: [
      { id: "fire-bay", offset: [-2.304, 6.1], headingOffset: 0, label: "Fire Bay", allowedCategories: ["fire"], allowedModels: [], spawnChance: 0.8, respawnDelay: 60 },
    ],
  },

  impoundYard: {
    archetype: "parkingLot",
    category: "parking",
    label: "Police Impound Yard",
    seed: 9104,
    palette: PALETTES.policeCivic,
    parking: { size: "impound", width: 14, depth: 10, stalls: 4 },
    features: { yardBase: false },
    defaultParkingSpots: [
      { id: "impound-tow-bay", offset: [-3.2, -1.5], headingOffset: 0, label: "Tow Bay", allowedCategories: ["tow"], allowedModels: [], spawnChance: 0.8, respawnDelay: 60 },
    ],
  },

  parkingSmall: {
    archetype: "parkingLot",
    category: "parking",
    label: "Small Parking Lot",
    seed: 9101,
    palette: PALETTES.policeCivic,
    parking: {
      size: "small",
      width: 8.6,
      depth: 6.8,
      stalls: 3,
      doubleRow: false,
    },
    features: { yardBase: false },
  },

  parkingMedium: {
    archetype: "parkingLot",
    category: "parking",
    label: "Medium Parking Lot",
    seed: 9102,
    palette: PALETTES.policeCivic,
    parking: {
      size: "medium",
      width: 13.8,
      depth: 9.6,
      stalls: 4,
      doubleRow: false,
    },
    features: { yardBase: false },
  },

  taxiDepot: {
    archetype: "parkingLot",
    category: "parking",
    label: "Vice Key Taxi Depot",
    seed: 9104,
    palette: PALETTES.policeCivic,
    parking: depotParking,
    features: { yardBase: false },
    defaultParkingSpots: depotSpots,
  },

  parkingBig: {
    archetype: "parkingLot",
    category: "parking",
    label: "Big Parking Lot",
    seed: 9103,
    palette: PALETTES.policeCivic,
    parking: {
      size: "big",
      width: 19.6,
      depth: 14.2,
      stalls: 6,
      doubleRow: true,
    },
    features: { yardBase: false },
  },
};

PRESETS.cluckTilDawn = {
  archetype: "cluckTilDawn",
  category: "commercial",
  label: "Cluck ’Til Dawn",
  seed: 8399,
  palette: { ...PALETTES.policeCivic, wall: "#eab496", roof: "#252948" },
  cluck: { width: 10.8, depth: 6, lotWidth: 15.6, lotDepth: 15.0 },
  features: { yardBase: false },
};

PRESETS[TRAVIS_MOTORHOME_PRESET] = {
  archetype: "travisMotorhome",
  category: "trailer",
  label: "Travis's 70s Motorhome",
  seed: 6203,
  palette: { wall: "#dbc69c", roof: "#d0c8ad" },
  modelScale: TRAVIS_MOTORHOME_SCALE,
  dimensions: { width: 10.2, depth: 4.0 },
  npcProperty: Object.freeze({
    id: "vk-lot-3", regionId: "vice-key-1", ownerIds: Object.freeze(["travis-philips"]),
  }),
};

PRESETS.pay_n_spray = {
  archetype: "payNSpray",
  category: "commercial",
  label: "Pay 'n Spray",
  seed: 9208,
  palette: { wall: "#eddfc8", roof: "#4e5c6f" },
  dimensions: { width: 10.4, depth: 12, bayHalfWidth: 2.95 },
  signText: "PAY N SPRAY",
};

const COMMERCIAL_SIGNS = ["MARKET", "DINER", "SURF", "SEAFOOD", "HARDWARE"];
const BOATSHED_SIGNS = ["MARINA", "BOATS", "BAIT & DOCK", "CHARTERS"];

// A named property has one canonical map object, independent of seed or
// the base/detailed mesh variant. Generic coastal houses keep their recipe.
PRESETS.jake_blue_stilt = {
  ...PRESETS.coastal_stilt,
  label: "Jake Blue Stilt",
  defaultParkingSpots: [{
    id: "spot-1", label: "Parking Spot 1",
    offset: [3.3, 4.6], headingOffset: 0,
    allowedCategories: [], allowedModels: ["elCamino"],
    spawnChance: 0.35, respawnDelay: 0,
  }],
  palette: { ...PALETTES.jakeBlue, wall: "#5196b0", door: "#456c81", shutter: "#adc1bb" },
  npcProperty: Object.freeze({
    id: "vk-jake-blue-stilt",
    regionId: "vice-key-1",
    ownerIds: Object.freeze(["jake-duval", "luana-caminos"]),
  }),
};


// Decorative building presets with a layout footprint that already follows modelScale.
// Keep functional ramps, interactive interiors, garages and story landmarks out.
const SCALABLE_MODELS = new Set([
  "bluthsFrozenBanana", "badCoconut", "burnNotice", "lastResort",
  "futureLuxuryCondos", "fishermansTrophyWall", "hurricanePrep", "flamingoTurf",
]);
export const MODEL_SCALE_MIN = 0.5;
export const MODEL_SCALE_MAX = 2;
const authoredModelScale = new Map([...SCALABLE_MODELS].map(key => [key, PRESETS[key].modelScale ?? 1]));
const globalModelScales = new Map();
export function supportsGlobalModelScale(key) { return SCALABLE_MODELS.has(key); }
export function getGlobalModelScale(key) { return globalModelScales.get(key) ?? 1; }
export function applyGlobalModelScale(key, scale) {
  if (!supportsGlobalModelScale(key) || !Number.isFinite(scale) ||
      scale < MODEL_SCALE_MIN || scale > MODEL_SCALE_MAX) return false;
  globalModelScales.set(key, scale);
  PRESETS[key].modelScale = authoredModelScale.get(key) * scale;
  return true;
}
for (const [key, value] of Object.entries(savedModelScales)) applyGlobalModelScale(key, value);

export function npcPropertyForAssetType(assetType) {
  if (typeof assetType !== "string" || !assetType.startsWith("house:")) return null;
  return PRESETS[assetType.slice(6).replace(/^detailed_/, "")]?.npcProperty ?? null;
}

/**
 * Generates a reproducible procedural Building Recipe from any seed,
 * either within a specific archetype or across all archetypes.
 */
export function generateRecipeFromSeed(seed, archetype = null) {
  const rng = makeRng(seed);
  if (archetype === "brainFreezeBureau") return { ...structuredClone(PRESETS.brain_freeze_bureau), seed };
  if (archetype === "threeSips") return { ...structuredClone(PRESETS.three_sips), seed };
  if (archetype === "donutShop" || archetype === "midnightBar" || archetype === "pelicanBank" || archetype === "gatorGals" || archetype === "melons" || archetype === "tacoTantrum" || archetype === "cluckTilDawn") {
    return { ...structuredClone(PRESETS[archetype]), seed };
  }
  if (archetype === "crustIssues") return { ...structuredClone(PRESETS.crust_issues), seed };
  if (archetype === "partialOceanView") {
    return { ...structuredClone(PRESETS.partial_ocean_view), seed };
  }
  if (archetype === "vacancyIssues") {
    return { ...structuredClone(PRESETS.vacancy_issues), seed };
  }
  if (archetype === "refundPelican") {
    return { ...structuredClone(PRESETS.refund_pelican), seed };
  }
  if (archetype === "almostNewAuto") {
    return { ...structuredClone(PRESETS.almost_new_auto), seed };
  }
  if (archetype === "sofaKingTired") {
    return { ...structuredClone(PRESETS.sofa_king_tired), seed };
  }
  if (archetype === "beigeCompliance") {
    return { ...structuredClone(PRESETS.beige_compliance), seed };
  }
  if (archetype === "waveMall") return { ...structuredClone(PRESETS.tidal_wave_mall), seed };
  const allArchetypes = [
    "bungalow",
    "porchCottage",
    "stiltHouse",
    "roadsideStand",
    "commercialHall",
    "mobileHome",
  ];
  const chosen = archetype && allArchetypes.includes(archetype) ? archetype : pick(rng, allArchetypes);
  const palette = structuredClone(pick(rng, Object.values(PALETTES)));

  if (chosen === "bungalow") {
    const mainW = Number(range(rng, 3.8, 4.8).toFixed(2));
    const mainD = Number(range(rng, 4.6, 5.8).toFixed(2));
    const wallH = Number(range(rng, 2.25, 2.55).toFixed(2));
    const roofH = Number(range(rng, 1.25, 1.65).toFixed(2));
    const hasSideWing = rng() > 0.22;
    const hasCarport = rng() > 0.28;

    return {
      archetype: "bungalow",
      label: `Bungalow #${seed}`,
      seed,
      palette,
      mainWing: { width: mainW, depth: mainD, wallHeight: wallH, roofHeight: roofH, ridgeAxis: "z" },
      sideWing: {
        enabled: hasSideWing,
        width: Number(range(rng, 2.9, 3.9).toFixed(2)),
        depth: Number(range(rng, 2.9, 3.6).toFixed(2)),
        wallHeight: Number((wallH - 0.08).toFixed(2)),
        roofHeight: Number((roofH * 0.9).toFixed(2)),
        offsetZ: Number(range(rng, -mainD * 0.24, -mainD * 0.1).toFixed(2)),
      },
      carport: {
        enabled: hasCarport,
        width: Number(range(rng, 2.3, 2.9).toFixed(2)),
        depth: Number(range(rng, 2.7, 3.3).toFixed(2)),
        height: Number((wallH - 0.28).toFixed(2)),
      },
      roofStyle: rng() > 0.2 ? "shingles" : "corrugated",
      features: {
        doorAwning: rng() > 0.2,
        shutteredBay: rng() > 0.35,
        acUnit: rng() > 0.25,
        skylight: hasSideWing && rng() > 0.35,
        chimney: rng() > 0.25,
        roofVent: rng() > 0.3,
        tvAntenna: rng() > 0.4,
        waterTank: rng() > 0.35,
        pottedShrubs: rng() > 0.2,
        mailbox: rng() > 0.25,
        yardBase: true,
      },
    };
  }

  if (chosen === "porchCottage") {
    const isFarm = rng() > 0.45;
    return {
      archetype: "porchCottage",
      label: `${isFarm ? "Farmhouse" : "Cottage"} #${seed}`,
      seed,
      palette,
      cottage: {
        variant: isFarm ? "farmhouse" : "recessedPorch",
        width: Number(range(rng, 4.5, 5.6).toFixed(2)),
        depth: Number(range(rng, 3.3, 4.2).toFixed(2)),
        wallHeight: Number(range(rng, 2.2, 2.45).toFixed(2)),
        roofHeight: Number(range(rng, 1.35, 1.65).toFixed(2)),
        porchDepth: Number(range(rng, 1.25, 1.55).toFixed(2)),
      },
      roofStyle: isFarm ? "corrugated" : "shingles",
      features: {
        doorAwning: !isFarm && rng() > 0.2,
        acUnit: rng() > 0.3,
        chimney: isFarm || rng() > 0.5,
        roofVent: rng() > 0.25,
        tvAntenna: rng() > 0.4,
        yardBase: true,
      },
    };
  }

  if (chosen === "stiltHouse") {
    const isBayou = rng() > 0.5;
    return {
      archetype: "stiltHouse",
      label: `${isBayou ? "Bayou Cabin" : "Coastal Stilt"} #${seed}`,
      seed,
      palette,
      stilt: {
        variant: isBayou ? "bayouCabin" : "coastalHip",
        width: Number(range(rng, 4.2, 5.4).toFixed(2)),
        depth: Number(range(rng, 3.6, 4.5).toFixed(2)),
        wallHeight: Number(range(rng, 2.0, 2.25).toFixed(2)),
        roofHeight: Number(range(rng, 1.25, 1.5).toFixed(2)),
        stiltHeight: Number(range(rng, 2.0, 2.5).toFixed(2)),
      },
      roofStyle: isBayou ? "corrugated" : "shingles",
      features: {
        acUnit: rng() > 0.25,
        skylight: !isBayou && rng() > 0.3,
        roofVent: rng() > 0.2,
        yardBase: true,
      },
    };
  }

  if (chosen === "commercialHall") {
    const isBoatShed = rng() > 0.55;
    return {
      archetype: "commercialHall",
      label: `${isBoatShed ? "Boat Shed" : "Commercial"} #${seed}`,
      seed,
      palette,
      commercial: {
        variant: isBoatShed ? "boatShed" : "commercial",
        width: Number(range(rng, 7.6, 9.4).toFixed(2)),
        depth: Number(range(rng, 5.2, 6.4).toFixed(2)),
        wallHeight: Number(range(rng, 2.85, 3.35).toFixed(2)),
        roofHeight: Number(range(rng, 1.25, 1.75).toFixed(2)),
        flatRoof: !isBoatShed && rng() > 0.45,
        signText: isBoatShed ? pick(rng, BOATSHED_SIGNS) : pick(rng, COMMERCIAL_SIGNS),
      },
      roofStyle: isBoatShed ? "corrugated" : rng() > 0.4 ? "corrugated" : "shingles",
      features: { yardBase: false },
    };
  }

  if (chosen === "mobileHome") {
    return {
      archetype: "mobileHome",
      label: `Mobile Home #${seed}`,
      seed,
      palette,
      mobile: {
        width: Number(range(rng, 6.0, 7.2).toFixed(2)),
        depth: Number(range(rng, 2.65, 3.05).toFixed(2)),
        wallHeight: Number(range(rng, 1.95, 2.12).toFixed(2)),
        roofHeight: Number(range(rng, 0.48, 0.64).toFixed(2)),
      },
      roofStyle: "corrugated",
      features: { yardBase: false },
    };
  }

  // roadsideStand
  const word = pick(rng, STAND_WORDS);
  return {
    archetype: "roadsideStand",
    label: `Roadside "${word}" #${seed}`,
    seed,
    palette,
    stand: {
      width: Number(range(rng, 3.5, 4.4).toFixed(2)),
      depth: Number(range(rng, 2.5, 3.1).toFixed(2)),
      wallHeight: Number(range(rng, 1.95, 2.2).toFixed(2)),
      roofHeight: Number(range(rng, 1.05, 1.3).toFixed(2)),
      signText: word,
      hasStreetlight: rng() > 0.45,
    },
    roofStyle: "corrugated",
    features: {
      doorAwning: true,
      yardBase: true,
    },
  };
}
