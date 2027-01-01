import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {GameRoom} from "../../shared/room.js";
import {createStore} from "../db/store.js";
import {REGIONS} from "../../shared/regions.js";
import {normalizeIslandMap,validateIslandMap} from "../../shared/island-map-schema.js";
import {buildIslandStaticLayout} from "../../shared/island-layout.js";
import {createBoatClearance} from "../../shared/boat-navigation.js";
import {pirateChestId,pirateGang} from "../../shared/pirate-authoring.js";
import {dryPirateChest} from "../../shared/pirate-placement.js";
import {PLAYER_MODE,VEHICLE_STATE} from "../../shared/protocol.js";
import {createLoadout} from "../../shared/weapons.js";

const island=[[ -20,-22 ],[20,-22],[20,22],[-20,22]];
const id="vice-key-1";
function fixture() {
  return normalizeIslandMap({version:2,regionId:id,objects:[],terrain:{
    polygon:island,authoredOnly:true,halfLen:60,bridgeExtent:60,
    islets:[[[[92,55],[112,55],[112,74],[92,74]]]],
  },roads:{paths:[]},pirates:{
    gang:{name:"Test Wake",weapon:"revolver"},
    zones:[{id:"test-zone",x:60,z:0,radius:74,chance:.60,crew:2,cooldown:120}],
    chests:[{id:"hidden-case",x:102,z:64,itemId:"doubloon"}],
  }},id);
}
async function setup(){
  const store=createStore(),map=fixture(),room=new GameRoom({regionId:id,map,store,trafficCount:0});
  const {player:p}=await room.addPlayer({id:"captain",username:"Captain"});
  const {player:q}=await room.addPlayer({id:"witness",username:"Witness"});
  room.pirates.rng=()=>.05;
  const boat=room.vehicles.spawnVehicle({modelId:"speedboat",x:60,z:0,state:VEHICLE_STATE.DRIVEN});
  boat.driverId=p.id;p.vehicleId=boat.netId;p.mode=PLAYER_MODE.IN_VEHICLE;p.x=60;p.z=0;
  q.x=0;q.z=0;
  return {room,store,p,q,boat,map};
}
const steps=(room,seconds)=>{for(let i=0;i<seconds*10;i++)room.pirates.step(.1);};

test("every authored zone is navigable and each placed chest round-trips on dry ground",()=>{
  const names=new Set();
  for(const region of REGIONS){
    const raw=JSON.parse(readFileSync(new URL(`../../data/island-maps/${region.id}.json`,import.meta.url)));
    const check=validateIslandMap(raw,region.id);
    expect(check.errors??[]).toEqual([]);
    const map=check.map, data=map.pirates;
    const layout=buildIslandStaticLayout({map});
    const nav=createBoatClearance(map,layout.initialParkedVehicles,layout.colliders);
    expect(data.zones.some(z=>z.enabled!==false&&z.chance>0)).toBe(true);
    for(const z of data.zones)if(z.enabled!==false)expect(nav.clear(z.x,z.z)).toBe(true);
    for(const c of data.chests)expect(dryPirateChest(c,map)).toBe(true);
    expect(normalizeIslandMap(map,region.id).pirates).toEqual(data);
    names.add(pirateGang(region.id,data).name);
  }
  expect(names.size).toBe(REGIONS.length);
  const edited=fixture();
  edited.pirates.enabled=false;edited.pirates.zones[0].enabled=false;
  expect(normalizeIslandMap(edited).pirates).toEqual(edited.pirates);
  expect(validateIslandMap({...edited,pirates:{...edited.pirates,zones:[
    ...edited.pirates.zones,{...edited.pirates.zones[0],radius:8},
  ]}}).ok).toBe(false);
});

test("startup patrols become a warned pursuit then return without despawning",async()=>{
  const {room,p,q,boat}=await setup();
  try{
    const hp=boat.damage.hp;
    const initial=room.buildSnapshotFor(p.id).snapshot.pirates.boats;
    const ids=initial.map(b=>b.id).sort();
    expect(ids).toHaveLength(2);
    expect(initial.every(b=>b.phase==="patrol"&&b.owner===null)).toBe(true);
    steps(room,2);
    const warned=room.buildSnapshotFor(p.id).snapshot.pirates;
    expect(warned.phase).toBe("warning");
    expect(warned.boats.map(b=>b.id).sort()).toEqual(ids);
    expect(warned.boats.some(b=>b.phase==="warning"&&b.owner===p.netId)).toBe(true);
    expect(boat.damage.hp).toBe(hp);
    expect(room.buildSnapshotFor(q.id).snapshot.pirates?.phase).toBeUndefined();
    steps(room,18);
    expect(boat.damage.hp).toBeLessThan(hp);
    expect(boat.damage.hp).toBeGreaterThanOrEqual(hp-boat.damage.maxHp*.26);
    expect(q.law.hp).toBe(100);
    p.vehicleId=null;p.mode=PLAYER_MODE.ON_FOOT;p.x=0;p.z=0;
    steps(room,6);
    expect([...room.pirates.boats.keys()].sort()).toEqual(ids);
    expect([...room.pirates.boats.values()].every(b=>!b.encounter)).toBe(true);
    expect(room.pirates.encounters.size).toBe(0);
    p.x=boat.x;p.z=boat.z;p.vehicleId=boat.netId;p.mode=PLAYER_MODE.IN_VEHICLE;
    steps(room,12);expect(room.pirates.encounters.size).toBe(0);
    expect([...room.pirates.boats.keys()].sort()).toEqual(ids);
    expect([...room.pirates.boats.values()].every(b=>room.pirates.navigator().clear(b.x,b.z))).toBe(true);
  }finally{await room.stop();}
});

test("patrol combat pays once and its slot refills offscreen without duplicates",async()=>{
  const {room,store,p,q,boat}=await setup();
  try{
    const nope=await room.handlePickupClaim(p.id,pirateChestId(id,"hidden-case"));
    expect(nope.ok).toBe(false);
    const pirate=[...room.pirates.boats.values()].find(b=>b.weapon==="revolver");
    expect(pirate).toBeDefined();
    expect(pirate.encounter).toBeNull();
    p.loadout=createLoadout({owned:["pistol"],seed:1});
    for(let i=0;i<15&&!pirate.down;i++){
      room.combat.time+=180;
      expect(room.handleAttack(p.id,{weaponId:"pistol",heading:Math.atan2(pirate.x-p.x,pirate.z-p.z)})).toBe(true);
    }
    expect(pirate.down).toBe(true);
    expect(p.law.stars).toBe(0);
    const drop=[...room.pirates.drops.values()].find(d=>d.weaponId==="revolver");
    expect(drop).toBeDefined();
    expect(room.buildSnapshotFor(q.id).snapshot.pirates?.drops??[]).toEqual([]);
    q.x=drop.x;q.z=drop.z;q.mode=PLAYER_MODE.SWIMMING;
    expect((await room.handlePickupClaim(q.id,drop.id)).ok).toBe(false);

    p.x=boat.x=drop.x;p.z=boat.z=drop.z;boat.speed=6;
    expect((await room.handlePickupClaim(p.id,drop.id)).ok).toBe(false);
    boat.speed=0;
    const attempts=await Promise.all([room.handlePickupClaim(p.id,drop.id),room.handlePickupClaim(p.id,drop.id)]);
    expect(attempts.filter(a=>a.ok)).toHaveLength(1);
    expect(p.loadout.weapons.revolver).toBeDefined();
    expect(await store.getInventory(p.id)).toContainEqual({itemId:"weapon:revolver",quantity:1});

    p.x=102;p.z=64;p.vehicleId=null;p.mode=PLAYER_MODE.ON_FOOT;p.lastPirateClaimAt=0;
    const chestId=pirateChestId(id,"hidden-case");
    expect((await room.handlePickupClaim(p.id,chestId)).ok).toBe(true);
    expect((await room.handlePickupClaim(p.id,chestId)).code).toBe("ALREADY_COLLECTED");
    expect(await store.getInventory(p.id)).toContainEqual({itemId:"doubloon",quantity:1});
    expect(await store.getPlayerFlags(p.id,"pirate-chest:")).toContain(chestId);
    expect(room.buildSnapshotFor(p.id).snapshot.pirates.chests[0][4]).toBe(1);

    const slot=pirate.slot;
    // Watch the wreck and hold near its patrol water past refill time.
    p.x=q.x=60;p.z=q.z=0;p.mode=q.mode=PLAYER_MODE.ON_FOOT;
    room.grid.upsert(p.id,p.x,p.z);room.grid.upsert(q.id,q.x,q.z);
    steps(room,65);
    expect(room.pirates.boats.has(pirate.id)).toBe(false);
    expect(slot.boat).toBeNull();
    p.x=q.x=-235;p.z=q.z=-50;
    room.grid.upsert(p.id,p.x,p.z);room.grid.upsert(q.id,q.x,q.z);
    steps(room,6);
    expect(slot.boat?.id).toBeDefined();
    expect(slot.boat.id).not.toBe(pirate.id);
    steps(room,50);
    expect(room.pirates.boats.size).toBe(2);
    expect(room.pirates.grid.size).toBe(2);
  }finally{await room.stop();}
});
