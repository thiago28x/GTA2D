import {expect,mock,test} from "bun:test";
import fs from "node:fs";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {DrivableVehicle}=await import("../../game3d/car.js");
const {StaticVehicleGroundPose}=await import("../../game3d/vehicle-ground-pose.js");
const {normalizeIslandMap}=await import("../../shared/island-map-schema.js");
const {registerStaticCoastline}=await import("../../shared/coastline-index.js");
function built(){
  const group=new THREE.Group(),bodyGroup=new THREE.Group();group.add(bodyGroup);
  return {group,bodyGroup,wheels:[],rotors:[],doors:[],meta:{name:"fixture",width:1.6,length:3.5},dispose(){}};
}
function snapshot(v){
  return {groundY:v.groundY,pos:v.group.position.toArray(),rotation:v.group.rotation.toArray(),scale:v.bodyGroup.scale.toArray()};
}
test("exact ground pose key skips repeated five terrain samples and invalidates on grade/input/map changes",()=>{
  let calls=0;
  const cache=new StaticVehicleGroundPose((x,z)=>{calls++;return x*.12+z*.34;});
  const map={terrain:{polygon:[]},roads:{},objects:[]};
  const a={...cache.resolve(map,1,2,.3,.06,true)};
  expect(calls).toBe(5);
  expect(cache.resolve(map,1,2,.3,.06,true)).toEqual(a);
  expect(calls).toBe(5);
  cache.resolve(map,1,2,.4,.06,true);expect(calls).toBe(10);
  cache.resolve(map,1,2,.4,.06,false);expect(calls).toBe(11);
  cache.resolve(map,1,2,.8,.06,false);expect(calls).toBe(11); // heading irrelevant flat/airborne grade regime
  cache.resolve(map,1,2,.8,.12,false);expect(calls).toBe(12);
  map.objects.push({});cache.resolve(map,1,2,.8,.12,false);expect(calls).toBe(13);
  map.terrain.heightEdits={};cache.resolve(map,1,2,.8,.12,false);expect(calls).toBe(14);
  cache.resolve(structuredClone(map),1,2,.8,.12,false);expect(calls).toBe(15);
});
test("real authored terrain: cached vehicle transforms exactly match uncached across idle, moving, bounce, crush and grade-regime changes",()=>{
  for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
    const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../../data/island-maps/"+name+".json",import.meta.url),"utf8")));
    registerStaticCoastline(map.terrain);
    const a=new DrivableVehicle({map,staticGround:true,built:built(),carId:"redHatchback"});
    const b=new DrivableVehicle({map,staticGround:false,built:built(),carId:"redHatchback"});
    expect(b._groundPoseCache).toBeNull();
    for(let i=0;i<200;i++){
      const n=Math.floor(i/4);
      for(const v of [a,b]){
        v.x=name==="rust-harbor-3"?-181+n*.13:172+n*.17;
        v.z=65-n*.1;
        v.heading=.1+n*.03;
        v.altitude=i%17===0?.2:0;
        v.bounceY=(i%5)*.02;
        v.fallAngle=(i%7)*.01;
        v.crushed=i%11===0;
        v.baseGroundY=i%50===0?.08:.06;
        v.syncTransform();
      }
      expect(snapshot(a)).toEqual(snapshot(b));
    }
    const changed=structuredClone(map);
    registerStaticCoastline(changed.terrain);
    a.map=b.map=changed;
    a.syncTransform();b.syncTransform();
    expect(snapshot(a)).toEqual(snapshot(b));
    for(const v of [a,b]){
      v.sinking=true;v.groundY=-.3;v.syncTransform();
    }
    expect(snapshot(a)).toEqual(snapshot(b));
    a.dispose();b.dispose();
  }
  for(const carId of ["speedboat","helicopter"]){
    const v=new DrivableVehicle({carId,built:built(),staticGround:true});
    expect(v._groundPoseCache).toBeNull();
    v.dispose();
  }
});

test("a taxi shoved left lifts both right tires, rebounds once and settles without changing physics", () => {
  for (const side of [1, -1]) {
    const v = new DrivableVehicle({ carId: "yellowTaxiCab", built: built(), heading: 1.2, speed: 8 });
    const initial = snapshot(v);
    const height = (x, z) => v.group.localToWorld(new THREE.Vector3(x, 0, z)).y - v.groundY;
    v.tipFromBump(side, 0.8);
    const advance = dt => { v.advanceBumpTip(dt); v.syncTransform(); };
    advance(0.09);
    for (const z of [-1.3, 1.3]) {
      expect(height(-side * v.halfW, z)).toBeGreaterThan(0.55);
      expect(height(side * v.halfW, z)).toBeCloseTo(0, 5);
    }
    v.tipFromBump(side, 0.8); // delayed room confirmation must not restart it
    advance(0.15);
    expect(height(-side * v.halfW, 1.3)).toBeCloseTo(0, 5);
    advance(0.05);
    expect(height(-side * v.halfW, 1.3)).toBeGreaterThan(0.05);
    advance(0.06);
    expect(snapshot(v)).toEqual(initial);
    expect(v.speed).toBe(8);
  }
});
