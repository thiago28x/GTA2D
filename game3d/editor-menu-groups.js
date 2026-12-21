import { SHOWROOM_LOTS, showroomLotFor } from "../cars3d/showroom-layout.js";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import { HARBOR_ASSETS } from "../shared/rust-harbor.js";

export const ASSET_SHELVES = [
  ["all", "All", "squares-four"],
  ["homes", "Homes", "house"],
  ["shops", "Shops", "storefront"],
  ["cars", "Cars", "car-profile"],
  ["harbor", "Harbor", "buildings"],
  ["coast", "Coast", "anchor"],
  ["props", "Props", "shapes"],
  ["civic", "Civic", "cube"],
];

export const HARBOR_SHELVES = [
  ["Shops & food", ["shop", "fuel", "kiosk", "stepshop", "bistro", "mascotdiner", "showroom", "atelier"]],
  ["Homes & neighborhood", ["duplex", "panel", "playcourt", "cornerhall", "rooftop"]],
  ["Docks, warehouses & industry", ["shed", "brick", "tank", "stack", "container", "gantry", "jib", "quay", "yard",
    "beacon", "frame", "crane", "reactor", "cooling", "switchgear", "fishhut", "boardwalk", "sliphouse",
    "watertower", "expressgantry", "dockstack", "dockreefer", "docktanks", "dockcrates", "docklift", "ship", "barge"]],
  ["Paving & boundaries", ["hardstand", "gravel", "rail", "fence", "wall", "paving", "arrivalMark",
    "glassrail", "lotpicket", "lotwire", "lothedge", "lotwall"]],
  ["Transport & security", ["prison", "watch", "depot", "shelter", "signalbox", "securitygate", "securitypanel", "securitylabel"]],
];
const harborShelfByKind = new Map(HARBOR_SHELVES.flatMap(([label, kinds]) => kinds.map(kind => [kind, label])));

export function harborShelfLabel(kind) {
  return harborShelfByKind.get(kind) || "Signs & street details";
}

export function groupEditorAssets(sections) {
  return sections.flatMap(({ section, categoryId, items }) => {
    if (section === "Cars") {
      const buckets = new Map();
      for (const item of items) {
        const carId = item.type.slice("car:".length);
        const key = showroomLotFor({ carId, category: VEHICLE_SPECS[carId]?.category });
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(item);
      }
      return SHOWROOM_LOTS.filter(({ id }) => buckets.has(id))
        .map(({ id, label }) => ({ shelf: "cars", label, search: section, items: buckets.get(id) }));
    }
    if (section === "Rust Harbor") {
      const buckets = new Map();
      for (const item of items) {
        const kind = HARBOR_ASSETS[item.type.slice("house:rh-".length)]?.kind;
        const label = harborShelfLabel(kind);
        if (!buckets.has(label)) buckets.set(label, []);
        buckets.get(label).push(item);
      }
      return [...buckets].map(([label, group]) => ({ shelf: "harbor", label, search: section, items: group }));
    }
    const shelf = ["family", "poors", "rich", "stilt", "trailer"].includes(categoryId) || section === "Detailed homes" ? "homes"
      : ["shops", "commercial", "bars", "hotels"].includes(categoryId) ? "shops"
      : ["marina", "beach"].includes(categoryId) || ["Piers & Docks", "Mangrove Bay"].includes(section) ? "coast"
      : section === "Props" ? "props" : "civic";
    return [{ shelf, label: section, search: section, items }];
  });
}
