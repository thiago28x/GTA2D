import * as THREE from "three";

/**
 * Sculpt the clothed front of a bikini bodice using the existing rig/UV layout.
 * Displacement occurs exclusively inside the deeper painted cup band (texture rows 1-10),
 * and tapers to zero at the original chest edges. No extra overlapping meshes.
 */
export function createContouredBikiniBodice(w,h,d) {
  const geometry = new THREE.BoxGeometry(w,h,d,8,12,1);
  const position = geometry.attributes.position;
  // Tear-shaped profile: long upper slope, fullness below center, then a rounded return.
  const rowDepth = [0,0,.12,.29,.47,.68,.87,1,.96,.72,.29,0,0];
  // Wider outer transitions and a shallow central contour avoid pointed wedges.
  const widthDepth = [.87,.97,1,.76,0];
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    if (Math.abs(z-d*.5)>1e-5) continue;
    const row=Math.round((.5-y/h)*12);
    const column=Math.min(4,Math.round(Math.abs(x/w)*8));
    position.setZ(i,z+d*.56*rowDepth[row]*widthDepth[column]);
  }
  position.needsUpdate=true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
