import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { spec } from "../../shared/estate-magnolia.js";
import { authoredBuildingAnchor, getAssetApproxSize, getBuildingPartColliders } from "../../shared/island-layout.js";
import { deriveDoors } from "../../shared/interiors.js";
import { canPlayerMoveTo, stepPlayerOnFoot } from "../../shared/player-physics.js";

mock.module("three",()=>THREE);
const {detail}=await import("../../buildings3d/archetypes/estateMagnolia.js");
const map=normalizeIslandMap({regionId:"vice-key-1",terrain:{polygon:[[-100,-100],[100,-100],[100,100],[-100,100]]}});

test("Magnolia stairs support the player up to the return point and back between solid columns",()=>{
  const root=new THREE.Group();
  detail(root,{spec,p:spec.palettes[0],ground:()=>new THREE.Group(),mat:()=>null});
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  const rotY=-.87, c=Math.cos(rotY), s=Math.sin(rotY);
  for(const scale of [1,2]){
    const entry={assetType:"house:mansion_magnolia",id:"qa",pos:[12,0,5],rotY,scale,seed:17};
    const size=getAssetApproxSize(entry.assetType,entry.seed,scale);
    const anchor=authoredBuildingAnchor(entry,size);
    const [door]=deriveDoors([anchor]);
    const colliders=getBuildingPartColliders(size,anchor.x,anchor.z,rotY);
    const point=({x,z})=>({x:anchor.x+scale*(x*c+z*s),z:anchor.z+scale*(z*c-x*s)});
    const first=spec.steps[0], start=point({x:first.x,z:first.z+first.d/2+.3});
    const p={...start,vx:0,vz:0,heading:0,elevY:0,animPhase:0};
    function walk(target,input){
      for(let i=0;i<180 && Math.hypot(p.x-target.x,p.z-target.z)>.1;i++){
        stepPlayerOnFoot(p,input,1/60,{colliders,map,azimuth:rotY});
        const dx=p.x-anchor.x,dz=p.z-anchor.z;
        ray.ray.origin.set((dx*c-dz*s)/scale,1,(dx*s+dz*c)/scale);
        const top=ray.intersectObject(root)[0]?.point.y ?? 0;
        expect(p.elevY).toBeCloseTo(top*scale,4);
      }
      expect(Math.hypot(p.x-target.x,p.z-target.z)).toBeLessThan(.11);
    }
    walk(door,{up:true});
    expect(p.elevY).toBeCloseTo(door.elevY);
    for(const column of spec.columns){
      const {x,z}=point(column);
      expect(canPlayerMoveTo(x,z,colliders,[],undefined,undefined,{map,elevY:p.elevY})).toBe(false);
    }
    Object.assign(p,{x:door.x,z:door.z,vx:0,vz:0,elevY:door.elevY});
    walk(start,{down:true});
    expect(p.elevY).toBe(0);
  }
});
