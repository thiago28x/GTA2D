// Renderer-free inventory of placements that the map editor can replay.
// Building and vehicle IDs come from the existing pure catalogs; the
// standalone visual IDs have an exhaustive parity check with editor-assets.
import { BUILDING_CATEGORIES, LEGACY_PLACED_BUILDING_IDS, PRESETS } from "../buildings3d/recipes.js";
import { DETAILED_HOME_ARCHETYPES } from "../buildings3d/house-details.js";
import { PALM_FOLIAGE_PRESETS } from "../game3d/palm-foliage-presets.js";
import { VEHICLE_IDS } from "./vehicle-catalog.js";
import { isHolidayCar } from "./holiday-car-models.js";
import { HARBOR_ASSETS, HARBOR_CONIFERS } from "./rust-harbor.js";
import { BAY_FOLIAGE, MANGROVE_ASSETS } from "./mangrove-assets.js";
import { ROAD_CLOSURE_PROPS } from "./road-closure-props.js";
import { POOL_PROPS } from "./pool-props.js";
import { BEEHIVE_PROP } from "./beehive-prop.js";
import { FISHING_CAMP_PROPS } from "./fishing-camp-props.js";
import { FENDER_BENDER_ASSET } from "./fender-bender-billboard.js";
import { MANATEE_MAILBOX_ASSET } from "./manatee-mailbox.js";
import { BEACH_SHOWER_ASSET } from "./beach-shower.js";
import { BOAT_RAMP_ASSET } from "./boat-ramp.js";
import { MEADOW_GRASS_TYPE } from "./foliage-brush.js";

const catalog = new Map();
const add = (category, types) => types.forEach(type => catalog.set(type, category));
const buildingCategories = new Set(BUILDING_CATEGORIES.map(({id}) => id));
for (const [id, preset] of Object.entries(PRESETS)) {
  if (buildingCategories.has(preset.category)) {
    catalog.set(`house:${id}`, preset.archetype === "parkingLot" ? "flat" : "building");
  }
  if (DETAILED_HOME_ARCHETYPES.has(preset.archetype)) catalog.set(`house:detailed_${id}`, "building");
}
add("building",LEGACY_PLACED_BUILDING_IDS.map(id=>`house:${id}`));
for (const [id, spec] of Object.entries(HARBOR_ASSETS)) catalog.set(`house:rh-${id}`, spec.tier ?? (spec.flat ? "flat" : "building"));
for (const [id, spec] of Object.entries(MANGROVE_ASSETS)) catalog.set(`house:mb-${id}`, spec.flat ? "flat" : "building");
add("building", ["house:random", "house:randomStilt", "house:randomTrailer", "house:randomShop", "house:randomCommercial", "house:randomAny"]);
add("car", VEHICLE_IDS.filter(id => !isHolidayCar(id)).map(id => `car:${id}`));
add("foliage", [...Object.keys(BAY_FOLIAGE), ...Object.keys(HARBOR_CONIFERS), "mangrove-tree", "rust-oak", "rust-poplar", "rust-reed", "marsh-sawgrass", "rust-scrub", "rust-tuft",
  "palm", "leafy", "poinciana", "cluster", "bush", "grass", MEADOW_GRASS_TYPE, ...PALM_FOLIAGE_PRESETS.map(({type}) => type)]);
add("fence", ["hedge", "fence"]);
add("prop", ["picnic", "trash", FENDER_BENDER_ASSET, "streetlight", "mailbox", MANATEE_MAILBOX_ASSET, BEACH_SHOWER_ASSET,
  "barrel", "crates", "lawnChair", "hoop", "shrubPot", "clothesline", "dish", BOAT_RAMP_ASSET, "marsh-water-rushes", "marsh-water-pads",
  "prop:canal-golf-cart", "prop:moored-skiff", BEEHIVE_PROP.type, ...[...ROAD_CLOSURE_PROPS, ...POOL_PROPS, ...FISHING_CAMP_PROPS].map(({type}) => type)]);
// island-math imports the map schema, so don't import it back here. The
// parity regression checks these IDs alongside the editor's actual presets.
add("pier", ["pier:short", "pier:medium", "pier:long", "pier:wide"]);
add("beach", ["limestone", "lifeguardStand", "beachUmbrellaSet", "surfboardRack", "tikiTorches", "flamingoOrnament", "inflatableFlamingo", "bbqGrill", "hammock", "propaneTank", "dockBuoyRope", "fishCleaningTable", "sundialSurfRental", "seagrapeBaitCrates"].map(id => `beach:${id}`));

export const MAP_ASSET_TYPES = Object.freeze([...catalog.keys()]);
export const mapAssetCategory = type => catalog.get(type) ?? null;
