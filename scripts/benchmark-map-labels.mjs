// The prior exact label algorithm, retained here as a CPU/parity reference.
// Canvas measurement is represented by fixed deterministic font widths;
// this measures label placement only, not the full map frame.
import assert from "node:assert/strict";
import { placeMapLabels } from "../game3d/map-label-layout.js";

export function placeReference(visible, W, H, measure) {
  const placed = [];
  for (const hit of visible) {
    const { pin, sx, sy } = hit;
    hit.label = null;
    if (pin.plate === false) continue;
    const textW = measure(pin.name) + 14, textH = 20;
    let box = null;
    for (let radius = 0; radius <= 10 && !box; radius++) {
      for (let row = -radius; row <= radius && !box; row++) {
        for (let column = -radius; column <= radius; column++) {
          if (Math.max(Math.abs(row), Math.abs(column)) !== radius) continue;
          const candidate = { x:sx + column * (textW/2 + 22) - textW/2,
            y:sy - 30 + row * 27, w:textW, h:textH };
          if (candidate.x < 8 || candidate.x + textW > W-8 ||
              candidate.y < 165 || candidate.y + textH > H-38) continue;
          if (placed.some(b => candidate.x < b.x+b.w+4 &&
              candidate.x+textW+4 > b.x && candidate.y < b.y+b.h+4 &&
              candidate.y+textH+4 > b.y)) continue;
          if (visible.some(other => other.sx >= candidate.x-9 && other.sx <= candidate.x+textW+9 &&
              other.sy >= candidate.y-9 && other.sy <= candidate.y+textH+9)) continue;
          box=candidate;
          break;
        }
      }
    }
    if (!box) continue;
    placed.push(box);
    hit.label=box;
  }
}

export function sampleHits(count, width, height, seed = 517) {
  const rng = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0)/2**32);
  return Array.from({ length:count },(_,i)=>({
    pin:{name:"Island " + "x".repeat(i%23),plate:i%7!==0},
    sx:width * (.27 + rng()*.47), sy:height * (.24 + rng()*.51),
  }));
}

if (import.meta.main) {
  const measure = name => name.length * 6.35;
  const median = values => [...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
  for (const [width,height,count] of [[1280,720,24],[1280,720,70],[1024,610,130],[1128,460,220]]) {
    const legacy=sampleHits(count,width,height), optimized=structuredClone(legacy);
    placeReference(legacy,width,height,measure);
    placeMapLabels(optimized,width,height,measure);
    assert.deepEqual(optimized,legacy);
    function run(places,hits) {
      const start=performance.now();
      for (let i=0;i<120;i++) {
        hits[0].sx += i%2 ? -1 : 1;
        places(hits,width,height,measure);
      }
      return performance.now()-start;
    }
    run(placeReference,legacy); run(placeMapLabels,optimized);
    const old=[],next=[];
    for(let runNumber=0;runNumber<5;runNumber++){
      if(runNumber%2){next.push(run(placeMapLabels,optimized));old.push(run(placeReference,legacy));}
      else{old.push(run(placeReference,legacy));next.push(run(placeMapLabels,optimized));}
    }
    console.log({width,height,count,labels:legacy.filter(hit=>hit.label).length,frames:120,
      referenceMs:median(old), layoutMs:median(next)});
  }
}
