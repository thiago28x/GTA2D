import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { createFruitDrops } from "../../shared/fruit-drops.js";
import { handleFruitClaim } from "../../shared/room-fruit-pickups.js";
import { PLAYER_MODE } from "../../shared/protocol.js";
import { bagSlots, collectingGrantAllowed, BAG_ITEM_LIMIT } from "../../shared/collecting-bag.js";

test("fruit claims are exclusive, durable, capacity checked and range/scene gated", async () => {
  const rows = [{itemId:"freshCoconut",quantity:98},{itemId:"crab-blue",quantity:99}];
  expect(BAG_ITEM_LIMIT).toBe(99);
  expect(bagSlots(rows)).toBe(2);
  expect(collectingGrantAllowed(rows,"freshCoconut",1,"pickup_fruit")).toBe(true);
  expect(collectingGrantAllowed(rows,"crab-blue",1,"pickup_collecting")).toBe(false);
  expect(collectingGrantAllowed(rows,"crab-red",1,"pickup_collecting")).toBe(true);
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
  const [first] = drops.release(tree, 1, 0, 4);
  const [second] = drops.release({...tree,x:10}, 1, 0, 3);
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
  await store.applyEconomyTx({playerId:"a",idempotencyKey:"fill",itemId:"mango",deltaQty:98});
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
async function grove() {
  const store=createStore();
  await store.init();
  const players=new Map(), messages=[];
  for (const id of ["one","two"]) {
    await store.loadOrCreatePlayer({id,username:id,spawn:{x:0,z:0,heading:0}});
    players.set(id,{id,x:0,z:0,mode:PLAYER_MODE.ON_FOOT,sendFn:s=>messages.push({id,...JSON.parse(s)})});
  }
  const drops=createFruitDrops();
  const room={players,store,combat:{time:1500,fruitTrees:{drops}}};
  return {room,drops,store,messages,a:players.get("one"),b:players.get("two")};
}

test("one wider pickup reserves at most ten ready fruit of the selected type across trees",async()=>{
  const {room,drops,store,a,b,messages}=await grove();
  const fruit="keyLime";
  const [first]=drops.release({fruit,x:2.4,z:0},1,0,0);
  const others=[...drops.release({fruit,x:0,z:0},6,0,0),...drops.release({fruit,x:-1,z:0},5,0,0)];
  const skip=[...drops.release({fruit:"mango",x:0,z:0},2,0,0),
    ...drops.release({fruit,x:0,z:0},1,1400,0),...drops.release({fruit,x:10,z:0},1,0,0)];
  const nearest=others.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0];
  const [claim,race]=await Promise.all([handleFruitClaim(room,a,first.id),handleFruitClaim(room,b,nearest.id)]);
  expect(claim).toMatchObject({ok:true,count:10,quantity:10,itemId:fruit});
  expect(race.ok).toBe(false);
  expect(await store.getInventory(b.id)).toEqual([]);
  const remaining=drops.snapshot(room.combat.time);
  expect(remaining).toHaveLength(2+skip.length);
  for(const drop of skip) expect(remaining.map(d=>d.id)).toContain(drop.id);
  expect(messages.filter(m=>m.id===b.id && m.type==="pickup_taken")).toHaveLength(10);
  expect((await handleFruitClaim(room,a,first.id)).ok).toBe(false);
  expect(await store.getInventory(a.id)).toEqual([{itemId:fruit,quantity:10}]);
});

test("a partial group fills the stack and releases every unclaimed fruit for another player",async()=>{
  const {room,drops,store,a,b}=await grove();
  await store.applyEconomyTx({playerId:a.id,idempotencyKey:"fill",itemId:"mango",deltaQty:BAG_ITEM_LIMIT-2});
  const [first]=drops.release({fruit:"mango",x:0,z:0},6,0,0);
  expect(await handleFruitClaim(room,a,first.id)).toMatchObject({ok:true,count:2,quantity:BAG_ITEM_LIMIT});
  const left=drops.snapshot(room.combat.time);
  expect(left).toHaveLength(4);
  expect(await handleFruitClaim(room,b,left[0].id)).toMatchObject({ok:true,count:4,quantity:4});
  expect(drops.snapshot(room.combat.time)).toEqual([]);
});
