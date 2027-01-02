import { isHolidayCar } from "../shared/holiday-car-models.js";
import { curatedHomePalettes, seedCuratedHome, withBuildingProps } from "../buildings3d/building-options.js";
import * as THREE from "three";
import { detailHouseRecipe, DETAILED_HOME_ARCHETYPES } from '../buildings3d/house-details.js';
import { BAY_FOLIAGE, MANGROVE_ASSETS } from "../shared/mangrove-assets.js";
import { buildMangroveAsset } from "../buildings3d/archetypes/mangroveBay.js";
import { createBayPlant } from "./bay-foliage.js";
import { createMeadowGrass } from "./meadow-grass.js";
import { MEADOW_GRASS_TYPE } from "../shared/foliage-brush.js";
import { createHarborConifer } from "./harbor-conifers.js";
import { HARBOR_ASSETS, HARBOR_CONIFERS } from "../shared/rust-harbor.js";
import { BAR_CATALOG_CATEGORY, POORS_CATALOG_CATEGORY, SMALL_HOMES_CATALOG_CATEGORY, buildingCatalogCategory } from "../buildings3d/recipes.js";
import { buildHarborAsset } from "../buildings3d/archetypes/rustHarbor.js";
import { PRESETS, PALETTES, BUILDING_CATEGORIES, HOTEL_PALETTES, generateRecipeFromSeed, buildProceduralHouse } from "../buildings3d/generator.js";
import { LEGACY_PLACED_BUILDING_IDS } from "../buildings3d/recipes.js";
import {
  createPalmTree,
  createLeafyTree,
  createGroundBush,
  createTreeCluster,
  createGrassTuftCluster,
  createHedgeRow,
  createHarborPlant,
  createMangroveTree,
  createMarshSawgrass,
} from "./foliage.js";
import { createPalmMesh, PALM_FOLIAGE_PRESETS } from "./palm-foliage-presets.js";
import {
  createPicketFence,
  createPicnicTable,
  createTrashCan,
  createStreetlight,
  createMailbox,
  createBarrel,
  createCrateStack,
  createLawnChair,
  createBasketballHoop,
  createPottedShrub,
  createClothesline,
  createSatelliteDish,
} from "../buildings3d/props.js";
import { CAR_CATALOG, buildCar } from "../cars3d/builders.js";
import { PIER_PRESETS } from "../shared/island-math.js";
import { createPierObject } from "./pier.js";
import { createEmergentRushes, createMarshDriftPads } from "./marsh-water-plants.js";
import { BOAT_RAMP_ASSET } from "../shared/boat-ramp.js";
import { createBoatRamp } from "./boat-ramp.js";
import { createBoatHull } from "../buildings3d/archetypes/redbanMarina.js";
import { FENDER_BENDER_ASSET } from "../shared/fender-bender-billboard.js";
import { ROAD_CLOSURE_MESHES } from "../buildings3d/road-closure-props.js";
import { POOL_PROP_MESHES, addPoolPlacementPreview } from "../buildings3d/pool-props.js";
import { BEEHIVE_PROP_MESH } from "../buildings3d/beehive-prop.js";
import { FISHING_CAMP_MESHES } from "../buildings3d/fishing-camp-props.js";
import { streetPropById } from "../buildings3d/street-props.js";
import { MANATEE_MAILBOX_ASSET } from "../shared/manatee-mailbox.js";
import { BEACH_SHOWER_ASSET } from "../shared/beach-shower.js";
import { createVariationRng, varyPaletteAccents } from "../buildings3d/variations.js";
import { withViceKeyExterior } from "../buildings3d/vice-key-building-looks.js";
import { withShopMassing } from "../shared/shop-massing.js";
import { assetSearchTags } from "../shared/asset-search-tags.js";

export function rngFromSeed(seed) {
  return createVariationRng(seed);
}

const PALETTE_LIST = Object.values(PALETTES);

function varyPresetRecipe(base, seed) {
  const recipe = structuredClone(base);
  if (base.npcProperty) return recipe;
  if (curatedHomePalettes(base)) return seedCuratedHome({ ...recipe, features: { ...recipe.features, yardBase: false } }, seed ?? 1);
  if (base.category === "hotels") {
    // Hotels always pick a Miami pastel scheme from the placement seed
    // (even the default seed), so duplicates never populate in one color.
    const rng = rngFromSeed(((seed ?? 1) >>> 0) * 2654435761 + (base.seed ?? 0));
    recipe.seed = seed ?? 1;
    recipe.palette = structuredClone(
      HOTEL_PALETTES[Math.floor(rng() * HOTEL_PALETTES.length)]
    );
    return recipe;
  }
  if (!seed || seed === 1) return recipe;
  const rng = rngFromSeed(seed);
  recipe.seed = seed;
  // These storefronts & civic landmarks keep their branded colors on every placement.
  if (["donutShop", "midnightBar", "luckyTideCasino", "waveMall", "viceLandmark", "waterTower", "pelicanBank", "gatorGals", "melons", "tacoTantrum", "cluckTilDawn", "floridaSuburban", "noQuestionsStorage", "humanToast", "suddenFoam", "beigeCompliance", "sofaKingTired", "almostNewAuto", "refundPelican", "ammuNation", "policePrecinct", "hospital", "civicStation"].includes(base.archetype)
    || base.commercial?.variant === "sevenEleven") {
    return recipe;
  }
  if (PALETTE_LIST.length) {
    const picked = PALETTE_LIST[Math.floor(rng() * PALETTE_LIST.length)];
    recipe.palette = varyPaletteAccents(picked, seed);
  }
  if (recipe.features && typeof recipe.features === "object") {
    for (const k of Object.keys(recipe.features)) {
      if (k === "yardBase" || typeof recipe.features[k] !== "boolean") continue;
      recipe.features[k] = rng() > 0.35;
    }
  }
  if (recipe.roofStyle === "shingles" || recipe.roofStyle === "corrugated") {
    if (rng() < 0.45) recipe.roofStyle = recipe.roofStyle === "shingles" ? "corrugated" : "shingles";
  }
  return recipe;
}

function houseFactory(recipe) {
  return { recipe, make: (seed, props, offsets, shopSignText, accent) => buildProceduralHouse(withBuildingProps(recipe(seed), props, offsets, shopSignText, accent)).group };
}

export function placedAssetRecipe(assetType, seed, props, offsets, shopSignText, accent, placement) {
  const base = assetByType.get(assetType)?.recipe?.(seed ?? 1);
  const shape = withShopMassing(base, assetType, placement?.shopMassing);
  return shape && withBuildingProps(withViceKeyExterior(shape, assetType, placement, accent), props, offsets, shopSignText, accent);
}

function buildingPresetsForCategory(catId) {
  return Object.entries(PRESETS)
    .filter(([, p]) => p.category === catId)
    .map(([key, p]) => ({
      type: `house:${key}`,
      label: p.label.replace(/^Ref #\d+ — /, ""),
      category: p.archetype === "parkingLot" ? "flat" : "building",
      defaultGarage: p.defaultGarage || null,
      defaultDealership: p.defaultDealership || null,
      defaultParkingSpots: p.defaultParkingSpots || null,
      catalogCategory: buildingCatalogCategory(p) !== catId ? buildingCatalogCategory(p) : undefined,
      ...houseFactory(seed => varyPresetRecipe(p, seed)),
    }));
}

const HARBOR_BAR_IDS = new Set(["club", "taproom"]);
const VICE_KEY_BEACH_COLOR_PROPS = new Set(["beachUmbrellaSet", "dockBuoyRope", "fishCleaningTable"]);

const ASSET_SECTIONS = [
  {
    section: "Detailed homes",
    items: Object.entries(PRESETS).filter(([,base])=>DETAILED_HOME_ARCHETYPES.has(base.archetype))
      .map(([key,base])=>({
        type: "house:detailed_"+key, label: base.label+(base.npcProperty ? " · NPC property" : " (detailed)"), category: "building",
        catalogCategory: ["family", "stilt", "trailer"].includes(base.category) ? buildingCatalogCategory(base) : undefined,
        ...houseFactory(seed => detailHouseRecipe(base,seed)),
      })),
  },
  {
    section: "Rust Harbor",
    items: Object.entries(HARBOR_ASSETS).map(([id, spec]) => ({
      type: `house:rh-${id}`,
      label: spec.name,
      category: spec.tier ?? (spec.flat ? "flat" : "building"),
      catalogCategory: spec.kind === "trailerhome" ? POORS_CATALOG_CATEGORY.id
        : HARBOR_BAR_IDS.has(id) ? BAR_CATALOG_CATEGORY.id : undefined,
      make: (seed) => buildHarborAsset(spec, seed),
    })),
  },
  {
    section: "Mangrove Bay",
    items: Object.entries(MANGROVE_ASSETS).map(([id, spec]) => ({
      type: `house:mb-${id}`, label: spec.name, category: spec.flat ? "flat" : "building",
      catalogCategory: spec.kind === "bayhome" ? POORS_CATALOG_CATEGORY.id : undefined,
      make: seed => buildMangroveAsset(spec, seed),
    })),
  },
  ...BUILDING_CATEGORIES.filter(cat => cat.id !== "props").map((cat) => {
    const items = buildingPresetsForCategory(cat.id);
    if (cat.id === "family") {
      items.push({
        type: "house:random",
        label: "Random family home",
        category: "building",
        ...houseFactory(seed => generateRecipeFromSeed(seed, "bungalow")),
      });
    } else if (cat.id === "stilt") {
      items.push({
        type: "house:randomStilt",
        label: "Random stilt home",
        category: "building",
        catalogCategory: POORS_CATALOG_CATEGORY.id,
        ...houseFactory(seed => generateRecipeFromSeed(seed, "stiltHouse")),
      });
    } else if (cat.id === "trailer") {
      items.push({
        type: "house:randomTrailer",
        label: "Random mobile home",
        category: "building",
        catalogCategory: POORS_CATALOG_CATEGORY.id,
        ...houseFactory(seed => generateRecipeFromSeed(seed, "mobileHome")),
      });
    } else if (cat.id === "shops") {
      items.push({
        type: "house:randomShop",
        label: "Random shop",
        category: "building",
        ...houseFactory(seed => generateRecipeFromSeed(seed, "roadsideStand")),
      });
    } else if (cat.id === "commercial") {
      items.push({
        type: "house:randomCommercial",
        label: "Random commercial",
        category: "building",
        ...houseFactory(seed => generateRecipeFromSeed(seed, "commercialHall")),
      });
    }
    return { section: cat.label, categoryId: cat.id, zone: cat.zone, tier: cat.tier, items };
  }),
  {
    section: "Cars",
    items: CAR_CATALOG.filter(car => !isHolidayCar(car.id)).map((car) => ({
      type: `car:${car.id}`,
      label: car.name,
      category: "car",
      make: () => {
        const g = buildCar(car.id, { forwardAxis: "z" }).group;
        g.position.y = 0.06;
        return g;
      },
    })),
  },
  {
    section: "Foliage",
    items: [
      { type:"mangrove-tree", label:"Mangrove tree with exposed roots", category:"foliage", make:s=>createMangroveTree(s) },
      ...Object.entries(BAY_FOLIAGE).map(([type,label]) => ({
        type, label, category:"foliage", make:() => createBayPlant(type),
      })),
      { type:"rust-oak", label:"Harbor oak", category:"foliage", make:s=>createHarborPlant("oak",s) },
      { type:"rust-poplar", label:"Harbor poplar", category:"foliage", make:s=>createHarborPlant("poplar",s) },
      ...Object.entries(HARBOR_CONIFERS).map(([type,label]) => ({
        type, label, category:"foliage", make:() => createHarborConifer(type),
      })),
      { type:"rust-reed", label:"Salt marsh reeds", category:"foliage", make:s=>createHarborPlant("reed",s) },
      { type: "marsh-sawgrass", label: "Sawgrass fan", category: "foliage", make: createMarshSawgrass },
      { type:"rust-scrub", label:"Harbor scrub", category:"foliage", make:s=>createHarborPlant("scrub",s) },
      { type:"rust-tuft", label:"Weeds in gravel", category:"foliage", make:s=>createHarborPlant("tuft",s) },
      { type: "palm", label: "Palm", category: "foliage", make: (s) => createPalmTree(1, rngFromSeed(s)() * 6.28) },
      ...PALM_FOLIAGE_PRESETS.map(({type,id,name}) => ({
        type,
        label:name,
        category:"foliage",
        make:() => createPalmMesh(THREE,id),
      })),
      { type: "leafy", label: "Leafy tree", category: "foliage", make: () => createLeafyTree("green", 1) },
      { type: "poinciana", label: "Red tree", category: "foliage", make: () => createLeafyTree("poinciana", 1) },
      { type: "cluster", label: "Tree cluster", category: "foliage", make: (s) => createTreeCluster(rngFromSeed(s), "mixed") },
      { type: "bush", label: "Bush", category: "foliage", make: () => createGroundBush(1, true) },
      { type: "grass", label: "Grass tuft", category: "foliage", make: (s) => createGrassTuftCluster(rngFromSeed(s)) },
      { type: MEADOW_GRASS_TYPE, label: "Meadow Grass", category: "foliage", batch: "meadow-grass", make: createMeadowGrass },
      { type: "hedge", label: "Hedge row", category: "fence", make: () => createHedgeRow(3) },
    ],
  },
  {
    section: "Props",
    categoryId: "props",
    items: [
      ...buildingPresetsForCategory("props"),
      ...ROAD_CLOSURE_MESHES.map(prop => ({ ...prop, category: "prop", surface: "road" })),
      ...POOL_PROP_MESHES.map(prop => ({ ...prop, category: "prop" })),
      BEEHIVE_PROP_MESH,
      ...FISHING_CAMP_MESHES.map(prop => ({ ...prop, category: "prop" })),
      { type: "fence", label: "Picket fence", category: "fence", make: () => createPicketFence(3.2) },
      { type: "picnic", label: "Picnic table", category: "prop", make: () => createPicnicTable() },
      { type: "trash", label: "Trash can", category: "prop", make: () => createTrashCan() },
      { type: FENDER_BENDER_ASSET, label: streetPropById.get("fenderBenderBillboard").label,
        category: "prop", make: streetPropById.get("fenderBenderBillboard").make },
      { type: "streetlight", label: "Streetlight", category: "prop", make: () => createStreetlight() },
      { type: "mailbox", label: "Mailbox", category: "prop", make: () => createMailbox() },
      { type: MANATEE_MAILBOX_ASSET, label: streetPropById.get("manateeMailbox").label,
        category: "prop", make: streetPropById.get("manateeMailbox").make },
      { type: BEACH_SHOWER_ASSET, label: streetPropById.get("beachShower").label,
        category: "prop", make: streetPropById.get("beachShower").make },
      { type: "barrel", label: "Barrel", category: "prop", make: () => createBarrel() },
      { type: "crates", label: "Crates", category: "prop", make: () => createCrateStack() },
      { type: "lawnChair", label: "Lawn chair", category: "prop", make: () => createLawnChair() },
      { type: "hoop", label: "Basketball hoop", category: "prop", make: () => createBasketballHoop() },
      { type: "shrubPot", label: "Potted shrub", category: "prop", make: () => createPottedShrub() },
      { type: "clothesline", label: "Clothesline", category: "prop", make: () => createClothesline() },
      { type: "dish", label: "Satellite dish", category: "prop", make: () => createSatelliteDish() },
    ],
  },
  {
    section: "Piers & Docks",
    items: [
      ...Object.entries(PIER_PRESETS).map(([type, spec]) => ({
        type, label: spec.label, category: "pier",
        make: () => createPierObject(spec.length, spec.width),
      })),
      {
        type: BOAT_RAMP_ASSET, label: "Concrete Boat Launch", category: "prop", make: createBoatRamp,
      },
      { type: "marsh-water-rushes", label: "Waterline rushes", category: "prop", surface: "water", batch: "marsh-water", make: createEmergentRushes },
      { type: "marsh-water-pads", label: "Marsh drift pads", category: "prop", surface: "water", batch: "marsh-water", make: createMarshDriftPads },
      {
        ...streetPropById.get("canalGolfCart"), type: "prop:canal-golf-cart", category: "prop",
      },
      {
        type: "prop:moored-skiff", label: "Moored Fishing Skiff (decorative)", category: "prop",
        make: () => createBoatHull({ length: 3.6, beam: 1.22, hullColor: "#ded9be",
          trimColor: "#45796f", deckColor: "#9f8159" }),
      },
    ],
  },
  {
    section: "Beach Props",
    categoryId: "beach",
    items: [{
      type: "beach:limestone", label: "Tideworn limestone", category: "beach",
      make: (seed) => {
        const group = new THREE.Group();
        const random = rngFromSeed(seed);
        for (let i = 0; i < 3; i++) {
          const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78 - i * 0.13),
            new THREE.MeshLambertMaterial({ color: [0xb3a790, 0xc6bb9e, 0x9f9580][i], flatShading: true }));
          stone.position.set((i - 1) * 0.63, 0.16, (random() - 0.5) * 0.6);
          stone.scale.set(1.2, 0.35 + random() * 0.30, 0.8);
          stone.rotation.y = random() * Math.PI;
          stone.castShadow = stone.receiveShadow = true;
          group.add(stone);
        }
        return group;
      },
    }, ...[
      "lifeguardStand", "beachUmbrellaSet", "surfboardRack", "tikiTorches",
      "flamingoOrnament", "inflatableFlamingo", "bbqGrill", "hammock",
      "propaneTank", "dockBuoyRope", "fishCleaningTable", "sundialSurfRental", "seagrapeBaitCrates",
    ].map((id) => {
      const prop = streetPropById.get(id);
      return {
        type: `beach:${id}`,
        label: prop.label,
        category: "beach",
        ...(VICE_KEY_BEACH_COLOR_PROPS.has(id)
          ? { make: () => prop.make(), makeColorVariant: prop.make }
          : { make: prop.make }),
      };
    })],
  },
];

const withSearchTags = (item) => {
  const tags = assetSearchTags(item.type);
  return tags.length ? { ...item, tags } : item;
};
export const ASSETS = ASSET_SECTIONS.map(section => ({
  ...section,
  items: section.items.map(withSearchTags),
}));

// Keep the palette separate from the road-populate categories. Regional and
// detailed variants can move in the UI without entering unrelated pools.
const catalogItems = new Map();
for (const section of ASSETS) for (const item of section.items) {
  if (!item.catalogCategory) continue;
  if (!catalogItems.has(item.catalogCategory)) catalogItems.set(item.catalogCategory, []);
  catalogItems.get(item.catalogCategory).push(item);
}
const visibleGroup = category => ({
  section: category.label, categoryId: category.id, items: catalogItems.get(category.id) ?? [],
});

export const ASSET_PALETTE = ASSETS.flatMap(section => {
  const visible = {
    ...section, items: [
      ...section.items.filter(item => !item.catalogCategory),
      ...(catalogItems.get(section.categoryId) ?? []),
    ],
  };
  if (section.categoryId === "family") return [visibleGroup(POORS_CATALOG_CATEGORY), visibleGroup(SMALL_HOMES_CATALOG_CATEGORY), visible];
  if (section.categoryId === "commercial") return [visible, visibleGroup(BAR_CATALOG_CATEGORY)];
  return visible.items.length ? [visible] : [];
});

export const assetByType = new Map(ASSETS.flatMap((s) => s.items.map((i) => [i.type, i])));

// Replay saved legacy placements without offering them in the asset palette.
for(const key of LEGACY_PLACED_BUILDING_IDS){
  const type=`house:${key}`, preset=PRESETS[key];
  assetByType.set(type,{type,label:preset.label,category:"building",
    ...houseFactory(seed=>varyPresetRecipe(preset,seed))});
}

// Replay Random Any without forcing a particular archetype.
assetByType.set("house:randomAny", {
  type: "house:randomAny", label: "Random building", category: "building",
  ...houseFactory(seed => generateRecipeFromSeed(seed, null)),
});

export function createAssetObject(assetType, seed = 1, props, offsets, shopSignText, accent, { regionId, stableId, shopMassing, trackEditorResources = false } = {}) {
  const def = assetByType.get(assetType);
  if (!def) return null;
  if (regionId === "vice-key-1" && assetType === "rust-oak") {
    return { def, obj: createHarborPlant("classicOak", seed) };
  }
  if (regionId === "vice-key-1" && def.makeColorVariant) {
    let colorSeed = seed ?? 1;
    // Old hand placements often saved the same default seed. Their IDs give
    // them stable variety without rewriting or moving the map's objects.
    if (colorSeed === 1 && stableId) {
      for (const char of stableId) colorSeed = (Math.imul(colorSeed, 31) + char.charCodeAt(0)) | 0;
    }
    return { def, obj: def.makeColorVariant(colorSeed) };
  }
  const recipe = placedAssetRecipe(assetType, seed, props, offsets, shopSignText, accent, { regionId, stableId, shopMassing });
  const obj = recipe ? buildProceduralHouse(recipe,{trackEditorResources}).group : def.make(seed ?? 1, props, offsets, shopSignText, accent);
  if (trackEditorResources && obj) addPoolPlacementPreview(obj,assetType);
  return {def,obj};
}
