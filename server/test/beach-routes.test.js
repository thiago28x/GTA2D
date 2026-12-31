import { BEACH_FASHION } from "../../shared/beach-walkers.js";
import { POPULATION_MIXES, isPopulationHuman } from "../../shared/population-authoring.js";
import { companionForCivilian } from "../../shared/companions.js";
import { packPedestrian, unpackPedestrian } from "../../shared/police-wire.js";
import { expect, test } from "bun:test";
import { NPC_PRESETS_BY_ID } from "../../npcs3d/presets.js";
import { beachRoutes } from "../../shared/beach-routes.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { onCustomLand } from "../../shared/island-math.js";
import { NpcManager } from "../../shared/npc-manager.js";
import { GameRoom } from "../../shared/room.js";
import { loadRegionMap } from "../world/map-loader.js";

function island(beachStrokes = []) {
  return {
    terrain: {
      polygon: [[-60,-40], [60,-40], [60,40], [-60,40]],
      beachStrokes,
    },
    objects: [],
    roads: { paths: [] },
  };
}

const strip = { radius: 6, points: [-45,39, 45,39] };

test("inland and tiny brush marks and inland water edges do not attract beach visitors", () => {
  const map = island([
    { radius: 12, points: [0, 0] },
    { radius: 3, points: [30, 40] },
    { radius: 4, points: [-30,-34, 30,-34] },
  ]);
  map.terrain.holes = [[[-8,-4], [8,-4], [8,4], [-8,4]]];
  expect(beachRoutes(map)).toEqual([]);
});

test("painting, covering, erasing and moving the coast change the routes", () => {
  const map = island([strip]);
  expect(beachRoutes(map)).toHaveLength(1);
  map.terrain.beachStrokes.push(
    { erase: true, radius: 5, points: [-18,39] },
    { shape: "polygon", surface: "asphalt", points: [13,32, 22,32, 22,41, 13,41] },
  );
  const routes = beachRoutes(map);
  expect(routes).toHaveLength(3);
  for (const { x, z } of routes.flat()) {
    expect(z).toBeGreaterThan(37);
    expect(x < 13 || x > 22).toBe(true);
    expect(Math.hypot(x + 18, z - 39)).toBeGreaterThan(5);
  }
  map.terrain.beachStrokes.push({ ...strip, blend: true, surface: "wet-sand" });
  expect(beachRoutes(map)).toHaveLength(1);
  map.terrain.polygon = [[-60,-40], [60,-40], [60,25], [-60,25]];
  expect(beachRoutes(map)).toEqual([]);
});

test("a painted oceanfront home yard breaks an otherwise usable beach", () => {
  const map = island([strip]);
  map.objects.push({
    id: "home", category: "building", assetType: "house:detailed_ref1",
    pos: [0, 0, 32], scale: 1, rotY: 0,
  });
  map.ground = { overrides: [{ objectId: "home", autoFence: true }] };
  const routes = beachRoutes(map);
  expect(routes).toHaveLength(2);
  expect(routes.flat().every(p => Math.abs(p.x) > 9)).toBe(true);
});

test("width-based sand and reversed islet shores work without streets or props", () => {
  const map = island([{ shape: "polygon", points: [76,-20, 85,-20, 85,20, 76,20] }]);
  map.terrain.beachWidths = [6,6,0,0];
  map.terrain.islets = [[[[80,-25], [80,25], [100,25], [100,-25]]]];
  const manager = new NpcManager({ map });
  const routes = manager.spawnBeachPopulation();
  expect(routes.flat().some(p => p.z < -35)).toBe(true);
  expect(manager.npcs.filter(n => n.x > 80 && NPC_PRESETS_BY_ID[n.presetId].topStyle === "bikiniTop").length).toBeGreaterThanOrEqual(2);
  expect(routes.flat().every(p => onCustomLand(p.x, p.z, 1, map.terrain))).toBe(true);
});

test("room beach population walks or jogs on its own side of a building", () => {
  const map = island([strip]);
  const colliders = [{ x: 0, z: 37, halfW: 4, halfD: 5 }];
  // This fixture exercises the daytime walkers, not real-time night crowd replacement.
  const dayCycleSeconds=3600;
  const worldClockOffsetSec=dayCycleSeconds/2-Date.now()/1000;
  const room = new GameRoom({ map, colliders, trafficCount: 0, dayCycleSeconds,worldClockOffsetSec });
  const manager = room.police.people;
  const visitors = manager.npcs.filter(n => n.routineId === "beach");
  const women = visitors.filter(n => NPC_PRESETS_BY_ID[n.presetId].topStyle === "bikiniTop");
  const men = visitors.filter(n => NPC_PRESETS_BY_ID[n.presetId].topStyle === "shirtless");
  expect(women.length + men.length).toBe(visitors.length);
  expect(women.length).toBeGreaterThan(men.length);
  expect(men.length).toBeGreaterThan(0);
  for (const side of [-1, 1]) expect(women.filter(n => side * n.x > 4).length).toBeGreaterThanOrEqual(2);
  const start = visitors.map(n => n.x);
  const gaits = new Set();
  const moved = new Set();
  for (let tick = 0; tick < 1000; tick++) {
    if (tick === 30) for (const n of visitors) n.reaction = { type: "panic", timer: 4, dirX: -1, dirZ: 1 };
    manager.update(.05);
    if (tick % 10) continue;
    expect(women.every(n => n.pose === "walk")).toBe(true);
    for (const n of men) gaits.add(n.pose);
    visitors.forEach((n, i) => {
      if (Math.abs(n.x - start[i]) > 2) moved.add(n.id);
      expect(n.x * Math.sign(start[i])).toBeGreaterThan(4);
      expect(n.z > 37 && n.z < 39 && Number.isFinite(n.heading)).toBe(true);
    });
  }
  expect(moved.size).toBe(visitors.length);
  expect(gaits).toEqual(new Set(["walk", "run"]));
});

test("a vacated spot refills only after observers leave", () => {
  const manager = new NpcManager({ map: island([strip]) });
  manager.spawnBeachPopulation();
  const count = manager.npcs.length;
  const victim = manager.npcs[0];
  victim.dead = true;
  for (let i = 0; i < 31; i++) manager.update(1, { players: [victim] });
  expect(manager.npcs).toHaveLength(count - 1);
  manager.update(.05, { players: [] });
  expect(manager.npcs).toHaveLength(count);
  expect(manager.npcById.has(victim.id)).toBe(false);
});

test("Vice Key has both beach walkers and shirtless joggers on dry ground", () => {
  const map = loadRegionMap("vice-key-1");
  const { colliders } = buildIslandStaticLayout({ map });
  const manager = new NpcManager({ map, colliders });
  manager.spawnBeachPopulation();
  expect(manager.npcs.some(n => n.pose === "run")).toBe(true);
  expect(manager.npcs.some(n => n.pose === "walk")).toBe(true);
  for (let i = 0; i < 400; i++) {
    manager.update(.05);
    if (i % 10 === 0) expect(manager.npcs.every(n => onCustomLand(n.x, n.z, 1, map.terrain))).toBe(true);
  }
});

test("shore fashion rotates through the beach mix without changing saved companion slots", () => {
  const map = island();
  map.terrain.beachWidths = [6,6,6,6];
  const manager = new NpcManager({ map, seed: 81 });
  manager.spawnBeachPopulation();
  const walkers = manager.npcs.filter(n => n.pose === "walk");
  for (const id of BEACH_FASHION) {
    expect(POPULATION_MIXES.mix_beach.ids).toContain(id);
    expect(isPopulationHuman(id)).toBe(true);
    const npc = walkers.find(n => n.presetId === id);
    expect(npc).toBeDefined();
    expect(unpackPedestrian(packPedestrian(npc)).presetId).toBe(id);
  }
  const legacy = ["bikini_coral", "bikini_turquesa", "bikini_vermelho", "bikini_lilas"];
  walkers.forEach((npc, i) => {
    const anchor = npc.routineState.points[0];
    const slot = "shore:" + anchor.x.toFixed(2) + "," + anchor.z.toFixed(2);
    expect(npc.companionId).toBe(companionForCivilian(map, slot, legacy[i % legacy.length]).id);
  });
  const visitor = walkers.find(n => BEACH_FASHION.includes(n.presetId));
  visitor.dead = true;
  visitor.deadTimer = 30;
  manager.update(.05);
  manager.update(.05);
  const replacement = manager.npcs.find(n => n.companionId === visitor.companionId);
  expect(replacement?.presetId).toBe(visitor.presetId);
  expect(replacement.id).not.toBe(visitor.id);
});
