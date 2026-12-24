import {expect,test} from "bun:test";
import {PELICAN_BANK,PELICAN_BANK_ROOM,pelicanBankBody} from "../../shared/pelican-bank.js";
import {getAssetApproxSize} from "../../shared/building-footprints.js";
import {authoredBuildingAnchor,getBuildingPartColliders} from "../../shared/island-layout.js";
import {deriveDoors,interiorTypeForAnchor,interiorRoom,interiorColliders} from "../../shared/interiors.js";
import {canPlayerMoveTo} from "../../shared/player-physics.js";
import {createVisit} from "../../shared/interior-service.js";
import {GameRoom} from "../../shared/room.js";
import {createStore} from "../db/store.js";

const entry={id:"bank-test",source:"added",assetType:"house:pelicanBank",pos:[20,0,40],rotY:Math.PI*.38,scale:1.15,seed:15};
test("bank editor asset, shell bounds and door share a correctly rotated footprint",()=>{
  const sz=getAssetApproxSize(entry.assetType,entry.seed,entry.scale);
  const a=authoredBuildingAnchor(entry,sz);
  expect(sz.bodyParts).toEqual([pelicanBankBody(entry.scale)]);
  const [door]=deriveDoors([a]);
  expect(door.type).toBe("pelicanBank");
  const sin=Math.sin(a.rotY),cos=Math.cos(a.rotY);
  const dx=door.x-a.x,dz=door.z-a.z;
  expect(dx*cos-dz*sin).toBeCloseTo(0);
  expect(dx*sin+dz*cos).toBeCloseTo((PELICAN_BANK.offsetZ+PELICAN_BANK.depth/2)*entry.scale+1.15);
  const obstacles=getBuildingPartColliders(sz,a.x,a.z,a.rotY);
  expect(obstacles.every(c=>Number.isFinite(c.halfW)&&Number.isFinite(c.rotY))).toBe(true);
  expect(canPlayerMoveTo(door.x,door.z,obstacles,[],undefined,undefined,{interior:true})).toBe(true);
  expect(canPlayerMoveTo(a.x,a.z,obstacles,[],undefined,undefined,{interior:true})).toBe(false);
  expect(interiorTypeForAnchor({...a,interior:{enabled:false}})).toBeNull();
  expect(interiorTypeForAnchor({...a,presetKey:"donutShop",interior:{enabled:true,type:"pelicanBank"}})).not.toBe("pelicanBank");
});

test("bank's public preview and room geometry support normal movement without commerce",()=>{
  const plan=interiorRoom("pelicanBank");
  expect(plan).toBe(PELICAN_BANK_ROOM);
  expect(plan.width).toBeLessThan(PELICAN_BANK.width);
  expect(plan.depth).toBeLessThan(PELICAN_BANK.depth);
  const visit=createVisit("pelicanBank","bank");
  expect(visit.cast).toEqual([]);
  const obstacles=interiorColliders("pelicanBank");
  const walk=(x,z)=>canPlayerMoveTo(x,z,obstacles,[],undefined,undefined,{interior:true});
  expect(walk(plan.spawn.x,plan.spawn.z)).toBe(true);
  expect(walk(plan.exit.x,plan.exit.z)).toBe(true);
  for(const p of [...plan.counters,...plan.desks,...plan.waiting,...plan.storage,...plan.seats,...plan.tables])expect(walk(p.x,p.z)).toBe(false);
  // Test free-space connectivity using the actual plan, not hard-coded maneuvering
  // steps or authored map coordinates.
  const step=.15,seen=new Set(),queue=[[0,0]];
  for(let i=0;i<queue.length;i++){
    const [x,z]=queue[i],key=x+","+z;
    if(seen.has(key)||Math.abs(x)>95||Math.abs(z)>95)continue;
    seen.add(key);
    const localX=plan.spawn.x+x*step,localZ=plan.spawn.z+z*step;
    if(Math.abs(localX)>=plan.width/2||Math.abs(localZ)>=plan.depth/2||!walk(localX,localZ))continue;
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])queue.push([x+dx,z+dz]);
  }
  for(const side of [-1,1]){
    // Both rear room halves should have some reachable floor area.
    expect([...seen].some(key=>{
      const [i,j]=key.split(",").map(Number),x=plan.spawn.x+i*step,z=plan.spawn.z+j*step;
      return x*side>1&&z<-3.5&&walk(x,z);
    })).toBe(true);
  }
});

test("placed bank uses normal private interior enter and exit without touching account balances",async()=>{
  const store=createStore();await store.init();
  const anchor=authoredBuildingAnchor(entry);
  const room=new GameRoom({store,trafficCount:0,buildingAnchors:[anchor],colliders:[]});
  const door=room.doorsById.get("door:"+entry.id);
  const {player}=await room.addPlayer({id:"bank-visitor",username:"bank-visitor",sendFn:()=>{}});
  Object.assign(player,{x:door.x,z:door.z});
  const balance=player.money;
  expect(room.handleInteriorEnter(player.id,door.doorId).ok).toBe(true);
  expect(player.interior.type).toBe("pelicanBank");
  const visit=player.interior;
  Object.assign(visit.position,PELICAN_BANK_ROOM.exit);
  expect(room.handleInteriorExit(player.id,visit.visitId).ok).toBe(true);
  expect(player.x).toBeCloseTo(door.x);
  expect(player.z).toBeCloseTo(door.z);
  expect(player.money).toBe(balance);
});
