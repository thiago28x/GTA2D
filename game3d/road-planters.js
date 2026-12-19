import * as THREE from "three";

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 });
const variants = new Map();
export const PLANTER_STYLES = ["concrete-bloom", "terracotta-agave", "timber-herbs"];

function getPlanterGeometry(style) {
  if (variants.has(style)) return variants.get(style);
  const positions = [], normals = [], colors = [];
  function piece(source, tint, x, y, z, pitch = 0, yaw = 0, roll = 0) {
    const geo = source.index ? source.toNonIndexed() : source;
    geo.rotateX(pitch).rotateY(yaw).rotateZ(roll).translate(x, y, z);
    const p = geo.attributes.position.array, n = geo.attributes.normal.array;
    const c = new THREE.Color(tint);
    for (let i = 0; i < p.length; i += 3) {
      positions.push(p[i], p[i + 1], p[i + 2]);
      normals.push(n[i], n[i + 1], n[i + 2]);
      colors.push(c.r, c.g, c.b);
    }
    if (geo !== source) geo.dispose();
    source.dispose();
  }
  const box = (w, h, d, tint, x, y, z, pitch = 0, yaw = 0, roll = 0) =>
    piece(new THREE.BoxGeometry(w, h, d), tint, x, y, z, pitch, yaw, roll);
  const tuft = (r, tint, x, y, z) =>
    piece(new THREE.IcosahedronGeometry(r, 0), tint, x, y, z, 0, 0.35);

  if (style === "concrete-bloom") {
    box(0.48, 0.09, 0.91, "#76756e", 0, 0.04, 0);
    box(0.55, 0.34, 1.06, "#acada1", 0, 0.22, 0);
    box(0.62, 0.075, 1.13, "#cecbb8", 0, 0.405, 0);
    box(0.49, 0.025, 0.98, "#4f402e", 0, 0.446, 0);
    for (const [z, color] of [[-0.34, "#ef6479"], [0, "#ffe098"], [0.34, "#df617a"]]) {
      tuft(0.19, "#356346", -0.025, 0.55, z);
      tuft(0.09, color, 0.06, 0.68, z - 0.04);
      tuft(0.055, "#f9d488", -0.065, 0.655, z + 0.08);
    }
  } else if (style === "terracotta-agave") {
    piece(new THREE.CylinderGeometry(0.29, 0.20, 0.38, 8), "#b96341", 0, 0.20, 0);
    piece(new THREE.CylinderGeometry(0.32, 0.31, 0.08, 8), "#e18b60", 0, 0.39, 0);
    piece(new THREE.CylinderGeometry(0.259, 0.26, 0.012, 8), "#554334", 0, 0.435, 0);
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7;
      piece(new THREE.ConeGeometry(0.093, 0.34, 4), i % 2 ? "#548e75" : "#74b29a",
        0.12 * Math.sin(a), 0.55, 0.12 * Math.cos(a), 0.93, a);
    }
    piece(new THREE.ConeGeometry(0.075, 0.47, 4), "#80c0a6", 0, 0.65, 0, 0.12);
  } else {
    for (const z of [-0.38, 0.38]) box(0.45, 0.08, 0.12, "#3e3932", 0, 0.04, z);
    for (let i = 0; i < 3; i++) {
      box(0.52, 0.095, 1.07, i % 2 ? "#9b6b49" : "#754e39", 0, 0.105 + i * 0.105, 0);
    }
    for (const x of [-0.269, 0.269]) for (const z of [-0.39, 0.39]) {
      box(0.042, 0.34, 0.074, "#343f3d", x, 0.208, z);
    }
    box(0.42, 0.023, 0.96, "#4b392a", 0, 0.367, 0);
    tuft(0.23, "#579363", -0.01, 0.49, -0.28);
    tuft(0.195, "#80a45a", -0.025, 0.48, 0.02);
    tuft(0.20, "#397553", 0.03, 0.48, 0.31);
    for (const z of [-0.32, 0.04, 0.33]) {
      box(0.024, 0.20, 0.024, "#738b57", 0.07, 0.60, z);
      tuft(0.055, "#9c81bb", 0.07, 0.70, z);
    }
  }

  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  mesh.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  mesh.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  variants.set(style, mesh);
  return mesh;
}

/** Three instanced draws per road at most; variants share geometry across previews. */
export function buildRoadPlanters(placements) {
  const group = new THREE.Group();
  group.name = "RoadsidePlanters";
  const pose = new THREE.Object3D();
  PLANTER_STYLES.forEach((style, variant) => {
    const spots = placements.filter(p => p.variant === variant);
    if (!spots.length) return;
    const mesh = new THREE.InstancedMesh(getPlanterGeometry(style), material, spots.length);
    mesh.name = style;
    mesh.userData.staticWorldFrustumBatch = true;
    spots.forEach(({ x, y, z, angle }, index) => {
      pose.position.set(x, y, z);
      pose.rotation.y = angle;
      pose.updateMatrix();
      mesh.setMatrixAt(index, pose.matrix);
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}

export function disposeRoadPlanters(group) {
  // Free the instance buffers, not the shared variant geometries/material.
  for (const mesh of group.children) mesh.dispose();
  group.removeFromParent();
}
