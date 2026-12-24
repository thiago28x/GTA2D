import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { createFruitDrops } from "../../shared/fruit-drops.js";
import { handleFruitClaim } from "../../shared/room-fruit-pickups.js";
import { PLAYER_MODE } from "../../shared/protocol.js";

test("fruit claims are exclusive, durable, capacity checked and range/scene gated", async () => {
  const store = createStore();
  await store.init();
  const players = new Map();
  for (const id of ["a", "b"]) {
    await store.loadOrCreatePlayer({ id, username: id, spawn: { x: 0, z: 0, heading: 0 } });
    players.set(id, { id, mode: PLAYER_MODE.ON_FOOT, sendFn() {} });
  }
  const drops = createFruitDrops();
  const room = { store, players, combat: { time: 0, fruitTrees: { drops } } };
  const tree = { fruit: "mango", x: 0, z: 0 };
  const [first, second] = drops.release(tree, 2, 0, 4);
  const a = players.get("a"), b = players.get("b");
  Object.assign(a, { x: first.x, z: first.z });
  Object.assign(b, { x: first.x, z: first.z });
  expect((await handleFruitClaim(room, a, first.id)).ok).toBe(false);
  room.combat.time = 1500;
  a.interior = {};
  expect((await handleFruitClaim(room, a, first.id)).ok).toBe(false);
  a.interior = null;
  const result = await Promise.all([handleFruitClaim(room, a, first.id), handleFruitClaim(room, b, first.id)]);
  expect(result.filter(r => r.ok)).toHaveLength(1);
  expect(await store.getInventory("a")).toEqual([{ itemId: "mango", quantity: 1 }]);
  expect(await store.getInventory("b")).toEqual([]);
  expect(drops.snapshot(1500).map(d => d.id)).toEqual([second.id]);
  await store.applyEconomyTx({playerId:"a",idempotencyKey:"fill",itemId:"mango",deltaQty:119});
  Object.assign(a,{x:second.x,z:second.z});
  expect((await handleFruitClaim(room,a,second.id)).code).toBe("BAG_FULL");
  expect(drops.snapshot(1500)).toHaveLength(1);
  Object.assign(b,{x:second.x,z:second.z});
  expect((await handleFruitClaim(room,b,second.id)).ok).toBe(true);
  expect(await store.getInventory("b")).toEqual([{itemId:"mango",quantity:1}]);
  const [third] = drops.release(tree,1,1500,3);
  room.combat.time = 24000;
  expect((await handleFruitClaim(room,b,third.id)).ok).toBe(false);
});