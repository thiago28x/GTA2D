import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {listProperties} from "../../shared/property-catalog.js";
import {createStore} from "../db/store.js";
import {soloEconomy} from "../../game3d/solo-economy.js";
import {createVisit,interactInside} from "../../shared/interior-service.js";
import {fridgeAt,homeFurnitureSites} from "../../shared/home-routines.js";
import {
  HOME_FRIDGE_ACTION,HOME_FRIDGE_SLOTS,fridgeStackSize,planFridgeTransfer,
} from "../../shared/home-storage.js";

const seed={propertyId:"vice-key-1:test-deed",regionId:"vice-key-1",modelId:"trailer_gulfstream",name:"Test home",capacity:1,garageId:"test-deed"};
const setup=async (store,id)=>{
  await store.loadOrCreatePlayer({id,username:id,spawn:{x:1,z:2,heading:0}});
  return store.sessionHousing.grant(id,{...seed,id:seed.propertyId},"story");
};
const request=(playerId,op,itemId=null,txId=crypto.randomUUID())=>({playerId,propertyId:seed.propertyId,op,itemId,txId});
const row=(itemId,quantity)=>({itemId,quantity});

test("cold storage reuses food stack rules without storing live wildlife, photos, clothing or instant-use drinks",()=>{
  expect(fridgeStackSize("mango")).toBe(10);
  expect(fridgeStackSize("honeycomb")).toBe(10);
  expect(fridgeStackSize("fish-snook")).toBe(8);
  for(const id of [null,"juice","__proto__","constructor","crab-red","birdPhoto-laughing-gull","vintageDress","sparkPlug","rarePearl"])
    expect(fridgeStackSize(id),id).toBe(0);
  expect(planFridgeTransfer([],[],{op:"take",itemId:"mango"}).code).toBe("FRIDGE_MISSING_ITEM");
  expect(planFridgeTransfer([row("mango",1)],[row("honeycomb",HOME_FRIDGE_SLOTS*10)],{op:"put",itemId:"mango"}).code).toBe("FRIDGE_FULL");
  const full=planFridgeTransfer([row("mango",1)],[row("mango",HOME_FRIDGE_SLOTS*10-1)],{op:"put",itemId:"mango"});
  expect(full.ok && full.storedQty).toBe(HOME_FRIDGE_SLOTS*10);
  expect(planFridgeTransfer([row("conch-blue",96)],[row("mango",1)],{op:"take",itemId:"mango"}).code).toBe("BAG_FULL");
  expect(planFridgeTransfer([row("conch-blue",88),row("mango",3)],[row("mango",1)],{op:"take",itemId:"mango"}).bagQty).toBe(4);
});

test("session store transfer is atomic and receipt is tied to its deed, item and direction",async()=>{
  const store=createStore();
  await setup(store,"owner-a");await setup(store,"owner-b");
  const a="owner-a",b="owner-b", key="fridge-receipt";
  await store.applyEconomyTx({playerId:a,idempotencyKey:"fruit-seed",itemId:"mango",deltaQty:2});
  const put=request(a,"put","mango",key);
  let results=await Promise.all([store.transactHomeFridge(put),store.transactHomeFridge(put)]);
  expect(results.map(r=>r.idempotentReplay)).toEqual([false,true]);
  expect(results[0].stored).toEqual([row("mango",1)]);
  expect(await store.getInventory(a)).toEqual([row("mango",1)]);
  expect((await store.transactHomeFridge(request(b,"list"))).stored).toEqual([]);
  expect((await store.transactHomeFridge({...put,op:"take"})).code).toBe("IDEMPOTENCY_CONFLICT");
  expect((await store.transactHomeFridge({...put,itemId:"banana"})).code).toBe("IDEMPOTENCY_CONFLICT");
  const second={...seed,id:"vice-key-1:test-deed-2",garageId:"test-deed-2"};
  store.sessionHousing.grant(a,second,"story");
  expect((await store.transactHomeFridge({...put,propertyId:second.id})).code).toBe("IDEMPOTENCY_CONFLICT");
  expect((await store.transactHomeFridge({...put,propertyId:"someone-elses-property"})).code).toBe("FRIDGE_OWNERS_ONLY");
  expect(store.players.get(a).money).toBe(500);
  expect((await store.transactHomeFridge(request(a,"take","mango"))).stored).toEqual([]);
  expect(await store.getInventory(a)).toEqual([row("mango",2)]);
});

test("solo fridge moves the same items as pickups; range, owner, reservation and stale guards hold",async()=>{
  const store=soloEconomy();
  const id="solo";await setup(store,id);
  await store.applyEconomyTx({playerId:id,idempotencyKey:"picked-up-fruit",itemId:"banana",deltaQty:1,reason:"pickup_fruit"});
  const interior=createVisit(seed.modelId,"fixture-door"),player={id,interior};
  const site=homeFurnitureSites(seed.modelId).find(s=>s.action.id==="fridge");
  expect(fridgeAt(seed.modelId,site.approach[0])?.fixtureId).toBe(site.fixtureId);
  const move=(op,itemId=null,visitId=interior.visitId)=>{
    player.lastTransactAt=0;
    return interactInside(store,player,{op,itemId,visitId,action:HOME_FRIDGE_ACTION,txId:crypto.randomUUID()});
  };
  expect((await move("list")).code).toBe("FRIDGE_OWNERS_ONLY");
  interior.propertyAccess="owner";interior.property={id:seed.propertyId,access:"owner"};
  Object.assign(interior.position,{x:100,z:100});
  expect((await move("list")).code).toBe("FRIDGE_TOO_FAR");
  Object.assign(interior.position,site.approach[0]);
  expect((await move("put","banana","stale")).code).toBe("STALE_VISIT");
  player.isImpersonation=true;
  expect((await move("put","banana")).code).toBe("FRIDGE_OWNERS_ONLY");
  player.isImpersonation=false;
  player.vehicleId=3;
  expect((await move("put","banana")).code).toBe("FRIDGE_UNAVAILABLE");
  player.vehicleId=null;player.pendingRespawn=true;
  expect((await move("put","banana")).code).toBe("FRIDGE_UNAVAILABLE");
  player.pendingRespawn=false;
  interior.homeGuestFixture=site.fixtureId;
  expect((await move("put","banana")).code).toBe("FRIDGE_IN_USE");
  interior.homeGuestFixture=null;
  expect((await move("put","banana")).stored).toEqual([row("banana",1)]);
  expect(await store.getInventory()).toEqual([]);
  expect((await move("take","banana")).bag).toEqual([row("banana",1)]);
  expect(interior.homeStorageFixture).toBe(null);
  expect(interior.busy).toBe(false);
});

test("opening a taken fridge makes the guest step away before the same request completes",async()=>{
  const {createHomeGuest,stepHomeGuest}=await import("../../shared/home-guest.js");
  const {companionProfile}=await import("../../shared/companions.js");
  const {homeCanStand}=await import("../../shared/home-routines.js");
  const store=soloEconomy(), id="solo";
  await setup(store,id);
  let yielded=0,doors=0;
  // Test all current fridge affordances, including tight and rotated trailers.
  const map=JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url)));
  for(const type of new Set(listProperties(map).map(p=>p.modelId))){
    const interior=createVisit(type,"yield-door");
    const site=homeFurnitureSites(type).find(s=>s.action.id==="fridge");
    if(!site || site.approach.length<2)continue;
    doors++;
    const guestPoint=site.approach[0],playerPoint=site.approach.at(-1);
    const actor={...guestPoint,seat:0,routine:"home_routine",homeRoutine:{id:"fridge",fixtureId:site.fixtureId}};
    Object.assign(interior,{propertyAccess:"owner",property:{id:seed.propertyId,access:"owner"},homeGuestFixture:site.fixtureId});
    Object.assign(interior.position,playerPoint);
    const now=Date.now(),guest=createHomeGuest(interior,companionProfile("companion:kandy"),now,()=>.4,{present:true});
    Object.assign(guest,{site,phase:"using",point:guestPoint,until:now+4200});
    const player={id,interior};
    const pending=interactInside(store,player,{action:HOME_FRIDGE_ACTION,op:"list",txId:crypto.randomUUID(),visitId:interior.visitId});
    expect(interior.homeStorageIntent?.fixtureId).toBe(site.fixtureId);
    for(let t=now+40;interior.homeStorageIntent && t<now+2300;t+=40){
      stepHomeGuest(guest,interior,actor,t);
      expect(homeCanStand(interior,actor),type).toBe(true);
    }
    const result=await pending;
    if(result.ok){
      yielded++;
      expect(result.fixtureId).toBe(site.fixtureId);
      expect(Math.hypot(actor.x-guestPoint.x,actor.z-guestPoint.z)).toBeGreaterThan(.5);
    }else expect(result.code).toBe("FRIDGE_IN_USE");
    expect(actor.homeRoutine).toBeNull();
    expect(interior.homeGuestFixture).toBeNull();
    expect(interior.homeStorageIntent).toBeNull();
    expect(interior.busy).toBe(false);
  }
  expect(doors).toBeGreaterThanOrEqual(3);
  expect(yielded).toBeGreaterThanOrEqual(2);
});

test("a detached guest settles a held fixture request without moving an item",async()=>{
  const {clearHomeGuest}=await import("../../shared/home-guest.js");
  const store=soloEconomy(),id="solo";
  await setup(store,id);
  await store.applyEconomyTx({playerId:id,idempotencyKey:"detachment-food",itemId:"mango",deltaQty:1,reason:"pickup_fruit"});
  const interior=createVisit(seed.modelId,"door");
  const site=homeFurnitureSites(seed.modelId).find(s=>s.action.id==="fridge");
  Object.assign(interior,{propertyAccess:"owner",property:{id:seed.propertyId,access:"owner"},homeGuestFixture:site.fixtureId});
  Object.assign(interior.position,site.approach[0]);
  const player={id,interior};
  const pending=interactInside(store,player,{action:HOME_FRIDGE_ACTION,op:"put",itemId:"mango",txId:crypto.randomUUID(),visitId:interior.visitId});
  expect(interior.homeStorageIntent?.fixtureId).toBe(site.fixtureId);
  clearHomeGuest({site},interior,{detached:true});
  expect((await pending).code).toBe("FRIDGE_IN_USE");
  expect(await store.getInventory()).toEqual([row("mango",1)]);
  expect(interior.homeGuestFixture).toBeNull();
  expect(interior.homeStorageIntent).toBeNull();
  expect(interior.busy).toBe(false);
});


test("stored reclassified stacks can be recovered and retired ids are preserved",async()=>{
  const store=createStore();
  const id="owner-old",deed=await setup(store,id);
  // Emulate a save from a catalog in which sparkPlug was cold-eligible,
  // without editing any item definition, grant path or production data.
  store.homeFridges=new Map([[deed.id,new Map([["sparkPlug",2],["retired-test-item",5]])]]);
  const snapshot=await store.transactHomeFridge(request(id,"list"));
  expect(snapshot.stored).toEqual([row("sparkPlug",2)]);
  expect(snapshot.fridgeSlots).toBe(2);
  expect(snapshot.unavailableStored).toBe(1);
  expect((await store.transactHomeFridge(request(id,"put","sparkPlug"))).code).toBe("INVALID_TRANSACTION");
  const receipt=await store.transactHomeFridge(request(id,"take","sparkPlug"));
  expect(receipt).toMatchObject({ok:true,stored:[row("sparkPlug",1)],itemQuantity:1,unavailableStored:1});
  expect(await store.getInventory(id)).toEqual([row("sparkPlug",1)]);
  expect((await store.transactHomeFridge(request(id,"take","crab-red"))).code).toBe("FRIDGE_MISSING_ITEM");
  expect((await store.transactHomeFridge(request(id,"take","retired-test-item"))).code).toBe("INVALID_TRANSACTION");
  expect(store.homeFridges.get(deed.id).get("retired-test-item")).toBe(5);
});
