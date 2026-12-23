import { registerHooks } from "node:module";
import { performance } from "node:perf_hooks";
registerHooks({ resolve(specifier, context, next) {
  return specifier === "three" ?
    { url: new URL("../game3d/vendor/three.module.min.js", import.meta.url).href, shortCircuit: true } :
    next(specifier, context);
}});
const { Group } = await import("three");
const { EditorParkingOverlay } = await import("../game3d/editor-parking-overlay.js");
const { clearParkingSpotMeshes, makeParkingSpotMesh } = await import("../game3d/parking-spot-gizmos.js");
const median = values => values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
const rows = Array.from({length:120},(_,i)=>({
  ownerId:"lot"+Math.floor(i/3),slot:i%3,spot:{id:"bay"+i%3},
  pose:{x:i%10*7,z:Math.floor(i/10)*7,heading:i/10},y:.4,active:i===0,selected:i<3,
  style:{width:2.3,length:5.6,color:0xf6c667},
}));
function run(retain) {
  const group=new Group(), overlay=retain ? new EditorParkingOverlay(group) : null;
  overlay?.sync(rows);
  const start=performance.now();
  for(let n=0;n<60;n++){
    for(let j=0;j<3;j++) rows[j].pose.x=n/20+j*4;
    if (overlay) overlay.sync(rows);
    else {
      clearParkingSpotMeshes(group);
      for(const r of rows){
        const marker=makeParkingSpotMesh(r.pose,r.spot,r.active,r.selected,r.y,r.style);
        marker.updateMatrixWorld(true);
        group.add(marker);
      }
    }
  }
  const ms=performance.now()-start;
  if (overlay) overlay.clear(); else clearParkingSpotMeshes(group);
  return ms;
}
const before=[],after=[];
for(let i=0;i<7;i++){before.push(run(false));after.push(run(true));}
console.log(`120 markers, 60 drag frames: rebuild ${median(before).toFixed(2)}ms, retained ${median(after).toFixed(2)}ms; 7,200 constructions → 0 after first draw`);
