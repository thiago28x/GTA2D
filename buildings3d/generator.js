import { buildBungalow } from "./archetypes/bungalow.js";
import { buildPorchCottage } from "./archetypes/porchCottage.js";
import { buildStiltHouse } from "./archetypes/stiltHouse.js";
import { buildRoadsideStand } from "./archetypes/roadsideStand.js";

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
    name: "Coastal Salmon & Teal (Ref #6)",
    wall: "#d47c64",
    roof: "#2b6e55",
    roofTrim: "#194338",
    carportRoof: "#3b4248",
    carportPost: "#1d6864",
    door: "#e06d26",
    awning: "#1d7068",
    awningTrim: "#144946",
    shutter: "#8a5634",
    chimney: "#dbd8ce",
    foundation: "#5e4c47",
    porchWood: "#9e653a",
    porchRoof: "#c4c8c9",
    railColor: "#7d4c2c",
    deckWood: "#9d683d",
    stiltWood: "#724628",
    rustPatch: "#a85a32",
    bumpWood: "#a5693c",
    signBg: "#f2c144",
    signText: "#241d29",
    signBorder: "#241d29",
    chairSeat: "#e8eaec",
  },
  ref1BlueCottage: {
    name: "Pastel Blue & Slate (Ref #1/#2)",
    wall: "#8bb8c8",
    roof: "#5f5e68",
    roofTrim: "#36353e",
    carportRoof: "#4c5259",
    carportPost: "#e4e2d8",
    door: "#b85c38",
    awning: "#e5567b",
    awningTrim: "#a83454",
    shutter: "#7d4c2c",
    chimney: "#464952",
    foundation: "#55575e",
    porchWood: "#a5693c",
    porchRoof: "#c9ced1",
    railColor: "#7d4c2c",
    deckWood: "#9d683d",
    stiltWood: "#724628",
    rustPatch: "#a85a32",
    bumpWood: "#a5693c",
    signBg: "#f2c144",
    signText: "#241d29",
    signBorder: "#241d29",
    chairSeat: "#e8eaec",
  },
  ref3BayouTeal: {
    name: "Bayou Teal & Silver Rust (Ref #3)",
    wall: "#45858c",
    roof: "#bfc5c9",
    roofTrim: "#4a5157",
    carportRoof: "#5c646c",
    carportPost: "#7d5133",
    door: "#d96b3b",
    awning: "#a85a32",
    awningTrim: "#63321a",
    shutter: "#78492e",
    chimney: "#dbd8ce",
    foundation: "#584f49",
    porchWood: "#a5693c",
    porchRoof: "#c9ced1",
    railColor: "#8b5a34",
    deckWood: "#9d683d",
    stiltWood: "#724628",
    rustPatch: "#a85a32",
    bumpWood: "#9c6239",
    signBg: "#f5e9c9",
    signText: "#c93b2b",
    signBorder: "#c93b2b",
    chairSeat: "#d97a54",
  },
  ref4Farmhouse: {
    name: "Coral & Forest Green (Ref #4)",
    wall: "#cf7c6a",
    roof: "#346949",
    roofTrim: "#1f422d",
    carportRoof: "#c4c8c9",
    carportPost: "#eceae2",
    door: "#9c4734",
    awning: "#346949",
    awningTrim: "#1f422d",
    shutter: "#78462c",
    chimney: "#a84b39",
    foundation: "#5e4c47",
    porchWood: "#9e653a",
    porchRoof: "#c8cdce",
    railColor: "#eceae2",
    deckWood: "#9e653a",
    stiltWood: "#724628",
    rustPatch: "#a85a32",
    bumpWood: "#a5693c",
    signBg: "#f2c144",
    signText: "#241d29",
    signBorder: "#241d29",
    chairSeat: "#e8eaec",
  },
  ref5HoneyStand: {
    name: "Honey Stand Blue & Orange (Ref #5)",
    wall: "#8ea0b5",
    roof: "#755947",
    roofTrim: "#3d2d25",
    carportRoof: "#5c4a3e",
    carportPost: "#4e5661",
    door: "#d96b27",
    awning: "#ea6d24",
    awningTrim: "#a84414",
    shutter: "#7d4f2e",
    chimney: "#d6d1c4",
    foundation: "#7f868d",
    porchWood: "#9e653a",
    porchRoof: "#c4c8c9",
    railColor: "#eceae2",
    deckWood: "#9e653a",
    stiltWood: "#724628",
    rustPatch: "#a85a32",
    bumpWood: "#a5693c",
    signBg: "#f2c144",
    signText: "#241d29",
    signBorder: "#241d29",
    chairSeat: "#eef0f2",
  },
  ref7FruitStand: {
    name: "Fruit Stand Cream & Red (Ref #7)",
    wall: "#d9c286",
    roof: "#c4c8cc",
    roofTrim: "#464a52",
    carportRoof: "#b5b9be",
    carportPost: "#d94032",
    door: "#c93b2b",
    awning: "#db3b2b",
    awningTrim: "#8f2117",
    shutter: "#8a5a34",
    chimney: "#d6d1c4",
    foundation: "#7f868d",
    porchWood: "#9e653a",
    porchRoof: "#c4c8cc",
    railColor: "#eceae2",
    deckWood: "#9e653a",
    stiltWood: "#724628",
    rustPatch: "#a85a32",
    bumpWood: "#a5693c",
    signBg: "#f7eed2",
    signText: "#d93b2b",
    signBorder: "#d93b2b",
    chairSeat: "#d95b4c",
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
};

/**
 * Generates a reproducible procedural Building Recipe from any seed,
 * either within a specific archetype or across all archetypes.
 */
export function generateRecipeFromSeed(seed, archetype = null) {
  const rng = makeRng(seed);
  const allArchetypes = ["bungalow", "porchCottage", "stiltHouse", "roadsideStand"];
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
