import * as THREE from "three";
import { createPixelMaterial } from "../buildings3d/textures.js";

// Shared geometries/materials so dozens of trees render at 60fps
let shared = null;
function getShared() {
  if (shared) return shared;
  shared = {
    trunkMat: createPixelMaterial("#8b5d38"),
    palmTrunkMat: createPixelMaterial("#9c6e46"),
    leafGreen: createPixelMaterial("#5aa643"),
    leafDark: createPixelMaterial("#3f8236"),
    leafRed: createPixelMaterial("#d44932"),
    palmLeaf: createPixelMaterial("#64b342"),
    trunkGeo: new THREE.CylinderGeometry(0.18, 0.28, 2.0, 6),
    palmSegGeo: new THREE.CylinderGeometry(0.14, 0.19, 1.4, 6),
    canopyBigGeo: new THREE.DodecahedronGeometry(1.45, 0),
    canopyMidGeo: new THREE.DodecahedronGeometry(1.05, 0),
    frondGeo: new THREE.BoxGeometry(0.46, 0.12, 1.85),
  };
  return shared;
}

/**
 * Cozy stylized 3D palm tree (matching image.png coastal Florida vibe)
 */
export function createPalmTree(heightScale = 1.0, leanDir = 0) {
  const s = getShared();
  const group = new THREE.Group();

  const segs = 3;
  let curY = 0;
  let curX = 0;
  for (let i = 0; i < segs; i++) {
    const seg = new THREE.Mesh(s.palmSegGeo, s.palmTrunkMat);
    const segH = 1.35 * heightScale;
    seg.scale.y = heightScale;
    seg.position.set(curX, curY + segH * 0.5, 0);
    seg.rotation.z = -0.09 * (i + 1);
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);
    curY += segH * 0.94;
    curX += 0.14 * (i + 1) * heightScale;
  }

  // Crown of 6 arched palm fronds
  const crown = new THREE.Group();
  crown.position.set(curX, curY, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(s.frondGeo, s.palmLeaf);
    frond.position.set(Math.sin(a) * 0.82, -0.05, Math.cos(a) * 0.82);
    frond.rotation.y = a;
    frond.rotation.x = 0.38;
    frond.castShadow = true;
    crown.add(frond);
  }
  group.add(crown);
  group.rotation.y = leanDir;

  return group;
}

/**
 * Cozy stylized 3D leafy tropical tree (green or red royal poinciana, matching image.png!)
 */
export function createLeafyTree(isPoinciana = false, scale = 1.0) {
  const s = getShared();
  const group = new THREE.Group();

  const trunk = new THREE.Mesh(s.trunkGeo, s.trunkMat);
  trunk.position.y = 1.0;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const mainMat = isPoinciana ? s.leafRed : s.leafGreen;
  const subMat = isPoinciana ? s.leafDark : s.leafDark;

  const c1 = new THREE.Mesh(s.canopyBigGeo, mainMat);
  c1.position.set(0, 2.55, 0);
  c1.castShadow = true;
  c1.receiveShadow = true;
  group.add(c1);

  const c2 = new THREE.Mesh(s.canopyMidGeo, subMat);
  c2.position.set(0.75, 2.2, 0.45);
  c2.castShadow = true;
  group.add(c2);

  const c3 = new THREE.Mesh(s.canopyMidGeo, mainMat);
  c3.position.set(-0.7, 2.25, -0.4);
  c3.castShadow = true;
  group.add(c3);

  group.scale.setScalar(scale);
  return group;
}
