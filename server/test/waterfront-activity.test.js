import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";
import { createWaterfrontActivity } from "../../game3d/waterfront-activity.js";
import { isOnLandOrBridge, isOnPier } from "../../shared/island-math.js";
import { createRoadPavementTest } from "../../shared/road-furniture.js";

const map = JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json", import.meta.url), "utf8"));

test("two unobtrusive fishers stand on the Seagrape pier with rods and clear walk center", () => {
  const activity = createWaterfrontActivity("vice-key-1", map);
  const fishers = activity(-144.8, 63, 0);
  expect(fishers).toHaveLength(2);
  for (const npc of fishers) {
    expect(npc.pose).toBe("fish");
    expect(npc.sceneryProp).toBe("rod");
    expect(isOnPier(npc.x, npc.z, 0.65, map)).toBe(true);
    expect(Math.abs(npc.x + 144.8)).toBeGreaterThan(0.6);
    expect(npc.floorY).toBeCloseTo(-0.06);
  }
});

test("four Sundial visitors stay on dry ground/pier through their animation loops", () => {
  const activity = createWaterfrontActivity("vice-key-1", map);
  const initial = activity(58, 80, 0);
  expect(initial).toHaveLength(4);
  expect(initial.some((npc) => npc.sceneryProp === "board")).toBe(true);
  expect(activity(58, 80, 3000).find((npc) => npc.sceneryProp === "board").x)
    .not.toBe(initial.find((npc) => npc.sceneryProp === "board").x);
  for (let ms = 0; ms <= 12000; ms += 400) {
    for (const npc of activity(58, 80, ms)) {
      expect(isOnLandOrBridge(npc.x, npc.z, 0.65, map)).toBe(true);
      expect(Number.isFinite(npc.heading)).toBe(true);
      expect(npc.id.startsWith("waterfront_")).toBe(true);
    }
  }
});

test("Salty Parrot dancers stay on the sandy side of the lot at any clock time", () => {
  const bar = map.objects.find(entry=>entry.id==="added-2-house-tikiBar");
  const [x,,z] = bar.pos;
  const run = createWaterfrontActivity("vice-key-1",map);
  const street = createRoadPavementTest(map);
  const dancers = (sampler,age) => sampler(x,z,age).filter(actor=>actor.pose==="dance");
  const start = dancers(run,0);
  const later = dancers(run,12*60*60*1000);
  expect(start).toHaveLength(3);
  expect(new Set(start.map(actor=>actor.dance)).size).toBe(3);
  expect(later.map(({animPhase,...actor})=>actor)).toEqual(start.map(({animPhase,...actor})=>actor));
  expect(later[0].animPhase).toBeGreaterThan(start[0].animPhase);
  for (const actor of start) {
    const dx=actor.x-x, dz=actor.z-z;
    const u = dx*Math.cos(bar.rotY)-dz*Math.sin(bar.rotY);
    const v = dx*Math.sin(bar.rotY)+dz*Math.cos(bar.rotY);
    expect(Math.abs(u)).toBeGreaterThan(6);
    expect(v).toBeLessThan(2.1);
    expect(isOnLandOrBridge(actor.x,actor.z,.7,map)).toBe(true);
    expect(street(actor.x,actor.z,1.5)).toBe(false);
  }
  expect(run(x+48,z,20).filter(actor=>actor.pose==="dance")).toEqual([]);
  expect(dancers(createWaterfrontActivity("mangrove-bay-2",map),0)).toEqual([]);

  const parked = {...map,objects:map.objects.map(entry=>entry===bar
    ? {...bar,parkingSpots:[{offset:[6.7,.6],allowedCategories:["sedan"]}]} : entry)};
  const moved = dancers(createWaterfrontActivity("vice-key-1",parked),0);
  expect(moved).toHaveLength(3);
  expect(moved.every(actor=>actor.x<x)).toBe(true);
  for (const replacement of [{...bar,deleted:true},{...bar,assetType:"house:neonBar"}]) {
    const changed = {...map,objects:map.objects.map(entry=>entry===bar ? replacement : entry)};
    expect(dancers(createWaterfrontActivity("vice-key-1",changed),0)).toEqual([]);
  }
});

test("distant, deleted, and off-island scenery does not allocate actors", () => {
  expect(createWaterfrontActivity("vice-key-1", map)(0, 0, 0)).toEqual([]);
  expect(createWaterfrontActivity("mangrove-bay-2", map)(-144.8, 63, 0)).toEqual([]);
  const withoutPier = {
    ...map,
    objects: map.objects.map((object) => object.id === "vk-coastal-pass-pier-1" ? { ...object, deleted: true } : object),
  };
  expect(createWaterfrontActivity("vice-key-1", withoutPier)(-144.8, 63, 0)).toEqual([]);
});
