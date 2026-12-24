import { BUILDING_CATEGORIES, PRESETS } from "../buildings3d/recipes.js";
import { MANGROVE_ASSETS } from "./mangrove-assets.js";
import { HARBOR_ASSETS } from "./rust-harbor.js";

export const HOME_LISTING_TYPES = Object.freeze(["trailer", "stilt", "family", "rich"]);

// Middle-class Florida suburban homes and luxury estates with an attached
// enclosed garage have animated openable garage doors. Small cottages,
// carports, trailers, stilt homes, and garage-less mansions do not.
export const OPENABLE_GARAGE_DOOR_MODELS = Object.freeze(new Set([
  "biscayne_l_wing",
  "coral_split_level",
  "suncoast_lanai_court",
  "palm_bend_garage_house",
  "evergreen_family_house",
  "jacaranda_ranch",
  "cypress_screen_court",
  "kingfisher_split",
  "buttonwood_bend",
  "mansion_maravilla",
  "mansion_magnolia",
  "mansion_azulejo",
  "mansion_tidelens",
  "mansion_aurelia",
]));

export function hasOpenableGarageDoor(modelId) {
  return typeof modelId === "string" && OPENABLE_GARAGE_DOOR_MODELS.has(modelId);
}

// Asking prices in game dollars, not purchase prices. Tune by condition, size
// and amenities. Keyed by model so aliases and paint jobs don't duplicate listings.
const askingPrices = {
  trailer_teardrop: [4500, "A compact camper with a separate tent."],
  travis_motorhome_70s: [7500, "An old motorhome with an as-is cabin and yard-side steps."],
  trailer_gulfstream: [14500, "A towable travel trailer with a full-length awning."],
  trailer_class_c: [18500, "A cab-over motorhome with a compact footprint."],
  trailer_single_wide: [24000, "A long, narrow manufactured home with a front stoop."],
  trailer_container: [28500, "A shipping-container conversion with a compact footprint."],
  trailer_airstream: [32000, "A polished aluminum travel trailer with a rounded shell."],
  mobileHome: [39000, "A coastal mobile home with a covered entrance."],
  trailer_double_wide: [52000, "A wider manufactured home with a residential roofline."],
  "rh-trailer-home": [22500, "An older manufactured home in Tinwater."],
  jake_blue_stilt: [69000, "Weathered blue siding, exterior stairs and an upstairs porch."],
  ref3: [73000, "A small raised cabin built for the bayou."],
  ref2: [105000, "A raised coastal house with an open undercroft."],
  coastal_stilt: [121000, "A raised waterfront home with an elevated porch."],
  "mb-pocket": [57500, "A tiny timber cottage with a covered entry."],
  "mb-stilt": [98500, "A raised Lowbank cottage with a timber porch."],
  "mb-home": [142000, "A full-width porch on a larger Hammock Ridge home."],
  "mb-ridge": [184000, "A broad veranda and a larger raised footprint."],
  "rh-duplex": [132000, "A two-unit home from Rust Harbor's workers' district."],
  ref1: [159000, "A compact cottage with a deep front porch."],
  ref6: [179000, "A coastal bungalow with an open-sided carport."],
  ref4: [195000, "A porch-front farmhouse with a brick chimney."],
  coral_split_level: [229000, "A split-level house with an attached garage."],
  biscayne_l_wing: [239000, "An L-shaped ranch with an attached garage."],
  evergreen_family_house: [245000, "A family house with an attached garage."],
  suncoast_lanai_court: [259000, "A screened lanai adds sheltered outdoor space."],
  palm_bend_garage_house: [269000, "An angled garage wing off a low suburban house."],
  jacaranda_ranch: [285000, "A broad, single-story ranch with a two-bay garage."],
  kingfisher_split: [299000, "A split-level facade with a two-bay garage."],
  cypress_screen_court: [319000, "A screened court and a two-bay garage."],
  buttonwood_bend: [329000, "An angled, two-bay garage and a wide street frontage."],
  mansion_colonial: [695000, "A formal, symmetrical estate with a columned entrance."],
  mansion_mediterranean: [795000, "A tiled Mediterranean villa with a sheltered entrance."],
  mansion_spanish: [865000, "A Spanish Revival estate with a stucco-and-tile exterior."],
  mansion_magnolia: [925000, "A Southern estate with a deep gallery and formal proportions."],
  mansion_azulejo: [1050000, "A tiled courtyard estate with blue accents."],
  mansion_modern: [1195000, "A contemporary estate with glass walls and crisp rooflines."],
  mansion_maravilla: [1350000, "A terraced estate with warm stone and a layered roofline."],
  mansion_tidelens: [1595000, "A modern waterfront-style estate with broad expanses of glass."],
  mansion_mega: [1850000, "An extra-large palace with a formal arrival."],
  mansion_aurelia: [2250000, "A sprawling estate with a grand approach and multiple wings."],
};

const residential = new Set(BUILDING_CATEGORIES.filter(({ zone }) => zone === "residential").map(({ id }) => id));
const models = [
  ...Object.entries(PRESETS).filter(([, model]) => residential.has(model.category)).map(([id, model]) =>
    ({ id, type: model.category, name: model.label.replace(/^Ref #\d+ — /, ""), area: model.npcProperty ? "Vice Key" : "" })),
  ...Object.entries(MANGROVE_ASSETS).filter(([, model]) => model.kind === "bayhome").map(([id, model]) =>
    ({ id: "mb-" + id, type: "stilt", name: model.name, area: "Mangrove Bay" })),
  ...Object.entries(HARBOR_ASSETS).filter(([, model]) => ["duplex", "trailerhome"].includes(model.kind)).map(([id, model]) =>
    ({ id: "rh-" + id, type: model.kind === "duplex" ? "family" : "trailer", name: model.name, area: "Rust Harbor" })),
];

export const HOME_LISTINGS = Object.freeze(models.map((model) => {
  const authored = askingPrices[model.id];
  // New residential assets remain discoverable immediately. A test requires
  // an explicit price/copy and thumbnail before an updated catalog ships.
  const [price, description] = authored ?? [{ trailer: 35000, stilt: 110000, family: 250000, rich: 900000 }[model.type], ""];
  return Object.freeze({
    ...model,
    price,
    description,
    curated: Boolean(authored),
    hasOpenableGarageDoor: hasOpenableGarageDoor(model.id),
  });
}));

export function homeListingImage(id) {
  return `./assets/real-estate/${id}.webp`;
}

// Start the storefront with a mix of price tiers, rather than a wall of RVs.
const featured = new Map(["palm_bend_garage_house", "mansion_azulejo", "jake_blue_stilt", "trailer_airstream",
  "mb-ridge", "buttonwood_bend"].map((id, index) => [id, index]));

const searchable = (value) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

export function findHomeListings({ query = "", type = "", sort = "asc", saved = null } = {}) {
  const words = searchable(query).split(/\s+/);
  return HOME_LISTINGS.filter((home) =>
    (!type || home.type === type) && (!saved || saved.has(home.id))
    && words.every((word) => searchable(`${home.name} ${home.area} ${home.description}`).includes(word)))
    .sort((a, b) => (sort === "featured" ? (featured.get(a.id) ?? featured.size) - (featured.get(b.id) ?? featured.size) : 0)
      || (sort === "desc" ? b.price - a.price : a.price - b.price) || a.name.localeCompare(b.name, "en"));
}
