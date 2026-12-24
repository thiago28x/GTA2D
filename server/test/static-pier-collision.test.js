import {test,expect} from "bun:test";
import {REGIONS} from "../../shared/regions.js";
import {loadRegionMap} from "../world/map-loader.js";
import {getPierDefs,isOnPier,isOnLandOrBridge,registerStaticPierCollisionMap} from "../../shared/island-math.js";
import {isPlayerInWater} from "../../shared/player-physics.js";
import {isVehicleInWater} from "../../shared/vehicle-physics.js";

test("static authoritative pier collision gives exact land/water answers on every authored map",()=>{
 let state=2027;
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/2**32);
 let checked=0;
 for(const {id} of REGIONS){
  const map=loadRegionMap(id,{strict:true}),linear=structuredClone(map),registered=structuredClone(map);
  const plain=getPierDefs(linear),landmarks=getPierDefs(linear,true);
  registerStaticPierCollisionMap(registered);
  expect(getPierDefs(registered)).toEqual(plain);
  expect(getPierDefs(registered,true)).toEqual(landmarks);
  const candidates=landmarks.length?landmarks:[{x:0,zCenter:0,length:16,width:4}];
  for(let i=0;i<2000;i++){
   const p=candidates[Math.floor(rand()*candidates.length)];
   const x=p.x+(rand()-.5)*(i%3===0?180:p.length*2+4);
   const z=p.zCenter+(rand()-.5)*(i%3===0?180:p.length*2+4);
   const margin=rand()*2;
   const a=[isOnPier(x,z,margin,linear),isOnLandOrBridge(x,z,margin,linear),
    isPlayerInWater(x,z,margin,linear),isVehicleInWater(x,z,linear)];
   const b=[isOnPier(x,z,margin,registered),isOnLandOrBridge(x,z,margin,registered),
    isPlayerInWater(x,z,margin,registered),isVehicleInWater(x,z,registered)];
   if(a.some((v,j)=>v!==b[j]))throw new Error(JSON.stringify({id,x,z,margin,a,b}));
   checked++;
  }
 }
 expect(checked).toBe(20000);
});

test("public definitions are never shared with private collision data; mutable editor edits and explicit registration invalidation work",()=>{
 const map={regionId:"vice-key-1",terrain:{authoredOnly:true,halfLen:100},objects:[
  {id:"test-pier",source:"added",assetType:"pier:wide",pos:[0,0,0],scale:1,rotY:0},
  {id:"ferris",source:"added",assetType:"house:ferris_pier",pos:[300,0,0],scale:1,rotY:0},
 ]};
 expect(getPierDefs(map).map(p=>p.id)).toEqual(["test-pier"]);
 expect(getPierDefs(map,true).map(p=>p.id)).toEqual(["test-pier","ferris"]);
 expect(isOnPier(0,0,0,map)).toBe(true);
 map.objects[0].pos[0]=50;
 expect(isOnPier(0,0,0,map)).toBe(false);
 expect(isOnPier(50,0,0,map)).toBe(true);
 registerStaticPierCollisionMap(map);
 const publicList=getPierDefs(map,true);publicList[0].x=9999;publicList.pop();
 expect(isOnPier(50,0,0,map)).toBe(true);
 expect(isOnPier(297.4,0,0,map)).toBe(true);
 expect(getPierDefs(map,true).length).toBe(2);
 // Explicit refresh for an edited snapshot; ongoing gameplay maps are fixed.
 map.objects[0].pos[0]=100; registerStaticPierCollisionMap(map);
 expect(isOnPier(50,0,0,map)).toBe(false);
 expect(isOnPier(100,0,0,map)).toBe(true);
 // Defensive replacement of a registered source array and length change.
 map.objects=[{...map.objects[0],pos:[150,0,0]},map.objects[1]];
 expect(isOnPier(100,0,0,map)).toBe(false);
 expect(isOnPier(150,0,0,map)).toBe(true);
 map.objects.push({id:"another",source:"added",assetType:"pier:short",pos:[200,0,0],rotY:Math.PI/2,scale:2});
 expect(isOnPier(200,0,0,map)).toBe(true);
 // New authored revisions are different objects and do not inherit old cache.
 const next=structuredClone(map);next.objects[2].deleted=true;
 registerStaticPierCollisionMap(next);
 expect(isOnPier(200,0,0,next)).toBe(false);
 expect(isOnPier(200,0,0,map)).toBe(true);
});

test("rotated/scaled pier edge margins and default-map empty source remain exact",()=>{
 const map={regionId:"vice-key-1",terrain:{authoredOnly:true},objects:[
  {id:"pier",source:"added",assetType:"pier:long",pos:[11,0,-21],rotY:.83,scale:1.35}
 ]};
 const linear=structuredClone(map);registerStaticPierCollisionMap(map);
 const p=getPierDefs(linear)[0],c=Math.cos(p.rotY),s=Math.sin(p.rotY);
 for(const margin of [0,.4,.7,2])for(const u of [-p.width/2-.001,-p.width/2,0,p.width/2,p.width/2+.001])for(const v of [-p.length/2-.001,-p.length/2,0,p.length/2,p.length/2+.001]){
  const x=p.x+u*c+v*s,z=p.zCenter-u*s+v*c;
  expect(isOnPier(x,z,margin,map)).toBe(isOnPier(x,z,margin,linear));
 }
 const empty={regionId:"rust-harbor-3",terrain:{authoredOnly:true},objects:[]};
 registerStaticPierCollisionMap(empty);
 expect(isOnPier(0,0,0,empty)).toBe(false);
 empty.objects.push({id:"new",source:"added",assetType:"pier:short",pos:[0,0,0],scale:1,rotY:0});
 expect(isOnPier(0,0,0,empty)).toBe(true);
});
