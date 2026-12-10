import { buildBungalow } from "./archetypes/bungalow.js";
import { buildPorchCottage } from "./archetypes/porchCottage.js";
import { buildStiltHouse } from "./archetypes/stiltHouse.js";
import { buildRoadsideStand } from "./archetypes/roadsideStand.js";
import { buildCommercialHall } from "./archetypes/commercialHall.js";
import { buildMobileHome } from "./archetypes/mobileHome.js";

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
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
    name: "Coastal Coral & Teal (Ref #6)",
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
    name: "Sky Blue & Slate (Ref #1/#2)",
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
    name: "Seafoam Teal & Silver (Ref #3)",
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
  ref4Farmhouse: {
    name: "Peach Coral & Forest Green (Ref #4)",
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
    name: "Periwinkle & Tangerine (Ref #5)",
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
    name: "Butter Cream & Cherry Red (Ref #7)",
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
};

const STAND_WORDS = ["HONEY", "FRUIT", "BAIT", "TACOS", "JUICE", "BOATS", "FISH", "CAFE"];

/**
 * All 7 Reference Presets (Refs #1 through #7).
 */
export const PRESETS = {
  ref6: {
    archetype: "bungalow",
    label: "Ref #6 — Coastal Bungalow",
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
    label: "Ref #1 — Front-Porch Cottage",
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
    label: "Ref #2 — Coastal Stilt House",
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
      stiltHeight: 1.65,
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
    label: "Ref #3 — Bayou Stilt Cabin",
    seed: 303,
    palette: PALETTES.ref3BayouTeal,
    stilt: {
      variant: "bayouCabin",
      width: 5.1,
      depth: 3.7,
      wallHeight: 2.15,
      roofHeight: 1.4,
      stiltHeight: 1.35,
    },
    roofStyle: "corrugated",
    features: {
      acUnit: true,
      skylight: false,
      roofVent: true,
      yardBase: true,
    },
  },

  ref4: {
    archetype: "porchCottage",
    label: "Ref #4 — Brick-Chimney Farmhouse",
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
    label: "Ref #5 — Honey Stand",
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
    label: "Ref #7 — Fruit Stand",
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
};

const ARCHETYPE_BUILDERS = {
  bungalow: buildBungalow,
  porchCottage: buildPorchCottage,
  stiltHouse: buildStiltHouse,
  roadsideStand: buildRoadsideStand,
  commercialHall: buildCommercialHall,
  mobileHome: buildMobileHome,
};

const COMMERCIAL_SIGNS = ["MARKET", "DINER", "SURF", "SEAFOOD", "HARDWARE"];
const BOATSHED_SIGNS = ["MARINA", "BOATS", "BAIT & DOCK", "CHARTERS"];

/**
 * Generates a reproducible procedural Building Recipe from any seed,
 * either within a specific archetype or across all archetypes.
 */
export function generateRecipeFromSeed(seed, archetype = null) {
  const rng = makeRng(seed);
  const allArchetypes = [
    "bungalow",
    "porchCottage",
    "stiltHouse",
    "roadsideStand",
    "commercialHall",
    "mobileHome",
  ];
  const chosen = archetype && ARCHETYPE_BUILDERS[archetype] ? archetype : pick(rng, allArchetypes);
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
      label: `${isFarm ? "Farmhouse" : "Porch Cottage"} #${seed}`,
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
        stiltHeight: Number(range(rng, 1.3, 1.8).toFixed(2)),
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

/**
 * Unified entry point: dispatches to the recipe's isolated archetype builder
 * and returns { group, dispose }.
 */
export function buildProceduralHouse(recipe) {
  const archetype = recipe.archetype || "bungalow";
  const builder = ARCHETYPE_BUILDERS[archetype] || buildBungalow;
  const textures = [];

  const group = builder(recipe, textures);
  group.name = recipe.label || "ProceduralBuilding";

  return {
    group,
    dispose() {
      group.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      textures.forEach((t) => t.dispose());
    },
  };
}
