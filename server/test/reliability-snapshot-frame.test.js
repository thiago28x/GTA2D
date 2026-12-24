import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {GameRoom} from "../world/room.js";
import {S2C,VEHICLE_STATE} from "../../shared/protocol.js";
import {createSnapshotFrame,encodeRoomSnapshot} from "../../shared/room-snapshot-frame.js";

function tracks(player){
  return {knownPlayerNetIds:new Map(player.knownPlayerNetIds),knownVehicleNetIds:new Set(player.knownVehicleNetIds),
    nearbyVehicleNetIds:new Set(player.nearbyVehicleNetIds),parkedTicks:new Map(player.parkedTicks),
    nextPoliceTick:player.nextPoliceTick,sawSidearmDrops:player.sawSidearmDrops};
}
function comparable(built){const {serverTime,...snapshot}=built.snapshot;return {...built,snapshot};}

test("frame cache preserves ordered per-viewer snapshot contents, visibility and private story vehicles",async()=>{
  const store=createStore({databaseUrl:""}),room=new GameRoom({store,trafficCount:0});
  for(let i=0;i<10;i++){
    const {player}=await room.addPlayer({id:"p"+i,username:"Player "+i});
    Object.assign(player,{x:i===9?1000:i*2,z:0,money:500+i});
    if(i===3)player.interior={roomId:"private"};
    room.grid.upsert(player.id,player.x,player.z);
  }
  // Deliberately interleave distant, nearby and hidden NPCs in source order.
  room.police.people.npcs=Array.from({length:100},(_,i)=>({
    id:"npc"+i,x:i%3===0?500:i%30,z:i%5===0?70:0,
    heading:0,animPhase:0,presetId:"beach_surfer",pose:"idle",routineId:"stroll",
    companionHidden:i===4,dispatched:i===8,
  }));
  room.police.fallenResponders=[{id:"fallen",x:3,z:0,heading:0,animPhase:0,pose:"idle",presetId:"beach_surfer",dead:true}];
  const v=room.vehicles.spawnVehicle({modelId:"redHatchback",x:1,z:0,state:VEHICLE_STATE.COASTING});
  const privateCar=room.vehicles.spawnVehicle({modelId:"redHatchback",x:1,z:2,state:VEHICLE_STATE.COASTING});
  privateCar.storyVehicleOwner="p0";
  let calls=0;
  const serialize=room.vehicles.serializeHot.bind(room.vehicles);
  room.vehicles.serializeHot=car=>{calls++;return serialize(car);};
  const viewers=[...room.players.values()].filter(p=>!p.interior);
  const saved=new Map(viewers.map(p=>[p.id,tracks(p)]));
  const before=viewers.map(p=>comparable(room.buildSnapshotFor(p.id)));
  const baselineCalls=calls;
  for(const p of viewers)Object.assign(p,saved.get(p.id));
  calls=0;
  const frame=createSnapshotFrame(viewers.length);
  const after=viewers.map(p=>comparable(room.buildSnapshotFor(p.id,frame)));
  expect(after).toEqual(before);
  expect(calls).toBe(2);
  expect(baselineCalls).toBeGreaterThan(calls);
  expect(frame.police.people.grid).toBeTruthy();
  expect(frame.denseViewers.has("p0")).toBe(true);
  expect(frame.denseViewers.has("p9")).toBe(false);
  for(const built of after)expect(JSON.parse(encodeRoomSnapshot(built.snapshot,frame))).toEqual(JSON.parse(JSON.stringify(built.snapshot)));
  const p0=after[0].snapshot,p1=after[1].snapshot;
  expect(p0.vehicles.map(row=>row.n)).toContain(privateCar.netId);
  expect(p1.vehicles.map(row=>row.n)).not.toContain(privateCar.netId);
  expect(p1.players.map(row=>row.id)).not.toContain("p3");
  expect(p1.police.people.map(row=>row[0])).not.toContain("npc4");
  expect(p1.police.people.map(row=>row[0])).not.toContain("npc8");
  expect(p1.police.people.at(-1)[0]).toBe("fallen");
  // Frame lifetime is one broadcast only; motion in the next frame appears.
  v.x=5;room.vehicles.grid.upsert(v.netId,v.x,v.z);
  const next=room.buildSnapshotFor("p0",createSnapshotFrame());
  expect(next.snapshot.vehicles.find(row=>row.n===v.netId).x).toBe(5);
});

test("permanently destroyed vehicle ids release server metadata without dropping removal packet",async()=>{
  const room=new GameRoom({store:createStore({databaseUrl:""}),trafficCount:0});
  const {player}=await room.addPlayer({id:"p",username:"P"});
  const car=room.vehicles.spawnVehicle({modelId:"redHatchback",x:player.x,z:player.z});
  room.buildSnapshotFor(player.id);
  expect(player.knownVehicleNetIds.has(car.netId)).toBe(true);
  expect(player.nearbyVehicleNetIds.has(car.netId)).toBe(true);
  // Vehicle leaves the interest area but still exists.
  car.x+=10000;room.vehicles.grid.upsert(car.netId,car.x,car.z);
  expect(room.buildSnapshotFor(player.id).snapshot.removedVehicles).toContain(car.netId);
  expect(player.knownVehicleNetIds.has(car.netId)).toBe(true);
  room.vehicles.removeVehicle(car.netId);
  expect(player.knownVehicleNetIds.has(car.netId)).toBe(false);
  // A destruction within interest still emits the ordinary removal packet.
  const next=room.vehicles.spawnVehicle({modelId:"redHatchback",x:player.x,z:player.z});
  room.buildSnapshotFor(player.id);
  room.vehicles.removeVehicle(next.netId);
  expect(player.knownVehicleNetIds.has(next.netId)).toBe(false);
  expect(room.buildSnapshotFor(player.id).snapshot.removedVehicles).toContain(next.netId);
});


test("shared row encoder preserves omission, Unicode escaping and future scalar fields",()=>{
  const frame=createSnapshotFrame(10);
  const strange=String.fromCharCode(34,92,10)+"😀";
  const row={id:strange,x:5,optional:undefined};
  const snap={type:"snapshot",police:{units:[row],people:undefined},players:[row],vehicles:[],
    future:{raw:strange},missing:undefined,self:{money:42}};
  expect(JSON.parse(encodeRoomSnapshot(snap,frame))).toEqual(JSON.parse(JSON.stringify(snap)));
});

test("home and date visitors get no stale exterior routine snapshots",async()=>{
  const room=new GameRoom({store:createStore({databaseUrl:""}),trafficCount:0});
  const outsideWire=[], homeWire=[], dateWire=[];
  const rooms=[null,{roomId:"owned-home",type:"ranch"},{roomId:"date-table",type:"diner"}];
  for(const [i,out] of [outsideWire,homeWire,dateWire].entries()){
    const {player}=await room.addPlayer({id:"viewer"+i,username:"Viewer "+i});
    player.sendFn=m=>out.push(JSON.parse(m));
    player.x=0;player.z=0;player.interior=rooms[i];
    room.grid.upsert(player.id,player.x,player.z);
  }
  room.police.people.npcs=[{id:"town-lantern",presetId:"dock_worker",x:1,z:1,heading:0,pose:"life:lantern",animPhase:3,
    routineId:"stroll"}];
  room.broadcastSnapshots();
  expect(outsideWire.find(m=>m.type===S2C.SNAPSHOT)?.police.people[0][5]).toBe("life:lantern");
  expect(homeWire).toHaveLength(0);
  expect(dateWire).toHaveLength(0);
});
