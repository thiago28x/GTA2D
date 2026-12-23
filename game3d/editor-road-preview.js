import * as THREE from "three";
import {bridgeProfiles,getIslandHalfLen,hasTerrainGrade,landHeight} from "../shared/island-math.js";
import {getEffectiveRoadPaths,getRoadTypeSpec,getSidewalkSpec,sampleRoadCurve} from "../shared/road-network.js";
import {joinedRoadSections} from "./road-joins.js";
import {editorPreviewSampleMap,sameEditorPreviewTerrain} from "./editor-preview-map.js";

const SURFACE={asphalt:0x56585e,dirt:0x987a58,sand:0xc8ad7c,cobble:0x77777a};
const SIDEWALK=0xb6b6ac,WOOD=0xa98a65;

// Same sampled curves and bridge profiles as detailed road construction,
// without intersections/furniture/decoration or thousands of mesh builds.
export function buildLiveEditorRoadSource(map,{sampleMap=editorPreviewSampleMap(map)}={}) {
  const bridges=bridgeProfiles(sampleMap);
  const sampledRoads=getEffectiveRoadPaths(sampleMap).map(road=>{
    const spec=getRoadTypeSpec(road.type);
    const samples=bridges?.profiles.get(road)?.samples??sampleRoadCurve(road.points,road.smooth,4.2);
    return {road,spec,width:spec.width,samples,id:road.id};
  }).filter(entry=>entry.samples.length>=2);
  return {map:sampleMap,sampledRoads,bridges,layouts:joinedRoadSections(sampledRoads,bridges)};
}

// A single colored schematic mesh uses actual road stations, offsets and
// bridge lifts. No highway paint, poles, planters, railings or curbs. The
// actual road editor/handles and saved road geometry remain untouched.
export function buildEditorRoadGeometry(source,{keepRoadIds=new Set(),sampleMap=null,heightAt=landHeight}={}) {
  const map=sampleMap??editorPreviewSampleMap(source.map);
  const positions=[],colors=[],indices=[];
  const graded=hasTerrainGrade(map),halfLen=getIslandHalfLen(map);
  const colorCache=new Map(),colorFor=hex=>{
    let c=colorCache.get(hex);if(!c)colorCache.set(hex,c=new THREE.Color(hex));return c;
  };
  const put=(x,z,bridge,top,color)=>{
    positions.push(x,bridge+heightAt(x,z,map)+top,z);
    colors.push(color.r,color.g,color.b);
  };
  const strip=(row,width,top,hex)=>{
    if(row.length<2||width<=0)return;
    const color=colorFor(hex),base=positions.length/3,half=width/2;
    for(const [x,z,rx,rz,h] of row){
      put(x-rx*half,z-rz*half,h,top,color);
      put(x+rx*half,z+rz*half,h,top,color);
    }
    for(let i=1;i<row.length;i++){
      const a=base+(i-1)*2,b=a+2;
      indices.push(a,b,a+1,a+1,b,b+1);
    }
  };
  const polygon=(ring,h,top,hex)=>{
    if(ring.length<3)return;
    const color=colorFor(hex),base=positions.length/3;
    for(const [x,z] of ring)put(x,z,h,top,color);
    const faces=THREE.ShapeUtils.triangulateShape(ring.map(([x,z])=>new THREE.Vector2(x,z)),[]);
    for(const face of faces)for(const i of face)indices.push(base+i);
  };
  const clearance=graded?.058:.006;
  for(const entry of source.sampledRoads){
    const {road,spec,width}=entry;
    if(keepRoadIds.has(road.id))continue;
    const layout=source.layouts.get(road);
    if(!layout)continue;
    const sidewalk=getSidewalkSpec(road.sidewalk),profile=source.bridges?.profiles.get(road);
    const top=spec.yOffset+clearance,paint=SURFACE[spec.surface]??SURFACE.asphalt;
    for(let i=0;i<layout.rows.length;i++){
      const row=layout.rows[i];
      if(!row?.length)continue;
      const midX=(row[0][0]+row.at(-1)[0])*.5;
      const onBridge=profile?profile.wet[i]:Boolean(road.skipSidewalkAtBridge&&Math.abs(midX)>halfLen-3);
      if(sidewalk.extraWidth&&!(onBridge&&road.skipSidewalkAtBridge)){
        strip(row,width+sidewalk.extraWidth,top-.012,sidewalk.material==="wood"?WOOD:SIDEWALK);
      }
      strip(row,width,top,paint);
    }
  }
  for(const joint of source.bridges?.joints??[]){
    if(keepRoadIds.has(joint.road.id))continue;
    const spec=getRoadTypeSpec(joint.road.type),top=spec.yOffset+clearance;
    if(joint.sidewalk)polygon(joint.deck,joint.height,top-.012,
      getSidewalkSpec(joint.road.sidewalk).material==="wood"?WOOD:SIDEWALK);
    polygon(joint.pavement,joint.height,top,SURFACE[spec.surface]??SURFACE.asphalt);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  if(positions.length)geo.computeBoundingSphere();
  return geo;
}

// During one road drag most road-edge XZ samples are identical every
// frame. Retain exact land heights against a copied and value-checked
// terrain snapshot, not a mutable editor map. Bounded; no quantization.
const NEGATIVE_ZERO=Symbol("negative-zero");
const coordKey=n=>Object.is(n,-0)?NEGATIVE_ZERO:n;
export class EditorRoadLiveSampling {
  constructor(limit=32768) {
    this.limit=limit;this.samples=new Map();this.count=0;this.terrain=null;this.region=null;
  }
  forMap(map) {
    if(this.region!==map?.regionId || !sameEditorPreviewTerrain(map?.terrain,this.terrain)){
      this.clear();
      this.region=map?.regionId;
      this.terrain=editorPreviewSampleMap(map)?.terrain;
    }
    return {...map,terrain:this.terrain};
  }
  heightAt(x,z,map) {
    // The sparse/flat maps already have a very cheap landHeight path.
    if(!this.terrain?.elevationZones?.length&&!this.terrain?.flattenZones?.length)return landHeight(x,z,map);
    const kx=coordKey(x),kz=coordKey(z);
    let row=this.samples.get(kx),value=row?.get(kz);
    if(value!==undefined)return value;
    if(this.count>=this.limit){this.samples.clear();this.count=0;row=null;}
    if(!row){row=new Map();this.samples.set(kx,row);}
    value=landHeight(x,z,map);row.set(kz,value);this.count++;
    return value;
  }
  clear(){this.samples.clear();this.count=0;this.terrain=null;this.region=null;}
}

// Render-time wrapper, never replaces actual roadGroup or road records.
// The selected road can remain fully detailed outside active node dragging.
export class EditorRoadPreview {
  constructor(scene,{reuseLiveTerrain}={}){
    this.group=new THREE.Group();
    this.group.name="Editor fast road preview";this.group.visible=false;scene.add(this.group);
    this.material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
    this.mesh=null;this.dirty=true;this.lastKeep=new Set();this.lastLive=false;
    this.reuseLiveTerrain=reuseLiveTerrain;
    this.liveSampling=reuseLiveTerrain===true?new EditorRoadLiveSampling():null;
    this.disposed=false;
  }
  invalidate(){this.dirty=true;}
  update(island,map,{live,keepRoadIds}){
    if(this.lastIsland!==island||!this.lastLive||!live)this.liveSampling?.clear();
    // Measured base-zone terrain benefits substantially; sparse-only and
    // ungraded maps keep the cheaper original schematic sampling path.
    const useMemo=this.reuseLiveTerrain??Boolean(map?.terrain?.elevationZones?.length||map?.terrain?.flattenZones?.length);
    if(live&&useMemo&&!this.liveSampling)this.liveSampling=new EditorRoadLiveSampling();
    const sampling=useMemo?this.liveSampling:null;
    const sampleMap=live&&sampling?sampling.forMap(map):null;
    const source=live?buildLiveEditorRoadSource(map,sampleMap?{sampleMap}:undefined):island.editorRoadSource;
    if(!source)return false;
    const heightAt=live&&sampling?sampling.heightAt.bind(sampling):landHeight;
    const geometry=buildEditorRoadGeometry(source,{keepRoadIds,sampleMap:live?source.map:null,heightAt});
    if(this.mesh){
      this.mesh.geometry.dispose();this.mesh.geometry=geometry;
    }else{
      this.mesh=new THREE.Mesh(geometry,this.material);
      this.mesh.raycast=()=>{};this.group.add(this.mesh);
    }
    this.lastSource=source;this.lastIsland=island;this.lastMap=map;this.lastLive=live;
    this.lastKeep=new Set(keepRoadIds);this.dirty=false;
    return true;
  }
  render(island,map,draw,{enabled=true,live=false,keepRoadIds=new Set(),keepPlanters=false}={}){
    if(this.disposed)return draw();
    if(!live&&this.lastLive){this.liveSampling?.clear();this.lastLive=false;this.dirty=true;}
    const actual=island?.roadGroup;
    if(!enabled||!actual?.visible||!island.group?.visible)return draw();
    if(live){ // Old decoration and detailed meshes would show the stale spline.
      keepRoadIds=new Set();
      keepPlanters=false;
    }
    const changedKeep=keepRoadIds.size!==this.lastKeep.size||[...keepRoadIds].some(id=>!this.lastKeep.has(id));
    const sourceChanged=live?this.lastMap!==map:this.lastSource!==island.editorRoadSource;
    if(this.dirty||this.lastIsland!==island||this.lastLive!==live||sourceChanged||changedKeep){
      if(!this.update(island,map,{live,keepRoadIds}))return draw();
    }
    const hidden=[];
    function hide(obj){if(obj.visible){obj.visible=false;hidden.push(obj);}}
    if(!keepRoadIds.size&&!keepPlanters)hide(actual);
    else for(const child of actual.children){
      if(!keepRoadIds.has(child.userData.roadId)&&!(keepPlanters&&child.name==="RoadsidePlanters"))hide(child);
    }
    this.group.visible=true;
    try{return draw();}
    finally{this.group.visible=false;for(const obj of hidden)obj.visible=true;}
  }
  reset(){
    if(this.mesh){this.mesh.geometry.dispose();this.mesh.removeFromParent();this.mesh=null;}
    this.lastSource=this.lastIsland=this.lastMap=null;this.liveSampling?.clear();
    this.lastKeep.clear();this.lastLive=false;this.dirty=true;this.group.visible=false;
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;
    this.reset();this.group.removeFromParent();this.material.dispose();
  }
}
