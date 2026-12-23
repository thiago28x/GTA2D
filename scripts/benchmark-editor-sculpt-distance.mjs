import fs from "node:fs";
import assert from "node:assert/strict";
import {landHeight,sculptHeightCap} from "../shared/island-math.js";
import {registerStaticCoastline,coastSculptDistanceCandidates} from "../shared/coastline-index.js";
import {normalizeIslandMap} from "../shared/island-map-schema.js";
let seed=773;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
let checked=0;
function compare(terrain,points,name){
 const a=structuredClone(terrain),b=structuredClone(terrain);
 registerStaticCoastline(a);registerStaticCoastline(b,{sculptDistanceIndex:true});
 for(const [x,z] of points){
   assert.equal(sculptHeightCap(x,z,a),sculptHeightCap(x,z,b));
   assert.equal(landHeight(x,z,{terrain:a}),landHeight(x,z,{terrain:b}));
   checked+=2;
 }
 assert.equal(coastSculptDistanceCandidates(terrain.polygon,0,0),null);
 assert.equal(coastSculptDistanceCandidates(a.polygon,0,0),null);
 const slow=[],fast=[];
 for(let n=0;n<4;n++)for(const indexed of n%2?[true,false]:[false,true]){
   const t=performance.now(),sample=indexed?b:a;
   let sum=0;for(const [x,z] of points)sum+=sculptHeightCap(x,z,sample)+landHeight(x,z,{terrain:sample});
   (indexed?fast:slow).push(performance.now()-t);
 }
 console.log(JSON.stringify({name,points:points.length,normalMs:+median(slow).toFixed(2),cappedMs:+median(fast).toFixed(2),exact:true}));
}
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2","pelican-strip-4"]){
 const terrain=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8"))).terrain;
 const rings=[terrain.polygon,...(terrain.holes??[]),...(terrain.islets??[]).flat()].filter(r=>r?.length),points=[];
 for(const ring of rings)for(let i=0;i<ring.length;i++){
   const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
   for(const d of [-16.000000001,-16,-15.999999999,-2,0,2,15.999999999,16,16.000000001]){
     points.push([(a[0]+b[0])/2-dz/len*d,(a[1]+b[1])/2+dx/len*d]);
   }
 }
 for(let i=0;i<2000;i++){
   const r=rings[i%rings.length],[x,z]=r[i%r.length];
   points.push([x+(rand()-.5)*200,z+(rand()-.5)*200]);
 }
 compare(terrain,points,name);
}
const circle=(x,z,r)=>Array.from({length:80},(_,i)=>[x+r*Math.cos(i*Math.PI/40),z+r*Math.sin(i*Math.PI/40)]);
const synthetic={polygon:circle(0,0,100),holes:[circle(0,0,25)],islets:[[circle(150,0,22),circle(150,0,4)]],heightEdits:{}};
const p=[];
for(let x=-110;x<=180;x+=2)for(let z=-105;z<=105;z+=2){synthetic.heightEdits[x/2+","+z/2]=(x+z)%4===0?4:-3;p.push([x,z]);}
compare(synthetic,p,"positive/negative sparse with hole and islet");
compare({...synthetic,flattenZones:[{bounds:[-30,-30,5,30],height:3,feather:4}]},p,"flatten without base");
compare({...synthetic,elevationZones:[{bounds:[-100,-100,100,100],height:9,feather:12}]},p,"base elevation full-distance fallback");
console.log("exact scalar assertions",checked);
