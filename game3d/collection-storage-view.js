import * as THREE from "three";
import { STORAGE_FIND_RANGE } from "../shared/collection-storage-finds.js";
import { createPickupGlints } from "./pickup-glint.js";

// A low-poly converter is a little oblong perforated metal canister with
// tapered necks, pipe stubs and weld bands. Geometry/materials are reused.
export function createCollectionStorageView(scene) {
  const group=new THREE.Group();
  group.name="Storage room finds"; group.visible=false; scene.add(group);
  const entries=new Map(),glints=createPickupGlints();
  const geos={
    shell:new THREE.CylinderGeometry(.12,.12,.32,8,1),
    taper:new THREE.CylinderGeometry(.045,.12,.08,8,1),
    pipe:new THREE.CylinderGeometry(.044,.044,.115,8,1),
    band:new THREE.CylinderGeometry(.123,.123,.018,8,1),
    hole:new THREE.CylinderGeometry(.031,.031,.006,8,1)
  };
  const steel=new THREE.MeshLambertMaterial({color:"#a7afb0"});
  const weld=new THREE.MeshLambertMaterial({color:"#c5c1ae"});
  const inside=new THREE.MeshLambertMaterial({color:"#363b39"});
  const bodyMats={
    catalyticConverter:new THREE.MeshLambertMaterial({color:"#7d8c8b"}),
    catalyticConverterSport:new THREE.MeshLambertMaterial({color:"#baa06e"}),
    catalyticConverterVintage:new THREE.MeshLambertMaterial({color:"#9c7863"}),
  };
  function make(find){
    const model=new THREE.Group(), body=bodyMats[find.itemId]??bodyMats.catalyticConverter;
    const piece=(geo,mat,x,turn=Math.PI/2)=>{
      const mesh=new THREE.Mesh(geo,mat);
      mesh.rotation.z=turn;mesh.position.set(x,.134,0);model.add(mesh);return mesh;
    };
    piece(geos.shell,body,0);
    for(const side of [-1,1]){
      piece(geos.taper,steel,.20*side,-side*Math.PI/2);
      piece(geos.pipe,steel,.296*side);
      piece(geos.band,weld,.142*side);
      piece(geos.hole,inside,.356*side);
    }
    const sparkle=glints.attach(model,.32);
    model.position.set(find.x,(find.y??0)+.006,find.z);model.rotation.y=find.heading??0;
    group.add(model);
    return {find,model,sparkle};
  }
  function remove(id){
    const entry=entries.get(id);if(!entry)return;
    entry.model.removeFromParent();entries.delete(id);
  }
  function sync(finds=[]){
    const wanted=new Set(finds.map(f=>f.id));for(const id of entries.keys())if(!wanted.has(id))remove(id);
    for(const find of finds)if(!entries.has(find.id))entries.set(find.id,make(find));
  }
  function nearest(position){
    if(!group.visible||!position||Math.abs(position.elevY??0)>.4)return null;
    let best=null,d=STORAGE_FIND_RANGE;
    for(const {find} of entries.values()){
      const range=Math.hypot(position.x-find.x,position.z-find.z);
      if(range<=d){best=find;d=range;}
    }
    return best;
  }
  function update(player,time=performance.now(),visible=true){
    group.visible=Boolean(visible)&&entries.size>0;
    if(!group.visible)return;
    for(const {find,model,sparkle} of entries.values()){
      const d=Math.hypot(player.x-find.x,player.z-find.z);
      model.visible=d<=12;
      glints.update(sparkle,find.x,find.z,time,d,true);
    }
  }
  function dispose(){
    group.removeFromParent();entries.clear();glints.dispose();
    for(const g of Object.values(geos))g.dispose();
    for(const m of [...Object.values(bodyMats),steel,weld,inside])m.dispose();
  }
  return {group,sync,nearest,remove,update,dispose};
}
