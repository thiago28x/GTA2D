import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";
import { AMBIENT_BOAT_MODELS } from "../../shared/boat-traffic.js";
import { createBoatNavigator } from "../../shared/boat-navigation.js";
import { validateIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout, StaticColliderGrid } from "../../shared/island-layout.js";
import { getPierDefs, isOnLandOrBridge, registerStaticPierCollisionMap } from "../../shared/island-math.js";
import { NpcManager } from "../../shared/npc-manager.js";
import { PLAYER_MODE, VEHICLE_STATE } from "../../shared/protocol.js";
import { getSeatedVehicleConfig } from "../../shared/rider-config.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";

const dist = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const active = registry => [...registry.vehicles.values()].filter(v =>
  v.spec.category === "watercraft" && v.state === VEHICLE_STATE.TRAFFIC);
const pier = (id,x,z,rotY,deleted=false) => ({
  id,name:id,source:"added",assetType:"pier:medium",pos:[x,0,z],rotY,scale:1,deleted,
});
const fixture = () => ({
  regionId:"boat-test",
  terrain:{ polygon:[[-14,-36],[14,-36],[14,36],[-14,36]], authoredOnly:true, halfLen:65, bridgeExtent:70 },
  roads:{ paths:[] },
  objects:[pier("north",0,-40,Math.PI),pier("south",0,40,0),pier("east",18,0,Math.PI/2),
    pier("west",-18,0,-Math.PI/2),pier("deleted",35,50,0,true)],
});
const makeRegistry = (map=fixture(),seed=2027,trafficCount=1) => {
  registerStaticPierCollisionMap(map);
  return new VehicleRegistry({ map, seed, trafficCount, parkedVehicles:[] });
};
const step = (r,n,players=new Map()) => { for(let i=0;i<n;i++) r.step(.05,i,players); };
const load = id => validateIslandMap(JSON.parse(readFileSync(
  new URL(`../../data/island-maps/${id}.json`,import.meta.url))),id).map;

test("uses the authored piers, excludes deleted piers, and navigates around intervening land",()=>{
  const map = fixture(), nav = createBoatNavigator(map);
  expect(nav.destinations.map(p=>p.id)).toEqual(getPierDefs(map,true).map(p=>p.id));
  const a = nav.destinations[0].points[0], b = nav.destinations[1];
  expect(nav.clearLeg(a,b.points[0])).toBe(false);
  const path = nav.trip(a,b);
  expect(path.length).toBeGreaterThan(2);
  expect(path[0]).toEqual(a);
  expect(path.at(-1).id).toBe(b.id);
  for (let i=1;i<path.length;i++) {
    expect(nav.clearLeg(path[i-1],path[i])).toBe(true);
    for(let j=0;j<=20;j++) {
      const t=j/20,a=path[i-1],b=path[i];
      expect(isOnLandOrBridge(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,0,map)).toBe(false);
    }
  }
  const edited = fixture();
  edited.objects.splice(0,1,pier("new",8,-41,Math.PI+.4));
  const updated = createBoatNavigator(edited);
  expect(updated.destinations.some(x=>x.id==="north")).toBe(false);
  expect(updated.destinations.some(x=>x.id==="new")).toBe(true);
});

test("boats reach multiple randomly chosen docks, keep varied hulls, and don't run without two usable piers",()=>{
  const r = makeRegistry();
  const visited = new Set();
  for (let i=0;i<12000;i++) {
    r.boatTraffic.step(r,.05,i,[]);
    for(const s of r.boatTraffic.slots) if(s.atPier) visited.add(s.atPier);
  }
  expect(visited.size).toBe(4);
  expect(active(r)).toHaveLength(6);
  const models = new Set();
  for (const seed of [7,42,100,2027]) {
    const a = makeRegistry(fixture(),seed).boatTraffic.slots;
    const b = makeRegistry(fixture(),seed).boatTraffic.slots;
    expect(a.map(s=>s.modelId)).toEqual(b.map(s=>s.modelId));
    for (const s of a) models.add(s.modelId);
  }
  expect(models.size).toBe(AMBIENT_BOAT_MODELS.length);
  expect(makeRegistry(fixture(),2027,0).boatTraffic.slots).toHaveLength(0);
  const onePier = fixture(); onePier.objects.splice(1);
  expect(makeRegistry(onePier).boatTraffic.slots).toHaveLength(0);
});

test("a stopped boat yields, recovers without teleporting in sight, and remains player controlled after boarding",()=>{
  const r=makeRegistry();
  step(r,260);
  const first=active(r).find(v=>v.speed>3);
  expect(first).toBeDefined();
  const slot=r.boatTraffic.slots.find(s=>s.id===first.netId);
  const blocker=r.spawnVehicle({ modelId:"speedboat",
    x:first.x+Math.sin(first.heading)*5.2,z:first.z+Math.cos(first.heading)*5.2 });
  const observer={ id:"watch", x:first.x+12,z:first.z,mode:PLAYER_MODE.IN_VEHICLE };
  const viewers=new Map([[observer.id,observer]]);
  step(r,25,viewers);
  expect(first.speed).toBeLessThan(.6);
  expect(dist(first,blocker)).toBeGreaterThan(first.spec.radius+blocker.spec.radius);
  const before={x:first.x,z:first.z};
  step(r,200,viewers);
  expect(r.get(first.netId)).toBe(first);
  expect(r.get(blocker.netId)).toBe(blocker);
  expect(dist(first,before)).toBeGreaterThan(3);
  r.removeVehicle(blocker.netId);
  const player={id:"captain",netId:17,x:first.x,z:first.z,vehicleId:null,mode:PLAYER_MODE.SWIMMING};
  expect(r.enterVehicle(first.netId,player,600).ok).toBe(true);
  const stopped={x:first.x,z:first.z};
  step(r,200,new Map([[player.id,player]]));
  expect(first.state).toBe(VEHICLE_STATE.DRIVEN);
  expect(dist(stopped,first)).toBe(0);
  expect(slot.id).toBe(first.netId);
  expect(active(r)).toHaveLength(5);
});

test("a visible abandoned hull is not recycled; pilots work on a traffic boat, not a moored boat",()=>{
  const r=makeRegistry();
  step(r,240);
  const [first]=active(r);
  first.state=VEHICLE_STATE.PARKED; first.speed=0;
  const pos={x:first.x,z:first.z};
  const observer={x:first.x+9,z:first.z,mode:PLAYER_MODE.SWIMMING};
  step(r,520,new Map([["watch",observer]]));
  expect(r.get(first.netId)).toBe(first);
  expect(dist(pos,first)).toBe(0);
  step(r,700);
  expect(r.get(first.netId)).toBeNull();
  expect(active(r)).toHaveLength(6);
  const carId="airboat", spec=getVehicleSpec(carId);
  const visible={id:1,x:15,z:16,heading:0,netState:"traffic",speed:6,spec,carId};
  const moored={...visible,id:2,netState:"parked"};
  const people=new NpcManager({drivableVehicles:[visible,moored]});
  people.syncDrivers();
  expect(getSeatedVehicleConfig(visible)?.poseActive).toBe("sit_speedboat");
  expect(people.trafficDrivers.has(visible.id)).toBe(true);
  expect(people.trafficDrivers.has(moored.id)).toBe(false);
  people.notifyVehicleStolen(visible.id);
  expect(people.npcs).toHaveLength(0);
});

test("the real Vice Key room publishes one edition of the same moving boat to two players",async()=>{
  const id="vice-key-1",map=load(id);
  registerStaticPierCollisionMap(map);
  const layout=buildIslandStaticLayout({map});
  const room=new GameRoom({regionId:id,map,store:createStore(),trafficCount:1,
    parkedVehicles:layout.initialParkedVehicles,buildingAnchors:layout.buildingAnchors,colliders:layout.colliders});
  try {
    const boatTraffic=room.vehicles.boatTraffic;
    expect(boatTraffic.navigator.destinations.length).toBeGreaterThan(3);
    const all=getPierDefs(map,true);
    expect(boatTraffic.navigator.destinations.every(({id})=>all.some(p=>p.id===id))).toBe(true);
    for (let i=0;i<3000 && !active(room.vehicles).length;i++) boatTraffic.step(room.vehicles,.05,i,[]);
    const [boat]=active(room.vehicles);
    expect(boat).toBeDefined();
    const both=await Promise.all(["a","b"].map(name=>room.addPlayer({id:name,username:name})));
    for(const {player} of both) {
      player.x=boat.x+Math.cos(boat.heading)*12; player.z=boat.z-Math.sin(boat.heading)*12;
      room.grid.upsert(player.id,player.x,player.z);
    }
    const packet=id=>room.buildSnapshotFor(id).snapshot.vehicles.find(v=>v.n===boat.netId);
    const first=packet("a");
    expect(first).toEqual(packet("b"));
    for(let i=0;i<28;i++) room.step(.05);
    const second=packet("a");
    expect(second).toEqual(packet("b"));
    expect(dist(first,second)).toBeGreaterThan(1);
    expect(second).toMatchObject({st:VEHICLE_STATE.TRAFFIC,d:0});
  } finally { room.stop(); }
});

test("Mangrove approaches and routes keep out of the reserved Sawgrass Cut seaplane lane",()=>{
  const map=load("mangrove-bay-2");
  registerStaticPierCollisionMap(map);
  const layout=buildIslandStaticLayout({map});
  const nav=createBoatNavigator(map,layout.initialParkedVehicles,layout.colliders);
  expect(nav.clear(69,134)).toBe(false);
  const [first,...rest]=nav.destinations;
  const reachable=rest.map(p=>nav.trip(first.points[0],p)).filter(Boolean);
  expect(reachable.length).toBeGreaterThan(1);
  for(const path of reachable) for(let i=1;i<path.length;i++) {
    expect(nav.clearLeg(path[i-1],path[i])).toBe(true);
  }
});
