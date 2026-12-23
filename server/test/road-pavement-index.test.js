import {test} from "bun:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {normalizeIslandMap} from "../../shared/island-map-schema.js";
import {getRoadLayout} from "../../shared/road-furniture.js";
import {getSidewalkSpec} from "../../shared/road-network.js";
import {createPavementLookup} from "../../game3d/road-pavement-index.js";
function segments(roads){
  const pavement=[];
  for(const {road,samples,width} of roads)for(let i=1;i<samples.length;i++){
    const [x,z]=samples[i-1],dx=samples[i][0]-x,dz=samples[i][1]-z,len=Math.hypot(dx,dz);
    if(len<.05)continue;
    const half=width/2+.1,walk=getSidewalkSpec(road.sidewalk).extraWidth/2;
    pavement.push({road,width,x,z,u:dx/len,v:dz/len,len,half,walk,range:len+half+walk+3});
  }
  return pavement;
}
test("ordered nearby pavement candidates match original strict range checks for actual map points and widths",()=>{
  let points=0,total=0,seed=76320;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const dir=new URL("../../data/island-maps/",import.meta.url);
  for(const file of fs.readdirSync(dir).filter(f=>f.endsWith(".json")&&f!=="regions-status.json")){
    const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL(file,dir),"utf8"))),{sampledRoads:roads}=getRoadLayout(map);
    const pavement=segments(roads),max=roads.reduce((n,e)=>Math.max(n,e.width),0);
    const a=createPavementLookup(pavement,max,{indexed:false}),b=createPavementLookup(pavement,max);
    for(const {road,samples,width} of roads)for(let i=1;i<samples.length;i++){
      const [x,z]=samples[i-1],[X,Z]=samples[i],neighbor=roads[Math.floor(rng()*roads.length)]?.road;
      for(const [px,pz] of [[x,z],[X,Z],[(x+X)/2,(z+Z)/2],[(x+X)/2+width,(z+Z)/2-width]]){
        assert.deepEqual(b(px,pz,width,road,neighbor),a(px,pz,width,road,neighbor));points++;
      }
    }
    for(let i=0;i<500;i++){
      const x=rng()*1200-600,z=rng()*1000-500,w=rng()*max;
      assert.deepEqual(b(x,z,w,null,null),a(x,z,w,null,null));points++;
    }
    total+=pavement.length;
  }
  assert.ok(total>4000&&points>20000);
  console.log({segments:total,points});
});
test("exact strict range boundaries, grid corners, width fallback, repeated road exclusions, and fresh mutable rebuild",()=>{
  const A={},B={},C={};
  const pavement=[
    {x:-16,z:-16,range:6,road:A},
    {x:0,z:0,range:8,road:B},
    {x:16,z:16,range:9,road:C},
    {x:-16,z:-16,range:4,road:A}
  ];
  const compare=(p,max)=>{
    const a=createPavementLookup(p,max,{indexed:false}),b=createPavementLookup(p,max);
    for(const s of p)for(const w of [0,2,max,max+1,-2,NaN])for(const dx of [-1e-8,0,1e-8])for(const [x,z] of [[s.x+s.range+w+dx,s.z],[s.x-s.range-w+dx,s.z],[s.x,s.z+s.range+w+dx],[s.x,s.z-s.range-w+dx]]){
      for(const road of [null,A,B])assert.deepEqual(b(x,z,w,road,C),a(x,z,w,road,C));
    }
  };
  compare(pavement,4);
  pavement[1].x=32;pavement[1].range=12;
  compare(pavement,4);
  compare([...pavement,{x:0,z:0,range:900000,road:B}],4);
  compare([...pavement,{x:Infinity,z:0,range:2,road:B}],4);
});
