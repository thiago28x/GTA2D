import { expect, test } from "bun:test";
import vKey from "../../data/island-maps/vice-key-1.json";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { findOpenPierBerth, isPierParkingClear, pierParkingSize } from "../../shared/pier-parking.js";
import { getAllowedVehicleIdsForSpot, isPierParkingModel, localOffsetToWorldSpot, pierParkingSpot } from "../../shared/parking-spots.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { getWatercraftHandling, stepWaterVehicle } from "../../shared/water-vehicle-physics.js";
import { SEATED_VEHICLE_CONFIGS } from "../../shared/rider-config.js";
import { YACHTS } from "../../shared/yachts.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";

const [small, large] = Object.values(YACHTS);
const berth = yacht => ({ id: yacht.id, allowedCategories: [], allowedModels: [yacht.id], offset: [0,0], headingOffset: 0, spawnChance: 1, respawnDelay: 0 });

test("yachts are explicit water berths only and do not widen a generic boat berth", () => {
  const generic = pierParkingSpot({ allowedCategories: ["watercraft"] });
  for (const yacht of [small,large]) {
    expect(isPierParkingModel(yacht.id)).toBe(true);
    expect(getVehicleSpec(yacht.id).pools).toEqual([]);
    expect(getAllowedVehicleIdsForSpot(generic)).not.toContain(yacht.id);
    expect(pierParkingSize(berth(yacht)).length).toBeGreaterThan(yacht.length);
    expect(pierParkingSize(berth(yacht)).width).toBeGreaterThan(yacht.width);
    expect(SEATED_VEHICLE_CONFIGS[yacht.id].seatLocal).toEqual(yacht.seatLocal);
  }
  expect(pierParkingSize(berth(large)).length).toBeGreaterThan(pierParkingSize(berth(small)).length);
});

test("both yacht sizes spawn in their authored berths and an overhanging yacht is rejected", () => {
  const map = structuredClone(vKey);
  const entry = map.objects.find(o => o.id === "vk-coastal-pass-pier-1" && !o.deleted);
  entry.parkingSpots = [];
  for (const yacht of [small, large]) {
    const spot = berth(yacht);
    const pose = findOpenPierBerth(entry,spot,entry.parkingSpots,map);
    expect(pose).not.toBeNull();
    Object.assign(spot,pose); entry.parkingSpots.push(spot);
    expect(isPierParkingClear(localOffsetToWorldSpot(entry,spot),pierParkingSize(spot),map)).toBe(true);
  }
  const layout=buildIslandStaticLayout({ map });
  for(const yacht of [small,large]) expect(layout.initialParkedVehicles.some(v=>v.modelId===yacht.id)).toBe(true);
  const pose=localOffsetToWorldSpot(entry,entry.parkingSpots[1]);
  pose.x=entry.pos[0];pose.z=entry.pos[2];
  expect(isPierParkingClear(pose,pierParkingSize(berth(large)),map)).toBe(false);
});

test("distinct acceleration, tighter express turns and a long bow that reaches shore before its center", () => {
  const specs = [small,large].map(({id})=>getVehicleSpec(id));
  const states = specs.map(()=>({x:15,z:170,heading:0,speed:0}));
  for(let i=0;i<30;i++) for(let j=0;j<2;j++) stepWaterVehicle(states[j],{up:true,left:true},.03,specs[j],vKey);
  expect(states[0].speed).toBeGreaterThan(states[1].speed);
  expect(states[0].heading).toBeGreaterThan(states[1].heading);
  expect(getWatercraftHandling(specs[0]).waterDrag).toBeGreaterThan(getWatercraftHandling(specs[1]).waterDrag);
  const land=[...Array(130).keys()].map(i=>170-i).find(z=>isOnLandOrBridge(15,z,0,vKey));
  expect(land).toBeDefined();
  const incoming={x:15,z:land+18,heading:Math.PI,speed:8};
  let hit=false;
  for(let i=0;i<130&&!hit;i++) hit=stepWaterVehicle(incoming,{up:true},.035,specs[1],vKey).collided;
  expect(hit).toBe(true);
  expect(incoming.z-land).toBeGreaterThan(4.3);
});
