import {test,expect} from "bun:test";
import {registerStaticCoastline,coastSculptDistanceCandidates} from "../../shared/coastline-index.js";
import {landHeight,sculptHeightCap,distanceToPolygonEdges2D} from "../../shared/island-math.js";
import {editorPreviewSampleMap} from "../../game3d/editor-preview-map.js";

const circle=(x,z,r)=>Array.from({length:80},(_,i)=>[x+r*Math.cos(i*Math.PI/40),z+r*Math.sin(i*Math.PI/40)]);
test("copied editor coast 16m fade preserves signed zero, holes/islet and near/far tangencies, never registers live rings",()=>{
 const terrain={polygon:circle(0,0,100),holes:[circle(0,0,20)],islets:[[circle(150,0,20),circle(150,0,5)]],heightEdits:{}};
 const points=[[0,0],[-0,0],[0,-0],[-0,-0],[16,0],[-16,0],[0,16],[0,-16]];
 for(const x of [80,84,84.000000001,83.999999999,98,100,101,20,22,36,36.000000001,134,150,155,166,170])for(const z of [-0,0,-16,16]){
   points.push([x,z]);
   const ix=Math.floor(x/2),iz=Math.floor(z/2);
   for(const dx of [0,1])for(const dz of [0,1])terrain.heightEdits[(ix+dx)+","+(iz+dz)]=(dx===0?4:-3);
 }
 const plain=structuredClone(terrain);registerStaticCoastline(plain);
 const sample=editorPreviewSampleMap({terrain}).terrain;
 expect(coastSculptDistanceCandidates(terrain.polygon,50,0)).toBeNull();
 expect(coastSculptDistanceCandidates(plain.polygon,50,0)).toBeNull();
 expect(coastSculptDistanceCandidates(sample.polygon,50,0)).not.toBeNull();
 expect(distanceToPolygonEdges2D(50,0,sample.polygon)).toBeGreaterThan(16);
 for(const [x,z] of points){
   expect(Object.is(sculptHeightCap(x,z,plain),sculptHeightCap(x,z,sample))).toBe(true);
   expect(Object.is(landHeight(x,z,{terrain:plain}),landHeight(x,z,{terrain:sample}))).toBe(true);
 }
 for(const override of [{flattenZones:[{bounds:[-70,-40,70,40],height:5,feather:3}]},{elevationZones:[{bounds:[-70,-40,70,40],height:8,feather:12}]}]){
   const a={...plain,...override},b=editorPreviewSampleMap({terrain:{...terrain,...override}}).terrain;
   for(const [x,z] of points)expect(Object.is(landHeight(x,z,{terrain:a}),landHeight(x,z,{terrain:b}))).toBe(true);
 }
});
