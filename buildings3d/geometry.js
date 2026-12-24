import * as THREE from "three";

// An editor builder may explicitly capture only fresh allocations from
// these geometry helpers. Module-level cached primitives/materials never
// enter the scope. Gameplay callers do not allocate tracking sets.
let activePrivateCapture=null;
export function capturePrivateBuildingResources(build){
  const previous=activePrivateCapture,resources=new Set();
  activePrivateCapture=resources;
  try{return {value:build(),resources};}
  finally{activePrivateCapture=previous;}
}
function privateResource(resource){activePrivateCapture?.add(resource);return resource;}

/**
 * Builds a box whose UVs are scaled strictly in world units (meters),
 * so repeating pixel textures (32x32 = 2x2 world units) maintain identical
 * texel density across walls, chimneys, trim, and roofs of any size.
 */
export function createWorldBox(width, height, depth, material, tileWorldSize = 2.0) {
  const geo = privateResource(new THREE.BoxGeometry(width, height, depth));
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
 * Extrudes an arbitrary 2D `[x, z]` polygon upward from `y = 0` to `height`
 * with seamless world-unit UVs matching `createWorldBox`.
 */
export function createWorldPolygonPrism(polygon, height, material, {
  tileWorldSize = 2.0,
  vOffset = 0,
  uOrigin = [0, 0],
} = {}) {
  const shape = new THREE.Shape();
  polygon.forEach(([px, pz], i) => {
    if (i === 0) shape.moveTo(px, -pz);
    else shape.lineTo(px, -pz);
  });
  shape.closePath();

  const geo = privateResource(new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 1,
  }));
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const [ox, oz] = uOrigin;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    let u, v;
    if (Math.abs(ny) > 0.5) {
      u = (x - ox) / tileWorldSize;
      v = (z - oz) / tileWorldSize;
    } else if (Math.abs(nx) > 0.99) {
      u = (z - oz) / tileWorldSize;
      v = (y + vOffset) / tileWorldSize;
    } else if (Math.abs(nz) > 0.99) {
      u = (x - ox) / tileWorldSize;
      v = (y + vOffset) / tileWorldSize;
    } else {
      u = (-(x - ox) * nz + (z - oz) * nx) / tileWorldSize;
      v = (y + vOffset) / tileWorldSize;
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

  const geo = privateResource(new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
  }));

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
  // Opt-in: solid wedge under the slab, closing the open side triangles
  // when the lean-to caps a room/bump-out instead of shading open space.
  fillMaterial = null,
  fillWidth = null,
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

  if (fillMaterial) {
    // Triangular prism: back edge rises to the slab underside, front tip
    // lands on the wall top (local y=0), cheeks flush with the room below.
    const fw = fillWidth ?? width;
    const shape = new THREE.Shape();
    shape.moveTo(-depth * 0.5, 0);
    shape.lineTo(depth * 0.5, 0);
    shape.lineTo(-depth * 0.5, slopeDrop + 0.03);
    shape.closePath();
    const geo = privateResource(new THREE.ExtrudeGeometry(shape, { depth: fw, bevelEnabled: false }));
    geo.translate(0, 0, -fw * 0.5);
    geo.rotateY(-Math.PI / 2); // shape X (depth) -> world Z, extrusion -> world X
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) / tileWorldSize, uv.getY(i) / tileWorldSize);
    }
    uv.needsUpdate = true;
    const mat = privateResource(fillMaterial.clone());
    mat.side = THREE.DoubleSide;
    const wedge = new THREE.Mesh(geo, mat);
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    group.add(wedge);
  }

  return group;
}

/**
 * Builds a clean 4-sided hip roof (for Ref #2 Coastal Stilt House) with world-space UVs
 * and a crisp overhanging fascia trim skirt.
 */
export function createHipRoof({
  width,
  depth,
  ridgeHeight = 1.25,
  overhang = 0.3,
  fasciaHeight = 0.14,
  roofMaterial,
  trimMaterial,
  tileWorldSize = 2.0,
  rearExtension = 0,
}) {
  const group = new THREE.Group();

  const w = width + overhang * 2;
  const d = depth + overhang * 2;
  const hw = w * 0.5;
  const hd = d * 0.5;

  // Keep the original ridge and front slope when only the rear eave is extended.
  const originalDepth = d - rearExtension;
  const ridgeZ = rearExtension * 0.5;
  const alongX = w >= originalDepth;
  const ridgeHalf = Math.max(0.05, Math.abs(w - originalDepth) * 0.5);

  const pFL = [-hw, fasciaHeight, hd];
  const pFR = [hw, fasciaHeight, hd];
  const pBR = [hw, fasciaHeight, -hd];
  const pBL = [-hw, fasciaHeight, -hd];

  const rA = alongX ? [-ridgeHalf, fasciaHeight + ridgeHeight, ridgeZ] : [0, fasciaHeight + ridgeHeight, ridgeZ + ridgeHalf];
  const rB = alongX ? [ridgeHalf, fasciaHeight + ridgeHeight, ridgeZ] : [0, fasciaHeight + ridgeHeight, ridgeZ - ridgeHalf];

  const positions = [];
  const uvs = [];

  function pushTri(a, b, c) {
    positions.push(...a, ...b, ...c);
    // Project UVs cleanly in world space based on face normal
    const v1 = new THREE.Vector3(...a);
    const v2 = new THREE.Vector3(...b);
    const v3 = new THREE.Vector3(...c);
    const n = new THREE.Vector3().subVectors(v2, v1).cross(new THREE.Vector3().subVectors(v3, v1)).normalize();

    for (const p of [a, b, c]) {
      if (Math.abs(n.x) > Math.abs(n.z)) {
        const slopeDist = Math.hypot(p[0], p[1] - fasciaHeight);
        uvs.push((p[2] + hd) / tileWorldSize, slopeDist / tileWorldSize);
      } else {
        const slopeDist = Math.hypot(p[2], p[1] - fasciaHeight);
        uvs.push((p[0] + hw) / tileWorldSize, slopeDist / tileWorldSize);
      }
    }
  }

  if (alongX) {
    // Front slope (+Z): pFL -> pFR -> rB -> rA
    pushTri(pFL, pFR, rB);
    pushTri(pFL, rB, rA);
    // Back slope (-Z): pBR -> pBL -> rA -> rB
    pushTri(pBR, pBL, rA);
    pushTri(pBR, rA, rB);
    // Right hip (+X): pFR -> pBR -> rB
    pushTri(pFR, pBR, rB);
    // Left hip (-X): pBL -> pFL -> rA
    pushTri(pBL, pFL, rA);
  } else {
    // Right slope (+X): pFR -> pBR -> rB -> rA
    pushTri(pFR, pBR, rB);
    pushTri(pFR, rB, rA);
    // Left slope (-X): pBL -> pFL -> rA -> rB
    pushTri(pBL, pFL, rA);
    pushTri(pBL, rA, rB);
    // Front hip (+Z): pFL -> pFR -> rA
    pushTri(pFL, pFR, rA);
    // Back hip (-Z): pBR -> pBL -> rB
    pushTri(pBR, pBL, rB);
  }

  const geo = privateResource(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();

  const roofMesh = new THREE.Mesh(geo, roofMaterial);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  // Crisp fascia eaves band underneath
  const fascia = createWorldBox(w + 0.04, fasciaHeight, d + 0.04, trimMaterial, tileWorldSize);
  fascia.position.y = fasciaHeight * 0.5;
  group.add(fascia);

  return group;
}

/**
 * Builds an exterior wooden staircase descending from y=height (at z=0) down to y=0 (at z=+depth).
 */
export function createStairs({
  width = 0.9,
  height = 1.65,
  depth = 1.5,
  steps = 6,
  stepMaterial,
  stringerMaterial,
}) {
  const group = new THREE.Group();
  const stepH = height / steps;
  const stepD = depth / steps;

  for (let i = 0; i < steps; i++) {
    const tread = createWorldBox(width, 0.09, stepD + 0.04, stepMaterial);
    tread.position.set(0, height - (i + 0.5) * stepH, (i + 0.5) * stepD);
    group.add(tread);
  }

  // Two angled side stringers
  const len = Math.hypot(height, depth);
  const angle = Math.atan2(height, depth);
  for (const sx of [-width * 0.46, width * 0.46]) {
    const stringer = createWorldBox(0.08, 0.16, len, stringerMaterial);
    stringer.position.set(sx, height * 0.5 - 0.06, depth * 0.5);
    stringer.rotation.x = angle;
    group.add(stringer);
  }

  return group;
}

/**
 * Builds a porch/deck railing segment along the local X axis (centered at x=0, bottom at y=0).
 */
export function createRailing({
  length,
  height = 0.72,
  postSpacing = 1.1,
  material,
  slatted = true,
}) {
  const group = new THREE.Group();

  // Top & bottom horizontal rails
  const topRail = createWorldBox(length, 0.08, 0.09, material);
  topRail.position.y = height - 0.04;
  group.add(topRail);

  const botRail = createWorldBox(length, 0.07, 0.08, material);
  botRail.position.y = 0.14;
  group.add(botRail);

  // Corner / structural posts
  const postCount = Math.max(2, Math.round(length / postSpacing) + 1);
  for (let i = 0; i < postCount; i++) {
    const x = -length * 0.5 + (i / (postCount - 1)) * length;
    const post = createWorldBox(0.1, height + 0.04, 0.1, material);
    post.position.set(x, (height + 0.04) * 0.5, 0);
    group.add(post);
  }

  if (slatted) {
    const balusterStep = 0.22;
    const count = Math.floor((length - 0.2) / balusterStep);
    for (let i = 1; i <= count; i++) {
      const x = -length * 0.5 + i * balusterStep;
      const slat = createWorldBox(0.055, height - 0.2, 0.05, material);
      slat.position.set(x, 0.14 + (height - 0.2) * 0.5, 0);
      group.add(slat);
    }
  } else {
    // Mid horizontal rail (white porch rail style)
    const midRail = createWorldBox(length, 0.07, 0.06, material);
    midRail.position.y = height * 0.52;
    group.add(midRail);
  }

  return group;
}

// Keep the source dimensions on the mesh so a cloned or trimmed lot can be rebuilt.
export function createGroundPad(width, height, depth, material, tile = 2) {
  const mesh = createWorldBox(width, height, depth, material, tile);
  mesh.userData.groundPad = { width, height, depth, tile };
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}
