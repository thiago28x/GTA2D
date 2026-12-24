import * as THREE from "three";

/**
 * Sculpt the clothed front of a bikini bodice using the existing rig/UV layout.
 * Displacement occurs exclusively inside the deeper painted cup band (texture rows 1-10),
 * and tapers to zero at the original chest edges. No extra overlapping meshes.
 */
export function createContouredBikiniBodice(w,h,d) {
  const geometry = new THREE.BoxGeometry(w,h,d,8,24,1);
  const position = geometry.attributes.position;
  // True half-ellipse with the same attachment heights and slightly lower center.
  const topRow=1, peakRow=6.5, bottomRow=11;
  // Wider outer transitions and a shallow central contour avoid pointed wedges.
  const widthDepth = [.87,.97,1,.76,0];
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    if (Math.abs(z-d*.5)>1e-5) continue;
    const row=(.5-y/h)*12;
    if(row<=topRow+1e-5 || row>=bottomRow-1e-5)continue;
    const t=(row-peakRow)/(row<peakRow ? peakRow-topRow : bottomRow-peakRow);
    const arc=Math.sqrt(Math.max(0,1-t*t));
    const column=Math.min(4,Math.round(Math.abs(x/w)*8));
    position.setZ(i,z+d*.56*arc*widthDepth[column]);
  }
  position.needsUpdate=true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
