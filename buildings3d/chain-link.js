import * as THREE from "three";
import { createPixelMaterial } from "./textures.js";

export function addChainLink(root, textures, sections, box, steel) {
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
  for (const [x,z,w,d] of sections) {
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
}
