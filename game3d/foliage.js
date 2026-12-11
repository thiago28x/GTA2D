import * as THREE from "three";
import { createPixelMaterial } from "../buildings3d/textures.js";

// Shared geometries/materials so dozens of clusters & hundreds of tufts render at 60fps
let shared = null;
function getShared() {
  if (shared) return shared;
  shared = {
    trunkMat: createPixelMaterial("#8f613b"),
    palmTrunkMat: createPixelMaterial("#a3754c"),
    leafGreen: createPixelMaterial("#5eb844"),
    leafLime: createPixelMaterial("#79cc49"),
    leafDark: createPixelMaterial("#429138"),
    leafRed: createPixelMaterial("#e65038"),
    leafRedDark: createPixelMaterial("#b83928"),
    palmLeaf: createPixelMaterial("#6ec746"),
    palmLeafDark: createPixelMaterial("#4ca338"),
    tuftGreen: createPixelMaterial("#5aa636"),
    tuftDark: createPixelMaterial("#43802a"),
    tuftLight: createPixelMaterial("#8ad14d"),
    flowerCoral: createPixelMaterial("#f0705b"),
    flowerYellow: createPixelMaterial("#f5cb4c"),
    trunkGeo: new THREE.CylinderGeometry(0.18, 0.28, 2.0, 6),
    palmSegGeo: new THREE.CylinderGeometry(0.14, 0.19, 1.4, 6),
    canopyBigGeo: new THREE.DodecahedronGeometry(1.45, 0),
    canopyMidGeo: new THREE.DodecahedronGeometry(1.05, 0),
    canopySmallGeo: new THREE.DodecahedronGeometry(0.75, 0),
    frondGeo: new THREE.BoxGeometry(0.46, 0.12, 1.85),
    bushGeo: new THREE.DodecahedronGeometry(0.42, 0),
    hedgeGeo: new THREE.BoxGeometry(1.0, 0.56, 0.48),
    bladeGeo: new THREE.BoxGeometry(0.12, 0.34, 0.12),
    patchGeo: new THREE.BoxGeometry(0.72, 0.04, 0.56),
  };
  return shared;
}

/**
 * Cozy stylized 3D palm tree (vibrant coastal Florida vibe)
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
    const frond = new THREE.Mesh(s.frondGeo, i % 2 === 0 ? s.palmLeaf : s.palmLeafDark);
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
 * Cozy stylized 3D leafy tropical tree (lime, rich green, or royal poinciana red)
 */
export function createLeafyTree(variant = "green", scale = 1.0) {
  const s = getShared();
  const group = new THREE.Group();

  const isPoinciana = variant === true || variant === "poinciana";
  const isLime = variant === "lime";

  const trunk = new THREE.Mesh(s.trunkGeo, s.trunkMat);
  trunk.position.y = 1.0;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const mainMat = isPoinciana ? s.leafRed : isLime ? s.leafLime : s.leafGreen;
  const subMat = isPoinciana ? s.leafRedDark : s.leafDark;

  const c1 = new THREE.Mesh(s.canopyBigGeo, mainMat);
  c1.position.set(0, 2.55, 0);
  c1.castShadow = true;
  c1.receiveShadow = true;
  group.add(c1);

  const c2 = new THREE.Mesh(s.canopyMidGeo, subMat);
  c2.position.set(0.75, 2.2, 0.45);
  c2.castShadow = true;
  c2.receiveShadow = true;
  group.add(c2);

  const c3 = new THREE.Mesh(s.canopyMidGeo, mainMat);
  c3.position.set(-0.7, 2.25, -0.4);
  c3.castShadow = true;
  c3.receiveShadow = true;
  group.add(c3);

  const c4 = new THREE.Mesh(s.canopySmallGeo, isPoinciana ? s.leafRed : s.leafLime);
  c4.position.set(0.15, 3.25, -0.3);
  c4.castShadow = true;
  group.add(c4);

  group.scale.setScalar(scale);
  return group;
}

/**
 * Small rounded bush/shrub (optionally flowering) for lawn accents and property corners
 */
export function createGroundBush(scale = 1.0, flowering = false) {
  const s = getShared();
  const group = new THREE.Group();

  const b1 = new THREE.Mesh(s.bushGeo, s.tuftGreen);
  b1.position.y = 0.28;
  b1.castShadow = true;
  b1.receiveShadow = true;
  group.add(b1);

  const b2 = new THREE.Mesh(s.bushGeo, s.tuftDark);
  b2.scale.setScalar(0.72);
  b2.position.set(0.28, 0.22, 0.14);
  b2.castShadow = true;
  group.add(b2);

  if (flowering) {
    const f1 = new THREE.Mesh(s.bladeGeo, s.flowerCoral);
    f1.position.set(-0.1, 0.52, 0.08);
    group.add(f1);
    const f2 = new THREE.Mesh(s.bladeGeo, s.flowerYellow);
    f2.position.set(0.18, 0.44, -0.05);
    group.add(f2);
  }

  group.scale.setScalar(scale);
  return group;
}

/**
 * Natural tight cluster of 2-4 trees of varying heights and canopy sizes
 */
export function createTreeCluster(rng, style = "mixed") {
  const group = new THREE.Group();

  if (style === "palm") {
    const count = 2 + (rng() > 0.45 ? 1 : 0);
    const angles = [0, 2.1, 4.2];
    for (let i = 0; i < count; i++) {
      const dist = i === 0 ? 0.35 : 1.05 + rng() * 0.65;
      const a = angles[i] + (rng() - 0.5) * 0.6;
      const palm = createPalmTree(0.78 + rng() * 0.52, rng() * Math.PI * 2);
      palm.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
      group.add(palm);
    }
    const bush = createGroundBush(0.85, false);
    bush.position.set((rng() - 0.5) * 0.9, 0, (rng() - 0.5) * 0.9);
    group.add(bush);
    return group;
  }

  // Leafy / mixed tropical cluster: one tall anchor + 1-2 smaller trees + base shrub
  const mainVar = style === "poinciana" ? "poinciana" : rng() > 0.5 ? "green" : "lime";
  const mainTree = createLeafyTree(mainVar, 1.05 + rng() * 0.32);
  mainTree.rotation.y = rng() * Math.PI * 2;
  group.add(mainTree);

  const subCount = 1 + (rng() > 0.4 ? 1 : 0);
  for (let i = 0; i < subCount; i++) {
    const a = (i * Math.PI * 1.15) + rng() * 0.9;
    const dist = 1.45 + rng() * 0.65;
    let subTree;
    if (style === "mixed" && rng() < 0.38) {
      subTree = createPalmTree(0.75 + rng() * 0.35, rng() * Math.PI * 2);
    } else {
      const subVar = rng() > 0.8 ? "poinciana" : rng() > 0.45 ? "lime" : "green";
      subTree = createLeafyTree(subVar, 0.65 + rng() * 0.32);
      subTree.rotation.y = rng() * Math.PI * 2;
    }
    subTree.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
    group.add(subTree);
  }

  // Low bush tucked into the cluster base
  const shrub = createGroundBush(0.85 + rng() * 0.4, rng() > 0.65);
  shrub.position.set((rng() - 0.5) * 1.6, 0, 1.1 + rng() * 0.5);
  group.add(shrub);

  return group;
}

/**
 * Small outlined grass/weed/bush tuft for breaking up flat open lawns
 */
export function createGrassTuftCluster(rng) {
  const s = getShared();
  const group = new THREE.Group();
  const r = rng();

  if (r < 0.25) {
    // Low rounded weed/shrub mound
    const bush = new THREE.Mesh(s.bushGeo, rng() > 0.5 ? s.tuftGreen : s.tuftDark);
    bush.scale.set(0.65 + rng() * 0.35, 0.48 + rng() * 0.25, 0.65 + rng() * 0.35);
    bush.position.y = 0.14;
    bush.castShadow = false;
    bush.receiveShadow = true;
    group.add(bush);
    return group;
  }

  // 2-4 crisp grass blades on a subtle darker lawn patch
  const patch = new THREE.Mesh(s.patchGeo, s.tuftDark);
  patch.scale.set(0.7 + rng() * 0.6, 1, 0.7 + rng() * 0.6);
  patch.position.y = 0.015;
  patch.receiveShadow = true;
  group.add(patch);

  const count = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < count; i++) {
    const blade = new THREE.Mesh(s.bladeGeo, i % 2 === 0 ? s.tuftLight : s.tuftGreen);
    blade.scale.set(0.9, 0.65 + rng() * 0.65, 0.9);
    blade.position.set((rng() - 0.5) * 0.45, 0.14, (rng() - 0.5) * 0.38);
    blade.rotation.z = (rng() - 0.5) * 0.45;
    blade.rotation.x = (rng() - 0.5) * 0.35;
    blade.castShadow = false;
    group.add(blade);
  }

  return group;
}

/**
 * Clipped green property hedge row along local X axis
 */
export function createHedgeRow(length = 3.0) {
  const s = getShared();
  const group = new THREE.Group();
  const segs = Math.max(2, Math.round(length / 0.95));
  const segLen = length / segs;

  for (let i = 0; i < segs; i++) {
    const x = -length * 0.5 + (i + 0.5) * segLen;
    const block = new THREE.Mesh(s.hedgeGeo, i % 2 === 0 ? s.tuftGreen : s.tuftDark);
    block.scale.set(segLen * 0.98, 0.92 + (i % 2) * 0.14, 1.0);
    block.position.set(x, 0.28, 0);
    block.castShadow = true;
    block.receiveShadow = true;
    group.add(block);
  }
  return group;
}
