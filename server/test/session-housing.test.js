import { expect,test } from "bun:test";
import { createGameServer } from "../index.js";
import { loadRegionMap } from "../world/map-loader.js";
import { soloEconomy } from "../../game3d/solo-economy.js";
import { soloPropertyClient } from "../../shared/session-housing.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";

test("solo Homes uses the actual game wallet and stacks session deeds without an account",async()=>{
  const store=soloEconomy(30000), room={store,syncPlayerMoney(_id,money){this.money=money;}};
  const client=soloPropertyClient({map:loadRegionMap("vice-key-1"),regionId:"vice-key-1",getRoom:()=>room});
  let listing=await client.load();
  expect(listing.purchaseEnabled).toBe(true);
  const trailer=listing.properties.find(p=>p.cashPrice===7000);
  const ranch=listing.properties.find(p=>p.cashPrice===18000);
  const result=await client.buy(trailer,"solo-purchase-1");
  expect(result.money).toBe(23000);
  expect(room.money).toBe(23000);
  expect((await client.buy(trailer,"solo-purchase-1")).idempotentReplay).toBe(true);
  await expect(client.buy(trailer,"different-key")).rejects.toThrow("PROPERTY_ALREADY_OWNED");
  expect((await client.buy(ranch,"solo-purchase-2")).money).toBe(5000);
  listing=await client.load();
  expect(listing.totalCapacity).toBe(listing.publicCapacity+3);
  expect(listing.deeds).toHaveLength(2);
  expect((await store.applyEconomyTx({idempotencyKey:"spend-after-home",deltaMoney:-5001})).ok).toBe(false);
  const config=await store.getAccessibleGarageConfig("solo",trailer.garageId,{propertyId:trailer.id,buyable:true,enabled:true,capacity:1,allowedKinds:["car"]});
  expect(config.capacity).toBe(1);
  const car=await store.buyVehicle({playerId:"solo",modelId:"sedan",price:400,garageId:trailer.garageId,garageConfig:config,clientKey:"solo-car-buy",requestFingerprint:"test"});
  expect(car.ok).toBe(true);
  expect((await client.load()).deeds.find(d=>d.propertyId===trailer.id).used).toBe(1);
  const fresh=soloEconomy();
  expect(fresh.sessionHousing.deeds("solo")).toHaveLength(0);
});

test("normal memory dev guest can buy a deed and use its garage without SQL or a regular login",async()=>{
  const server=await createGameServer({host:"127.0.0.1",port:0,databaseUrl:"",devMode:true,trustProxy:false,
    serverVersion:{release:null},localDev:{docksidePlaytest:true},liveViceKeyStory:false,trafficCount:0,cpuSoftCapPct:101,cpuHardCapPct:101});
  try {
    const guest=await (await fetch(server.url+"/__dockside-playtest",{method:"POST"})).json();
    expect(guest.token).toBeTruthy();
    const playerId=guest.user.id;
    await server.store.applyEconomyTx({playerId,idempotencyKey:"fixture-cash",deltaMoney:15000,reason:"test"});
    const api=async(path,body,token=guest.token)=>{
      const response=await fetch(server.url+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
      return {status:response.status,value:await response.json()};
    };
    const catalog=(await api("/api/properties")).value;
    expect(catalog.purchaseEnabled).toBe(true);
    const p=catalog.properties.find(p=>p.cashPrice===7000);
    const request={regionId:p.regionId,propertyId:p.id,quoteVersion:p.quoteVersion,idempotencyKey:"guest-purchase-1"};
    const socket=new WebSocket(server.wsUrl+"?token="+encodeURIComponent(guest.token));
    const inbox=[];
    socket.onmessage=e=>inbox.push(JSON.parse(e.data));
    socket.onopen=()=>socket.send(JSON.stringify({type:C2S.JOIN,protocol:PROTOCOL_VERSION,regionId:p.regionId}));
    const waitFor=async read=>{
      for(let i=0;i<250 && !read();i++)await Bun.sleep(20);
      expect(read()).toBe(true);
    };
    await waitFor(()=>inbox.some(m=>m.type===S2C.WELCOME));
    const room=server.room,player=room.players.get(playerId);
    const property=[...room.propertiesByDoor.values()].find(d=>d.id===p.id);
    const door=room.doorsById.get(property.doorId);
    Object.assign(player,{x:door.x,z:door.z,elevY:door.elevY??0});
    socket.send(JSON.stringify({type:C2S.INTERIOR_ENTER,doorId:door.doorId}));
    const access=()=>inbox.findLast(m=>m.type===S2C.INTERIOR_STATE);
    await waitFor(()=>access()?.property?.access==="tour");
    const visitId=access().visitId;
    const receipt=await api("/api/properties/buy",request);
    expect(receipt.status).toBe(200);
    await waitFor(()=>access()?.property?.access==="owner");
    expect(access()).toMatchObject({visitId,propertyAccess:"owner",property:{id:p.id}});
    socket.close();
    expect(receipt.value.money).toBe(catalog.money-7000);
    expect((await api("/api/properties/buy",request)).value.idempotentReplay).toBe(true);
    expect((await api("/api/garages/home-access")).value.propertyIds).toContain(p.id);
    const garage=(await api("/api/vehicles")).value.garages.find(g=>g.id===p.garageId);
    expect(garage.hasAccess).toBe(true);
    expect(garage.free).toBe(1);
    const stranger=await (await fetch(server.url+"/__dockside-playtest",{method:"POST"})).json();
    expect((await api("/api/garages/home-access",null,stranger.token)).value.propertyIds).toEqual([]);
    expect((await api("/api/properties/buy",request,"invalid")).status).toBe(401);
  } finally {await server.stop();}
},30000);
