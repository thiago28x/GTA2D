import * as THREE from "three";
import { interiorFloor } from "./interior-floor.js";

// Inlay and shadows are baked into the same pixel grid as the floorboards.
function pattern(type, x, z) {
  if (type === "tikiBar") {
    const u = Math.abs(x), v = Math.abs(z - 2.04);
    if (u > 1.92 || v > 1.41) return;
    const edge = Math.min(1.92-u, 1.41-v);
    if (edge < .07) return 0x552b32;
    if (edge < .15) return 0xf7b34e;
    const d = u + v*1.35;
    if (d < .23 || (d > .71 && d < .87)) return 0xffc45a;
    if (d < .71) return 0xb83632;
    if (d < 1.08) return 0x153e43;
    if (edge < .43) {
      const step = Math.abs((Math.max(u,v)*2.4)%1-.5);
      return step < (edge-.15)*1.45 ? 0xf1ad56 : 0x9b322f;
    }
    return Math.floor(d*6)%2 ? 0x247f73 : 0x236763;
  }
  if (type === "neonBar") {
    const u = Math.abs(x-4.55), v = Math.abs(z-2.38);
    if (u > 1.95 || v > 2.73) return;
    const edge = Math.min(1.95-u,2.73-v);
    if (edge < .065) return 0x42cddd;
    if (edge > .15 && edge < .23) return 0xe0428d;
    return Math.floor((u+v)*3)%2 ? 0x4c1e48 : 0x411c42;
  }
  // Painted compass rose set into the ship's planks.
  const u = x+.56, v = z-.43;
  const r = Math.hypot(u,v);
  if (r > 1.16) return;
  if (r > 1.09 || r < .13) return 0x4b3031;
  if (r > .99) return 0xffc16c;
  const a = Math.atan2(u,v)*4/Math.PI;
  const sector = Math.round(a);
  const tip = sector%2 ? .67 : .97;
  if (r*(1+Math.abs(a-sector)*6) < tip) return a < sector ? 0xe35d41 : 0xffdc91;
  return 0x234959;
}

export function barFloor(type, plan, group) {
  const { width,depth,centerX,centerZ,outline,colliders } = plan;
  const map = interiorFloor(type, width, depth);
  const { width:w, height:h, data } = map.image;
  const footprints = colliders.map(({x,z,body,rotY}) => ({
    x,z,...body,cos:Math.cos(rotY),sin:Math.sin(rotY),
  }));
  for (let j=0; j<h; j++) {
    for (let i=0; i<w; i++) {
      const x = centerX + ((i+.5)/w-.5)*width;
      const z = centerZ + (.5-(j+.5)/h)*depth;
      const p = 4*(j*w+i);
      const ink = pattern(type,x,z);
      if (ink) {
        data[p] = ink>>16;
        data[p+1] = ink>>8;
        data[p+2] = ink;
      }
      let shadow = 0;
      for (const f of footprints) {
        const dx = x-f.x, dz = z-f.z;
        const u = Math.abs(dx*f.cos-dz*f.sin)-f.halfW;
        const v = Math.abs(dx*f.sin+dz*f.cos)-f.halfD;
        shadow = Math.max(shadow, .49-1.45*Math.max(0,u,v));
      }
      data[p] *= 1-shadow;
      data[p+1] *= 1-shadow;
      data[p+2] *= 1-shadow*.63;
    }
  }

  const shape = new THREE.Shape(outline.map(([x,z]) => new THREE.Vector2(x,-z)));
  const geometry = new THREE.ShapeGeometry(shape);
  const { position,uv } = geometry.attributes;
  for (let i=0; i<position.count; i++) {
    uv.setXY(i, .5+(position.getX(i)-centerX)/width, .5+(position.getY(i)+centerZ)/depth);
  }
  const surface = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({map,emissiveMap:map}));
  const base = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {depth:.15,bevelEnabled:false}),
    new THREE.MeshLambertMaterial({color:0x301e30}));
  base.rotation.x = surface.rotation.x = -Math.PI/2;
  base.position.y = -.155;
  surface.receiveShadow = true;
  group.add(base,surface);
  return map;
}
