import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRoadSpanIndex, sampleRoadHeight } from "../shared/road-height-index.js";
import { bridgeProfiles, bridgeHeight } from "../shared/island-math.js";

const mapsDir = new URL("../data/island-maps/", import.meta.url);
const mapFiles = readdirSync(mapsDir).filter(file => file.endsWith(".json") && file !== "regions-status.json");
const maps = mapFiles.map(file => [file, JSON.parse(readFileSync(new URL(file,mapsDir),"utf8"))]);

test("indexed road height is the exact linear narrow phase on all authored maps", () => {
  let state=1234;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)|0)>>>0)/2**32;
  let samples=0;
  for (const [file,map] of maps) {
    const data = bridgeProfiles(map);
    const index = createRoadSpanIndex(data.spans);
    // Tiny maps deliberately use the linear scan; cover their same contract.
    const same = (x,z) => {
      const reference = sampleRoadHeight(x,z,data);
      assert.equal(sampleRoadHeight(x,z,data,index), reference, file);
      // Public API clips absence to zero, but index must preserve -1 too.
      assert.equal(bridgeHeight(x,z,map), Math.max(0,reference), file);
      samples++;
    };
    const xs=map.terrain.polygon.map(p=>p[0]), zs=map.terrain.polygon.map(p=>p[1]);
    const left=Math.min(...xs)-24,right=Math.max(...xs)+24,top=Math.min(...zs)-24,bottom=Math.max(...zs)+24;
    for (let i=0; i<5000; i++) {
      if (i%2===0) {
        const s=data.spans[Math.floor(rand()*data.spans.length)];
        const along=(rand()-.1)*1.2*s.len, lateral=(rand()-.5)*2.5*s.half;
        same(s.x+s.ux*along+s.uz*lateral,s.z+s.uz*along-s.ux*lateral);
      } else same(left+(right-left)*rand(),top+(bottom-top)*rand());
    }
    // Exact end/curb/turn boundaries, including +/- epsilon and grade seams.
    for (const s of data.spans) {
      const raised=s.heights[s.i]||s.heights[s.i+1];
      for (const lateral of [0,s.half,-s.half,s.half+5e-7,-s.half-5e-7]) {
        const start=raised ? -lateral*s.start : -s.pad;
        const end=s.len+(raised ? -lateral*s.end : s.pad);
        for (const along of [start-5e-7,start,(start+end)/2,end,end+5e-7]) {
          same(s.x+s.ux*along+s.uz*lateral,s.z+s.uz*along-s.ux*lateral);
        }
      }
    }
    for (const joint of data.joints) for (const [x,z] of joint.deck) same(x,z);
  }
  assert.ok(samples > 100000);
});

test("large authored maps have bounded local span candidates; pathological spans fall back", () => {
  for (const name of ["vice-key-1.json","rust-harbor-3.json"]) {
    const [,map] = maps.find(([file])=>file===name);
    const { spans } = bridgeProfiles(map);
    const index = createRoadSpanIndex(spans);
    assert.ok(index);
    const mean = spans.reduce((sum,s)=>sum+index(s.x,s.z).length,0)/spans.length;
    assert.ok(mean < spans.length/20, name);
    assert.equal(index(Infinity,0),spans);
    assert.equal(createRoadSpanIndex([...spans,{...spans[0],len:1e9}]),null);
  }
});
