import {expect,test} from "bun:test";
import {createGameServer} from "../index.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {C2S,S2C,PROTOCOL_VERSION,VEHICLE_STATE} from "../../shared/protocol.js";
import {extractGaragesFromMap} from "../../shared/vehicle-ownership.js";
import {COMPANION_VENUES,companionProfile} from "../../shared/companions.js";
import {INTERIOR_TYPES,interiorRoom} from "../../shared/interiors.js";

test("first ride earns a contact, then diner date charges for two and persists relationship",async()=>{
  const pg=await startDisposablePostgres();
  let srv,ws;
  try{
    // Status-only Waifu integration: deliberately disable every external provider.
    const keys=["WAIFU_ENABLED","WAIFU_OPENROUTER_KEY","WAIFU_STRIPE_KEY","WAIFU_VAPID_PRIVATE_KEY"];
    const saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
    try{
      process.env.WAIFU_ENABLED="1";
      for(const k of keys.slice(1))process.env[k]="";
      srv=await createGameServer({databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,devMode:true,trafficCount:0,liveViceKeyStory:false});
    }finally{for(const k of keys){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k]}}
    const signup=await fetch(srv.url+"/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:"date-smoke@test.dev",username:"date_smoke",password:"Password123!"})});
    expect(signup.status).toBe(200);const {user,token}=await signup.json();
    ws=new WebSocket(srv.wsUrl+"?token="+encodeURIComponent(token));
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("WELCOME timeout")),5000);
      ws.onopen=()=>ws.send(JSON.stringify({type:C2S.JOIN,protocol:PROTOCOL_VERSION,regionId:"vice-key-1"}));
      ws.onmessage=({data})=>{const msg=JSON.parse(data);if(msg.type===S2C.WELCOME){clearTimeout(timer);resolve()}else if(msg.type===S2C.ERROR){clearTimeout(timer);reject(Error(JSON.stringify(msg)))}};
      ws.onerror=e=>{clearTimeout(timer);reject(e)};
    });
    const room=srv.room,player=room.players.get(user.id);
    for(let i=0;i<40&&!player.npcs?.ready;i++)await Bun.sleep(25);
    expect(player.npcs?.ready).toBe(true);
    const events=[],contactUpdates=[],forward=player.sendFn;
    player.sendFn=function(raw){const msg=JSON.parse(typeof raw==="string"?raw:new TextDecoder().decode(raw));if(msg.event==="companion"&&msg.stage)events.push(msg);if(msg.type===S2C.NPC_STATE)contactUpdates.push(msg);forward(raw)};
    const last=()=>events.at(-1);
    room.getWorldTime=()=>.92;room.police.people.syncNightWorkers(true);
    const workers=room.police.people.npcs;
    const npc=workers.find(n=>n.companionId==="companion:kandy")??workers.find(n=>n.companionId&&companionProfile(n.companionId));
    expect(npc).toBeTruthy();
    const profile=companionProfile(npc.companionId);
    const garage=extractGaragesFromMap(room.map).find(g=>g.id==="vk-public-garage-1");
    expect(garage).toBeTruthy();
    const car=room.vehicles.spawnVehicle({modelId:"redWedgeSuper",x:garage.spawnX,z:garage.spawnZ,heading:garage.spawnHeading,state:VEHICLE_STATE.PARKED});
    Object.assign(player,{x:car.x,z:car.z,elevY:0});
    Object.assign(npc,{x:car.x+1.8,z:car.z,dead:false,leavingForDawn:false,companionClaim:null,_dayPresetId:null,inVehicle:false,reaction:null,ejection:null});
    expect(room.handleVehicleEnter(player.id,car.netId).ok).toBe(true);
    const action=(sub,extras={})=>room.handleNpcAction(player.id,{action:"companion",sub,npcId:npc.id,...extras});
    action("options");expect(last()?.stage).toBe("offer");
    expect(last().actions.map(a=>a.action)).toEqual(["ride"]);
    action("ride");expect(last()?.stage).toBe("boarding");const sessionId=last().id;
    expect(sessionId).toBeTruthy();
    room.companions.step(.05,Date.now()+4500);expect(last()?.stage).toBe("riding");expect(npc.companionVehicleId).toBe(car.netId);
    car.x+=1.4;room.companions.step(.05,Date.now()+4600);
    expect(room.handleVehicleExit(player.id).ok).toBe(true);expect(last()?.stage).toBe("following");
    const met=room.npcs.stateFor(player,profile.id);
    expect(met.flags.companionRide).toBe(true);expect(met.trust).toBeGreaterThanOrEqual(8);
    await Promise.all(player.npcs.companionWrites.values());
    const durable=(await srv.store.sql`SELECT state,jsonb_typeof(state) AS kind FROM npc_relationships WHERE player_id=${player.id} AND npc_id=${profile.id}`)[0];
    expect(contactUpdates.some(msg=>msg.companionSaved===profile.id && msg.contacts.some(c=>c.id===profile.id))).toBe(true);
    expect(durable.kind).toBe("object");
    expect((typeof durable.state==="string"?JSON.parse(durable.state):durable.state).flags.companionRide).toBe(true);
    const status=await fetch(srv.url+"/api/waifus/status",{headers:{Authorization:"Bearer "+token}});
    expect(status.status).toBe(200);
    const inbox=await status.json();
    expect(inbox.enabled).toBe(true);
    expect(inbox.threads.some(t=>t.id===profile.id)).toBe(true);

    // Skip the drive across town, not the actual date state machine.
    action("party_date",{sessionId,value:"diner"});expect(last()?.venue).toBe("diner");
    const door=room.doorsById.get(COMPANION_VENUES.diner.doorId);
    expect(door).toBeTruthy();Object.assign(player,{x:door.x,z:door.z,elevY:door.elevY??0});
    expect(room.handleInteriorEnter(player.id,door.doorId).ok).toBe(true);
    expect(last()?.stage).toBe("arrived");expect(player.interior.cast.some(a=>a.companion)).toBe(true);
    const visit=player.interior,visitId=visit.visitId;
    const before=player.money;
    const seatThePair=async(current,venue,item,{lostReceipt=false}={})=>{
      const id=current.visitId,counter=INTERIOR_TYPES[venue].counter;
      const quote=2*INTERIOR_TYPES[venue].transactions[item].price;
      Object.assign(current.position,{x:counter.x,z:counter.z});
      const cash=player.money;
      await action("order",{sessionId,visitId:"stale-visit",value:item});
      expect(player.money).toBe(cash);
      expect(last()?.stage).toBe("arrived");
      if(lostReceipt){
        const trueCheckout=srv.store.applyEconomyTx.bind(srv.store);
        srv.store.applyEconomyTx=async tx=>{
          const receipt=await trueCheckout(tx);
          if(tx.reason==="companion_order_for_two"&&receipt.ok)throw Error("fixture committed but lost response");
          return receipt;
        };
        try { await action("order",{sessionId,visitId:id,value:item}); }
        finally { srv.store.applyEconomyTx=trueCheckout; }
        expect(last()).toMatchObject({stage:"arrived",problem:"checkout"});
        player.money=0;player.companionActionAt=0;
      }
      await action("order",{sessionId,visitId:id,value:lostReceipt?"meal":item});
      expect(last()).toMatchObject({stage:"seating",paidItemId:item,paidPrice:quote});
      expect(player.money).toBe(cash-quote);
      await action("order",{sessionId,visitId:id,value:item});
      expect(player.money).toBe(cash-quote);
      room.companions.step(.05,Date.now()+9000);
      expect(last()?.stage).toBe("table");
      const table=last().scene.table;
      expect(current.cast.some(a=>!a.companion && [table.player,table.partner].some(p=>Math.hypot(a.x-p.x,a.z-p.z)<.68))).toBe(false);
      expect(current.cast.find(a=>a.companion)?.seat).toBe(table.partner.seat);
      Object.assign(current.position,table.player.approach);
      action("sit",{sessionId,visitId:id});
      expect(last()?.stage).toBe("serving");
      expect(last().scene.seated).toBe(true);
      expect(last().scene.service.hostId).toBeTruthy();
      room.companions.step(.05,Date.now()+9000);
      expect(last()?.stage).toBe("ordered");
    };
    await seatThePair(visit,"diner","coffee",{lostReceipt:true});
    expect(last().scene.table.id).toBe("cafe-0");
    expect(player.money).toBe(before-2*INTERIOR_TYPES.diner.transactions.coffee.price);
    action("talk",{sessionId,visitId,value:profile.preferred});expect(last()?.stage).toBe("talked");
    expect(last().actions).toContainEqual({action:"activity",value:"coffee"});
    action("activity",{sessionId,visitId,value:"coffee"});expect(last()?.stage).toBe("activity");
    room.companions.step(.05,Date.now()+6500);expect(last()?.stage).toBe("finish");
    action("finish",{sessionId,visitId});expect(last()?.reason).toBe("completed");
    expect(room.npcs.stateFor(player,profile.id).trust).toBeGreaterThan(met.trust);
    await Promise.all(player.npcs.companionWrites.values());
    const date=(await srv.store.sql`SELECT state FROM npc_relationships WHERE player_id=${player.id} AND npc_id=${profile.id}`)[0];
    expect((typeof date.state==="string"?JSON.parse(date.state):date.state).flags.companionMemory).toBe("diner_date");
    const debits=await srv.store.sql`SELECT delta_money,meta FROM economy_ledger WHERE player_id=${player.id} AND reason='companion_order_for_two'`;
    expect(debits).toHaveLength(1);
    expect(Number(debits[0].delta_money)).toBe(-2*INTERIOR_TYPES.diner.transactions.coffee.price);
    expect((typeof debits[0].meta==="string"?JSON.parse(debits[0].meta):debits[0].meta).itemId).toBe("coffee");

    // A player who finishes the activity and uses the venue exit still
    // completes the date; leaving before the activity is done does not.
    action("party_date",{sessionId,value:"diner"});
    const beforeSecondDate=room.npcs.stateFor(player,profile.id);
    expect(last()?.stage).toBe("arrived");
    await seatThePair(visit,"diner","coffee");
    action("talk",{sessionId,visitId,value:profile.preferred});
    action("activity",{sessionId,visitId,value:"coffee"});
    room.companions.step(.05,Date.now()+6500);
    expect(last()?.stage).toBe("finish");
    const beforeExit=room.npcs.stateFor(player,profile.id);
    const exit=interiorRoom("diner").exit;
    Object.assign(visit.position,{x:exit.x,z:exit.z});
    expect(room.handleInteriorExit(player.id,visitId).ok).toBe(true);
    expect(last()?.reason).toBe("completed");
    await Promise.all(player.npcs.companionWrites.values());
    const afterExit=room.npcs.stateFor(player,profile.id);
    expect(beforeExit.trust).toBe(beforeSecondDate.trust+4);
    expect(afterExit).toEqual(beforeExit);
    expect(afterExit.flags.companionLastOuting).not.toBe(beforeSecondDate.flags.companionLastOuting);
    expect((await srv.store.getNpcStates(player.id)).find(s=>s.npcId===profile.id)).toEqual(afterExit);
    action("party_date",{sessionId,value:"diner"});
    expect(room.handleInteriorEnter(player.id,door.doorId).ok).toBe(true);
    expect(last()?.stage).toBe("arrived");
    const unfinished=player.interior;
    Object.assign(unfinished.position,{x:exit.x,z:exit.z});
    expect(room.handleInteriorExit(player.id,unfinished.visitId).ok).toBe(true);
    expect(last()?.reason).not.toBe("completed");
    expect(room.npcs.stateFor(player,profile.id)).toEqual(afterExit);

    // A bar serves two from the authoritative menu; toast is distinct from
    // the dancing branch and costs no second transaction.
    action("party_date",{sessionId,value:"bar"});
    const barDoor=room.doorsById.get(COMPANION_VENUES.bar.doorId);
    Object.assign(player,{x:barDoor.x,z:barDoor.z,elevY:0});
    expect(room.handleInteriorEnter(player.id,barDoor.doorId).ok).toBe(true);
    const bar=player.interior,barId=bar.visitId;
    await seatThePair(bar,"bar","beer");
    action("talk",{sessionId,visitId:barId,value:"music"});
    expect(last().actions.some(a=>a.value==="toast")).toBe(true);
    action("activity",{sessionId,visitId:barId,value:"toast"});
    expect(last().scene.activity).toBe("toast");
    room.companions.step(.05,Date.now()+6500);
    action("finish",{sessionId,visitId:barId});
    expect(last().reason).toBe("completed");
    expect(last().scene).toBe(null);
    expect(room.npcs.stateFor(player,profile.id).flags.companionLastVenue).toBe("bar");
    // A previously learned preference stays useful when asked again,
    // without adding a second note or extra relationship points.
    const afterBar=room.npcs.stateFor(player,profile.id);
    const actor=bar.cast.find(a=>a.companion);
    Object.assign(bar.position,{x:actor.x,z:actor.z});
    expect(last().party[0].actions.find(a=>a.id==="party_discover")?.choices).toContain("spot");
    action("party_discover",{sessionId,visitId:barId,value:"spot"});
    expect(last().reason).toBeUndefined();
    expect(last().lineId).toContain("discover_spot");
    expect(room.npcs.stateFor(player,profile.id).affection).toBe(afterBar.affection);
    expect(room.npcs.stateFor(player,profile.id).flags.companionNotes).toEqual(afterBar.flags.companionNotes);
    const barExit=interiorRoom("bar").exit;
    Object.assign(bar.position,{x:barExit.x,z:barExit.z});
    expect(room.handleInteriorExit(player.id,barId).ok).toBe(true);

    // A free shop activity is a real shared event, not a cash order for
    // consumables; store the venue and retain the ride unlock across rooms.
    action("party_date",{sessionId,value:"surf"});
    const surfDoor=room.doorsById.get(COMPANION_VENUES.surf.doorId);
    Object.assign(player,{x:surfDoor.x,z:surfDoor.z,elevY:0});
    expect(room.handleInteriorEnter(player.id,surfDoor.doorId).ok).toBe(true);
    expect(last().stage).toBe("walking");
    const surf=player.interior,surfId=surf.visitId,surfCash=player.money;
    room.companions.step(.05,Date.now()+9000);
    expect(last().stage).toBe("browse");
    Object.assign(surf.position,last().scene.table.player.approach);
    action("browse",{sessionId,visitId:surfId,value:"boards"});
    expect(last().stage).toBe("activity");
    expect(last().cue).toBe("date_browse");
    expect(last().lineId).toContain("browse_boards");
    room.companions.step(.05,Date.now()+4000);
    action("finish",{sessionId,visitId:surfId});
    expect(last().reason).toBe("completed");
    expect(last().party[0].id).toBe(profile.id);
    expect(player.money).toBe(surfCash);
    await Promise.all(player.npcs.companionWrites.values());
    const savedShop=(await srv.store.getNpcStates(player.id)).find(s=>s.npcId===profile.id);
    expect(savedShop.flags).toMatchObject({companionRide:true,companionMemory:"shop_date",companionLastVenue:"surf"});
    expect(savedShop.flags.companionHistory.map(d=>d.activity)).toEqual(["browse","toast","coffee"]);
    expect(savedShop.flags.companionNotes).toContain("spot");
    expect(contactUpdates.at(-1).contacts.find(c=>c.id===profile.id).companion.journal[0]).toMatchObject({venue:"surf",activity:"browse"});
  }finally{ws?.close();if(srv)await srv.stop();await pg.stop()}
},20000);
