import {test,mock} from "bun:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {EditorRoadPreview,EditorRoadLiveSampling,buildLiveEditorRoadSource,buildEditorRoadGeometry}=await import("../../game3d/editor-road-preview.js");
const {normalizeIslandMap}=await import("../../shared/island-map-schema.js");
const {getRoadLayout}=await import("../../shared/road-furniture.js");
const {joinedRoadSections}=await import("../../game3d/road-joins.js");
const {bridgeProfiles,landHeight,hasTerrainGrade}=await import("../../shared/island-math.js");
const {createRoadPath}=await import("../../shared/road-network.js");
const {coastRayCandidates}=await import("../../shared/coastline-index.js");
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
const compare=(a,b)=>{
  assert.equal(bytes(a.index).compare(bytes(b.index)),0);
  for(const k of Object.keys(a.attributes))assert.equal(bytes(a.attributes[k]).compare(bytes(b.attributes[k])),0);
};
test("live schematic uses the exact finalized sampled road stations and bridge profiles on authored maps; editor inputs untouched",()=>{
  for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
    const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../../data/island-maps/"+name+".json",import.meta.url),"utf8")));
    const before=JSON.stringify(map),bridges=bridgeProfiles(map),{sampledRoads}=getRoadLayout(map),layouts=joinedRoadSections(sampledRoads,bridges);
    const live=buildLiveEditorRoadSource(map);
    assert.deepEqual(live.layouts,layouts);
    const a=buildEditorRoadGeometry({map,sampledRoads,bridges,layouts}),b=buildEditorRoadGeometry(live,{sampleMap:live.map});
    compare(a,b);assert.equal(JSON.stringify(map),before);
    assert.notEqual(live.map.terrain,map.terrain);
    assert.equal(coastRayCandidates(map.terrain.polygon,0),null);
    a.dispose();b.dispose();
  }
});
test("schematic strip keeps road width and actual raised station height, excludes selected road",()=>{
  const road=createRoadPath({id:"bridge",type:"suburb",sidewalk:"none",smooth:false,bridgeHeight:2,points:[[-8,0],[8,0],[20,0]]});
  const map={regionId:"vice-key-1",terrain:{polygon:[[-30,-30],[0,-30],[0,30],[-30,30]]},roads:{paths:[road]}};
  const source=buildLiveEditorRoadSource(map),entry=source.sampledRoads[0],layout=source.layouts.get(road),g=buildEditorRoadGeometry(source,{sampleMap:source.map});
  const pos=g.attributes.position.array,expected=[];
  const top=entry.spec.yOffset+(hasTerrainGrade(source.map)?.058:.006);
  let raised=0;
  for(const row of layout.rows)for(const [x,z,rx,rz,h] of row){
    for(const side of [-entry.width/2,entry.width/2]){
      const px=x+rx*side,pz=z+rz*side;
      expected.push(px,h+landHeight(px,pz,source.map)+top,pz);
      if(h>0)raised++;
    }
  }
  assert.ok(raised>0);
  assert.deepEqual(pos.slice(0,expected.length),new Float32Array(expected));
  const excluded=buildEditorRoadGeometry(source,{keepRoadIds:new Set(["bridge"])});
  assert.equal(excluded.attributes.position.count,0);
  g.dispose();excluded.dispose();
});
test("fast wrapper preserves selected detailed roads, hides stale geometry only during live draw, restores on exception and map replacement",()=>{
  const map={regionId:"vice-key-1",terrain:{polygon:[[-80,-80],[80,-80],[80,80],[-80,80]]},roads:{paths:[
    createRoadPath({id:"a",points:[[0,0],[20,0]]}),createRoadPath({id:"b",points:[[0,20],[20,20]]})
  ]}};
  const scene=new THREE.Scene(),group=new THREE.Group(),roadGroup=new THREE.Group();scene.add(group);group.add(roadGroup);
  for(const id of ["a","b"]){const child=new THREE.Group();child.userData.roadId=id;roadGroup.add(child);}
  const island={group,roadGroup,editorRoadSource:buildLiveEditorRoadSource(map)};
  const p=new EditorRoadPreview(scene);
  p.render(island,map,()=>{
    assert.equal(roadGroup.visible,true);assert.equal(roadGroup.children[0].visible,true);assert.equal(roadGroup.children[1].visible,false);
    assert.equal(p.group.visible,true);assert.ok(p.mesh.geometry.index.count>0);
  },{keepRoadIds:new Set(["a"])});
  assert.equal(roadGroup.children[1].visible,true);assert.equal(p.group.visible,false);
  const old=p.mesh.geometry;let released=0;old.addEventListener("dispose",()=>released++);
  map.roads.paths[0].points[0]=[-9,-10];p.invalidate();
  assert.throws(()=>p.render(island,map,()=>{
    assert.equal(roadGroup.visible,false);assert.equal(p.group.visible,true);throw Error("draw");
  },{live:true,keepRoadIds:new Set(["a"])}),/draw/);
  assert.equal(released,1);assert.equal(roadGroup.visible,true);assert.equal(p.group.visible,false);
  const expected=buildEditorRoadGeometry(buildLiveEditorRoadSource(map));
  compare(p.mesh.geometry,expected);expected.dispose();
  const newMap=structuredClone(map);newMap.roads.paths[0].points[0]=[11,-12];
  const nextIsland={...island,editorRoadSource:buildLiveEditorRoadSource(newMap)};
  p.render(nextIsland,newMap,()=>assert.equal(roadGroup.visible,false));
  const newer=buildEditorRoadGeometry(nextIsland.editorRoadSource);
  compare(p.mesh.geometry,newer);newer.dispose();
  p.render(nextIsland,newMap,()=>assert.equal(roadGroup.visible,true),{enabled:false});
  p.dispose();
});

test("live terrain memo is bounded, exact across drag frames, and resets on in-place terrain edits or map changes",()=>{
  const map={regionId:"rust-harbor-3",terrain:{polygon:[[-500,-500],[500,-500],[500,500],[-500,500]],
    elevationZones:[{bounds:[-100,-100,100,100],height:8,feather:20}]},roads:{paths:[]}};
  const memo=new EditorRoadLiveSampling(3);
  let snap=memo.forMap(map);
  assert.equal(memo.heightAt(0,0,snap),landHeight(0,0,map));assert.equal(memo.count,1);
  const same=memo.forMap(map);assert.equal(same.terrain,snap.terrain);
  assert.equal(memo.heightAt(0,0,same),8);assert.equal(memo.count,1);
  for(const x of [1,2,3,4])assert.equal(memo.heightAt(x,0,same),landHeight(x,0,map));
  assert.ok(memo.count<=3);
  map.terrain.elevationZones[0].height=12;
  const changed=memo.forMap(map);assert.notEqual(changed.terrain,snap.terrain);assert.equal(memo.count,0);
  assert.equal(memo.heightAt(0,0,changed),landHeight(0,0,map));assert.equal(memo.heightAt(0,0,changed),12);
  map.terrain.polygon[0][0]=-499;
  const changedRing=memo.forMap(map);assert.notEqual(changedRing.terrain,changed.terrain);assert.equal(memo.count,0);
  map.regionId="vice-key-1";assert.notEqual(memo.forMap(map).terrain,changedRing.terrain);assert.equal(memo.count,0);
});

test("reset releases old map road preview even when Detail mode never renders it again",()=>{
 const scene=new THREE.Scene(),group=new THREE.Group(),roads=new THREE.Group();group.add(roads);scene.add(group);
 const map={regionId:"vice-key-1",terrain:{polygon:[[-50,-50],[50,-50],[50,50],[-50,50]]},roads:{paths:[createRoadPath({id:"a",points:[[0,0],[20,0]]})]}};
 const island={group,roadGroup:roads,editorRoadSource:buildLiveEditorRoadSource(map)},p=new EditorRoadPreview(scene);
 p.render(island,map,()=>{});
 let disposed=0;p.mesh.geometry.addEventListener("dispose",()=>disposed++);
 p.reset();p.reset();
 assert.equal(disposed,1);assert.equal(p.mesh,null);assert.equal(p.lastIsland,null);assert.equal(p.lastMap,null);assert.equal(p.lastSource,null);
 p.render(island,map,()=>assert.ok(p.mesh));p.dispose();
});

test("road geometry and roadside planter quality are independently switchable outside live road edits",()=>{
  const scene=new THREE.Scene(),group=new THREE.Group(),roads=new THREE.Group();group.add(roads);scene.add(group);
  const map={regionId:"vice-key-1",terrain:{polygon:[[-50,-50],[50,-50],[50,50],[-50,50]]},roads:{paths:[createRoadPath({id:"a",points:[[0,0],[20,0]]})]}};
  const island={group,roadGroup:roads,editorRoadSource:buildLiveEditorRoadSource(map)},p=new EditorRoadPreview(scene);
  const full=new THREE.Group(),planters=new THREE.Group(),hidden=new THREE.Group();
  full.userData.roadId="a";planters.name="RoadsidePlanters";hidden.visible=false;
  roads.add(full,planters,hidden);
  p.render(island,map,()=>{
    assert.equal(roads.visible,true);assert.equal(full.visible,false);assert.equal(planters.visible,true);
  },{keepPlanters:true});
  p.render(island,map,()=>assert.equal(roads.visible,false),{live:true,keepPlanters:true});
  assert.deepEqual([roads.visible,full.visible,planters.visible,hidden.visible],[true,true,true,false]);
  p.dispose();
});
