import fs from "node:fs";
import assert from "node:assert/strict";
import {editorBeachPoint} from "../game3d/editor-beach-classifier.js";
import {isPointInPolygon2D} from "../shared/island-math.js";
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function editorBeachPointLinear(x,z,terrain) {
  if (terrain.beachStrokes?.length) {
    const radiusAt = (px, pz, stroke) => {
      const points = stroke.points || [];
      if (!points.length) return false;
      const flat = typeof points[0] === "number";
      const count = flat ? Math.floor(points.length / 2) : points.length;
      const getPt = (idx) => flat ? [points[idx * 2], points[idx * 2 + 1]] : points[idx];
      let distance = Infinity;
      for (let i = 0; i < count; i++) {
        const a = getPt(i), b = getPt(Math.min(i + 1, count - 1));
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len2 = dx * dx + dz * dz;
        const t = len2 ? clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / len2, 0, 1) : 0;
        distance = Math.min(distance, Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t)));
      }
      return distance <= stroke.radius;
    };
    let beach;
    for (const stroke of terrain.beachStrokes) {
      // Original lawn tints sit under sand. The Land brush also clears the sand above them.
      if (!stroke.blend && stroke.surface?.startsWith("turf-")) continue;
      let inside = false;
      if (stroke.shape === "polygon") {
        const pts = stroke.points || [];
        if (pts.length >= 6) {
          const ring = [];
          for (let i = 0; i < pts.length; i += 2) ring.push([pts[i], pts[i + 1]]);
          inside = isPointInPolygon2D(x, z, ring);
        }
      } else {
        inside = radiusAt(x, z, stroke);
      }
      if (!inside) continue;
      beach = !stroke.erase && (!stroke.surface || stroke.surface === "sand" || stroke.surface === "wet-sand");
    }
    if (beach !== undefined) return beach;
  }
  const poly = terrain.polygon;
  if (poly?.length >= 3 && terrain.beachWidths?.length === poly.length) {
    let best = Infinity, width = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len2 = dx * dx + dz * dz;
      const t = len2 ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / len2, 0, 1) : 0;
      const distance = Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
      if (distance < best) { best = distance; width = terrain.beachWidths[i] + t * (terrain.beachWidths[(i + 1) % poly.length] - terrain.beachWidths[i]); }
    }
    if (best <= width) return true;
  }
  return false;
}

import {normalizeIslandMap} from "../shared/island-map-schema.js";
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
let seed=8873;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let checked=0;
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2","pelican-strip-4","sunset-blvd-7"]){
 const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
 const terrain=map.terrain,strokes=terrain.beachStrokes??[];
 const all=strokes.flatMap(s=>{const p=s.points??[];return typeof p[0]==="number"?Array.from({length:Math.floor(p.length/2)},(_,i)=>[p[2*i],p[2*i+1]]):p;});
 const poly=terrain.polygon??[],queries=[];
 for(let i=0;i<1600;i++){
   const list=i%2&&all.length?all:poly;
   if(!list.length)break;
   const [x,z]=list[Math.floor(random()*list.length)];
   queries.push([x+(random()-.5)*120,z+(random()-.5)*120]);
 }
 for(const s of strokes){
  const p=s.points??[];if(!p.length)continue;
  const [x,z]=typeof p[0]==="number"?[p[0],p[1]]:p[0],r=s.radius??0;
  queries.push([x,z],[x+r,z],[x-r,z],[x,z+r],[x,z-r]);
 }
 for(const [x,z] of queries){assert.equal(editorBeachPoint(x,z,terrain),editorBeachPointLinear(x,z,terrain));checked++;}
 const baseline=[],direct=[];
 for(let i=0;i<4;i++)for(const indexed of i%2?[true,false]:[false,true]){
  let hash=0;const t=performance.now();
  for(const [x,z] of queries)if(indexed?editorBeachPoint(x,z,terrain):editorBeachPointLinear(x,z,terrain))hash++;
  (indexed?direct:baseline).push(performance.now()-t);
 }
 console.log(JSON.stringify({name,strokes:strokes.length,points:all.length,queries:queries.length,medianLinearMs:+median(baseline).toFixed(2),medianDirectMs:+median(direct).toFixed(2)}));
 // Appended paint, erase, in-place scalar and point mutations, replacing
 // source with filtered copy, and moved shoreline widths must remain exact.
 const s={points:[0,0,20,0],radius:4,surface:"sand"};
 terrain.beachStrokes??=[];terrain.beachStrokes.push(s);
 const edge=[[0,0],[0,4],[0,4.0001],[20,4],[10,2],[10,7],[-2,0],[15,10]];
 for(const change of [()=>{},()=>{s.erase=true;},()=>{s.erase=false;s.surface="concrete";},()=>{s.points[0]=-30;s.points[1]=10;s.radius=8;s.surface="sand";},()=>{terrain.beachStrokes=terrain.beachStrokes.filter(v=>v!==s);}]){change();for(const [x,z] of [...edge,...queries.slice(0,100)]){assert.equal(editorBeachPoint(x,z,terrain),editorBeachPointLinear(x,z,terrain));checked++;}}

}
console.log("exact checks",checked);
