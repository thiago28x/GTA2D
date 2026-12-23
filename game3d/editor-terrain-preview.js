import * as THREE from "three";
import {getCustomIslandPolygon,hasTerrainGrade} from "../shared/island-math.js";
import {plateauEdges} from "./ground-pads.js";
import {buildGradedCap} from "./terrain-grade.js";
import {editorPreviewSampleMap} from "./editor-preview-map.js";

function shapeFor(outer,holes=[]){
  const vectors=ring=>ring.map(([x,z])=>new THREE.Vector2(x,z));
  const shape=new THREE.Shape(vectors(outer));
  for(const hole of holes)shape.holes.push(new THREE.Path(vectors(hole)));
  return shape;
}

// Same authored outline and holes, with a coarse 16m graded cap. A
// schematic editor surface only; original land, walls and beach materials
// remain available in Detail and are never changed by this module.
export function buildEditorTerrainGeometry(map,material){
  const sample=editorPreviewSampleMap(map);
  const custom=getCustomIslandPolygon(sample);
  if(custom?.length===0)return {main:null,islets:null};
  const terrain=sample?.terrain;
  const rings=custom??(()=>{const {north,south}=plateauEdges(sample);return [...north,...south.slice().reverse()];})();
  const main=[shapeFor(rings,custom?terrain.holes:[])];
  const islets=custom?(terrain.islets??[]).map(([outer,...holes])=>shapeFor(outer,holes)):[];
  const graded=hasTerrainGrade(sample);
  const build=shapes=>{
    if(!shapes.length)return null;
    const geometry=graded?buildGradedCap(shapes,sample,material,true).geometry:
      new THREE.ShapeGeometry(shapes).rotateX(Math.PI/2);
    return geometry;
  };
  return {main:build(main),islets:build(islets)};
}

export class EditorTerrainPreview{
  constructor(scene){
    this.group=new THREE.Group();
    this.group.name="Editor fast terrain preview";
    this.group.visible=false;
    scene.add(this.group);
    this.material=new THREE.MeshBasicMaterial({color:0x79945e,side:THREE.DoubleSide});
    this.main=null;this.islets=null;this.dirty=true;this.disposed=false;
  }
  invalidate(){this.dirty=true;}
  clear(){
    for(const mesh of [this.main,this.islets]){
      if(!mesh)continue;
      mesh.removeFromParent();mesh.geometry.dispose();
    }
    this.main=this.islets=null;
  }
  update(actual,map,live){
    const geometry=buildEditorTerrainGeometry(map,this.material);
    this.clear();
    for(const key of ["main","islets"]){
      if(!geometry[key])continue;
      const mesh=new THREE.Mesh(geometry[key],this.material);
      mesh.raycast=()=>{};this.group.add(mesh);this[key]=mesh;
    }
    this.lastActual=actual;this.lastMap=map;this.lastLive=live;this.dirty=false;
  }
  render(island,map,draw,{enabled=true,live=false}={}){
    const actual=island?.editorLandGroup;
    if(this.disposed||!enabled||!actual?.visible||!island.group?.visible)return draw();
    if(this.dirty||this.lastActual!==actual||this.lastLive!==live||this.lastMap!==map)this.update(actual,map,live);
    if(this.islets)this.islets.visible=island.isletGroup?.visible!==false;
    actual.visible=false;this.group.visible=true;
    try{return draw();}
    finally{this.group.visible=false;actual.visible=true;}
  }
  reset(){
    this.clear();this.lastActual=this.lastMap=null;this.lastLive=false;this.dirty=true;
    this.group.visible=false;
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;
    this.reset();this.material.dispose();this.group.removeFromParent();
  }
}
