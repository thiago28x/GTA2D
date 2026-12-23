import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { performance } from "node:perf_hooks";
import { emptyZones, paintZoneCells } from "../shared/island-zones.js";
import { landHeight } from "../shared/island-math.js";
registerHooks({ resolve(specifier, context, next) {
  return specifier === "three" ?
    { url: new URL("../game3d/vendor/three.module.min.js", import.meta.url).href, shortCircuit: true } :
    next(specifier, context);
}});
const { Group } = await import("three");
const { EditorZoneOverlay, rebuildZoneMeshes } = await import("../game3d/editor-zone-overlay.js");
const median = values => values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
const terrain = JSON.parse(readFileSync(new URL("../data/island-maps/rust-harbor-3.json",import.meta.url))).terrain;
const original = emptyZones();
for (let x = -20; x < 20; x++) for (let z = -20; z < 20; z++) {
  original.cells[x + "," + z] = (x + z) % 2 ? "housing-rich" : "housing-budget";
}
function run(chunks) {
  const root = new Group(), zones = structuredClone(original);
  let samples = 0;
  const heightAt = (x,z,map) => { samples++; return landHeight(x,z,map); };
  const overlay = chunks ? new EditorZoneOverlay(root,heightAt) : null;
  if (overlay) overlay.rebuild(zones,terrain);
  else rebuildZoneMeshes(root,zones,terrain,{heightAt});
  const start = performance.now();
  const before = samples;
  for (let i=0; i<24; i++) {
    const changes=new Set();
    paintZoneCells(zones,-45+i*4,-21 + i%4,11,"commercial-premium",k=>changes.add(k));
    if (!changes.size) continue;
    if (overlay) overlay.update(zones,terrain,changes);
    else rebuildZoneMeshes(root,zones,terrain,{heightAt});
  }
  const ms = performance.now() - start;
  let draws = 0;
  root.traverse(mesh=>{ if(mesh.isMesh) draws++; });
  if (overlay) overlay.clear();
  else rebuildZoneMeshes(root,null,null,{visible:false});
  return { ms, heightQueries:samples-before, draws };
}
const legacy=[], tiles=[];
for(let i=0;i<7;i++){legacy.push(run(false));tiles.push(run(true));}
const summary=r=>({ medianMs:+median(r.map(v=>v.ms)).toFixed(2), heightQueries:r[0].heightQueries, staticDrawGroups:r[0].draws });
console.log({ terrain:"authored Rust Harbor", cells:Object.keys(original.cells).length, legacy:summary(legacy), dirtyTiles:summary(tiles) });
