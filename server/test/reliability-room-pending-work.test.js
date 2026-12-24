import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {GameRoom} from "../../shared/room.js";
import {RoomRegistry} from "../services/room-registry.js";
import {INTERIOR_TYPES} from "../../shared/interiors.js";
import {loadRegionMap} from "../world/map-loader.js";
import {resprayGarage} from "../../shared/pay-n-spray-location.js";
import {VEHICLE_STATE} from "../../shared/protocol.js";

const stand={id:"stand",presetKey:"tacoStand",x:0,z:0,radiusX:2,radiusZ:2};
const diner={id:"diner",presetKey:"diner",category:"commercial",archetype:"commercialHall",signText:"DINER",x:0,z:0,rotY:0,scale:1,radiusX:5,radiusZ:3.4,bodyHalfW:4.2,bodyHalfD:3,bodyOffsetZ:0};
function gate(){
  let enter,release;
  const entered=new Promise(r=>enter=r),wait=new Promise(r=>release=r);
  return {entered,release,wait:async()=>{enter();await wait;}};
}
function delayTx(store){
  const pending=gate(),original=store.applyEconomyTx.bind(store);
  store.applyEconomyTx=async(...args)=>{await pending.wait();return original(...args);};
  return pending;
}
const roomFor=(store,opts={})=>new GameRoom({store,trafficCount:0,buildingAnchors:[stand,diner],...opts});

test("shop and interior debits finish before detached player can reload; busy room cannot be reaped",async()=>{
  for(const mode of ["shop","interior"]){
    const store=createStore({databaseUrl:""}),room=roomFor(store),sent=[];
    try{
      const {player}=await room.addPlayer({id:"pending-"+mode,username:"Pending"+mode,sendFn:raw=>sent.push(JSON.parse(raw))});
      const before=player.money,price=mode==="shop"?9:20;
      player.law.hp=35;
      Object.assign(player,{x:0,z:mode==="shop"?0:4.4});
      let tx;
      const hold=delayTx(store);
      if(mode==="shop")tx=room.handleShopBuy(player.id,{anchorId:"stand",itemId:"taco",txId:"fixture"});
      else{
        expect(room.handleInteriorEnter(player.id,"door:diner").ok).toBe(true);
        const {x,z}=INTERIOR_TYPES.diner.counter;
        Object.assign(player.interior.position,{x,z:z+.6});
        tx=room.handleInteriorTransact(player.id,{action:"meal",txId:"fixture",visitId:player.interior.visitId,actorId:player.interior.cast[0].id});
      }
      await hold.entered;
      expect(room.hasPendingWork()).toBe(true);
      let finished=false;
      const departure=room.removePlayer(player.id).then(()=>finished=true);
      expect(room.players.size).toBe(0);
      expect(room.hasPendingWork()).toBe(true);
      const registry=new RoomRegistry({store,config:{emptyRoomTtlMs:50},systemMonitor:{}});
      const entry={room,regionId:room.regionId,pinned:false,emptySince:Date.now()-1000};
      registry.rooms.set(room.roomId,entry);
      expect(registry.reapEmptyRooms()).toEqual([]);
      await Bun.sleep(10);expect(finished).toBe(false);
      hold.release();
      expect((await tx).ok).toBe(true);
      await departure;
      expect(finished).toBe(true);expect(room.hasPendingWork()).toBe(false);
      const replacement=await room.addPlayer({id:player.id,username:player.username});
      expect(replacement.player.money).toBe(before-price);
      expect(store.ledger.size).toBe(1);
      expect(sent.some(m=>m.type===(mode==="shop"?"shop_result":"interior_result")&&m.ok)).toBe(false);
      await room.removePlayer(player.id);
      entry.emptySince=Date.now()-1000;
      expect(registry.reapEmptyRooms()).toEqual([room.roomId]);
    }finally{await store.close();}
  }
},10000);

test("late paid repaint settles before reconnect without painting another driver or losing its lifetime stat",async()=>{
  const store=createStore({databaseUrl:""}),map=loadRegionMap("vice-key-1",{strict:true}),room=roomFor(store,{map,buildingAnchors:[]});
  try{
    const {player}=await room.addPlayer({id:"pending-spray",username:"PendingSpray"});
    const before=player.money,apron=resprayGarage(map).apron;
    const car=room.vehicles.spawnVehicle({modelId:"elCamino",x:apron.x,z:apron.z,heading:0,state:VEHICLE_STATE.PARKED,colorHex:"#ffc52e"});
    Object.assign(player,{x:car.x,z:car.z});
    expect(room.handleVehicleEnter(player.id,car.netId).ok).toBe(true);
    const quote=await room.handleRespray(player.id,"quote",{});
    expect(quote.ok).toBe(true);
    const hold=delayTx(store);
    const pending=room.handleRespray(player.id,"confirm",{quoteId:quote.quoteId,paintId:"gray"});
    await hold.entered;
    const departure=room.removePlayer(player.id);
    expect(room.hasPendingWork()).toBe(true);
    const previousColor=car.colorHex;
    // Simulate the next player taking the abandoned car while the old
    // authorized sale is still in SQL; no late physical repaint is allowed.
    car.driverId="next-driver";
    hold.release();expect((await pending).ok).toBe(true);
    await departure;
    expect(car.colorHex).toBe(previousColor);
    expect((await store.getStats(player.id)).resprays).toBe(1);
    const next=await room.addPlayer({id:player.id,username:player.username});
    expect(next.player.money).toBe(before-100);
    expect(store.ledger.size).toBe(1);
    const receipt=await room.handleRespray(player.id,"confirm",{quoteId:quote.quoteId,paintId:"gray"});
    expect(receipt.replay).toBe(true);
    expect(store.ledger.size).toBe(1);
    await room.removePlayer(player.id);
  }finally{await store.close();}
},10000);

test("async companion action rejection still drains all departure persistence and clears quiescence guard",async()=>{
  const store=createStore({databaseUrl:""}),room=roomFor(store),action=gate();
  try{
    const {player}=await room.addPlayer({id:"pending-companion",username:"PendingCompanion"});
    room.companions={handle:async()=>{await action.wait();room.bumpStat(player,"missionsFailed",1);throw Error("Fixture action failed");},detach:()=>{}};
    const work=room.handleNpcAction(player.id,{action:"companion"});
    await action.entered;
    const departure=room.removePlayer(player.id).catch(error=>error);
    expect(room.hasPendingWork()).toBe(true);
    action.release();await work.catch(()=>{});
    expect(await departure).toBeInstanceOf(AggregateError);
    expect(room.hasPendingWork()).toBe(false);
    expect((await store.getStats(player.id)).missionsFailed).toBe(1);
  }finally{await store.close();}
});

test("real disposable PostgreSQL transaction acknowledged after disconnect is drained before next account load",async()=>{
  const {startDisposablePostgres}=await import("./helpers/disposable-postgres.js");
  const pg=await startDisposablePostgres(),store=createStore({databaseUrl:pg.databaseUrl}),hold=gate();
  try{
    await store.init();const room=roomFor(store);
    const {player}=await room.addPlayer({id:"pg-pending-shop",username:"PgPendingShop"});
    Object.assign(player,{x:0,z:0});player.law.hp=30;
    const before=player.money,original=store.applyEconomyTx.bind(store);
    store.applyEconomyTx=async(...args)=>{
      const receipt=await original(...args);await hold.wait();return receipt;
    };
    const purchase=room.handleShopBuy(player.id,{anchorId:"stand",itemId:"taco",txId:"pg-fixture"});
    await hold.entered;
    const [{money}]=await store.sql`SELECT money FROM players WHERE id=${player.id}`;
    expect(Number(money)).toBe(before-9);
    expect(player.money).toBe(before);
    let done=false;const leaving=room.removePlayer(player.id).then(()=>done=true);
    expect(room.hasPendingWork()).toBe(true);
    await Bun.sleep(10);expect(done).toBe(false);
    hold.release();expect((await purchase).ok).toBe(true);await leaving;
    const rejoin=await room.addPlayer({id:player.id,username:player.username});
    expect(rejoin.player.money).toBe(before-9);
    expect((await store.sql`SELECT idempotency_key FROM economy_ledger WHERE player_id=${player.id} AND reason='shop_tacoStand_taco'`).length).toBe(1);
    await room.removePlayer(player.id);
  }finally{hold.release();await store.close();await pg.stop();}
},15000);

test("empty room retirement retains pending challenge settlement and active reservations",async()=>{
  const store=createStore({databaseUrl:""}),room=roomFor(store);
  let challenge=true,pendingJoin=0;
  room.interactions={hasPendingWork:()=>challenge};
  const registry=new RoomRegistry({store,config:{emptyRoomTtlMs:50},systemMonitor:{},getPendingCountForRoom:()=>pendingJoin});
  const entry={room,regionId:room.regionId,pinned:false,emptySince:Date.now()-1000};
  registry.rooms.set(room.roomId,entry);
  expect(registry.reapEmptyRooms()).toEqual([]);
  challenge=false;pendingJoin=1;entry.emptySince=Date.now()-1000;
  expect(registry.reapEmptyRooms()).toEqual([]);
  pendingJoin=0;
  const ticket=registry.issueTicket({playerId:"fixture",roomId:room.roomId,regionId:room.regionId});
  entry.emptySince=Date.now()-1000;expect(registry.reapEmptyRooms()).toEqual([]);
  registry.revokePlayerTicket("fixture");
  entry.emptySince=Date.now()-1000;expect(registry.reapEmptyRooms()).toEqual([room.roomId]);
  expect(ticket).toBeTruthy();await store.close();
});
