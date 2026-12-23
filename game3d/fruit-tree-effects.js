import * as THREE from "three";
import { createFruitTrees } from "../shared/fruit-trees.js";
const colors={keyLime:0x9be34b,freshCoconut:0x9c703d,mango:0xf6a52a,guava:0xf0a65e,banana:0xf9da4e,papaya:0xff8438};
export function createFruitTreeEffects(scene, world, map, ground) {
  const state=createFruitTrees(map), trees=new Map(), shakes=new Map(), drops=[], leaves=[];
  const group=new THREE.Group(); group.name="Fruit tree effects";scene.add(group);
  const shape=new THREE.DodecahedronGeometry(.15,0), leafShape=new THREE.BoxGeometry(.14,.025,.08);
  const leafMat=new THREE.MeshLambertMaterial({color:0x86bd42}), mats=new Map();
  for(const c of world.cullables) {
    const id=c.obj.userData.stableId;
    if(state.entries.has(id)) trees.set(id,c.obj);
  }
  const markers=new Map(), buckets=new Map(), refills=new Map();
  const matrix=new THREE.Matrix4();
  for(const [id,obj] of trees){
    const entry=state.entries.get(id), box=new THREE.Box3().setFromObject(obj);
    if(box.isEmpty())continue;
    const center=box.getCenter(new THREE.Vector3()), size=box.getSize(new THREE.Vector3());
    const points=Array.from({length:6},(_,i)=>{
      const a=i*Math.PI/3+.16, palm=entry.fruit==="freshCoconut";
      const radius=palm?.38:Math.min(1.5,Math.max(.35,size.x*.35));
      return new THREE.Vector3(center.x+Math.cos(a)*radius,box.min.y+size.y*(palm?.76:.52)+(i%2)*.14,center.z+Math.sin(a)*radius);
    });
    if(!buckets.has(entry.fruit))buckets.set(entry.fruit,[]);
    const bucket=buckets.get(entry.fruit), row={points,offset:bucket.length*6,remaining:6,mesh:null};
    bucket.push(row);markers.set(id,row);
  }
  function setRemaining(row,count){
    row.remaining=count;
    for(let i=0;i<6;i++){
      matrix.makeScale(i<count?1:0,i<count?1:0,i<count?1:0);
      matrix.setPosition(row.points[i]);
      row.mesh.setMatrixAt(row.offset+i,matrix);
    }
    row.mesh.instanceMatrix.needsUpdate=true;
  }
  for(const [fruit,rows] of buckets){
    const mat=new THREE.MeshLambertMaterial({color:colors[fruit]});mats.set(fruit,mat);
    const mesh=new THREE.InstancedMesh(shape,mat,rows.length*6);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for(const row of rows){row.mesh=mesh;setRemaining(row,6);}
    mesh.computeBoundingSphere();group.add(mesh);
  }
  function applyCrop(event){
    const row=markers.get(event.treeId);
    if(!row)return;
    const remaining=Math.max(0,Math.min(6,event.remaining??6));
    setRemaining(row,remaining);
    if(remaining<6)refills.set(event.treeId,performance.now()+Math.max(0,event.refillMs??45000));
  }
  function sync(events=[]){
    refills.clear();
    for(const row of markers.values())if(row.remaining!==6)setRemaining(row,6);
    for(const event of events)applyCrop(event);
  }
  function finish(record){
    const {obj,rx,rz,flags}=record;
    obj.rotation.x=rx;obj.rotation.z=rz;obj.updateMatrix();obj.updateMatrixWorld(true);
    for(const [node,a,b] of flags){node.matrixAutoUpdate=a;node.matrixWorldAutoUpdate=b;}
  }
  function trigger(event){
    const obj=trees.get(event.treeId);
    if(!obj||!Object.hasOwn(colors,event.fruit))return;
    let record=shakes.get(obj);
    if(!record){
      const flags=[];
      obj.traverse(node=>{flags.push([node,node.matrixAutoUpdate,node.matrixWorldAutoUpdate]);node.matrixWorldAutoUpdate=true;});
      obj.matrixAutoUpdate=true;
      const box=new THREE.Box3().setFromObject(obj);
      record={obj,rx:obj.rotation.x,rz:obj.rotation.z,flags,t:0,box};
      shakes.set(obj,record);
    }
    record.t=0;
    applyCrop(event);
    const marker=markers.get(event.treeId);
    const box=record.box,y=box.min.y+(box.max.y-box.min.y)*.69;
    const center=box.getCenter(new THREE.Vector3());
    if(!mats.has(event.fruit))mats.set(event.fruit,new THREE.MeshLambertMaterial({color:colors[event.fruit]}));
    for(let i=0;i<Math.min(3,event.count||0);i++){
      if(drops.length>=90){drops.shift().mesh.removeFromParent();}
      const a=Math.random()*Math.PI*2, mesh=new THREE.Mesh(shape,mats.get(event.fruit));
      const point=marker?.points[(event.remaining??0)+i];
      if(point)mesh.position.copy(point);
      else mesh.position.set(center.x+Math.cos(a)*.4,y+i*.16,center.z+Math.sin(a)*.4);
      mesh.castShadow=true;group.add(mesh);
      drops.push({mesh,v:new THREE.Vector3(Math.cos(a)*(1.2+Math.random()),.65+Math.random(),Math.sin(a)*(1.2+Math.random())),age:0,bounces:0,landed:false,squash:0});
    }
    for(let i=0;i<6;i++){
      if(leaves.length>=60)leaves.shift().mesh.removeFromParent();
      const mesh=new THREE.Mesh(leafShape,leafMat);
      mesh.position.set(center.x+(Math.random()-.5),y,center.z+(Math.random()-.5));group.add(mesh);
      leaves.push({mesh,v:new THREE.Vector3((Math.random()-.5)*2,.8,(Math.random()-.5)*2),age:0});
    }
  }
  function update(dt,visible){
    group.visible=visible;
    if(!shakes.size&&!drops.length&&!leaves.length&&!refills.size)return;
    const now=performance.now();
    for(const [id,at] of refills)if(now>=at){const row=markers.get(id);if(row)setRemaining(row,6);refills.delete(id);}
    dt=Math.min(.05,dt);
    for(const [obj,r] of shakes){
      r.t+=dt;
      if(r.t>1.15){finish(r);shakes.delete(obj);continue;}
      const wave=Math.sin(r.t*29)*Math.exp(-r.t*5);
      obj.rotation.z=r.rz+wave*.055;obj.rotation.x=r.rx+wave*.032;
      obj.updateMatrix();obj.updateMatrixWorld(true);
    }
    for(let i=drops.length-1;i>=0;i--){
      const f=drops[i];f.age+=dt;
      if(f.age>22){f.mesh.removeFromParent();drops.splice(i,1);continue;}
      if(!f.landed){
        f.v.y-=9*dt;f.mesh.position.addScaledVector(f.v,dt);
        f.mesh.rotation.x+=dt*4;f.mesh.rotation.z+=dt*3;
        const floor=ground(f.mesh.position.x,f.mesh.position.z)+.15;
        if(f.mesh.position.y<=floor){
          f.mesh.position.y=floor;f.squash=.2;f.bounces++;
          f.v.y=Math.abs(f.v.y)*.38;f.v.x*=.57;f.v.z*=.57;
          if(f.bounces>=4||f.v.y<.3)f.landed=true;
        }
      }
      f.squash=Math.max(0,f.squash-dt);
      const s=Math.sin(f.squash/.2*Math.PI)*.3;
      f.mesh.scale.set(1+s*.5,1-s,1+s*.5);
    }
    for(let i=leaves.length-1;i>=0;i--){
      const p=leaves[i];p.age+=dt;p.v.y-=4*dt;p.mesh.position.addScaledVector(p.v,dt);
      p.mesh.rotation.x+=dt*8;p.mesh.rotation.z+=dt*5;
      if(p.age>1.5){p.mesh.removeFromParent();leaves.splice(i,1);}
    }
  }
  return { state, trigger, update, sync, applyCrop, isFruitRoot:obj=>trees.has(obj.userData.stableId) };
}
