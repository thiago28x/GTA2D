import * as THREE from "three";

let grain;
export function canopyGrain() {
  if (grain) return grain;
  // Neutral first texel keeps bark and other untextured parts unchanged in
  // mixed foliage batches. Sparse two-pixel flecks break up broad facets.
  const data = new Uint8Array(32*32*4).fill(255);
  let seed = 37;
  for (let i=1; i<1023; i++) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    if (seed % 10) continue;
    const shade = 170 + (seed >>> 26);
    data.fill(shade,i*4,i*4+3);
    if (seed & 256) data.fill(shade,i*4+4,i*4+7);
  }
  grain = new THREE.DataTexture(data,32,32);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.generateMipmaps = true;
  grain.minFilter = THREE.NearestMipmapLinearFilter;
  grain.magFilter = THREE.NearestFilter;
  grain.needsUpdate = true;
  return grain;
}

export function isCanopyGrain(map) {
  return map === grain && !!grain;
}

// Project each flat triangle along its dominant normal to avoid stretching
// the pattern at the poles. Built once per shared crown geometry.
export function canopyUVs(geometry, first = 0) {
  const {position,normal} = geometry.attributes;
  const uv = new Float32Array(position.count*2);
  for (let i=first;i<position.count;i++) {
    const x=Math.abs(normal.getX(i)), y=Math.abs(normal.getY(i)), z=Math.abs(normal.getZ(i));
    uv[2*i] = (x>y && x>z ? position.getZ(i) : position.getX(i)) * .46;
    uv[2*i+1] = (y>=x && y>z ? position.getZ(i) : position.getY(i)) * .46;
  }
  geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  return geometry;
}
