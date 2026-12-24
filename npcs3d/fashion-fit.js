import * as THREE from "three";

/**
 * Sculpt the clothed front of a bikini bodice using the existing rig/UV layout.
 * Displacement occurs exclusively inside the deeper painted cup band (texture rows 1-8),
 * and tapers to zero at the original chest edges. No extra overlapping meshes.
 */
export function createContouredBikiniBodice(w,h,d) {
  const geometry = new THREE.BoxGeometry(w,h,d,8,12,1);
  const position = geometry.attributes.position;
  // Rounded upper and lower slopes around a thick plateau, instead of a shelf.
  const rowDepth = [0,0,.23,.61,.88,1,.96,.74,.31,0,0,0,0];
  // Wider outer transitions and a shallow central contour avoid pointed wedges.
  const widthDepth = [.76,.91,1,.58,0];
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    if (Math.abs(z-d*.5)>1e-5) continue;
    const row=Math.round((.5-y/h)*12);
    const column=Math.min(4,Math.round(Math.abs(x/w)*8));
    position.setZ(i,z+d*.47*rowDepth[row]*widthDepth[column]);
  }
  position.needsUpdate=true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
