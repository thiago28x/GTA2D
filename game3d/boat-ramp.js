import * as THREE from "three";
import { BOAT_RAMP, boatRampLocalHeight } from "../shared/boat-ramp.js";

const mat = color => new THREE.MeshLambertMaterial({ color });
const concrete=mat("#a7a296"), wet=mat("#727775"), groove=mat("#8a887c"),
  timber=mat("#665b49"), cap=mat("#f4cc75"), paint=mat("#e1c584");
const unit=new THREE.BoxGeometry(1,1,1);

export function createBoatRamp() {
  const g=new THREE.Group();
  const {halfWidth,start,crest,end}=BOAT_RAMP;
  const box=(x,y,z,w,h,d,m,pitch=0)=>{
    const part=new THREE.Mesh(unit,m);part.position.set(x,y,z);part.scale.set(w,h,d);
    part.rotation.x=pitch;part.receiveShadow=true;g.add(part);return part;
  };
  const span=(xa,xb,za,zb,h,material,dy=0)=>{
    const a=boatRampLocalHeight(za)+dy,b=boatRampLocalHeight(zb)+dy;
    const geo=new THREE.BufferGeometry();
    // Solid top and long sides; the slab continues underwater, never floating.
    geo.setAttribute("position",new THREE.Float32BufferAttribute([
      xa,a,za, xa,b,zb, xb,b,zb, xb,a,za,
      xa,a-h,za, xa,b-h,zb, xb,b-h,zb, xb,a-h,za,
    ],3));
    geo.setIndex([0,1,2,0,2,3, 0,4,5,0,5,1, 3,2,6,3,6,7,
      0,3,7,0,7,4, 1,5,6,1,6,2]);
    geo.computeVertexNormals();
    const part=new THREE.Mesh(geo,material);part.receiveShadow=true;g.add(part);return part;
  };
  span(-halfWidth,halfWidth,start,crest,.20,concrete);
  span(-halfWidth,halfWidth,crest,3.15,.24,concrete);
  span(-halfWidth,halfWidth,3.15,end,.24,wet);
  // Broom-cut traction strips and timber rub strips stand proud of the slab,
  // not in the middle of the launch channel.
  const pitch=Math.atan2(boatRampLocalHeight(crest)-boatRampLocalHeight(end),end-crest);
  for (let z=1.14;z<5.65;z+=.32) box(0,boatRampLocalHeight(z)+.008,z,4.72,.019,.039,groove,pitch);
  for (const s of [-1,1]) {
    const x=s*(halfWidth-.075);
    span(x-.07,x+.07,start,crest,.11, timber,.14);
    span(x-.07,x+.07,crest,4.9,.11, timber,.14);
    box(s*(halfWidth-.26),boatRampLocalHeight(-.2)+.012,-.2,.065,.017,1.65,paint);
    for (const z of [-1.85,.42]) {
      box(s*(halfWidth+.22),boatRampLocalHeight(z)+.22,z,.16,.44,.16,timber);
      box(s*(halfWidth+.22),boatRampLocalHeight(z)+.41,z,.171,.12,.171,cap);
    }
  }
  return g;
}
