import { isHomeInterior } from "../shared/interiors.js";
import { createMissionRunner } from "../shared/missions.js";
import { resolveBuildingParkingSpot, resolveDestinationParkingSpot } from "../shared/building-parking.js";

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
  const objById = new Map((map?.objects || []).filter(o => o && !o.deleted && o.id).map(o => [o.id, o]));
  const parkingForEntry = (entry, opts) => entry ? resolveBuildingParkingSpot(entry, { map, includeDefault: false, ...opts }) : null;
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
      const parkingBox = parkingForEntry(objById.get(door.buildingId), { near: door });
      const pin = {
        x: door.x, z: door.z, name,
        ...(door.buildingId ? { buildingId: door.buildingId } : {}),
        ...(parkingBox ? { parkingBox } : {}),
      };
      (isHomeInterior(door.type) ? homes : shops).push(pin);
    }
    for (const spot of [...authoredCustoms, ...authoredDealerships]) {
      const parkingBox = parkingForEntry(objById.get(spot.id), { garage: spot, near: spot });
      const pin = {
        x: parkingBox?.x ?? spot.spawnX ?? spot.x,
        z: parkingBox?.z ?? spot.spawnZ ?? spot.z,
        name: spot.label,
        buildingId: spot.id,
        isCarTarget: true,
        ...(parkingBox ? { parkingBox } : {}),
      };
      (spot.propertyId ? homes : shops).push(pin);
    }
    const civic = (map.objects || [])
      .filter(obj => !obj.deleted && CIVIC_ASSETS.has(obj.assetType) &&
        Number.isFinite(obj.pos?.[0]) && Number.isFinite(obj.pos?.[2]))
      .map(obj => {
        const parkingBox = parkingForEntry(obj);
        return {
          x: obj.pos[0], z: obj.pos[2], name: obj.name || "Civic building",
          buildingId: obj.id,
          ...(parkingBox ? { parkingBox } : {}),
        };
      });
    return { missions, shops, homes, civic };
  }

  return function markers({ garages, ownedIds, namedNpcs, player }) {
    staticPins ??= buildStaticPins();
    // Game ownership refresh replaces both collections; neither is mutated
    // in place while its pins are in use. Keep pin ordering/hit priority.
    if (!accessiblePins || garages !== lastGarages || ownedIds !== lastOwnedIds) {
      const shops = [...staticPins.shops], homes = [...staticPins.homes];
      for (const spot of garages) {
        const prop = spot.propertyId ? properties.find(p => p.id === spot.propertyId) : null;
        const parkingBox = parkingForEntry(objById.get(spot.id), { property: prop, garage: spot, near: spot });
        const pin = {
          x: parkingBox?.x ?? spot.spawnX ?? spot.x,
          z: parkingBox?.z ?? spot.spawnZ ?? spot.z,
          name: spot.label,
          garageId: spot.id,
          ...(spot.propertyId ? { propertyId: spot.propertyId } : {}),
          isCarTarget: true,
          ...(parkingBox ? { parkingBox } : {}),
        };
        (spot.propertyId ? homes : shops).push(pin);
      }
      if (garageLocation) {
        const parkingBox = resolveDestinationParkingSpot(garageLocation.approach, { garageLocation });
        shops.push({
          ...garageLocation.approach,
          name: "Pay ’n Spray",
          isCarTarget: true,
          ...(parkingBox ? { parkingBox } : {}),
        });
      }
      const ownedHomes = properties.filter(p => ownedIds.has(p.id)).map(p => {
        const parkingBox = parkingForEntry(objById.get(p.placementId), { property: p, near: p.garagePoint });
        return {
          x: parkingBox?.x ?? p.garagePoint?.spawnX ?? p.x,
          z: parkingBox?.z ?? p.garagePoint?.spawnZ ?? p.z,
          name: p.name,
          propertyId: p.id,
          garageId: p.garageId,
          buildingId: p.placementId,
          isCarTarget: true,
          ...(parkingBox ? { parkingBox } : {}),
        };
      });
      accessiblePins = { ...staticPins, shops, homes, ownedHomes };
      lastGarages = garages;
      lastOwnedIds = ownedIds;
    }
    const npcs = namedNpcs.map(({ x, z, name }) => ({ x, z, name }));
    return { ...accessiblePins, npcs, player };
  };
}
