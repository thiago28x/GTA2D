import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";

mock.module("three",()=>THREE);
const {buildHomeInterior}=await import("../../game3d/home-interior.js");

// Three adjoining rooms, viewed through two partitions along the same ray.
for(const angle of [0,.46]){
  test(`home walls only cut away beside the occupied room at rotation ${angle}`,()=>{
    const c=Math.cos(angle),s=Math.sin(angle);
    const point=(u,v)=>[u*c-v*s,u*s+v*c];
    const floors=[-1,1,3].map(v=>({
      room:String(v),x:-v*s,z:v*c,w:4*c+2*s,d:4*s+2*c,finish:"wood",
      polygon:[point(-2,v-1),point(2,v-1),point(2,v+1),point(-2,v+1)],
    }));
    const walls=[0,2].map(v=>{
      const [x1,z1]=point(-2,v),[x2,z2]=point(2,v);
      return {x1,z1,x2,z2,kind:"partition",height:1.92};
    });
    const room=buildHomeInterior({label:"Rooms",localCutaway:true,wallHeight:2.52,
      floors,walls,props:[],palette:{}},new THREE.Group());
    try{
      const ray=new THREE.Raycaster(new THREE.Vector3(s,2.2,-c),new THREE.Vector3(-s,0,c));
      const visibleDepths=(player,camera)=>{
        room.updateCutaway(0,{x:-player*s,z:player*c},{x:-camera*s,z:camera*c,y:2.4});
        return ray.intersectObject(room.group).filter(hit=>hit.object.visible).map(hit=>hit.distance);
      };
      expect(visibleDepths(-1,4)[0]).toBeGreaterThan(2.8);
      expect(visibleDepths(-1,4)[0]).toBeLessThan(3.2);
      expect(visibleDepths(1,4)[0]).toBeLessThan(1.2);
      expect(visibleDepths(1,4).some(d=>d>2)).toBe(false);
      expect(visibleDepths(-1,-3).some(d=>d>2)).toBe(true);
    }finally{room.dispose();}
  });
}
