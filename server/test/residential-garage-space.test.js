import { expect,test } from "bun:test";
import { HOME_INTERIOR_PLANS } from "../../shared/home-interior-plans.js";
import { AZULEJO_INTERIOR } from "../../shared/azulejo-interior.js";
import { garageLocalCoordinates } from "../../shared/residential-garage-space.js";
import { projectResidentialGarageVehicles,residentialGarageCarCollider } from "../../shared/residential-garage-vehicles.js";
import { canPlayerMoveTo,DEFAULT_PLAYER_SPEC,vehicleObstacle } from "../../shared/player-physics.js";
import { createVisit } from "../../shared/interior-service.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";
import { GameRoom } from "../../shared/room.js";
import { createStore } from "../db/store.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { resolveBuildingParkingBays } from "../../shared/building-parking.js";
const plans={...HOME_INTERIOR_PLANS,mansion_azulejo:AZULEJO_INTERIOR};
const occupied=Object.entries(plans).filter(([,p])=>p.garageBays);
const contains=(poly,x,z)=>{
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[i],[u,v]=poly[j];
    if((b>z)!==(v>z)&&x<(u-a)*(z-b)/(v-b)+a)inside=!inside;
  }
  return inside;
};
const walk=(p,obstacles,radius)=>canPlayerMoveTo(p.x,p.z,obstacles,[],radius,undefined,{interior:true});
function reachable(plan,obstacles,spawn,radius){
  const step=.12,seen=new Set(),queue=[[0,0]],points=[];
  expect(walk(spawn,obstacles,radius)).toBe(true);
  for(let n=0;n<queue.length;n++){
    const [i,j]=queue[n],key=i+","+j;
    if(seen.has(key))continue;seen.add(key);
    const p={x:spawn.x+i*step,z:spawn.z+j*step};
    if(!walk(p,obstacles,radius))continue;
    // Room walls alone must contain the player; do not silently mask leaks.
    expect(plan.floors.some(f=>contains(f.polygon,p.x,p.z))).toBe(true);
    points.push(p);
    for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]])queue.push([i+u,j+v]);
  }
  return points;
}
function assertBothSides(points,mat,car,radius){
  const {halfW,halfD}=vehicleObstacle({spec:getVehicleSpec(car)});
  const sides=new Set();
  for(const p of points){
    const [x,z]=garageLocalCoordinates(mat,p.x,p.z);
    if(Math.abs(z)<.60){
      if(x<-halfW-radius&&x>-halfW-radius-.55)sides.add("left");
      if(x>halfW+radius&&x<halfW+radius+.55)sides.add("right");
    }
    if(Math.abs(x)<.60){
      if(z<-halfD-radius&&z>-halfD-radius-.55)sides.add("rear");
      if(z>halfD+radius&&z<halfD+radius+.55)sides.add("front");
    }
  }
  expect([...sides].sort()).toEqual(["front","left","rear","right"]);
}
for(const [type,plan] of occupied){
  test(type+" fits occupied bays with comfortable connected aisles and a clear garage arrival",()=>{
    expect(plan.garageMats).toHaveLength(plan.garageBays);
    // A stretch limousine exceeds the ordinary family car/SUV envelope.
    // Use it in every bay to stress both exterior sides and the center aisle.
    const cars=plan.garageMats.map((mat,i)=>({...mat,carId:"limousine",netId:i+1}));
    const visit=createVisit(type,"garage-qa",{viaGarage:true,garageParkedVehicles:cars});
    const comfortable=DEFAULT_PLAYER_SPEC.radius+.10;
    const points=reachable(plan,visit.obstacles,plan.garageSpawn,comfortable);
    for(const mat of plan.garageMats)assertBothSides(points,mat,"limousine",comfortable);
    const fromHouse=reachable(plan,visit.obstacles,plan.spawn,DEFAULT_PLAYER_SPEC.radius);
    expect(fromHouse.some(p=>Math.hypot(p.x-plan.garageSpawn.x,p.z-plan.garageSpawn.z)<.25)).toBe(true);
    for(const mat of plan.garageMats)assertBothSides(fromHouse,mat,"limousine",DEFAULT_PLAYER_SPEC.radius);
    expect(fromHouse.some(p=>Math.hypot(p.x-plan.exit.x,p.z-plan.exit.z)<plan.exit.radius)).toBe(true);
    // Verify no physical car overlaps with a solid rear utility fixture.
    for(const car of cars){
      const collider=residentialGarageCarCollider(car);
      expect(walk(car,visit.obstacles,DEFAULT_PLAYER_SPEC.radius)).toBe(false);
      expect(visit.obstacles).toContainEqual(collider);
    }
  });
}
test("projected garage cars keep bay order, paint, nose direction and rotated collision",()=>{
  const bays=[{x:0,z:0,width:3,length:6,heading:.35},{x:8,z:0,width:3,length:6,heading:.35}];
  const mats=HOME_INTERIOR_PLANS.buttonwood_bend.garageMats;
  const parked=projectResidentialGarageVehicles(bays,mats,[
    {netId:1,x:0,z:0,heading:.35+Math.PI,modelId:"limousine",colorHex:"#e34c60",state:VEHICLE_STATE.PARKED},
    {netId:2,x:8,z:0,heading:.35,modelId:"cargoVan",state:VEHICLE_STATE.PARKED},
    {netId:3,x:0,z:0,heading:.35,modelId:"cargoVan",driverNetId:4},
  ]);
  expect(parked.map(v=>v.netId)).toEqual([1,2]);
  expect(parked[0].heading).toBeCloseTo(mats[0].heading+Math.PI);
  expect(parked[0].colorHex).toBe("#e34c60");
  expect(residentialGarageCarCollider(parked[1])).toMatchObject({rotY:mats[1].heading,body:{offsetZ:0}});
});

test("placed Map 1 house sends its real parked cars and authoritative movement cannot walk through them",async()=>{
  const map=normalizeIslandMap(await Bun.file(new URL("../../data/island-maps/vice-key-1.json",import.meta.url)).json(),"vice-key-1");
  const staticLayout=buildIslandStaticLayout({map});
  const store=createStore();await store.init();
  const room=new GameRoom({store,map,...staticLayout,trafficCount:0});
  const sent=[];
  const {player}=await room.addPlayer({id:"garage-qa",username:"Garage QA",sendFn:s=>sent.push(JSON.parse(s))});
  try{
    const entry=[...room.homePropsByDoor.entries()].map(([doorId,property])=>({doorId,property,plan:plans[property.modelId]})).find(v=>v.plan?.garageBays>0);
    expect(entry).toBeDefined();
    const object=room.mapObjectsById.get(entry.property.placementId);
    const bays=resolveBuildingParkingBays(object,{map,property:entry.property});
    expect(bays.length).toBeGreaterThan(0);
    const car=room.vehicles.spawnVehicle({modelId:"cargoVan",colorHex:"#cf4260",x:bays[0].x,z:bays[0].z,heading:bays[0].heading});
    const door=room.doorsById.get(entry.doorId);Object.assign(player,{x:door.x,z:door.z,elevY:door.elevY??0});
    expect(room.handleInteriorEnter(player.id,door.doorId).ok).toBe(true);
    const msg=sent.findLast(m=>m.type==="interior_state");
    const preview=msg.garageParkedVehicles.find(v=>v.netId===car.netId);
    expect(preview).toMatchObject({carId:"cargoVan",colorHex:"#cf4260",x:entry.plan.garageMats[0].x,z:entry.plan.garageMats[0].z});
    expect(player.interior.obstacles).toContainEqual(residentialGarageCarCollider(preview));
    expect(walk(preview,player.interior.obstacles,DEFAULT_PLAYER_SPEC.radius)).toBe(false);
  }finally{await room.removePlayer(player.id);await store.close();}
});
