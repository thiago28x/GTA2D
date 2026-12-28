import { groceryTileColor } from "../../buildings3d/variations.js";
import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { GameRoom } from "../../shared/room.js";
import { getNpc, NPC_TIER } from "../../shared/npc-registry.js";
import { NPC_PRESETS_BY_ID } from "../../npcs3d/presets.js";
import { INTERIOR_TYPES, isHomeInterior, interiorRoom, SHOP_COUNTER, STOCKROOM } from "../../shared/interiors.js";
import { guestLines, interactionAt, routinePose } from "../../shared/interior-life.js";
import { createVisit } from "../../shared/interior-service.js";
import { collectionIndoorAt } from "../../shared/collection-interaction.js";
import { SERVICE_EXTERIOR_LINKS } from "../../shared/service-exterior-entries.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";
import { selectWeapon } from "../../shared/weapons.js";

async function session(type) {
  const store = createStore();
  await store.init();
  const building = {id:"shop", interior:{enabled:true,type}, x:0,z:0,rotY:0,bodyHalfW:5,bodyHalfD:3};
  if (isHomeInterior(type) || type === "gatorGals" || type === "pelicanBank") building.presetKey = type;
  if (SERVICE_EXTERIOR_LINKS[type]) building.presetKey=SERVICE_EXTERIOR_LINKS[type].presetKey;
  if (type === "jake_blue_stilt") building.platformFloorY = 2.71;
  const room = new GameRoom({store, trafficCount:0, colliders:[], buildingAnchors:[
    building,
  ]});
  const sent = [];
  const profile = {id:"visitor",username:"visitor",sendFn:data => sent.push(JSON.parse(data))};
  const {player} = await room.addPlayer(profile);
  if (INTERIOR_TYPES[type].previewOnly) room.doorsById.set("door:shop",{doorId:"door:shop",type,x:0,z:0,exitHeading:0});
  const door = room.doorsById.get("door:shop");
  player.x = door.x;
  player.z = door.z;
  player.elevY = door.elevY ?? 0;
  const enter = () => expect(room.handleInteriorEnter(player.id,door.doorId).ok).toBe(true);
  const buy = (action, options={}) => room.handleInteriorTransact(player.id,{
    action, visitId:player.interior.visitId, actorId:player.interior.cast[0].id,
    txId:crypto.randomUUID(), ...options,
  });
  return {room,store,player,profile,sent,enter,buy};
}

test("every interior blocks street combat, including grocery counters", async () => {
  for (const type of Object.keys(INTERIOR_TYPES)) {
    const {room,player,enter} = await session(type);
    enter();
    const ammo = player.loadout.weapons.pistol.mag;
    expect(room.handleAttack(player.id,{weaponId:"pistol",heading:0})).toBe(false);
    expect(player.loadout.weapons.pistol.mag).toBe(ammo);
  }
});

// Walk the free cells from the actual entrance. Check prompt priority too,
// so a nearby table, doorway or another customer cannot mask an interaction.
for (const type of Object.keys(INTERIOR_TYPES).filter(type => INTERIOR_TYPES[type].kind !== "home")) {
  test(type+" has reachable residents using standard characters", () => {
    const {cast, position, obstacles} = createVisit(type,"shop");
    const missing = new Set(cast.map(a=>a.id));
    expect(missing.size).toBe(cast.length);
    for (const actor of cast) {
      expect(Object.hasOwn(NPC_PRESETS_BY_ID,actor.presetId)).toBe(true);
      expect(getNpc(actor.npcId)).toMatchObject({bodyPreset:actor.presetId});
      if (!actor.collectionSink) expect(getNpc(actor.npcId).tier).toBe(NPC_TIER.CROWD);
    }
    const queue = [[0,0]], seen = new Set();
    for (const [i,j] of queue) {
      if (!missing.size) break;
      const key = i+","+j;
      if (seen.has(key) || Math.abs(i)>100 || Math.abs(j)>100) continue;
      seen.add(key);
      const x = position.x+i*.16, z = position.z+j*.16;
      if (!canPlayerMoveTo(x,z,obstacles,[],undefined,undefined,{interior:true})) continue;
      missing.delete(interactionAt(type,cast,{x,z})?.actor?.id);
      const service=collectionIndoorAt(type,{x,z});
      if(service)missing.delete(cast.find(a=>a.collectionSink && a.sinkId===service.sinkId)?.id);
      queue.push([i+1,j],[i-1,j],[i,j+1],[i,j-1]);
    }
    expect([...missing]).toEqual([]);
  });
}

test("the bar validates a walk to the counter, rejects stale input and charges once", async () => {
  const {room,player,enter,buy,sent} = await session("tikiBar");
  enter();
  const {visitId,cast,position} = player.interior;
  const move = (steps,id=visitId) => room.handleInteriorMove(player.id,{visitId:id,steps});
  player.law.hp = 40;
  expect(sent.at(-1).cast).toEqual(cast);
  expect((await buy("special")).code).toBe("TOO_FAR");
  expect((await buy("talk",{actorId:cast[1].id})).code).toBe("TOO_FAR");
  expect((await buy("special",{visitId:"old"})).code).toBe("STALE_VISIT");
  expect((await buy("special",{actorId:cast[1].id})).code).toBe("UNKNOWN_TRANSACTION");
  expect((await buy("special",{actorId:"unknown"})).code).toBe("UNKNOWN_ACTOR");
  expect((await buy("__proto__")).code).toBe("UNKNOWN_TRANSACTION");
  expect(move([[.1,0,1]],"old")).toBe(false);
  expect(move([[.1,0,1],[.1,NaN,1]])).toBe(false);
  expect(move(Array(11).fill([.1,0,1]))).toBe(false);
  expect(position.z).toBe(interiorRoom("tikiBar").spawn.z);
  for (let i=0;i<2;i++) {
    player.interior.lastMove -= 1000;
    expect(move(Array(10).fill([.1,0,1]))).toBe(true);
  }
  expect(interactionAt("tikiBar",cast,position).kind).toBe("counter");
  expect(room.handleInteriorExit(player.id,visitId).code).toBe("TOO_FAR");
  const money = player.money;
  const order = buy("special",{txId:"first"});
  expect(player.interior.busy).toBe(true);
  player.lastTransactAt = 0;
  expect((await buy("special")).code).toBe("RATE_LIMITED");
  expect((await order).ok).toBe(true);
  expect((await buy("special",{txId:"first"})).idempotentReplay).toBe(true);
  expect(player.money).toBe(money-9);
  expect(player.law.hp).toBe(60);
});

test("seated guests talk without charging and resume their routine", async () => {
  const {player,enter,buy} = await session("barber");
  enter();
  const guest = player.interior.cast[2];
  const money = player.money;
  Object.assign(player.interior.position,{x:guest.x,z:guest.z+1.2});
  const talk = () => buy("talk",{actorId:guest.id});
  const first = await talk();
  expect(first.ok).toBe(true);
  expect(first.actorId).toBe(guest.id);
  expect(first.remaining).toHaveLength(1);
  expect(first.remaining[0]).not.toBe(first.line);
  player.lastTransactAt = 0;
  const second = await talk();
  expect(second.line).not.toBe(first.line);
  expect(second.remaining).toEqual([]);
  expect(player.money).toBe(money);
  expect(routinePose(guest,1,0,true).beat).toBe(0);
  expect(routinePose(guest,1,0)).toMatchObject({routine:"trim",seated:true});
  const patron = createVisit("neonBar","bar").cast[1];
  expect(routinePose(patron,1,0)).toMatchObject({routine:"sip",seated:true});
  expect(routinePose(patron,1,0).beat).toBeGreaterThan(0);
});

test("Ammu-Nation grants a weapon once, enforces ownership and restores it on reconnect", async () => {
  const {room,store,player,profile,enter,buy} = await session("ammuNation");
  const fire = () => room.handleAttack(player.id,{weaponId:"revolver",heading:0});
  const money = player.money;
  expect(selectWeapon(player.loadout,"revolver")).toBe(false);
  expect(fire()).toBe(false);
  enter();
  const {visitId,position} = player.interior;
  expect(room.handleInteriorExit(player.id,"previous").code).toBe("STALE_VISIT");
  Object.assign(position,{x:1,z:-2});
  expect((await buy("magnumAmmo")).code).toBe("NEED_WEAPON");
  player.lastTransactAt = 0;
  expect((await buy("rpg")).code).toBe("INSUFFICIENT_FUNDS");
  expect(player.loadout.weapons.rpg).toBeUndefined();
  player.lastTransactAt = 0;
  expect((await buy("revolver")).weaponId).toBe("revolver");
  expect(selectWeapon(player.loadout,"revolver")).toBe(true);
  expect(fire()).toBe(false);
  player.lastTransactAt = 0;
  expect((await buy("revolver")).code).toBe("ALREADY_OWNED");
  expect(player.money).toBe(money-180);
  expect(await store.getInventory(player.id)).toEqual([{itemId:"weapon:revolver",quantity:1}]);
  Object.assign(position,interiorRoom("ammuNation").exit);
  expect(room.handleInteriorExit(player.id,visitId).ok).toBe(true);
  expect(fire()).toBe(true);
  await room.removePlayer(player.id);
  const next = await room.addPlayer(profile);
  expect(next.welcomePayload.ownedWeapons).toContain("revolver");
  expect(next.player.money).toBe(money-180);
  expect(selectWeapon(next.player.loadout,"revolver")).toBe(true);
});

test("failed checkout releases the visit without granting a new look or charging", async () => {
  const {store,player,buy,enter} = await session("barber");
  enter();
  Object.assign(player.interior.position,{x:0,z:-2});
  player.playerMesh = "jason_coastal";
  const money = player.money, look = player.playerMesh;
  const checkout = store.applyEconomyTx.bind(store);
  store.applyEconomyTx = async () => ({ok:false,error:"TX_FAILED"});
  expect((await buy("haircut",{hair:"afro"})).code).toBe("TX_FAILED");
  expect(player.interior.busy).toBe(false);
  expect(player.money).toBe(money);
  expect(player.playerMesh).toBe(look);
  store.applyEconomyTx = checkout;
  player.lastTransactAt = 0;
  expect((await buy("haircut",{hair:"afro"})).ok).toBe(true);
  expect(player.money).toBe(money-25);
});

test("PostgreSQL serializes competing weapon purchases and saves a look with payment", async () => {
  const {startDisposablePostgres} = await import("./helpers/disposable-postgres.js");
  const pg = await startDisposablePostgres();
  const store = createStore({databaseUrl:pg.databaseUrl});
  try {
    await store.init();
    const profile = {id:"guest",username:"Guest",spawn:{x:0,z:0,heading:0},vehicleModel:"redHatchback"};
    const before = await store.loadOrCreatePlayer(profile);
    const purchase = idempotencyKey => store.applyEconomyTx({
      playerId:profile.id,idempotencyKey,itemId:"weapon:revolver",maxQty:1,deltaQty:1,deltaMoney:-180,
    });
    const results = await Promise.all([purchase("first"),purchase("second")]);
    expect(results.filter(r=>r.ok)).toHaveLength(1);
    expect(results.find(r=>!r.ok).error).toBe("ALREADY_OWNED");
    expect(await store.getInventory(profile.id)).toEqual([{itemId:"weapon:revolver",quantity:1}]);
    const style = playerMesh => store.applyEconomyTx({
      playerId:profile.id,idempotencyKey:"cut",playerMesh,deltaMoney:-25,
    });
    expect((await style("artist_bob")).ok).toBe(true);
    expect((await style("skater_kid")).idempotentReplay).toBe(true);
    const saved = await store.loadOrCreatePlayer(profile);
    expect(saved.money).toBe(before.money-205);
    expect(saved.playerMesh).toBe("artist_bob");
  } finally {
    await store.close();
    await pg.stop();
  }
},15000);

test("Salty Parrot uses four distinct bikini presets including the bartender", () => {
  const {cast} = createVisit("tikiBar","parrot");
  expect(cast[0].routine).toBe("pour");
  const originalCast = cast.filter(actor => actor.routine !== "dance");
  expect(new Set(originalCast.map(actor => actor.presetId)).size).toBe(4);
  for (const actor of originalCast) {
    expect(NPC_PRESETS_BY_ID[actor.presetId]).toMatchObject({
      body:"glam", topStyle:"bikiniTop", bottomStyle:"bikiniBottom",
    });
  }
});

test("bar dance spots fit between furniture and preserve other interior routines", () => {
  for (const type of Object.keys(INTERIOR_TYPES)) {
    const {cast, position, obstacles} = createVisit(type,"shop");
    const group = cast.filter(actor => actor.routine === "dance");
    const bar = ["bar","tikiBar","neonBar","fishBar"].includes(type);
    expect(group.length >= 2).toBe(bar);
    if (!bar) continue;
    expect(cast[0].routine).toBe("pour");
    expect(cast.some(actor => actor.routine === "sip" && actor.seat > 0)).toBe(true);
    expect(new Set(group.map(actor => actor.dance)).size).toBe(group.length);
    expect(interactionAt(type,cast,position).kind).toBe("exit");
    for (const actor of group) {
      expect(actor).toMatchObject({vendor:false,seat:0});
      const notSelf = obstacles.filter(o => !(o.x === actor.x && o.z === actor.z));
      for (const [dx,dz] of [[0,0],[-.08,0],[.08,0],[0,-.08],[0,.08]]) {
        expect(canPlayerMoveTo(actor.x+dx,actor.z+dz,notSelf,[],undefined,undefined,{interior:true})).toBe(true);
      }
      expect(guestLines(type,actor,0)).toHaveLength(2);
    }
  }
});

test("shop staff have a clear aisle and a way around the counter", () => {
  for (const [type,halfW] of Object.entries(SHOP_COUNTER.halfWidths)) {
    const {cast:[cashier], obstacles} = createVisit(type,"shop");
    const fixtures = obstacles.filter(c => c !== SHOP_COUNTER.cashier);
    const free = (x,z) => canPlayerMoveTo(x,z,fixtures,[],undefined,undefined,{interior:true});
    expect(free(cashier.x,cashier.z)).toBe(true);
    expect(free(cashier.x,cashier.z+.8)).toBe(false);
    for (let x=cashier.x; x<halfW+.55; x+=.1) expect(free(x,cashier.z)).toBe(true);
    for (let z=cashier.z; z<-2.25; z+=.1) expect(free(halfW+.55,z)).toBe(true);
  }
});

test("grocery stockroom has one walkable entrance, a clear aisle and solid stacks", () => {
  const {cast,obstacles} = createVisit("grocery","market");
  const {doorX,partitionZ,pallets} = STOCKROOM;
  const free = (x,z) => canPlayerMoveTo(x,z,obstacles,[],undefined,undefined,{interior:true});
  for (let x=0;x>doorX;x-=.1) expect(free(x,-2)).toBe(true);
  for (let z=-2;z>=-6.75;z-=.1) expect(free(doorX,z)).toBe(true);
  for (let x=-5.4;x<5.4;x+=.1) expect(free(x,-6.8)).toBe(true);
  for (const {x,z} of pallets) expect(free(x,z)).toBe(false);
  expect(free(0,partitionZ)).toBe(false);
  expect(interactionAt("grocery",cast,{x:0,z:partitionZ-.15})).toBeNull();
  const diner = createVisit("diner","other");
  expect(canPlayerMoveTo(doorX,partitionZ,diner.obstacles,[],undefined,undefined,{interior:true})).toBe(false);
});

test("grocery wall accents stay stable and vary across seeds and cloned placements", () => {
  const original = groceryTileColor("market", 501);
  const colors = Array.from({length:32}, (_,i) => groceryTileColor("market",501+i));
  const clones = Array.from({length:32}, (_,i) => groceryTileColor("clone-"+i,501));
  expect(new Set(colors).size).toBeGreaterThan(1);
  expect(new Set(clones).size).toBeGreaterThan(1);
  expect(groceryTileColor("market",501)).toBe(original);
  expect(groceryTileColor()).toBe(0x3f7a4e);
});
