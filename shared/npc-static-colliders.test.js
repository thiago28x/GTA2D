import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { normalizeIslandMap } from "./island-map-schema.js";
import { buildIslandStaticLayout } from "./island-layout.js";
import { NpcManager, resolveNpcCollisions } from "./npc-manager.js";
import { registerStaticColliders, staticColliderCandidates } from "./static-collider-index.js";

function random(seed=6284) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

test("authored NPC collision index matches linear push-outs and every seeded NPC state",()=>{
  const rng=random(), dir=new URL("../data/island-maps/",import.meta.url);
  let maps=0,points=0,ticks=0,active=0;
  for(const file of fs.readdirSync(dir).filter(f=>f.endsWith(".json")&&f!=="regions-status.json")){
    const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL(file,dir),"utf8")));
    const linear=buildIslandStaticLayout({map}).colliders;
    const indexed=registerStaticColliders([...linear]);
    if(!linear.length)continue;
    maps++;
    if(staticColliderCandidates(indexed,0,0,.42)!==null)active++;
    for(let i=0;i<5000;i++){
      const c=linear[i%linear.length],r=.2+rng()*2.8;
      const x=i%3===0?rng()*600-300:c.x+(rng()-.5)*(c.halfW+6)*2;
      const z=i%3===0?rng()*240-120:c.z+(rng()-.5)*(c.halfD+6)*2;
      assert.deepEqual(resolveNpcCollisions(x,z,indexed,r),resolveNpcCollisions(x,z,linear,r));points++;
    }
    const make=colliders=>{
      const m=new NpcManager({map,colliders,seed:2027});
      m.spawnDefaultPopulation({drivers:0});m.spawnBeachPopulation();return m;
    };
    const a=make(linear),b=make(indexed);
    for(let tick=0;tick<300;tick++){
      const args={players:[{x:-30+tick*.1,z:12,heading:0,isInVehicle:false}]};
      if(tick===150){a.syncNightWorkers(true);b.syncNightWorkers(true);}
      a.update(.05,args);b.update(.05,args);
      assert.deepEqual(a.npcs,b.npcs);ticks++;
    }
  }
  assert.ok(maps>=10 && active>=5);
  assert.equal(points,maps*5000);
  assert.equal(ticks,maps*300);
});

test("NPC push crosses cells without revisiting earlier colliders and ignores small props",()=>{
  const linear=Array.from({length:80},(_,i)=>({x:100+i,z:100,halfW:.3,halfD:.3}));
  linear[0]={x:18,z:0,halfW:1.1,halfD:3};
  linear[1]={x:14.8,z:0,halfW:1.5,halfD:4};
  linear[2]={x:17.9,z:0,halfW:.2,halfD:.2};
  linear[3]={x:19,z:0,halfW:4,halfD:5};
  const indexed=registerStaticColliders([...linear]);
  for(const x of [14.99,15.9,16,16.01,17.2,18.2,20]) {
    for(const r of [.4,1.5,4,4.01]) assert.deepEqual(resolveNpcCollisions(x,.02,indexed,r),resolveNpcCollisions(x,.02,linear,r));
  }
  const propOnly=registerStaticColliders(Array.from({length:80},()=>({x:0,z:0,halfW:.4,halfD:.4})));
  assert.deepEqual(resolveNpcCollisions(.1,.1,propOnly,.42),{x:.1,z:.1});
  assert.equal(staticColliderCandidates(linear,0,0,.42),null);
});
