import {expect,test} from "bun:test";
import { HOME_INTERIOR_PLANS } from "../../shared/home-interior-plans.js";
import { homePropSpec } from "../../shared/home-prop-catalog.js";
import { wardrobeAt, WARDROBE_ACTION } from "../../shared/home-wardrobe.js";
import { createVisit, interactInside } from "../../shared/interior-service.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";
import { decodePlayerLook, encodePlayerLook, resolveLookConfig, withHairLook, withOutfitLook } from "../../shared/player-look.js";
import { normalizePlayerMesh, isValidMesh } from "../../data/player-meshes.js";
import { NPC_PRESETS_BY_ID } from "../../npcs3d/presets.js";
import { WardrobeMenu } from "../../game3d/wardrobe-menu.js";
import { soloEconomy } from "../../game3d/solo-economy.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { createStore } from "../db/store.js";

const base=encodePlayerLook("jason_coastal",{skin:"#5e3824",hair:"afro",hairColor:"#d95b8f",topStyle:"tank"});
const outfit={topStyle:"jacket",topColor:"#e85d52",bottomStyle:"pants",bottomColor:"#23252d"};
const homes=Object.entries(HOME_INTERIOR_PLANS).filter(([,plan])=>plan.props.some(p=>p.type==="wardrobe"));
function approaches(type){
  const visit=createVisit(type,"test:home");
  const {x,z}=visit.position, seen=new Set(["0,0"]), queue=[[0,0]], positions=new Map();
  while(queue.length && seen.size<40000){
    const [i,j]=queue.pop(),px=x+i*.13,pz=z+j*.13;
    const prop=wardrobeAt(type,{x:px,z:pz});
    if(prop&&!positions.has(prop))positions.set(prop,{x:px,z:pz});
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const u=i+a,v=j+b,key=u+","+v;
      if(seen.has(key)||Math.abs(u)>120||Math.abs(v)>120)continue;
      seen.add(key);
      if(canPlayerMoveTo(x+u*.13,z+v*.13,visit.obstacles,[],undefined,undefined,{interior:true}))queue.push([u,v]);
    }
  }
  return positions;
}
test("wardrobes are reachable from the home entrance, and not usable through their backs",()=>{
  expect(homes.length).toBeGreaterThan(0);
  for(const [type,plan] of homes){
    const reached=approaches(type);
    for(const prop of plan.props.filter(p=>p.type==="wardrobe")){
      expect({type,prop:[prop.x,prop.z],reachable:reached.has(prop)}).toEqual({type,prop:[prop.x,prop.z],reachable:true});
      const {d}=homePropSpec(prop),a=prop.heading??0;
      expect(wardrobeAt(type,{x:prop.x-Math.sin(a)*(d/2+.5),z:prop.z-Math.cos(a)*(d/2+.5)})).not.toBe(prop);
    }
  }
  for(const type of ["grocery","barber","ref1","ref4","ref6"]){
    expect(wardrobeAt(type,{x:0,z:0})).toBeNull();
  }
});
test("legacy outfit-only saves, old profile format and barber changes remain compatible",()=>{
  const value=withOutfitLook(base,outfit);
  expect(value.startsWith("look2:")).toBe(true);
  expect(isValidMesh(value)).toBe(true);
  expect(normalizePlayerMesh(value)).toBe(value);
  expect(decodePlayerLook(value)).toMatchObject({...outfit,presetId:"jason_coastal",skin:"#5e3824",hair:"afro",hairColor:"#d95b8f"});
  expect(resolveLookConfig(value,NPC_PRESETS_BY_ID)).toMatchObject(outfit);
  expect(decodePlayerLook(withHairLook(value,{hair:"short"}))).toMatchObject({...outfit,hair:"short"});
  expect(withOutfitLook(base,{skin:"#f5cba7"})).toBeNull();
  expect(withOutfitLook(base,{presetId:"police_officer"})).toBeNull();
  expect(withOutfitLook(base,{topStyle:"police"})).toBeNull();
  expect(withOutfitLook(base,{bottomStyle:"unknown"})).toBeNull();
  expect(withOutfitLook(base,{topColor:"invalid"})).toBeNull();
  expect(withOutfitLook(base,{bottomStyle:null})).toBe(base);
  expect(decodePlayerLook(value.replace(/:[0-9]+$/,":999"))).toBeNull();
});
async function exercise(store,player){
  const [type]=homes[0];
  const visit=createVisit(type,"door:home");
  player.interior=visit;
  const txId=crypto.randomUUID();
  const run=(extra={})=>interactInside(store,player,{action:WARDROBE_ACTION,txId,visitId:visit.visitId,outfit,...extra});
  expect((await run({visitId:"stale"})).code).toBe("STALE_VISIT");
  Object.assign(visit.position,{x:100,z:100});
  expect((await run()).code).toBe("TOO_FAR");
  Object.assign(visit.position,approaches(type).values().next().value);
  visit.propertyAccess="tour";
  expect((await run()).code).toBe("PROPERTY_TOUR_READ_ONLY");
  visit.propertyAccess="owner";
  expect((await run({outfit:{hair:"none"}})).code).toBe("INVALID_TRANSACTION");
  const before=player.money;
  const result=await run();
  expect(result.ok).toBe(true);
  expect(result.playerMesh).toBe(withOutfitLook(base,outfit));
  expect(player.playerMesh).toBe(result.playerMesh);
  expect(player.money).toBe(before);
  player.lastTransactAt=0;
  expect(await run()).toMatchObject({ok:true,idempotentReplay:true,playerMesh:result.playerMesh});
  player.lastTransactAt=0;
  expect(await run({txId:crypto.randomUUID(),outfit:{topStyle:"tshirt"}})).toMatchObject({ok:true});
  const newest=player.playerMesh;
  player.lastTransactAt=0;
  expect(await run()).toMatchObject({ok:true,idempotentReplay:true,playerMesh:newest});
  expect(player.money).toBe(before);
  const fullLook=encodePlayerLook("beach_surfer",{skin:"#e8b48a",hair:"ponytail",hairColor:"#d95b8f",topStyle:"hawaiian",bottomStyle:"shorts"});
  player.lastTransactAt=0;
  expect((await run({txId:crypto.randomUUID(),playerMesh:"police_officer"})).code).toBe("INVALID_TRANSACTION");
  expect((await run({txId:crypto.randomUUID(),playerMesh:fullLook+":bad"})).code).toBe("INVALID_TRANSACTION");
  expect(await run({txId:crypto.randomUUID(),playerMesh:fullLook})).toMatchObject({ok:true,playerMesh:fullLook});
  expect(player.playerMesh).toBe(fullLook);
  expect(player.money).toBe(before);
  return fullLook;
}
test("solo wardrobe saves only the local profile and ignores duplicate old transactions",async()=>{
  let saved=null;
  const store=soloEconomy(500,{playerMesh:base,onPlayerMesh:look=>{saved=look;}});
  const player={id:"solo",money:500,playerMesh:base};
  const result=await exercise(store,player);
  expect(saved).toBe(result);
  expect((await store.loadOrCreatePlayer({id:"solo",username:"Driver",spawn:{x:0,z:0}})).playerMesh).toBe(result);
  expect(store.ledger.size).toBe(0);
});
test("PostgreSQL wardrobe persists after reload; another account's look and wallet remain untouched",async()=>{
  const pg=await startDisposablePostgres();
  let store;
  try{
    store=createStore({databaseUrl:pg.databaseUrl});
    await store.init();
    const spawn={x:0,z:0,heading:0};
    // Store shape is identical to an authenticated player's loaded profile.
    for(const id of ["outfit-owner","other-account"]){
      await store.loadOrCreatePlayer({id,username:id,spawn,vehicleModel:"classicMuscle"});
      await store.setPlayerMesh(id,base);
    }
    const player=await store.loadOrCreatePlayer({id:"outfit-owner",username:"outfit-owner",spawn,vehicleModel:"classicMuscle"});
    const result=await exercise(store,player);
    const reloaded=await store.loadOrCreatePlayer({id:player.id,username:player.username,spawn,vehicleModel:"classicMuscle"});
    expect(reloaded.playerMesh).toBe(result);
    expect(reloaded.money).toBe(player.money);
    const other=await store.loadOrCreatePlayer({id:"other-account",username:"other-account",spawn,vehicleModel:"classicMuscle"});
    expect(other.playerMesh).toBe(base);
    const [{count}]=await store.sql`SELECT COUNT(*)::int AS count FROM economy_ledger WHERE player_id=${player.id}`;
    expect(count).toBe(0);
  }finally{if(store)await store.close();await pg.stop();}
},60000);

test("wardrobe UI cannot settle a new pending selection with an old acknowledgement",()=>{
  const menu={open:true,pending:"new",close(){this.closed=true;},render(){this.rendered=true;}};
  WardrobeMenu.prototype.receive.call(menu,{ok:true,txId:"old"});
  expect(menu.pending).toBe("new");
  expect(menu.closed).toBeUndefined();
  WardrobeMenu.prototype.receive.call(menu,{ok:true,txId:"new"});
  expect(menu.pending).toBeNull();
  expect(menu.closed).toBe(true);
});

test("clothing shop entitlement unlocks a distinctive outfit; forged wardrobe requests do not",async()=>{
  const {COLLECTING_ITEMS}=await import("../../shared/collecting-items.js");
  const {canWearPlayerLook,lookOutfitId}=await import("../../shared/player-look.js");
  const itemId="islandHawaiian";
  const bought=encodePlayerLook("jason_coastal",{skin:"#5e3824",hair:"afro",hairColor:"#d95b8f",outfitId:itemId});
  expect(bought.startsWith("look3:")).toBe(true);
  expect(isValidMesh(bought)).toBe(true);
  expect(normalizePlayerMesh(bought)).toBe(bought);
  expect(lookOutfitId(bought)).toBe(itemId);
  expect(resolveLookConfig(bought,NPC_PRESETS_BY_ID)).toMatchObject(COLLECTING_ITEMS[itemId].outfit);
  expect(lookOutfitId(withHairLook(bought,{hair:"short"}))).toBe(itemId);
  expect(lookOutfitId(withOutfitLook(bought,{topColor:"#f2f0e6"}))).toBeNull();
  expect(decodePlayerLook(bought.replace(itemId,"constructor"))).toBeNull();

  const store=soloEconomy(500,{playerMesh:base});
  const [type]=homes[0];
  const player={id:"solo",money:500,playerMesh:base,interior:createVisit(type,"door:home")};
  Object.assign(player.interior.position,approaches(type).values().next().value);
  player.interior.propertyAccess="owner";
  const request=()=>({action:WARDROBE_ACTION,visitId:player.interior.visitId,playerMesh:bought,txId:crypto.randomUUID()});
  expect(await canWearPlayerLook(store,player.id,bought)).toBe(false);
  expect(await interactInside(store,player,request())).toMatchObject({ok:false,code:"OUTFIT_NOT_OWNED"});
  expect(player.playerMesh).toBe(base);
  const delivery=await store.applyCollectionDelivery({playerId:player.id,nonce:crypto.randomUUID(),sinkId:"clothes",itemId,qty:1,action:"wardrobe"});
  expect(delivery.ok).toBe(true);
  expect(delivery.collection.ownedClothes).toContain(itemId);
  expect(await canWearPlayerLook(store,player.id,bought)).toBe(true);
  player.lastTransactAt=0;
  expect(await interactInside(store,player,request())).toMatchObject({ok:true,playerMesh:bought});
  expect((await store.loadOrCreatePlayer({id:"solo",username:"Driver",spawn:{x:0,z:0}})).playerMesh).toBe(bought);
});
