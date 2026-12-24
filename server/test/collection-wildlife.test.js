import { expect,test } from "bun:test";
import { COLLECTION_BIRDS,COLLECTION_FISH,WILDLIFE_COLLECTION_ITEMS } from "../../shared/collection-wildlife-catalog.js";
import { createCollectionWildlife,FISH_CAST_MS,FISH_WINDOW_MS } from "../../shared/collection-wildlife.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { collectionBirdMotion } from "../../shared/collection-bird-motion.js";
import { canPlayerMoveTo,isPlayerInWater } from "../../shared/player-physics.js";

const map=normalizeIslandMap(await Bun.file(new URL("../../data/island-maps/vice-key-1.json",import.meta.url)).json(),"vice-key-1");
const {colliders}=buildIslandStaticLayout({map});
const wildlife=createCollectionWildlife(map,{colliders,random:()=>.95});
const snapshot=wildlife.snapshot(),foot={mode:"foot",id:"collection-qa"};

test("actual Vice Key field guide has reachable representatives of all species and no photo/fish floor spawns",()=>{
  const ids=new Set();
  for(let hour=0;hour<24;hour++)for(const b of wildlife.birds((hour+.2)/24))ids.add(b.speciesId);
  expect([...ids].sort()).toEqual(Object.keys(COLLECTION_BIRDS).sort());
  for(const [id,b] of Object.entries(COLLECTION_BIRDS)){
    const start=b.hours[0],time=(start+.2)/24;
    const birds=wildlife.birds(time).filter(b=>b.speciesId===id);
    let eligible=null;
    for(const bird of birds)for(let i=0;i<12;i++){
      const dir=i*Math.PI/6,x=bird.x+3*Math.sin(dir),z=bird.z+3*Math.cos(dir);
      const player={...foot,id:"observer:"+id,x,z,heading:Math.atan2(bird.x-x,bird.z-z)};
      if(!isPlayerInWater(x,z,.42,map)&&canPlayerMoveTo(x,z,colliders,[],.42,undefined,{map})&&wildlife.photoTarget(bird.id,player,time,10000))eligible=bird;
    }
    expect(eligible,id).not.toBeNull();
    const item=WILDLIFE_COLLECTION_ITEMS["birdPhoto-"+id];
    expect(item.spawn).toBeNull();
    expect(item.sinks[0]).toMatchObject({id:"researcher",kind:"donation"});
  }
  expect(Object.keys(COLLECTION_FISH).length).toBeGreaterThanOrEqual(12);
  expect(new Set(snapshot.fishingSpots.map(p=>p.habitat))).toEqual(new Set(["pier","shore","backwater"]));
  for(const spot of snapshot.fishingSpots){
    expect(isPlayerInWater(spot.x,spot.z,.42,map)).toBe(false);
    expect(isPlayerInWater(spot.waterX,spot.waterZ,0,map)).toBe(true);
  }
});
test("authoritative photography rejects wrong time, direction, range, indoor and unknown targets",()=>{
  const time=12/24,b=wildlife.birds(time)[0];
  const p={...foot,id:"photo-authority",x:b.x-2,z:b.z,heading:Math.PI/2};
  expect(wildlife.photoTarget(b.id,p,time,1000)).toMatchObject({itemId:b.itemId});
  expect(wildlife.photoTarget(b.id,{...p,heading:-Math.PI/2},time,3000)).toBeNull();
  expect(wildlife.photoTarget(b.id,{...p,x:b.x-99},time,3000)).toBeNull();
  expect(wildlife.photoTarget(b.id,{...p,interior:{}},time,3000)).toBeNull();
  expect(wildlife.photoTarget(b.id,p,2/24,3000)).toBeNull();
  expect(wildlife.photoTarget("bird:spoofed",p,time,3000)).toBeNull();
});
test("real fishing site requires cast duration and same-player token and conserves idempotency",()=>{
  const site=snapshot.fishingSpots.find(s=>s.habitat==="pier");
  const p={...foot,id:"fisher",x:site.x,z:site.z,heading:site.heading};
  expect(wildlife.startFishing({...p,x:site.x+99},site.id,0).ok).toBe(false);
  const cast=wildlife.startFishing(p,site.id,1000);
  expect(cast.ok).toBe(true);
  expect(wildlife.startFishing(p,site.id,1001).token).toBe(cast.token);
  expect(wildlife.finishFishing(p,cast.token,2000)).toMatchObject({ok:false,code:"WAIT"});
  expect(wildlife.finishFishing({...p,id:"stranger"},cast.token,5000).ok).toBe(false);
  expect(wildlife.finishFishing({...p,x:p.x+5},cast.token,5000).ok).toBe(false);
  const caught=wildlife.finishFishing(p,cast.token,1000+FISH_CAST_MS);
  expect(caught).toMatchObject({ok:true,nonce:cast.token,itemId:expect.stringMatching(/^fish-/)});
  expect(wildlife.finishFishing(p,cast.token,1000+FISH_CAST_MS+100)).toEqual(caught);
  expect(wildlife.startFishing(p,site.id,1000+FISH_CAST_MS+200).ok).toBe(false);
  expect(wildlife.finishFishing(p,cast.token,1000+FISH_CAST_MS+FISH_WINDOW_MS+1).ok).toBe(false);
});


test("every bird walks or hops on its vetted lane and photographic authority follows the moving subject",()=>{
  const moved=new Set();
  for(const bird of snapshot.birds){
    const poses=Array.from({length:81},(_,i)=>collectionBirdMotion(bird,i*150));
    expect(bird.path.length,bird.id).toBeGreaterThan(1);
    expect(poses.some(p=>p.gait===1),bird.id).toBe(true);
    expect(poses.some(p=>p.peck>.3),bird.id).toBe(true);
    expect(poses.some(p=>Math.hypot(p.x-bird.x,p.z-bird.z)>.45),bird.id).toBe(true);
    expect(poses.every(p=>[p.x,p.y,p.z,p.heading].every(Number.isFinite)&&!isPlayerInWater(p.x,p.z,.3,map)),bird.id).toBe(true);
    if(COLLECTION_BIRDS[bird.speciesId].shape==="songbird")expect(poses.some(p=>p.hop>.06),bird.id).toBe(true);
    moved.add(bird.speciesId);
  }
  expect(moved.size).toBe(Object.keys(COLLECTION_BIRDS).length);
  const bird=snapshot.birds.find(b=>b.habitat==="coast"),time=12/24,ms=2600,pose=collectionBirdMotion(bird,ms);
  const p={...foot,id:"moving-photo",x:pose.x-2,z:pose.z,heading:Math.PI/2};
  expect(wildlife.photoTarget(bird.id,p,time,8000,ms)).toMatchObject({x:pose.x,z:pose.z,itemId:bird.itemId});
});
