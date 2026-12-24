import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { beachRoutes } from "../../shared/beach-routes.js";
import { beachCrabMotion } from "../../shared/beach-crab-motion.js";
import { createBeachCollectibles, createWorldCollectibles, BEACH_ROTATION_MS, BEACH_REFILL_RETRY_MS, BEACH_PROTECTION_RADIUS, MAX_BEACH_FINDS } from "../../shared/beach-collectibles.js";
import { handleCollectingClaim } from "../../shared/room-collecting-pickups.js";
import { onCustomLand } from "../../shared/island-math.js";
import { PLAYER_MODE } from "../../shared/protocol.js";
import { COLLECTING_ITEMS } from "../../shared/collecting-items.js";

const map = {
  terrain: {
    polygon: [[-60,-40], [60,-40], [60,40], [-60,40]],
    beachStrokes: [{ radius: 6, points: [-45,39,45,39] }, { radius: 7, points: [0,0] }],
  },
  roads: { paths: [] }, objects: [],
};
const colliders = [{ x: 0, z: 37, halfW: 4, halfD: 5 }];

test("crabs populate sandy, unobstructed coast; every wave rotates with bounded shared stock", () => {
  const routes = beachRoutes(map, colliders, { minFrontage: 3 });
  const stock = createBeachCollectibles(routes, () => 0.4);
  const initial = stock.snapshot();
  expect(initial.length).toBeGreaterThanOrEqual(3);
  expect(initial.length).toBeLessThanOrEqual(MAX_BEACH_FINDS);
  expect(new Set(initial.map(item => item.itemId))).toEqual(new Set(["crab-blue", "crab-yellow", "crab-red"]));
  for (const drop of initial) {
    expect(onCustomLand(drop.x, drop.z, 1, map.terrain)).toBe(true);
    expect(drop.z).toBeGreaterThan(37);
    expect(Math.abs(drop.x)).toBeGreaterThan(5.5);
    expect(Object.values(COLLECTING_ITEMS[drop.itemId].labels).every(Boolean)).toBe(true);
  }
  // Same deterministic path on client/server: moving and stationary phases,
  // safe sand throughout an entire cycle, even around the obstacle.
  const crab = initial[0];
  const poses = Array.from({length: 70}, (_, i) => beachCrabMotion(crab, i * 150));
  expect(poses.some(p => p.gait > .9)).toBe(true);
  expect(poses.some(p => p.gait === 0)).toBe(true);
  expect(Math.max(...poses.map(p => Math.hypot(p.x-crab.x,p.z-crab.z)))).toBeGreaterThan(.4);
  for (const p of poses) {
    expect(onCustomLand(p.x,p.z,1,map.terrain)).toBe(true);
    expect(Math.abs(p.x)).toBeGreaterThan(5.5);
  }
  expect(stock.advance(BEACH_ROTATION_MS - 1)).toBe(false);
  expect(stock.advance(BEACH_ROTATION_MS)).toBe(true);
  expect(stock.snapshot().every(drop => !initial.some(previous => previous.id === drop.id))).toBe(true);
  expect(createBeachCollectibles([]).snapshot()).toEqual([]);
});

test("shore finds share the real bag transaction, only one winner and full bag does not take stock", async () => {
  const store = createStore();
  await store.init();
  const beachFinds = createWorldCollectibles(beachRoutes(map, colliders, { minFrontage: 3 }),{}, () => 0.4,()=>0);
  const [first, second] = beachFinds.snapshot().filter(drop => COLLECTING_ITEMS[drop.itemId].worldSpawn==="shore" && COLLECTING_ITEMS[drop.itemId].rarity!=="rare");
  const players = new Map();
  for (const id of ["a", "b"]) {
    await store.loadOrCreatePlayer({ id, username: id, spawn: { x: first.x, z: first.z, heading: 0 } });
    players.set(id, { id, mode: PLAYER_MODE.ON_FOOT, x: first.x, z: first.z, sendFn() {} });
  }
  const room = { store, players, beachFinds, combat: { time: 0 } };
  const a = players.get("a"), b = players.get("b");
  a.interior = {};
  expect((await handleCollectingClaim(room, a, first.id)).ok).toBe(false);
  a.interior = null;
  const result = await Promise.all([handleCollectingClaim(room, a, first.id), handleCollectingClaim(room, b, first.id)]);
  expect(result.filter(r => r.ok)).toHaveLength(1);
  expect(await store.getInventory("a")).toEqual([{ itemId: first.itemId, quantity: 1 }]);
  expect(await store.getInventory("b")).toEqual([]);
  await store.applyEconomyTx({playerId:"a",idempotencyKey:"fill",itemId:"mango",deltaQty:110});
  Object.assign(a,{x:second.x,z:second.z});
  // Fill the first color stack too, even if the next drop has the same color.
  await store.applyEconomyTx({playerId:"a",idempotencyKey:"fill-shells",itemId:first.itemId,deltaQty:COLLECTING_ITEMS[first.itemId].inventory.max-1});
  expect((await handleCollectingClaim(room,a,second.id)).code).toBe("BAG_FULL");
  expect(beachFinds.snapshot().some(drop => drop.id === second.id)).toBe(true);
  Object.assign(b,{x:second.x,z:second.z});
  expect((await handleCollectingClaim(room,b,second.id)).ok).toBe(true);
});
test("observed crabs survive rotations and refill stays away from every outdoor player", () => {
  const routes = beachRoutes(map, colliders, { minFrontage: 3 });
  const stock = createBeachCollectibles(routes, () => .4);
  const initial = stock.snapshot();
  const watchers = [initial[0], initial.at(-1)].map(({x,z}) => ({x,z}));
  const near = drop => watchers.some(p => Math.hypot(p.x-drop.x,p.z-drop.z) <= BEACH_PROTECTION_RADIUS);
  const observed = initial.filter(near);
  stock.advance(BEACH_ROTATION_MS, watchers);
  const next = stock.snapshot();
  expect(observed.every(drop => next.some(item => item.id === drop.id))).toBe(true);
  expect(next.filter(item => !initial.some(drop => drop.id === item.id)).every(item => !near(item))).toBe(true);

  const target = observed[0];
  const at = BEACH_ROTATION_MS + 500;
  const position = beachCrabMotion(target, at);
  const reservation = stock.reserve(target.id, position, at);
  expect(reservation?.itemId).toBe(target.itemId);
  stock.finish(reservation, false);
  stock.advance(BEACH_ROTATION_MS + BEACH_REFILL_RETRY_MS, watchers);
  expect(stock.snapshot().some(item => item.id === target.id)).toBe(true);
  expect(stock.snapshot().filter(item => !next.some(drop => drop.id === item.id)).every(item => !near(item))).toBe(true);

  // Interior occupants cannot see the coast; once all watchers are indoors,
  // the deferred refill can finish without any outdoor observer seeing it.
  stock.advance(BEACH_ROTATION_MS + 2 * BEACH_REFILL_RETRY_MS, watchers.map(p => ({...p, interior: {}})));
  const refilled = stock.snapshot();
  expect(refilled).toHaveLength(initial.length);
  expect(refilled.every(item => !initial.some(drop => drop.id === item.id))).toBe(true);
});