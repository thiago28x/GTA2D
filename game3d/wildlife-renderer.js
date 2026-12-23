import * as THREE from "three";
import { WILDLIFE, MAX_WILDLIFE, isWildlife } from "../shared/population-authoring.js";
import { isOnLandOrBridge, surfaceHeight, OCEAN_SURFACE_Y } from "../shared/island-math.js";

// The three shipped models are deliberately single-primitive, uncompressed
// GLBs with float positions, normals and RGB vertex colors. Read only that
// small validated format instead of adding another general-purpose loader.
export function wildlifeGeometry(buffer){
  const dv=new DataView(buffer);
  if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2||dv.getUint32(8,true)!==buffer.byteLength)throw new Error("Invalid wildlife GLB");
  const jsonLength=dv.getUint32(12,true);
  if(dv.getUint32(16,true)!==0x4e4f534a||jsonLength+28>buffer.byteLength)throw new Error("Invalid wildlife JSON");
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonLength)));
  const binStart=28+jsonLength, binLength=dv.getUint32(20+jsonLength,true);
  if(dv.getUint32(24+jsonLength,true)!==0x004e4942||binStart+binLength!==buffer.byteLength)throw new Error("Invalid wildlife binary");
  const primitive=doc.meshes?.[0]?.primitives?.[0];
  if(doc.meshes?.length!==1||doc.meshes[0].primitives.length!==1||!primitive||primitive.mode!=null&&primitive.mode!==4)throw new Error("Unexpected wildlife mesh");
  function attr(id,components,types){
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
    const C=types[a.componentType],offset=(v.byteOffset??0)+(a.byteOffset??0);
    if(!C||v.buffer!==0||v.byteStride||a.sparse||a.type!==(components===1?"SCALAR":"VEC"+components)||!Number.isInteger(a.count)||a.count>50000||a.count<1||offset<0||offset+a.count*components*C.BYTES_PER_ELEMENT>binLength)throw new Error("Invalid wildlife accessor");
    return new THREE.BufferAttribute(new C(buffer,binStart+offset,a.count*components),components);
  }
  const g=new THREE.BufferGeometry(),f={5126:Float32Array};
  g.setAttribute("position",attr(primitive.attributes.POSITION,3,f));
  g.setAttribute("normal",attr(primitive.attributes.NORMAL,3,f));
  g.setAttribute("color",attr(primitive.attributes.COLOR_0,3,f));
  g.setIndex(attr(primitive.indices,1,{5123:Uint16Array,5125:Uint32Array}));
  g.computeBoundingBox();g.computeBoundingSphere();
  return g;
}

export function wildlifeFloor(npc,map){
  return npc.presetId==="wildlife_alligator"&&!isOnLandOrBridge(npc.x,npc.z,0,map)
    ? OCEAN_SURFACE_Y-.17 : surfaceHeight(npc.x,npc.z,map);
}

// One draw per visible species; lazy loading does not affect maps without wildlife.
export class WildlifeRenderer{
  constructor(group,map,{onReady}={}){
    this.group=group;this.map=map;this.entries=new Map();this.onReady=onReady;
    this.transform=new THREE.Object3D();
    this.material=null;
  }
  load(id){
    const entry={mesh:null};this.entries.set(id,entry);
    const url=new URL("../assets/wildlife/"+WILDLIFE[id].file,import.meta.url);
    fetch(url).then(r=>{if(!r.ok)throw new Error("Wildlife asset unavailable");return r.arrayBuffer();}).then(buffer=>{
      if(this.entries.get(id)!==entry)return;
      this.material??=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:0,side:THREE.DoubleSide});
      const mesh=entry.mesh=new THREE.InstancedMesh(wildlifeGeometry(buffer),this.material,MAX_WILDLIFE);
      mesh.name=id;mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.group.add(mesh);this.onReady?.();
    }).catch(error=>{entry.failed=true;console.warn("Wildlife mesh",id,error);});
    return entry;
  }
  sync(npcs){
    for(const entry of this.entries.values())if(entry.mesh)entry.mesh.count=0;
    for(const npc of npcs){
      if(!npc||!isWildlife(npc.presetId))continue;
      const entry=this.entries.get(npc.presetId)??this.load(npc.presetId),mesh=entry.mesh;
      if(!mesh||mesh.count>=MAX_WILDLIFE)continue;
      const t=this.transform;
      t.position.set(npc.x,wildlifeFloor(npc,this.map)+.015,npc.z);
      t.rotation.set(0,npc.heading,0);t.updateMatrix();mesh.setMatrixAt(mesh.count++,t.matrix);
    }
    for(const entry of this.entries.values())if(entry.mesh)entry.mesh.instanceMatrix.needsUpdate=true;
  }
  clear(){
    for(const e of this.entries.values())if(e.mesh)e.mesh.count=0;
  }
  dispose(){
    for(const e of this.entries.values())if(e.mesh){e.mesh.removeFromParent();e.mesh.geometry.dispose();e.mesh.dispose();}
    this.entries.clear();this.material?.dispose();this.material=null;
  }
}
