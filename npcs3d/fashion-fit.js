import * as THREE from "three";

/**
 * Sculpt the clothed front of a bikini bodice using the existing rig/UV layout.
 * Displacement occurs exclusively inside the painted cup band (texture rows 3-6),
 * and tapers to zero at the original chest edges. No extra overlapping meshes.
 */
export function createContouredBikiniBodice(w,h,d) {
  const geometry = new THREE.BoxGeometry(w,h,d,4,12,1);
  const position = geometry.attributes.position;
  // Four asymmetric vertical faceting steps provide a fuller, low-poly silhouette.
  const rowDepth = [0,0,0,0,0.88,1,0.45,0,0,0,0,0,0];
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    if (Math.abs(z-d*.5)>1e-5) continue;
    const row=Math.round((.5-y/h)*12);
    const side=Math.abs(x/w);
    const profile=side>=.499 ? 0 : side>=.24 ? 1 : .56;
    position.setZ(i,z+d*.36*rowDepth[row]*profile);
  }
  position.needsUpdate=true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
