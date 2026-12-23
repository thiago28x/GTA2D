// Compare only catalog CPU cost. Both providers use the same authored pins
// and advance one live actor every call. No canvas, WebGL, or FPS.
import assert from "node:assert/strict";
import { createIslandMapPins } from "../game3d/island-map-pins.js";
import { createMissionRunner } from "../shared/missions.js";
import { listProperties } from "../shared/property-catalog.js";
import { loadRegionMap } from "../server/world/map-loader.js";
import { deriveDoors, isHomeInterior } from "../shared/interiors.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { extractGaragesFromMap, extractDealershipsFromMap, extractCustomsFromMap } from "../shared/vehicle-ownership.js";
import { resprayGarage } from "../shared/pay-n-spray-location.js";

const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
for (const regionId of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]) {
  const map = loadRegionMap(regionId, { strict: true });
  const { buildingAnchors } = buildIslandStaticLayout({ map });
  const interiorDoors = deriveDoors(buildingAnchors);
  const authoredCustoms = extractCustomsFromMap(map), authoredDealerships = extractDealershipsFromMap(map);
  const garageLocation = resprayGarage(map);
  const garages = extractGaragesFromMap(map).filter(g => !g.propertyId), ownedIds = new Set();
  const namedNpcs = Array.from({length:12}, (_, i) => ({x:i,z:i,name:"Fixture "+i})), player = {x:0,z:0};
  const state = { garages, ownedIds, namedNpcs, player };
  const cached = createIslandMapPins({ map, regionId, buildingAnchors, interiorDoors, authoredCustoms,
    authoredDealerships, garageLocation, properties:listProperties(map, regionId) });
  const prior = () => {
    const runner = createMissionRunner(regionId);
    const missions = runner.catalog.map(m => {
      const a = runner.anchors[m.steps[0].anchor];
      return a && { x:a.x, z:a.z, name:m.title };
    }).filter(Boolean);
    const anchors = new Map(buildingAnchors.map(a => [a.id, a]));
    const shops = [], homes = [];
    for (const door of interiorDoors) {
      const sign = anchors.get(door.buildingId)?.signText;
      const name = sign ? sign.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : door.label;
      (isHomeInterior(door.type) ? homes : shops).push({ x:door.x, z:door.z, name });
    }
    for (const spot of [...authoredCustoms, ...authoredDealerships, ...garages]) {
      (spot.propertyId ? homes : shops).push({ x:spot.x, z:spot.z, name:spot.label });
    }
    if (garageLocation) shops.push({ ...garageLocation.approach, name:"Pay ’n Spray" });
    const civicAssets = new Set(["house:fireStation", "house:policeStation", "house:hospital", "house:rh-intake"]);
    const civic = (map.objects || []).filter(o => !o.deleted && civicAssets.has(o.assetType) &&
      Number.isFinite(o.pos?.[0]) && Number.isFinite(o.pos?.[2]))
      .map(o => ({ x:o.pos[0], z:o.pos[2], name:o.name || "Civic building" }));
    const npcs = namedNpcs.map(({x,z,name}) => ({ x,z,name }));
    const ownedHomes = listProperties(map, regionId).filter(p => ownedIds.has(p.id))
      .map(({x,z,name}) => ({x,z,name}));
    return { missions,shops,homes,ownedHomes,civic,npcs,player };
  };
  assert.deepEqual(cached(state), prior());
  function run(fn) {
    const start = performance.now();
    for (let i = 0; i < 1_200; i++) { namedNpcs[0].x = i; fn(); }
    return performance.now() - start;
  }
  const old = [], next = [];
  run(prior); run(() => cached(state));
  for (let i = 0; i < 7; i++) {
    if (i % 2) { next.push(run(() => cached(state))); old.push(run(prior)); }
    else { old.push(run(prior)); next.push(run(() => cached(state))); }
  }
  console.log({ regionId, buildingAnchors:buildingAnchors.length, authoredRecords:map.objects.length,
    calls:1200, legacyMs:median(old), cachedMs:median(next) });
}
