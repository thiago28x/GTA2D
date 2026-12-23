import { isHomeInterior } from "../shared/interiors.js";
import { createMissionRunner } from "../shared/missions.js";

const CIVIC_ASSETS = new Set([
  "house:fireStation", "house:policeStation", "house:hospital", "house:rh-intake",
]);

/** One authored map's pins. Structural catalog is built on first map view;
 * only account-owned pins and live actor poses change afterward. */
export function createIslandMapPins({
  map, regionId, buildingAnchors, interiorDoors, authoredCustoms,
  authoredDealerships, garageLocation, properties, missionRunner = createMissionRunner,
}) {
  let staticPins = null;
  let lastGarages, lastOwnedIds, accessiblePins;
  function buildStaticPins() {
    const runner = missionRunner(regionId);
    const missions = [];
    for (const mission of runner.catalog) {
      const anchor = runner.anchors[mission.steps[0].anchor];
      if (anchor) missions.push({ x: anchor.x, z: anchor.z, name: mission.title });
    }
    const shops = [], homes = [];
    const anchorById = new Map(buildingAnchors.map(a => [a.id, a]));
    for (const door of interiorDoors) {
      const sign = anchorById.get(door.buildingId)?.signText;
      const name = sign ? sign.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : door.label;
      (isHomeInterior(door.type) ? homes : shops).push({ x: door.x, z: door.z, name });
    }
    for (const spot of [...authoredCustoms, ...authoredDealerships]) {
      (spot.propertyId ? homes : shops).push({ x: spot.x, z: spot.z, name: spot.label });
    }
    const civic = (map.objects || [])
      .filter(obj => !obj.deleted && CIVIC_ASSETS.has(obj.assetType) &&
        Number.isFinite(obj.pos?.[0]) && Number.isFinite(obj.pos?.[2]))
      .map(obj => ({ x: obj.pos[0], z: obj.pos[2], name: obj.name || "Civic building" }));
    return { missions, shops, homes, civic };
  }

  return function markers({ garages, ownedIds, namedNpcs, player }) {
    staticPins ??= buildStaticPins();
    // Game ownership refresh replaces both collections; neither is mutated
    // in place while its pins are in use. Keep pin ordering/hit priority.
    if (!accessiblePins || garages !== lastGarages || ownedIds !== lastOwnedIds) {
      const shops = [...staticPins.shops], homes = [...staticPins.homes];
      for (const spot of garages) {
        (spot.propertyId ? homes : shops).push({ x: spot.x, z: spot.z, name: spot.label });
      }
      if (garageLocation) shops.push({ ...garageLocation.approach, name: "Pay ’n Spray" });
      const ownedHomes = properties.filter(p => ownedIds.has(p.id))
        .map(p => ({ x: p.x, z: p.z, name: p.name }));
      accessiblePins = { ...staticPins, shops, homes, ownedHomes };
      lastGarages = garages;
      lastOwnedIds = ownedIds;
    }
    const npcs = namedNpcs.map(({ x, z, name }) => ({ x, z, name }));
    return { ...accessiblePins, npcs, player };
  };
}
