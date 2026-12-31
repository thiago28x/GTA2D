import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import {MAGNOLIA_INTERIOR as plan} from "../../shared/magnolia-interior.js";

mock.module("three",()=>THREE);
const {buildHomeInterior}=await import("../../game3d/home-interior.js");

test("Magnolia entry has a closed surround and continuous door face below the handle",()=>{
  const wall=plan.walls.find(w=>w.entryDoor);
  const room=buildHomeInterior(plan,new THREE.Group());
  try{
    room.group.updateMatrixWorld(true);
    const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,0,1),0,.6);
    const depth=(u,y)=>{
      ray.ray.origin.set(wall.x1+(wall.x2-wall.x1)*u,y,wall.z1-.4);
      return ray.intersectObject(room.group)[0]?.distance;
    };
    for(const y of [.85,1.4,1.9])for(let i=1;i<20;i++)
      expect(depth(i/20,y)).toBeDefined();
    const face=depth(.5,.3);
    for(let i=4;i<=18;i++)expect(depth(.5,i*.05)).toBeCloseTo(face,4);
  }finally{room.dispose();}
});
