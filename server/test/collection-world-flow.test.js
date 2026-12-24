import {expect,test} from "bun:test";
import {GameRoom} from "../../shared/room.js";
import {normalizeIslandMap} from "../../shared/island-map-schema.js";
import {buildIslandStaticLayout} from "../../shared/island-layout.js";
import {COLLECTION_VENUES} from "../../shared/collection-venues.js";
import {interiorRoom} from "../../shared/interiors.js";
import {COLLECTING_ITEMS,getCollectionSinkOffer} from "../../shared/collecting-items.js";
import {createStore} from "../db/store.js";
const map=normalizeIslandMap(await Bun.file(new URL('../../data/island-maps/vice-key-1.json',import.meta.url)).json(),"vice-key-1");
const layout=buildIslandStaticLayout({map});
test("Map 1 collection transactions originate at actual recipients and storage finds cannot reroll on reentry",async()=>{
  const store=createStore();await store.init();
  const room=new GameRoom({store,map,...layout,trafficCount:0});
  const sent=[];const {player,welcomePayload}=await room.addPlayer({id:"collect-world",username:"Collector",sendFn:s=>sent.push(JSON.parse(s))});
  let seq=0;const action=payload=>room.handleCollectionAction(player.id,{nonce:"test-collection-"+ ++seq,visitId:player.interior?.visitId,...payload});
  const give=(itemId,reason="pickup_collecting")=>store.applyEconomyTx({playerId:player.id,itemId,deltaQty:1,reason,idempotencyKey:"seed-collection:"+ ++seq});
  function enter(type){const door=room.doors.find(d=>d.type===type);expect(door,type).toBeDefined();Object.assign(player,{x:door.x,z:door.z,elevY:door.elevY??0});expect(room.handleInteriorEnter(player.id,door.doorId).ok).toBe(true);}
  function near(sink){const site=COLLECTION_VENUES[player.interior.type].find(s=>s.id===sink);Object.assign(player.interior.position,{x:site.x,z:site.z});return site;}
  function leave(){const visit=player.interior,{exit}=interiorRoom(visit.type);Object.assign(visit.position,{x:exit.x,z:exit.z});expect(room.handleInteriorExit(player.id,visit.visitId).ok).toBe(true);}
  try{
    expect(welcomePayload.collectionCollectors.length).toBeGreaterThan(0);
    expect(welcomePayload.collectionWildlife.birds.length).toBeGreaterThan(15);
    // Use the real online welcome payload and actual pickup/recipient path.
    expect(welcomePayload.beachFinds.every(d=>Object.hasOwn(COLLECTING_ITEMS,d.itemId))).toBe(true);
    const crab=welcomePayload.beachFinds.find(d=>d.itemId.startsWith("crab-"));
    expect(crab).toBeDefined();
    const {worldFindMotion}=await import("../../shared/world-find-motion.js");
    const {handleCollectingClaim}=await import("../../shared/room-collecting-pickups.js");
    Object.assign(player,worldFindMotion(crab,room.combat.time));
    expect((await handleCollectingClaim(room,player,crab.id)).ok).toBe(true);
    expect((await handleCollectingClaim(room,player,crab.id)).ok).toBe(false);
    enter('fishMarket');near('fishMarket');
    const crabSale=await action({op:'deliver',sinkId:'fishMarket',itemId:crab.itemId,qty:1,action:'sale'});
    expect(crabSale.ok).toBe(true);expect(crabSale.receipt.xp).toBe(0);leave();
    await give('doubloon');await give('conch-blue');
    expect((await action({op:'deliver',sinkId:'museum',itemId:'doubloon',qty:1,action:'donation'})).ok).toBe(false);
    const collector=room.collectionCollectors[0];Object.assign(player,{x:collector.x,z:collector.z});
    expect((await action({op:'deliver',sinkId:'beachCollector',siteId:collector.id,itemId:'conch-blue',qty:1,action:'sale'})).receipt.xp).toBe(0);
    enter('collectionMuseum');near('museum');
    const rare=await action({op:'deliver',sinkId:'museum',itemId:'doubloon',qty:1,action:'donation'});
    expect(rare.ok).toBe(true);expect(rare.receipt.xp).toBe(getCollectionSinkOffer('doubloon','museum').xp);expect(rare.itemQuantity).toBe(0);leave();
    enter('grocery');const [drop]=player.interior.collectionDrops;expect(drop).toBeDefined();
    expect((await action({op:'storage',dropId:'forged'})).ok).toBe(false);
    Object.assign(player.interior.position,{x:drop.x,z:drop.z,elevY:0});
    const picked=await action({op:'storage',dropId:drop.id});expect(picked.ok).toBe(true);expect(picked.itemQuantity).toBe(1);
    expect((await action({op:'storage',dropId:drop.id})).ok).toBe(false);
    await give('mango','pickup_fruit');await give('mango','pickup_fruit');near('juice');player.law.hp=40;
    const drink=await action({op:'deliver',sinkId:'juice',itemId:'mango',qty:2,action:'recipe'});expect(drink.ok).toBe(true);expect(player.law.hp).toBe(40+drink.receipt.heal);leave();
    enter('grocery');expect(player.interior.collectionDrops).toEqual([]);leave();
    enter('bobGarage');near('mechanic');const cat=await action({op:'deliver',sinkId:'mechanic',itemId:drop.itemId,qty:1,action:getCollectionSinkOffer(drop.itemId,'mechanic').kind});
    expect(cat.ok).toBe(true);expect(cat.collection.mechanicXP).toBeGreaterThan(0);leave();
    expect(sent.some(m=>m.event==='collection_result'&&m.ok&&m.receipt?.sinkId==='mechanic')).toBe(true);
    expect((await store.getCollectionProgress(player.id)).discoveries).toContain(drop.itemId);
  }finally{await room.removePlayer(player.id);await store.close();}
});
