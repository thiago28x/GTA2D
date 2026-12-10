import * as THREE from "three";

/**
 * Builds a box whose UVs are scaled strictly in world units (meters),
 * so repeating pixel textures (32x32 = 2x2 world units) maintain identical
 * texel density across walls, chimneys, trim, and roofs of any size.
 */
export function createWorldBox(width, height, depth, material, tileWorldSize = 2.0) {
  const geo = new THREE.BoxGeometry(width, height, depth);
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));

    let u, v;
    if (nx > 0.5) {
      // +X / -X faces
      u = (z + depth * 0.5) / tileWorldSize;
      v = (y + height * 0.5) / tileWorldSize;
    } else if (ny > 0.5) {
      // +Y / -Y faces
      u = (x + width * 0.5) / tileWorldSize;
      v = (z + depth * 0.5) / tileWorldSize;
    } else {
      // +Z / -Z faces
      u = (x + width * 0.5) / tileWorldSize;
      v = (y + height * 0.5) / tileWorldSize;
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a solid triangular gable end wall prism (fills the triangle under a gable roof).
 * Ridge runs along the X axis by default (gable triangles at +X and -X ends).
 */
export function createGableEndWalls(width, depth, ridgeHeight, wallMaterial, tileWorldSize = 2.0) {
  // Extrude a triangle in XY plane along Z, then rotate so ridge runs along X
  const shape = new THREE.Shape();
  const halfD = depth * 0.5;
  shape.moveTo(-halfD, 0);
  shape.lineTo(halfD, 0);
  shape.lineTo(0, ridgeHeight);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
  });

  // Center along extrusion axis (Z) and rotate so extrusion runs along X
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI / 2);

  // World-space UV projection so horizontal clapboard matches wall below seamlessly
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    if (nx > 0.5) {
      uv.setXY(i, (z + halfD) / tileWorldSize, y / tileWorldSize);
    } else {
      uv.setXY(i, (x + width * 0.5) / tileWorldSize, y / tileWorldSize);
    }
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, wallMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a complete pitched gable roof (two overhanging roof slabs + ridge cap + gable end walls).
 * Local origin is at the bottom-center of the gable (sitting right on top of wallHeight).
 * Ridge runs along the local X axis by default; set ridgeAxis = "z" to rotate 90 deg.
 */
export function createGableRoof({
  width,
  depth,
  ridgeHeight,
  overhangX = 0.28,
  overhangZ = 0.32,
  thickness = 0.14,
  roofMaterial,
  trimMaterial,
  gableWallMaterial,
  ridgeAxis = "x",
  tileWorldSize = 2.0,
}) {
  const group = new THREE.Group();

  // If ridge runs along Z, build along X with swapped width/depth then rotate Y 90°
  const w = ridgeAxis === "x" ? width : depth;
  const d = ridgeAxis === "x" ? depth : width;

  // Solid triangular gable attic volume
  const gablePrism = createGableEndWalls(w - 0.02, d - 0.02, ridgeHeight, gableWallMaterial, tileWorldSize);
  group.add(gablePrism);

  // Roof slope geometry
  const halfSpan = d * 0.5;
  const slopeAngle = Math.atan2(ridgeHeight, halfSpan);
  const runWithOverhang = halfSpan + overhangZ;
  const slopeLen = runWithOverhang / Math.cos(slopeAngle) + 0.08;
  const totalLenX = w + overhangX * 2;

  // Use multi-material array so top/bottom is shingles and edges are crisp fascia trim
  const slopeMats = [
    trimMaterial, // +X
    trimMaterial, // -X
    roofMaterial, // +Y (top shingle surface)
    trimMaterial, // -Y (soffit underside)
    trimMaterial, // +Z (front eave fascia)
    trimMaterial, // -Z (back eave fascia)
  ];

  const halfDrop = (runWithOverhang - halfSpan) * Math.tan(slopeAngle);
  const midY = (ridgeHeight - halfDrop) * 0.5 + thickness * 0.5;
  const midZ = (runWithOverhang * 0.5);

  // +Z slope (front-right facing)
  const slopePos = createWorldBox(totalLenX, thickness, slopeLen, slopeMats, tileWorldSize);
  slopePos.position.set(0, midY, midZ * 0.98);
  slopePos.rotation.x = slopeAngle;
  group.add(slopePos);

  // -Z slope (back-left facing)
  const slopeNeg = createWorldBox(totalLenX, thickness, slopeLen, slopeMats, tileWorldSize);
  slopeNeg.position.set(0, midY, -midZ * 0.98);
  slopeNeg.rotation.x = -slopeAngle;
  group.add(slopeNeg);

  // Crisp ridge beam cap along the peak
  const ridgeCap = createWorldBox(totalLenX + 0.02, 0.12, 0.18, trimMaterial, tileWorldSize);
  ridgeCap.position.set(0, ridgeHeight + thickness * 0.55, 0);
  group.add(ridgeCap);

  if (ridgeAxis === "z") {
    group.rotation.y = Math.PI / 2;
  }

  return group;
}

/**
 * Builds a single-slope lean-to roof (for carports, porches, and door awnings).
 * Origin at bottom-center; slopes downward toward +Z.
 */
export function createLeanToRoof({
  width,
  depth,
  slopeDrop = 0.22,
  thickness = 0.1,
  roofMaterial,
  trimMaterial,
  tileWorldSize = 2.0,
}) {
  const group = new THREE.Group();
  const angle = Math.atan2(slopeDrop, depth);
  const slopeLen = Math.hypot(depth, slopeDrop);

  const mats = [
    trimMaterial,
    trimMaterial,
    roofMaterial,
    trimMaterial,
    trimMaterial,
    trimMaterial,
  ];

  const slab = createWorldBox(width, thickness, slopeLen, mats, tileWorldSize);
  slab.rotation.x = angle;
  slab.position.set(0, slopeDrop * 0.5 + thickness * 0.5, 0);
  group.add(slab);

  return group;
}
