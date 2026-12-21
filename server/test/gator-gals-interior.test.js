import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { deriveDoors, interiorColliders, interiorRoom, interiorTypeForAnchor } from "../../shared/interiors.js";
import { GATOR_GALS } from "../../shared/gator-gals.js";
import { GATOR_GALS_ROOM } from "../../shared/gator-gals-room.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";
import { interactionAt } from "../../shared/interior-life.js";
import { GameRoom } from "../../shared/room.js";
import { createStore } from "../db/store.js";

const map=normalizeIslandMap(JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url))));
const world=buildIslandStaticLayout({map});
const id="added-1-house-gatorGals";
const anchor=world.buildingAnchors.find(a=>a.id===id);

test("Gator Gal’s enters from the real front dine-in door, not Express or the drive-through window", () => {
  expect(anchor?.presetKey).toBe("gatorGals");
  const [door]=deriveDoors([anchor]);
  expect(door.type).toBe("gatorGals");
  const deltaX=door.x-anchor.x,deltaZ=door.z-anchor.z;
  const sin=Math.sin(anchor.rotY),cos=Math.cos(anchor.rotY);
  expect(deltaX*cos-deltaZ*sin).toBeCloseTo(0);
  expect(deltaX*sin+deltaZ*cos).toBeCloseTo((GATOR_GALS.body.z+GATOR_GALS.body.d/2)*anchor.scale+1.15);
  expect(canPlayerMoveTo(door.x,door.z,world.colliders,[],.42,.55,{map})).toBe(true);
  expect(interiorTypeForAnchor({...anchor,presetKey:"gatorGalsExpress"})).toBeNull();
  expect(interiorTypeForAnchor({...anchor,interior:{enabled:false}})).toBeNull();
});

test("Gator Gal’s can order from the public aisle and leave via the original door", async () => {
  const store=createStore();await store.init();
  const room=new GameRoom({store,map,trafficCount:0,buildingAnchors:[anchor],colliders:world.colliders});
  const door=room.doorsById.get("door:"+id);
  const {player}=await room.addPlayer({id:"gator-visitor",username:"gator-visitor",sendFn:()=>{}});
  Object.assign(player,{x:door.x,z:door.z});
  expect(room.handleInteriorEnter(player.id,door.doorId).ok).toBe(true);
  const {visitId,cast,position}=player.interior;
  expect(interiorRoom("gatorGals")).toEqual(GATOR_GALS_ROOM);
  const obstacles=interiorColliders("gatorGals");
  expect(canPlayerMoveTo(GATOR_GALS_ROOM.booths[0].x,GATOR_GALS_ROOM.booths[0].z,obstacles,[],undefined,undefined,{interior:true})).toBe(false);
  const buy=()=>room.handleInteriorTransact(player.id,{action:"swampStack",visitId,actorId:cast[0].id,txId:"swamp-order"});
  expect((await buy()).code).toBe("TOO_FAR");
  for(let z=position.z;z>=-1.8;z-=.1) expect(canPlayerMoveTo(.35,z,obstacles,[],undefined,undefined,{interior:true})).toBe(true);
  Object.assign(position,{x:.35,z:-1.8});
  expect(interactionAt("gatorGals",cast,position).kind).toBe("counter");
  player.law.hp=35;
  const balance=player.money;
  expect((await buy()).ok).toBe(true);
  expect(player.money).toBe(balance-18);
  expect(player.law.hp).toBe(90);
  player.lastTransactAt=0;
  expect((await buy()).idempotentReplay).toBe(true);
  expect(player.money).toBe(balance-18);
  Object.assign(position,GATOR_GALS_ROOM.exit);
  expect(room.handleInteriorExit(player.id,visitId).ok).toBe(true);
  expect(player.x).toBeCloseTo(door.x);
  expect(player.z).toBeCloseTo(door.z);
});
