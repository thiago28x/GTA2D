import {test,mock,expect} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {registerEditorTerrainUpload,compactEditorUploadRanges}=await import("../../game3d/editor-terrain-upload.js");
const {updateGradedCapHeights}=await import("../../game3d/terrain-grade.js");
const {editorPreviewSampleMap}=await import("../../game3d/editor-preview-map.js");
function mesh(){
 const p=[],n=[];
 for(let x=-100;x<=100;x++)for(let z=-100;z<=100;z++){p.push(x,0,z);n.push(0,1,0);}
 const g=new THREE.BufferGeometry();
 g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
 g.setAttribute("normal",new THREE.Float32BufferAttribute(n,3));
 return g;
}
function terrain(edits){
 return editorPreviewSampleMap({terrain:{polygon:[[-150,-150],[150,-150],[150,150],[-150,150]],heightEdits:edits}});
}
function coverage(attribute,before){
 const ranges=attribute.updateRanges;
 // A nonempty range list is required for an explicitly registered
 // changed attribute; its union must contain every changed scalar.
 expect(ranges.length).toBeGreaterThan(0);
 expect(ranges.length).toBeLessThanOrEqual(8);
 for(let i=0;i<before.length;i++)if(!Object.is(before[i],attribute.array[i]))
  expect(ranges.some(r=>i>=r.start&&i<r.start+r.count)).toBe(true);
}
function snap(g){return [g.attributes.position.array.slice(),g.attributes.normal.array.slice()];}
function check(a,b){
 expect(a.attributes.position.array).toEqual(b.attributes.position.array);
 expect(a.attributes.normal.array).toEqual(b.attributes.normal.array);
 expect(a.boundingBox.min.toArray()).toEqual(b.boundingBox.min.toArray());
 expect(a.boundingBox.max.toArray()).toEqual(b.boundingBox.max.toArray());
 expect(a.boundingSphere.center.toArray()).toEqual(b.boundingSphere.center.toArray());
 expect(a.boundingSphere.radius).toBe(b.boundingSphere.radius);
}
test("editor partial upload covers every pending changed scalar, keeps exact geometry/bounds and clears only after simulated actual upload",()=>{
 const g=mesh(),ref=g.clone();registerEditorTerrainUpload(g);
 const before=snap(g),a=terrain({"-20,-20":3}),b=terrain({"-20,-20":3,"20,20":5});
 const left={minX:-42,maxX:-38,minZ:-42,maxZ:-38},right={minX:38,maxX:42,minZ:38,maxZ:42};
 for(const [map,bounds] of [[a,left],[b,right]]){updateGradedCapHeights(g,map,bounds);updateGradedCapHeights(ref,map,bounds);check(g,ref);}
 coverage(g.attributes.position,before[0]);coverage(g.attributes.normal,before[1]);
 expect(g.attributes.position.updateRanges.reduce((s,r)=>s+r.count,0)).toBeLessThan(g.attributes.position.array.length*.6);
 // A real Three upload invokes this callback after bufferData/subData.
 for(const attr of Object.values(g.attributes))attr.onUploadCallback();
 expect(g.attributes.position.updateRanges).toHaveLength(0);
 const next=snap(g),c=terrain({"-20,-20":4,"20,20":5});
 updateGradedCapHeights(g,c,left);updateGradedCapHeights(ref,c,left);check(g,ref);
 coverage(g.attributes.position,next[0]);coverage(g.attributes.normal,next[1]);
 // Full update followed by an unrendered partial must remain full.
 const d=terrain({"-20,-20":5,"20,20":7});
 updateGradedCapHeights(g,d);updateGradedCapHeights(ref,d);check(g,ref);
 updateGradedCapHeights(g,c,right);updateGradedCapHeights(ref,c,right);check(g,ref);
 expect(g.attributes.position.updateRanges).toEqual([{start:0,count:g.attributes.position.array.length}]);
 // External version increase triggers conservative full fallback.
 for(const attr of Object.values(g.attributes))attr.onUploadCallback();
 g.attributes.position.needsUpdate=true;
 updateGradedCapHeights(g,d,left);
 expect(g.attributes.position.updateRanges).toEqual([{start:0,count:g.attributes.position.array.length}]);
 // Unregistered and replaced attributes follow original lifecycle.
 expect(ref.attributes.position.updateRanges).toHaveLength(0);
 const replacement=mesh(),replacementBefore=replacement.attributes.position.array.slice();registerEditorTerrainUpload(replacement);
 updateGradedCapHeights(replacement,a,left);coverage(replacement.attributes.position,replacementBefore);
 replacement.attributes.position.onUploadCallback();expect(replacement.attributes.position.updateRanges).toHaveLength(0);
});
test("range compaction preserves union while limiting calls and uses a full upload above byte threshold",()=>{
 const ranges=Array.from({length:32},(_,i)=>({start:i*1000,count:11}));
 const compact=compactEditorUploadRanges(ranges,40000);
 expect(compact.length).toBeLessThanOrEqual(8);
 for(const r of ranges)for(let i=r.start;i<r.start+r.count;i++)expect(compact.some(c=>i>=c.start&&i<c.start+c.count)).toBe(true);
 expect(compactEditorUploadRanges([{start:0,count:70}],100)).toEqual([{start:0,count:100}]);
});
