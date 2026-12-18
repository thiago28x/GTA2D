import * as THREE from "three";
import { createWorldBox } from "../geometry.js";
import { createDrivewayTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";
import { yardFences, yardShed, yardWidth, yardDepth } from "../../shared/impound-yard.js";

export function buildImpoundYard(recipe, textures) {
  const root = new THREE.Group();
  root.name = "Police impound yard";
  const steel = createPixelMaterial("#83979b"), dark = createPixelMaterial("#243542");
  const yellow = createPixelMaterial("#ffbc32"), paint = createPixelMaterial("#e8dec2");
  const asphalt = createDrivewayTexture("#545962", recipe.seed);
  textures.push(asphalt);
  function box(x,y,z,w,h,d,mat) {
    const mesh = createWorldBox(w,h,d,mat);
    mesh.position.set(x,y,z);
    root.add(mesh);
    return mesh;
  }
  box(0,0,0,yardWidth,.14,yardDepth,createPixelMaterial(asphalt));
  for (let i=0; i<=4; i++) {
    const x = -6.5 + i*2.5;
    box(x,.08,-2,.09,.02,5,paint);
    if (i<4) box(x+1.25,.16,-4,1.65,.18,.22,yellow);
  }

  // Repeat a cutout diamond pattern instead of building thousands of wire segments.
  const pixels = new Uint8Array(16*16*4);
  for (let y=0; y<16; y++) for (let x=0; x<16; x++) {
    if ((x+y)%16 < 2 || (x-y+16)%16 < 2) pixels.set([255,255,255,255], (y*16+x)*4);
  }
  const wire = new THREE.DataTexture(pixels,16,16);
  wire.wrapS = wire.wrapT = THREE.RepeatWrapping;
  wire.needsUpdate = true;
  textures.push(wire);
  const meshMat = createPixelMaterial(wire, {color: "#93a4aa", alphaTest: .5, side: THREE.DoubleSide});
  for (const [x,z,w,d] of yardFences) {
    const length = Math.max(w,d);
    const geo = new THREE.PlaneGeometry(length,1.85);
    const uv = geo.attributes.uv;
    for (let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*length*2.5,uv.getY(i)*4);
    const panel = new THREE.Mesh(geo,meshMat);
    panel.position.set(x,1.12,z);
    if (d>w) panel.rotation.y = Math.PI/2;
    root.add(panel);
    const n = Math.ceil(length/2.8);
    for (let i=0;i<=n;i++) {
      const t = i/n-.5;
      box(x+(w>d?w*t:0),1.13,z+(d>w?d*t:0),.13,2.2,.13,steel);
    }
    for (const y of [.2,2.05]) box(x,y,z,w,.08,d,steel);
  }
  // Sliding gate parked against the inside of the east fence.
  for (const y of [.24,2]) box(6.84,y,-2.5,.14,.15,5,dark);
  for (let i=0;i<12;i++) box(6.84,1.1,-4.9+i*.43,.09,1.75,.07,steel);
  for (const z of [0,5]) {
    box(7,1.18,z,.25,2.3,.25,yellow);
    for (const y of [.5,1.1,1.7]) box(7,y,z,.27,.27,.27,dark);
  }
  const sign = createSignPanel("IMPOUND",3,.76,{bgColor:"#182f4b",textColor:"#ffda66",twoSided:true});
  sign.position.set(7.12,1.25,-2.5);
  sign.rotation.y = Math.PI/2;
  root.add(sign);

  const [x,z,w,d] = yardShed;
  box(x,1.2,z,w,2.3,d,steel);
  box(x,2.4,z,w+.3,.18,d+.3,dark);
  box(x-.65,1.08,z+d/2,1,2,.1,dark);
  box(x+.62,1.5,z+d/2,.89,.68,.13,dark);
  box(x+.62,1.5,z+d/2+.08,.78,.55,.04,createPixelMaterial("#72a4b2"));
  const lamp = new THREE.MeshBasicMaterial({color: "#fff1bd"});
  for (const side of [-1,1]) {
    const px = side*6.72, pz = -side*4.65;
    box(px,2,pz,.13,4,.13,dark);
    box(px,3.95,pz,1.15,.5,.42,dark);
    box(px,3.95,pz+side*.22,1,.36,.04,lamp);
    box(px-side*.22,2.9,pz,.55,.22,.55,paint);
    box(px-side*.22,2.9,pz+side*.3,.2,.15,.12,dark);
  }
  return root;
}
