import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleStudioTriangles,sameStudioValues,studioTriangleStamp } from "./studio-polygon-badges.js";
const mesh=(count,options={})=>({isMesh:true,visible:true,geometry:{attributes:{position:{count}}},material:{visible:true},children:[],...options});
test("hidden ancestor meshes are excluded including hidden low-poly under a detailed show car",()=>{
  const hidden={visible:false,children:[mesh(600),{visible:true,children:[mesh(900)]}]};
  const root={visible:true,children:[hidden,mesh(300),mesh(90,{visible:false})]};
  assert.equal(visibleStudioTriangles(root),100);
  hidden.visible=true;assert.equal(visibleStudioTriangles(root),600);
  root.visible=false;assert.equal(visibleStudioTriangles(root),0);
});
test("counter uses actual index/draw range, material group visibility and instancing",()=>{
  const root={children:[
    mesh(999,{geometry:{index:{count:120},drawRange:{start:30,count:60}}}), // 20 triangles
    mesh(999,{isInstancedMesh:true,count:4,geometry:{index:{count:60},drawRange:{start:0,count:Infinity},groups:[
      {start:0,count:30,materialIndex:0},{start:30,count:30,materialIndex:1}
    ]},material:[{visible:true},{visible:false}]}), // 40 triangles
    mesh(33,{material:{visible:false}}),mesh(60,{isInstancedMesh:true,count:0}),mesh(12,{material:null})
  ]};
  assert.equal(visibleStudioTriangles(root),60);
  root.children[1].material[1].visible=true;
  assert.equal(visibleStudioTriangles(root),100);
});
test("badge count revision changes on model, light, door visibility/parent and damage state but not stationary motion",()=>{
  const group={},door={group:{visible:false,parent:{}},doorway:{visible:false}},entry={polyRevision:1,doors:[door],deformation:{getState:()=>({hoodStatus:"intact",looseDoors:0,detachedDoors:0})}};
  const first=studioTriangleStamp(entry,group,0,true);
  assert(sameStudioValues(first,studioTriangleStamp(entry,group,0,true)));
  entry.x=10;assert(sameStudioValues(first,studioTriangleStamp(entry,group,0,true)));
  door.group.visible=true;assert(!sameStudioValues(first,studioTriangleStamp(entry,group,0,true)));
  const open=studioTriangleStamp(entry,group,0,true);door.group.parent={};assert(!sameStudioValues(open,studioTriangleStamp(entry,group,0,true)));
  assert(!sameStudioValues(first,studioTriangleStamp(entry,group,1,true)));
  assert(!sameStudioValues(first,studioTriangleStamp(entry,{},0,true)));
});
