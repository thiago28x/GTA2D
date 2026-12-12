import * as THREE from "three";
import { createWoodPlankTexture, createPixelMaterial } from "../buildings3d/textures.js";
import { createWorldBox } from "../buildings3d/geometry.js";

let sharedWoodMat = null;
let sharedPilingMat = null;

function getPierMaterials() {
  if (!sharedWoodMat) {
    const woodTex = createWoodPlankTexture("#7d522f", "#54351c", 64);
    sharedWoodMat = createPixelMaterial("#ffffff", woodTex);
    sharedPilingMat = createPixelMaterial("#4a321e");
  }
  return { woodMat: sharedWoodMat, pilingMat: sharedPilingMat };
}

/**
 * Builds a wooden boat dock / pier centered at local (0, 0, 0),
 * extending along local Z from -length/2 (inland) to +length/2 (waterward).
 */
export function createPierObject(length = 11.5, width = 2.6) {
  const { woodMat, pilingMat } = getPierMaterials();
  const pier = new THREE.Group();
  pier.userData.isPier = true;
  pier.userData.pierLength = length;
  pier.userData.pierWidth = width;

  const deck = createWorldBox(width, 0.18, length, woodMat, 2.0);
  deck.position.set(0, -0.15, 0);
  pier.add(deck);

  const steps = Math.max(2, Math.floor(length / 4.2));
  const startLocalZ = -length * 0.5;
  for (let i = 1; i <= steps; i++) {
    const pz = startLocalZ + i * (length / steps) - 0.2;
    for (const px of [-width * 0.42, width * 0.42]) {
      const post = createWorldBox(0.24, 1.35, 0.24, pilingMat);
      post.position.set(px, -0.45, pz);
      pier.add(post);
    }
  }

  return pier;
}
