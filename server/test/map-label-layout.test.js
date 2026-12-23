import { expect, test } from "bun:test";
import { placeMapLabels } from "../../game3d/map-label-layout.js";
import { placeReference, sampleHits } from "../../scripts/benchmark-map-labels.mjs";

test("map label broad phase retains every exact box and pin ordering across view sizes and density", () => {
  const measure = name => name.length*6.35;
  for (const [w,h] of [[390,844],[1080,370],[1280,720],[1670,1060]]) {
    for (const n of [0, 4, 23, 31, 32, 65, 130, 260]) {
      for (const seed of [1, 33, 256, 1000]) {
        const reference=sampleHits(n,w,h,seed), indexed=structuredClone(reference);
        placeReference(reference,w,h,measure);
        placeMapLabels(indexed,w,h,measure);
        expect(indexed).toEqual(reference);
      }
    }
  }
});

test("labels at sampled screen and cell borders retain legacy pixel geometry", () => {
  const reference=Array.from({length:70},(_,id)=>({
    pin:{name:String(id),plate:id%4!==0},sx:(id%10)*64 + 8,sy:165 + Math.floor(id/10)*64,
  }));
  const indexed=structuredClone(reference);
  const nameWidth=name=>name==="48" ? 1280 : 38.25;
  placeReference(reference,1280,800,nameWidth);
  placeMapLabels(indexed,1280,800,nameWidth);
  expect(indexed).toEqual(reference);
  expect(indexed[48].label).toBeNull();
  expect(indexed[49].label).not.toBeNull();
});
