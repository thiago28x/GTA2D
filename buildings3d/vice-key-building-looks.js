import { STORY_POINTS, STORY_REGION } from "../shared/story-anchors.js";
import { createWorldBox } from "./geometry.js";
import { createPixelMaterial } from "./textures.js";
import { createBarrel, createCrateStack, createPottedShrub } from "./props.js";

// Vice Key is an authored map; these are the repeating building families,
// not all presets. Include standard and detailed forms of the same house.
const groups = {
  porch: ["ref1", "ref4"],
  stilt: ["ref3", "ref2", "coastal_stilt"],
  trailer: ["trailer_double_wide", "trailer_gulfstream", "trailer_airstream"],
  suburb: ["coral_split_level", "palm_bend_garage_house", "suncoast_lanai_court", "biscayne_l_wing"],
  dock: ["viceIceHouse", "viceNetLoft"],
  shop: ["viceLaurelBoutique", "viceNetMarket", "barberShop", "groceryStore", "diner"],
  stand: ["fishStand"],
};
const familyByPreset = new Map(Object.entries(groups).flatMap(([family, presets]) =>
  presets.map(preset => [preset, family])));
const storyBuildings = new Set(Object.values(STORY_POINTS).map(point => point.buildingId));

// wall, roof, fascia, and accent. Keep the tones specific to each setting.
const porch = [
  ["#b1c9b2", "#4a6561", "#e7dcc8", "#60785a"],
  ["#efbb9d", "#5c574c", "#ead7b8", "#a7505b"],
  ["#c5d5e8", "#4e627a", "#f2e7d0", "#4b728f"],
  ["#e8d6a7", "#6e5747", "#f5ead5", "#8a5b42"],
  ["#d8bfcf", "#615667", "#f2e8da", "#695078"],
  ["#a9cecd", "#4f6255", "#ecdfc4", "#a34e3a"],
];
const stilt = [
  ["#a9a883", "#585851", "#77735b", "#a55d3d"],
  ["#77a5a2", "#566a6c", "#dccfb1", "#bd6d49"],
  ["#b49973", "#4d5b59", "#cbb79b", "#4f797c"],
  ["#879fba", "#575a65", "#d9d6c3", "#b77a4f"],
  ["#b89d88", "#665748", "#e0cbaf", "#864e53"],
  ["#aba46e", "#5e6554", "#ded1ac", "#68724b"],
];
const dock = [
  ["#8daca9", "#46626b", "#334e56", "#4d7d79"],
  ["#bab3a3", "#77584f", "#504943", "#9e6350"],
  ["#8f9ca5", "#485873", "#394553", "#52769b"],
  ["#c0ad91", "#56695b", "#3f4e43", "#a17d44"],
  ["#a1a8a4", "#4a5554", "#343f3e", "#728274"],
  ["#a7b1b7", "#665b72", "#514559", "#866b89"],
];
const shop = [
  ["#f1d4b2", "#536569", "#384e57", "#277d78"],
  ["#e6b8ab", "#665d68", "#474453", "#a33f5f"],
  ["#c2d8d2", "#607f81", "#385e65", "#b96f40"],
  ["#e5d4a4", "#68694e", "#454f40", "#3d8072"],
  ["#d4c5e1", "#595872", "#414456", "#855b9e"],
  ["#bdcfe1", "#52617b", "#394d66", "#ac4d45"],
];
const colorways = { porch, suburb: porch, stilt, dock, shop, stand: shop };
const fadedTrailer = [
  { accent: "#9c6e55", siding: ["#c8b9a1", "#a99b82"], roof: ["#745c52", "#4f453f"] },
  { accent: "#437583", siding: ["#a6c0be", "#829d9e"], roof: ["#627477", "#45585a"] },
  { accent: "#75855d", siding: ["#c3c1a5", "#9e9d82"], roof: ["#686e58", "#4d5541"] },
  { accent: "#975963", siding: ["#cdb4ab", "#ac9585"], roof: ["#6f5d65", "#50444b"] },
  { accent: "#ac8b4d", siding: ["#c9bc9c", "#a59a80"], roof: ["#817356", "#63563f"] },
  { accent: "#687694", siding: ["#b9bbc4", "#969eab"], roof: ["#59677c", "#424d60"] },
];

// Give the closest repeats intentionally different looks; all other lots use
// their own stable hash. These assignments follow the building, not its position.
const neighborPalette = new Map([
  ["vk-lot-7", 2], ["vk-lot-72", 4], ["vk-lot-115", 3], ["added-2-house-detailed-ref1", 4],
  ["vk-lot-192", 1], ["vk-lot-227", 4], ["vk-lot-218", 2], ["vk-lot-142", 1],
  ["vk-lot-291", 1], ["vk-lot-297", 2], ["added-3-house-detailed-ref1", 5],
]);

function placementHash(text) {
  let hash = 17;
  for (const c of text) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) | 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return (hash ^ (hash >>> 16)) >>> 0;
}

export function withViceKeyExterior(recipe, assetType, { regionId, stableId } = {}, explicitAccent) {
  if (!recipe || regionId !== STORY_REGION || !stableId || recipe.npcProperty || storyBuildings.has(stableId)) return recipe;
  const family = familyByPreset.get(assetType?.replace(/^house:(?:detailed_)?/, ""));
  if (!family) return recipe;
  const hash = placementHash(stableId);
  const paletteIndex = neighborPalette.get(stableId) ?? hash % 6;
  const trailer = family === "trailer" ? fadedTrailer[paletteIndex] : undefined;
  const accent = trailer?.accent ?? colorways[family][paletteIndex][3];
  const exteriorLook = { family, detail: family === "dock" ? paletteIndex % 3 : (hash >>> 5) % 3, accent, trailer };
  if (explicitAccent !== undefined || family === "trailer") return { ...recipe, exteriorLook };
  const [wall, roof, roofTrim] = colorways[family][paletteIndex];
  const palette = { ...recipe.palette, wall, roof, roofTrim, door: accent, awning: accent, awningTrim: roofTrim };
  if (family === "porch" || family === "stilt") palette.railColor = roofTrim;
  if (family === "dock") palette.bayDoor = accent;
  if (family === "suburb") Object.assign(palette, { wing: wall, trim: roofTrim, garage: recipe.palette.garage });
  return { ...recipe, palette, exteriorLook };
}

function box(parent, w, h, d, color, x, y, z) {
  const mesh = createWorldBox(w, h, d, createPixelMaterial(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  parent.add(mesh);
}

// An attached detail, generally under an existing window or counter. These
// deliberately never occupy a path, doorway, staircase, or marked bay.
export function addViceKeyWallDetail(root, look, x, y, z, width = 0.82) {
  if (!look) return;
  const first = root.children.length;
  if (look.detail === 0) {
    // Window box with a little greenery and two blossoms.
    box(root, width, .17, .24, look.accent, x, y, z + .1);
    box(root, width * .88, .09, .182, "#424737", x, y + .08, z + .1);
    for (const [i, leaf] of ["#557a45", "#76934c", "#476a4b"].entries()) {
      box(root, width * .24, .12 + (i % 2) * .05, .16, leaf, x + (i - 1) * width * .25, y + .16, z + .1);
    }
    box(root, .07, .06, .05, "#f0bc7b", x + width * .22, y + .24, z + .14);
    box(root, .08, .06, .05, "#e58a80", x - width * .2, y + .24, z + .14);
  } else if (look.detail === 1) {
    // Narrow wall shelf with potted plants, clear of the walking surface.
    box(root, width, .07, .25, "#674b38", x, y - .065, z + .11);
    for (const [i, offset] of [-.26, .19].entries()) {
      const plant = createPottedShrub({ potColor: i ? "#be805c" : look.accent, foliageColor: i ? "#597b45" : "#7d9a62" });
      plant.scale.setScalar(i ? .5 : .4);
      plant.position.set(x + width * offset, y - .025, z + .13);
      root.add(plant);
    }
  } else {
    // Two colored inset shutters on a wall-mounted low utility cabinet.
    box(root, width, .3, .18, "#776b5b", x, y, z + .08);
    for (const side of [-1, 1]) {
      box(root, width * .45, .25, .05, look.accent, x + side * width * .245, y + .005, z + .179);
      box(root, .038, .04, .025, "#d3bfa3", x + side * .09, y, z + .211);
    }
  }
  // All of the pieces drag together with the existing prop-offset tool.
  for (const part of root.children.slice(first)) part.userData.buildingProp = "viceKeyFrontage";
}

export function viceKeyDockSupplies(look) {
  if (!look || look.detail === 0) return createCrateStack(look
    ? { colorA: look.accent, colorB: "#685540" } : undefined);
  if (look.detail === 1) {
    const barrel = createBarrel({ color: look.accent });
    barrel.scale.setScalar(.9);
    return barrel;
  }
  const stack = createCrateStack({ colorA: "#a18155", colorB: look.accent });
  stack.scale.set(.9, .64, .92);
  stack.rotation.y = Math.PI * .5;
  return stack;
}
