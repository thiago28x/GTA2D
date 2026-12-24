import {expect,test} from "bun:test";
import {createGameServer} from "../index.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {C2S,S2C,PROTOCOL_VERSION} from "../../shared/protocol.js";
import {COMPANION_WARDROBE_ACTION} from "../../shared/companion-wardrobe.js";
import {unpackPedestrian} from "../../shared/police-wire.js";
import {companionProfile} from "../../shared/companions.js";
import {homeFurnitureSites} from "../../shared/home-routines.js";
import {HOME_FRIDGE_ACTION} from "../../shared/home-storage.js";
import {HOME_SEAT_ACTION,homePlayerSeats,homeSeatAt} from "../../shared/home-seats.js";
import {interiorRoom} from "../../shared/interiors.js";

const regionId="vice-key-1", kandy="companion:kandy";
const until=async (read,label)=>{
  for(let i=0;i<240;i++){const value=read();if(value)return value;await Bun.sleep(20);}
  throw Error("Timed out waiting for "+label);
};
function openClient(server,token){
  const ws=new WebSocket(server.wsUrl+"?token="+encodeURIComponent(token)), inbox=[];
  ws.onopen=()=>ws.send(JSON.stringify({type:C2S.JOIN,protocol:PROTOCOL_VERSION,regionId}));
  ws.onmessage=event=>inbox.push(JSON.parse(event.data));
  return {ws,inbox,
    send(message){ws.send(JSON.stringify(message));},
    since(){const i=inbox.length;return (match,label)=>until(()=>inbox.slice(i).find(match),label);},
  };
}

test("private visitors and fridge: two owners at one address, real WebSocket and disposable Postgres",async()=>{
  const pg=await startDisposablePostgres();
  let server;
  const clients=[];
  try{
    const boot=()=>createGameServer({databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,devMode:true,trafficCount:0,liveViceKeyStory:false});
    server=await boot();
    const http=async (path,token=null,body=null)=>{
      const response=await fetch(server.url+path,{method:body?"POST":"GET",headers:{
        "Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),
      },...(body?{body:JSON.stringify(body)}:{})});
      return {status:response.status,payload:await response.json()};
    };
    const signup=async username=>{
      const out=await http("/auth/signup",null,{email:username+"@test.dev",username,password:"Password123!"});
      expect(out.status).toBe(200);
      return out.payload;
    };
    const aa=await signup("home_owner_a"),bb=await signup("home_owner_b"),cc=await signup("home_tour_c");
    const connect=async profile=>{
      const client=openClient(server,profile.token);
      clients.push(client);
      await until(()=>client.inbox.find(m=>m.type===S2C.WELCOME),"WELCOME");
      const p=await until(()=>{
        const player=server.room.players.get(profile.user.id);
        return player?.npcs?.ready&&player;
      },"persistent contacts");
      return {...client,p,profile};
    };
    const a=await connect(aa),b=await connect(bb),c=await connect(cc);
    const {payload:market}=await http("/api/properties?regionId="+regionId,aa.token);
    const prop=market.properties.find(p=>!p.storyOnly && p.heatPrice===0 && p.modelId==="trailer_gulfstream");
    expect(prop).toBeDefined();
    const door=[...server.room.propertiesByDoor.values()].find(p=>p.id===prop.id);
    expect(door).toBeDefined();
    const doorPoint=server.room.doorsById.get(door.doorId);
    const buy=async actor=>{
      await server.store.applyEconomyTx({playerId:actor.p.id,idempotencyKey:"cash-"+actor.p.id,deltaMoney:100000,reason:"test_grant"});
      const sale=await http("/api/properties/buy",actor.profile.token,{regionId,propertyId:prop.id,
        quoteVersion:prop.quoteVersion,idempotencyKey:"fridge-property"});
      expect(sale.status,JSON.stringify(sale.payload)).toBe(200);
      return sale.payload.deed;
    };
    const deedA=await buy(a),deedB=await buy(b);
    expect(deedA.id).not.toBe(deedB.id);
    const contact=companionProfile(kandy);
    for(const actor of [a,b,c]){
      server.room.npcs.recordCompanion(actor.p,contact,"trusted-ride","first_ride",8,16);
      await Promise.all(actor.p.npcs.companionWrites.values());
    }
    const enter=async (actor,expectOwner=true)=>{
      const wait=actor.since();
      const point=server.room.doorsById.get(door.doorId)??doorPoint;
      Object.assign(actor.p,{x:point.x,z:point.z,elevY:point.elevY??0});
      actor.send({type:C2S.INTERIOR_ENTER,doorId:door.doorId});
      return await wait(msg=>msg.type===S2C.INTERIOR_STATE && msg.inside && (!expectOwner||msg.propertyAccess==="owner"),"home entrance");
    };
    const sa=await enter(a),sb=await enter(b),sc=await enter(c,false);
    expect(sa.visitId).not.toBe(sb.visitId);
    const sendSeat=async (actor,op="sit",visitId=actor.p.interior.visitId)=>{
      const wait=actor.since(),txId=crypto.randomUUID();
      if(op==="sit"){
        const visit=actor.p.interior;
        const nearby=homePlayerSeats(visit.type).flatMap(seat=>seat.approach).find(p=>
          homeSeatAt(visit.type,p,{guestFixture:visit.homeGuestFixture,cast:visit.cast}));
        expect(nearby).toBeDefined();
        Object.assign(visit.position,nearby);
      }
      actor.send({type:C2S.INTERIOR_TRANSACT,action:HOME_SEAT_ACTION,op,txId,visitId,fixtureId:"forged"});
      return await wait(msg=>msg.type===S2C.INTERIOR_RESULT && msg.txId===txId,"home seating");
    };
    expect((await sendSeat(a,"sit",sb.visitId)).code).toBe("STALE_VISIT");
    expect((await sendSeat(c)).ok).toBe(false);
    expect((await sendSeat(a)).seat?.id).toBeTruthy();
    expect((await sendSeat(b)).seat.id).toBe(a.p.interior.hostSeat.id); // same physical seat type, distinct visit
    a.send({type:C2S.INTERIOR_MOVE,visitId:sa.visitId,steps:[[.02,0,1]]});
    expect(await until(()=>a.p.interior.hostSeat===null,"walk releases the current player's seat")).toBe(true);
    expect(b.p.interior.hostSeat?.id).toBeTruthy();
    expect((await sendSeat(b,"stand")).ok).toBe(true);
    expect(b.p.interior.hostSeat).toBeNull();
    const fridge=c=>homeFurnitureSites(c.p.interior.type).find(site=>site.action.id==="fridge");
    const sendStorage=async (actor,op,itemId=null,txId=crypto.randomUUID(),visitId=actor.p.interior.visitId)=>{
      const wait=actor.since();
      actor.p.lastTransactAt=0; // deterministic server timestamp, protocol inputs remain real
      Object.assign(actor.p.interior.position,fridge(actor).approach[0]);
      actor.send({type:C2S.INTERIOR_TRANSACT,action:HOME_FRIDGE_ACTION,op,itemId,txId,visitId,
        propertyId:deedA.propertyId,deedId:deedA.id}); // ignored forged authority hints
      return await wait(msg=>msg.type===S2C.INTERIOR_RESULT && msg.txId===txId,"fridge result");
    };
    expect((await sendStorage(c,"list")).ok).toBe(false);
    expect((await sendStorage(a,"list",null,crypto.randomUUID(),sc.visitId)).code).toBe("STALE_VISIT");
    expect((await sendStorage(a,"take","crab-red")).code).toBe("FRIDGE_MISSING_ITEM");
    expect((await sendStorage(a,"take","__proto__")).code).toBe("INVALID_TRANSACTION");
    await server.store.applyEconomyTx({playerId:a.p.id,idempotencyKey:"mango-"+a.p.id,itemId:"mango",deltaQty:2,reason:"test_grant"});
    const saved=await sendStorage(a,"put","mango","test-fridge-receipt");
    expect(saved).toMatchObject({ok:true,bag:[{itemId:"mango",quantity:1}],stored:[{itemId:"mango",quantity:1}]});
    const replay=await sendStorage(a,"put","mango","test-fridge-receipt");
    expect(replay).toMatchObject({ok:true,idempotentReplay:true,itemQuantity:1});
    expect((await sendStorage(a,"take","mango","test-fridge-receipt")).code).toBe("IDEMPOTENCY_CONFLICT");
    expect((await sendStorage(b,"list")).stored).toEqual([]);
    const ledger=await server.store.sql`SELECT delta_money,delta_qty FROM economy_ledger
      WHERE player_id=${a.p.id} AND reason='home_fridge_put'`;
    expect(ledger.map(r=>[Number(r.delta_money),r.delta_qty])).toEqual([[0,-1]]);
    const homeInvite=async actor=>{
      const requestId=crypto.randomUUID(),wait=actor.since();
      actor.send({type:C2S.NPC_ACTION,action:"companion",sub:"invite_home",npcId:kandy,visitId:actor.p.interior.visitId,requestId});
      return await wait(msg=>msg.event==="home_invitation" && msg.requestId===requestId,"invite receipt");
    };
    const relationship=server.room.npcs.stateFor(a.p,kandy);
    expect((await homeInvite(c)).problem).toBe("home_not_owner");
    expect((await homeInvite(a)).problem).toBe(null);
    expect((await homeInvite(b)).problem).toBe(null);
    const now=Date.now();
    server.room.companions.step(.05,now+4_500);
    const actorA=await until(()=>a.p.interior.cast.find(n=>n.companion),"owner A visitor");
    const actorB=await until(()=>b.p.interior.cast.find(n=>n.companion),"owner B visitor");
    expect(actorA.id).not.toBe(actorB.id);
    expect(actorA.npcId).toBe(kandy);expect(actorB.npcId).toBe(kandy);
    expect(c.p.interior.cast.some(n=>n.companion)).toBe(false);
    const guestMsg=(msg,actor)=>msg.event==="companion" && JSON.stringify(msg).includes(actor.id);
    expect(a.inbox.some(msg=>guestMsg(msg,actorB))).toBe(false);
    expect(b.inbox.some(msg=>guestMsg(msg,actorA))).toBe(false);
    expect(c.inbox.some(msg=>guestMsg(msg,actorA)||guestMsg(msg,actorB))).toBe(false);
    expect(server.room.npcs.stateFor(a.p,kandy)).toEqual(relationship);
    const aState=await until(()=>a.inbox.findLast(m=>m.event==="companion" && m.stage==="home_guest" && m.actor?.id===actorA.id),"home guest ready for request");
    expect(aState.party[0].actions.find(action=>action.id==="party_home")?.choices).toContain("cook");
    const waitForRequest=a.since();
    a.send({type:C2S.NPC_ACTION,action:"companion",sub:"party_home",value:"cook",npcId:actorA.id,
      sessionId:aState.id,visitId:sa.visitId});
    const accepted=await waitForRequest(m=>m.event==="companion" && m.id===aState.id &&
      (m.problem || m.cue?.startsWith("home_request_")),"actual kitchen request");
    expect(accepted.problem).toBe(null);
    expect(["home_request_cook","home_request_prep"]).toContain(accepted.cue);
    const chosen=accepted.cue==="home_request_prep"?"prep":"cook";
    const expectPose=a.since(),at=Date.now();
    for(let step=1;step<=230 && actorA.homeRoutine?.id!==chosen;step++)
      server.room.companions.step(.05,at+step*50);
    const actualSite=homeFurnitureSites(a.p.interior.type).find(site=>site.action.id===chosen);
    expect(actorA.homeRoutine).toMatchObject({id:chosen,fixtureId:actualSite.fixtureId,workPoint:actualSite.workPoint});
    const delivered=await expectPose(m=>m.event==="companion" && m.actor?.id===actorA.id &&
      m.actor.homeRoutine?.id===chosen,"actual selected kitchen pose");
    expect(delivered.actor.homeRoutine.workPoint).toEqual(actualSite.workPoint);
    expect(b.inbox.some(msg=>guestMsg(msg,actorA))).toBe(false);
    expect(server.room.npcs.stateFor(a.p,kandy)).toEqual(relationship);
    const publicClaim=server.room.police.people.npcs.some(n=>n.id===actorA.id || n.id===actorB.id || n.companionClaim===actorA.id.slice(5) || n.companionClaim===actorB.id.slice(5));
    expect(publicClaim).toBe(false);
    // Disposable entitlements only. There is no grant or checkout in gameplay.
    const dress="xmas-velvet-kiss",peaches="companion:peaches";
    const wardrobe=async (actor,data={},move=true)=>{
      const visit=actor.p.interior,wait=actor.since(),txId=data.txId??crypto.randomUUID();
      if(move)Object.assign(visit.position,homeFurnitureSites(visit.type).find(s=>s.action.id==="wardrobe").approach[0]);
      actor.p.nextWardrobeAt=0;
      actor.send({type:C2S.INTERIOR_TRANSACT,action:COMPANION_WARDROBE_ACTION,op:"list",txId,visitId:visit.visitId,
        playerId:a.p.id,propertyId:prop.id,owned:[dress],...data});
      return wait(m=>m.type===S2C.INTERIOR_RESULT && m.txId===txId,"wardrobe result");
    };
    const equip={op:"equip",contactId:kandy,outfitId:dress,revision:0};
    const before=a.p.money;
    await server.store.sql`INSERT INTO player_entitlements(player_id,item_id,source) VALUES (${a.p.id},${dress},'test')`;
    expect((await wardrobe(c)).code).toBe("PROPERTY_TOUR_READ_ONLY");
    expect((await wardrobe(b,equip)).code).toBe("WARDROBE_LOCKED");
    expect((await wardrobe(a,{visitId:sb.visitId})).code).toBe("STALE_VISIT");
    Object.assign(a.p.interior.position,interiorRoom(a.p.interior.type).spawn);
    expect((await wardrobe(a,equip,false)).code).toBe("TOO_FAR");
    expect((await wardrobe(a,{...equip,contactId:peaches})).code).toBe("WARDROBE_CONTACT");
    expect((await wardrobe(a,{...equip,outfitId:"xmas-mistletoe-muse"})).code).toBe("WARDROBE_LOCKED");
    expect((await wardrobe(a,{...equip,outfitId:"xmas-santas-getaway"})).code).toBe("INVALID_TRANSACTION");
    expect((await wardrobe(a)).owned).toEqual([dress]);
    const savedDress=await wardrobe(a,{...equip,txId:"first-dress"});
    expect(savedDress).toMatchObject({ok:true,contacts:[{id:kandy,outfitId:dress,revision:1}]});
    expect(actorA.outfitId).toBe(dress);
    expect(actorB.outfitId).toBeUndefined();
    expect((await wardrobe(a,{...equip,txId:"first-dress"})).idempotentReplay).toBe(true);
    expect((await wardrobe(a,{...equip,outfitId:null})).code).toBe("WARDROBE_STALE");
    server.room.npcs.recordCompanion(a.p,companionProfile(peaches),"second-ride","first_ride",8,16);
    await Promise.all(a.p.npcs.companionWrites.values());
    const second=await wardrobe(a,{...equip,contactId:peaches});
    expect(second.contacts.filter(row=>row.outfitId===dress)).toHaveLength(2);
    expect(a.p.money).toBe(before);
    expect(server.room.npcs.stateFor(a.p,kandy)).toEqual(relationship);
    const aVisit=a.p.interior,bVisit=b.p.interior;
    aVisit.homeGuestFixture=fridge(a).fixtureId;
    expect((await sendStorage(a,"list")).code).toBe("FRIDGE_IN_USE");
    expect((await sendSeat(a)).ok).toBe(true);
    Object.assign(aVisit.position,interiorRoom(aVisit.type).exit);
    a.send({type:C2S.INTERIOR_EXIT,visitId:sa.visitId});
    await until(()=>a.inbox.some(msg=>msg.type===S2C.INTERIOR_STATE&&!msg.inside),"owner exits");
    expect(a.p.interior).toBe(null);
    expect(aVisit.hostSeat).toBeNull();
    const outside=await until(()=>a.inbox.findLast(m=>m.event==="companion" && m.stage==="following" && m.id===aState.id),"same party outside");
    expect(outside.party).toHaveLength(1);
    const follower=await until(()=>a.inbox.find(m=>m.police?.people?.some(n=>n[0]===actorA.id)),"private follow snapshot");
    expect(unpackPedestrian(follower.police.people.find(n=>n[0]===actorA.id)).outfitId).toBe(dress);
    expect(b.inbox.some(m=>m.police?.people?.some(n=>n[0]===actorA.id))).toBe(false);
    const rejoin=a.since();
    await enter(a);
    await rejoin(m=>m.event==="companion" && m.id===aState.id && m.stage==="home_guest","resume after online deed check");
    expect(a.p.interior.cast.filter(n=>n.companion).map(n=>n.id)).toEqual([actorA.id]);
    expect(bVisit.cast.some(n=>n.id===actorB.id)).toBe(true);
    expect((await sendSeat(b)).ok).toBe(true);
    b.ws.close();
    await until(()=>!server.room.players.has(b.p.id),"visitor owner disconnect");
    expect(bVisit.homeGuestFixture).toBeFalsy();
    expect(bVisit.hostSeat).toBeNull();
    a.ws.close();c.ws.close();
    await server.stop();server=null;

    server=await boot();
    const reopened=await connect(aa);
    await enter(reopened);
    expect(reopened.p.companionOutfits.get(kandy)).toBe(dress);
    expect((await wardrobe(reopened)).contacts.filter(row=>row.outfitId===dress)).toHaveLength(2);
    const reset=await wardrobe(reopened,{...equip,outfitId:null,revision:1});
    expect(reset.contacts.find(row=>row.id===kandy).outfitId).toBeNull();
    expect(reset.contacts.find(row=>row.id===peaches).outfitId).toBe(dress);
    expect(reset.owned).toEqual([dress]);
    expect(reopened.p.interior.hostSeat).toBeNull();
    expect(reopened.p.interior.cast.some(n=>n.companion)).toBe(false);
    expect((await sendStorage(reopened,"list")).stored).toEqual([{itemId:"mango",quantity:1}]);
    expect(await server.store.getInventory(reopened.p.id)).toEqual([{itemId:"mango",quantity:1}]);
    const take=await sendStorage(reopened,"take","mango");
    expect(take).toMatchObject({ok:true,bag:[{itemId:"mango",quantity:2}],stored:[]});
    expect(await server.store.getInventory(reopened.p.id)).toEqual([{itemId:"mango",quantity:2}]);
    expect(server.room.npcs.stateFor(reopened.p,kandy)).toEqual(relationship);
    const id=reopened.p.id;
    await server.store.applyEconomyTx({playerId:id,idempotencyKey:"guava-seed",itemId:"guava",deltaQty:2,reason:"test_grant"});
    const move=(txId,op="put",itemId="guava")=>server.store.transactHomeFridge({playerId:id,propertyId:prop.id,op,itemId,txId});
    const duplicate=await Promise.all([move("fridge-race-key"),move("fridge-race-key")]);
    expect(duplicate.filter(r=>r.ok&&!r.idempotentReplay)).toHaveLength(1);
    expect(duplicate.filter(r=>r.ok&&r.idempotentReplay)).toHaveLength(1);
    const concurrent=await Promise.all([move("fridge-race-2"),move("fridge-race-3")]);
    expect(concurrent.filter(r=>r.ok&&!r.idempotentReplay)).toHaveLength(1);
    expect(concurrent.filter(r=>r.code==="FRIDGE_MISSING_ITEM")).toHaveLength(1);
    await server.store.applyEconomyTx({playerId:id,idempotencyKey:"conch-seed",itemId:"conch-blue",deltaQty:88,reason:"test_grant"});
    expect((await move("fridge-bag-full","take")).code).toBe("BAG_FULL");
    expect((await move("fridge-bag-check","list",null)).stored).toEqual([{itemId:"guava",quantity:2}]);
    const entries=await server.store.sql`SELECT SUM(delta_qty) AS total FROM economy_ledger
      WHERE player_id=${id} AND reason='home_fridge_put' AND item_id='guava'`;
    expect(Number(entries[0].total)).toBe(-2);
  }finally{
    for(const client of clients)client.ws.close();
    if(server)await server.stop();
    await pg.stop();
  }
},45_000);
