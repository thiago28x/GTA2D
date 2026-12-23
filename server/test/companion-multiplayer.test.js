import {expect,test} from "bun:test";
import {createGameServer} from "../index.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {C2S,PLAYER_MODE,PROTOCOL_VERSION,S2C,VEHICLE_STATE} from "../../shared/protocol.js";
import {COMPANION_VENUES} from "../../shared/companions.js";
import {INTERIOR_TYPES,interiorRoom} from "../../shared/interiors.js";
import {extractGaragesFromMap} from "../../shared/vehicle-ownership.js";

async function join(srv,label) {
  const reply=await fetch(srv.url+"/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({email:"waifu-"+label+"@test.dev",username:"waifu_"+label,password:"DateSuite123!"})});
  expect(reply.status).toBe(200);
  const {user,token}=await reply.json();
  const packets=[];
  const ws=new WebSocket(srv.wsUrl+"?token="+encodeURIComponent(token));
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error("Join timed out")),5000);
    ws.onopen=()=>ws.send(JSON.stringify({type:C2S.JOIN,protocol:PROTOCOL_VERSION,regionId:"vice-key-1"}));
    ws.onmessage=({data})=>{
      const m=JSON.parse(data);packets.push(m);
      if(m.type===S2C.WELCOME){clearTimeout(timer);resolve();}
      if(m.type===S2C.ERROR){clearTimeout(timer);reject(Error(JSON.stringify(m)));}
    };
    ws.onerror=e=>{clearTimeout(timer);reject(e);};
  });
  const player=srv.room.players.get(user.id);
  for(let tries=0;tries<40&&!player.npcs.ready;tries++)await Bun.sleep(20);
  expect(player.npcs.ready).toBe(true);
  const events=[];
  const forward=player.sendFn;
  player.sendFn=raw=>{
    const m=JSON.parse(typeof raw==="string"?raw:new TextDecoder().decode(raw));
    if(m.event==="companion" && m.stage)events.push(m);
    return forward(raw);
  };
  return {ws,player,packets,events,last:()=>events.at(-1)};
}

test("two signed-in players own independent chairs, accounts and visits",async()=>{
  const pg=await startDisposablePostgres();
  let srv,A,B;
  const previous=process.env.WAIFU_ENABLED;
  try{
    process.env.WAIFU_ENABLED="0";
    srv=await createGameServer({databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,devMode:true,
      trafficCount:0,liveViceKeyStory:false});
    A=await join(srv,"alpha");B=await join(srv,"bravo");
    const room=srv.room;
    room.getWorldTime=()=>.92;room.police.people.syncNightWorkers(true);
    const crowd=room.police.people.npcs;
    const kandy=crowd.find(n=>n.companionId==="companion:kandy");
    const peaches=crowd.find(n=>n.companionId==="companion:peaches");
    expect(kandy).toBeTruthy();expect(peaches).toBeTruthy();
    const garage=extractGaragesFromMap(room.map).find(g=>g.id==="vk-public-garage-1");
    for(const [i,peer,npc] of [[0,A,kandy],[1,B,peaches]]){
      peer.npc=npc;
      const car=room.vehicles.spawnVehicle({modelId:"redWedgeSuper",x:garage.spawnX+i*3.6,z:garage.spawnZ,
        heading:garage.spawnHeading,state:VEHICLE_STATE.PARKED});
      peer.car=car;
      Object.assign(peer.player,{x:car.x,z:car.z,elevY:0});
      Object.assign(npc,{x:car.x+1.3,z:car.z,dead:false,leavingForDawn:false,companionClaim:null,
        _dayPresetId:null,inVehicle:false,reaction:null,ejection:null});
      expect(room.handleVehicleEnter(peer.player.id,car.netId).ok).toBe(true);
    }
    const act=(peer,sub,value,extra={})=>room.handleNpcAction(peer.player.id,{
      action:"companion",sub,value,npcId:peer.npc.id,sessionId:peer.session,visitId:peer.player.interior?.visitId,
      dateId:peer.last()?.dateId,...extra,
    });
    act(A,"ride");A.session=A.last().id;
    expect(kandy.companionClaim).toBe(A.session);
    act(B,"ride",null,{npcId:kandy.id});
    expect(B.events).toHaveLength(0);
    // A second claimed companion in the same room, not a second seat for A.
    act(B,"ride");B.session=B.last().id;
    act(A,"ride",null,{npcId:peaches.id,sessionId:null});
    expect(A.session).not.toBe(B.session);
    expect(peaches.companionClaim).toBe(B.session);
    room.companions.step(.05,Date.now()+4500);
    A.car.x+=1.4;B.car.x+=1.4;room.companions.step(.05,Date.now()+4600);
    for(const peer of [A,B]){
      expect(room.handleVehicleExit(peer.player.id).ok).toBe(true);
      const own=room.npcs.stateFor(peer.player,peer.npc.companionId);
      expect(own.flags.companionRide).toBe(true);
      await Promise.all(peer.player.npcs.companionWrites.values());
    }

    const door=room.doorsById.get(COMPANION_VENUES.diner.doorId);
    for(const peer of [A,B]){
      act(peer,"party_date","diner");
      Object.assign(peer.player,{x:door.x,z:door.z,elevY:0});
      expect(room.handleInteriorEnter(peer.player.id,door.doorId).ok).toBe(true);
      expect(peer.last().stage).toBe("arrived");
      peer.visit=peer.player.interior;
      peer.cash=peer.player.money;
    }
    expect(A.visit.visitId).not.toBe(B.visit.visitId);
    expect(A.visit.cast).not.toBe(B.visit.cast);
    expect(A.last().scene.table.id).toBe(B.last().scene.table.id);
    expect(A.visit.cast.some(x=>x.npcId===peaches.companionId)).toBe(false);
    expect(B.visit.cast.some(x=>x.npcId===kandy.companionId)).toBe(false);
    const counter=INTERIOR_TYPES.diner.counter;
    Object.assign(A.visit.position,counter);Object.assign(B.visit.position,counter);
    await act(B,"order","coffee",{visitId:A.visit.visitId,sessionId:A.session,dateId:A.last().dateId});
    await act(B,"order","coffee",{visitId:A.visit.visitId});
    await act(B,"order","coffee",{dateId:A.last().dateId});
    expect(B.player.money).toBe(B.cash);
    expect(B.last().stage).toBe("arrived");
    const mode=A.player.mode;
    A.player.mode=PLAYER_MODE.IN_VEHICLE;
    await act(A,"order","coffee");
    A.player.mode=mode;
    const mission=A.player.missions;
    try{
      for(const status of ["active","reward_pending"]){
        A.player.missions={runner:{run:{status}}};
        await act(A,"order","coffee");
        expect(A.player.money).toBe(A.cash);
      }
    }finally{A.player.missions=mission;}
    const price=INTERIOR_TYPES.diner.transactions.coffee.price*2;
    // The durable wallet, not the display balance, decides affordability.
    await srv.store.sql`UPDATE players SET money=0 WHERE id=${B.player.id}`;
    await act(B,"order","coffee");
    expect(B.last().stage).toBe("arrived");
    expect(B.last().problem).toBe("broke");
    expect(B.last().scene.kind).toBe(null);
    await srv.store.sql`UPDATE players SET money=${B.cash} WHERE id=${B.player.id}`;
    B.player.money=B.cash;B.player.companionActionAt=0;
    await Promise.all([act(A,"order","coffee"),act(B,"order","coffee")]);
    expect(A.player.money).toBe(A.cash-price);
    expect(B.player.money).toBe(B.cash-price);
    expect(A.last().stage).toBe("seating");
    expect(B.last().stage).toBe("seating");
    room.companions.step(.05,Date.now()+6500);
    for(const peer of [A,B]){
      expect(peer.last().stage).toBe("table");
      Object.assign(peer.visit.position,peer.last().scene.table.player.approach);
      act(peer,"sit");
    }
    room.companions.step(.05,Date.now()+7600);
    for(const peer of [A,B]){
      expect(peer.last().stage).toBe("ordered");
      act(peer,"talk","joke");act(peer,"activity","coffee");
      expect(peer.last().stage).toBe("activity");
    }

    const oldB=room.npcs.stateFor(B.player,peaches.companionId);
    const exit=interiorRoom("diner").exit;
    Object.assign(B.visit.position,{x:exit.x,z:exit.z});
    expect(room.handleInteriorExit(B.player.id,B.visit.visitId).ok).toBe(true);
    expect(room.npcs.stateFor(B.player,peaches.companionId)).toEqual(oldB);
    expect(A.last().stage).toBe("activity");
    room.companions.step(.05,Date.now()+6200);
    const finished=room.npcs.stateFor(A.player,kandy.companionId);
    expect(finished.flags.companionHistory).toHaveLength(1);
    const dateId=A.last().dateId;
    act(A,"finish");act(A,"finish",null,{dateId});act(A,"party_end_date",null,{dateId});
    Object.assign(A.visit.position,{x:exit.x,z:exit.z});
    expect(room.handleInteriorExit(A.player.id,A.visit.visitId).ok).toBe(true);
    expect(room.npcs.stateFor(A.player,kandy.companionId)).toEqual(finished);
    await Promise.all(A.player.npcs.companionWrites.values());
    const ledger=await srv.store.sql`SELECT player_id,delta_money FROM economy_ledger WHERE reason='companion_order_for_two'`;
    expect(ledger).toHaveLength(2);
    expect(new Set(ledger.map(r=>r.player_id))).toEqual(new Set([A.player.id,B.player.id]));
    expect((await srv.store.getNpcStates(A.player.id)).some(c=>c.npcId===peaches.companionId)).toBe(false);
    expect((await srv.store.getNpcStates(B.player.id)).some(c=>c.npcId===kandy.companionId)).toBe(false);
    expect(A.events.some(e=>e.contact===peaches.companionId)).toBe(false);
    expect(B.events.some(e=>e.contact===kandy.companionId)).toBe(false);
    for(let tries=0;tries<25 && !B.packets.some(m=>m.type===S2C.INTERIOR_STATE && m.visitId===B.visit.visitId);tries++)await Bun.sleep(20);
    const bIndoor=B.packets.find(m=>m.type===S2C.INTERIOR_STATE && m.visitId===B.visit.visitId);
    expect(bIndoor?.cast.some(c=>c.npcId===peaches.companionId)).toBe(true);
    expect(bIndoor?.cast.some(c=>c.npcId===kandy.companionId)).toBe(false);
  }finally{
    if(previous===undefined)delete process.env.WAIFU_ENABLED;else process.env.WAIFU_ENABLED=previous;
    A?.ws.close();B?.ws.close();if(srv)await srv.stop();await pg.stop();
  }
},20000);
