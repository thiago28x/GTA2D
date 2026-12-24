import { storyPoint, STORY_POINTS, STORY_REGION } from "../shared/story-anchors.js";
import { DOCKSIDE_MARINA_ID, soleDocksideMarina } from "../shared/dockside-playtest.js";

// These stops have a runtime relationship with one authored ID. A nearby
// building of the correct model with an arbitrary ID won't satisfy it.
const sites = {
  "vicekey.owned_trailer": {
    buildingId: "vk-lot-15", name: "Oyster Mill Trailer", model: "Gulfstream trailer",
    assetType: "house:detailed_trailer_gulfstream", seed: 6215,
    title: "Oyster Mill safehouse",
    accepts: type => type?.includes("trailer"),
  },
  "dockside.drop": {
    buildingId: "vk-lot-198", name: "Sundial Bait & Ice", model: "Bait Shop",
    assetType: "house:baitShop", seed: 6398,
    title: "Dockside delivery",
    // Dockside accepts a saved override instead of requiring the shop.
    allowsPin: true,
  },
};

export function storyBuildingIssue(map, id, modelName = () => "", places) {
  if (map?.regionId !== STORY_REGION) return null;
  const def = STORY_POINTS[id];
  if (id?.startsWith("vicekey.venue_") && def?.siteBound) {
    const buildingId = def.buildingId === DOCKSIDE_MARINA_ID ? soleDocksideMarina(map)?.id : def.buildingId;
    const lot = map.objects?.find(o => o.id === buildingId && !o.deleted);
    // Only a resolved door can satisfy an interior action. An outdoor pin
    // with the same coordinates, or a nearby ordinary shop, is insufficient.
    if (!lot || (places && !places[id]?.venue)) return {
      id, buildingId, lot, kind: lot ? "venue-door" : "missing-building", blocking: true,
      name: def.label, message: lot
        ? def.label + " has no usable mission entrance. Check its building model and interior link."
        : def.label + " needs its actual building and entrance. A saved pin cannot replace it.",
    };
    return null;
  }
  const site = sites[id];
  if (!site) return null;
  const lot = map.objects?.find(o => o.id === site.buildingId && !o.deleted);
  const saved = storyPoint(map, id, null);
  const issue = { ...site, id, lot };
  if (!lot) return {
    ...issue, kind: "missing-building", blocking: !(site.allowsPin && saved),
    message: site.allowsPin
      ? saved ? site.name + " is missing. The saved delivery pin still works."
        : "Place " + site.name + " or set a delivery pin."
      : "Place the " + site.model + " to establish this safehouse. A pin alone can't create it.",
  };
  if (site.accepts && !site.accepts(lot.assetType)) return {
    ...issue, kind: "wrong-building", blocking: true,
    message: "This lot uses " + (modelName(lot.assetType) || "the wrong building model") +
      ". Restore the " + site.model + "." + (saved ? " The saved pin doesn't replace the trailer." : ""),
  };
  if (!site.allowsPin && saved && Array.isArray(lot.pos)
      && Math.hypot(saved.x - lot.pos[0], saved.z - lot.pos[2]) > 25) return {
    ...issue, kind: "distant-pin", blocking: false,
    message: "The saved pin is away from the trailer. Use Reset point to return it to the lot approach.",
  };
  return null;
}

export const storyBuildingIssues = (map, modelName, places) =>
  [...Object.keys(sites), ...(places ? Object.keys(STORY_POINTS).filter(id => id.startsWith("vicekey.venue_")) : [])]
    .map(id => storyBuildingIssue(map, id, modelName, places)).filter(Boolean);
