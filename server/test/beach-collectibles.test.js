import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { beachRoutes } from "../../shared/beach-routes.js";
import { createBeachCollectibles, BEACH_ROTATION_MS, MAX_BEACH_FINDS } from "../../shared/beach-collectibles.js";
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
  expect(stock.advance(BEACH_ROTATION_MS - 1)).toBe(false);
  expect(stock.advance(BEACH_ROTATION_MS)).toBe(true);
  expect(stock.snapshot().every(drop => !initial.some(previous => previous.id === drop.id))).toBe(true);
  expect(createBeachCollectibles([]).snapshot()).toEqual([]);
});

test("crab claims share the real bag transaction, only one winner and full bag does not take stock", async () => {
  const store = createStore();
  await store.init();
  const beachFinds = createBeachCollectibles(beachRoutes(map, colliders, { minFrontage: 3 }), () => 0.4);
  const [first, second] = beachFinds.snapshot();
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
  await store.applyEconomyTx({playerId:"a",idempotencyKey:"fill-crabs",itemId:first.itemId,deltaQty:9});
  expect((await handleCollectingClaim(room,a,second.id)).code).toBe("BAG_FULL");
  expect(beachFinds.snapshot().some(drop => drop.id === second.id)).toBe(true);
  Object.assign(b,{x:second.x,z:second.z});
  expect((await handleCollectingClaim(room,b,second.id)).ok).toBe(true);
});