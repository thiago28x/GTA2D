import * as THREE from "three";
import { createDrivewayTexture, createConcreteTexture, createPixelMaterial } from "./textures.js";
import { createWorldBox, createGroundPad } from "./geometry.js";
import { createStreetlight, createTrashCan, createPottedShrub, createCrateStack, createBarrel } from "./props.js";
import {
  createParkBench,
  createBikeRack,
  createShoppingCart,
  createCafeTableUmbrella,
  createBeachUmbrellaSet,
  createSurfboardRack,
  createPlanterBox,
  createAFrameSign,
} from "./street-props.js";

/**
 * Integrated shop parking + exterior dressing, shared by commercial presets
 * that opt in via recipe.commercial.parking. Local origin: back edge of the
 * lot (against the shop front face), lot extends +Z toward the road.
 * Theme props/foliage differ per shop type; layout scales with stall count.
 */

export function createLeafyTree(scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.2, 1.7, 7),
    createPixelMaterial("#8f613b")
  );
  trunk.position.y = 0.85;
  trunk.castShadow = true;
  g.add(trunk);
  const greens = ["#5eb844", "#79cc49", "#429138"];
  const blobs = [
    [0, 2.45, 0, 1.05],
    [-0.62, 2.0, 0.18, 0.72],
    [0.62, 2.05, -0.15, 0.78],
    [0.1, 3.05, -0.1, 0.7],
  ];
  blobs.forEach(([x, y, z, r], i) => {
    const blob = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 0),
      createPixelMaterial(greens[i % greens.length])
    );
    blob.position.set(x, y, z);
    blob.castShadow = true;
    g.add(blob);
  });
  g.scale.setScalar(scale);
  return g;
}

export function createPalm(scale = 1, lean = 0.12) {
  const g = new THREE.Group();
  const trunkMat = createPixelMaterial("#a3754c");
  let x = 0;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.95, 7), trunkMat);
    seg.position.set(x, 0.48 + i * 0.88, 0);
    seg.rotation.z = -lean;
    seg.castShadow = true;
    g.add(seg);
    x += lean * 0.88;
  }
  const topY = 3.65;
  const frondMat = createPixelMaterial("#6ec746");
  const frondMat2 = createPixelMaterial("#4ca338");
  for (let i = 0; i < 8; i++) {
    const frond = createWorldBox(0.34, 0.07, 1.7, i % 2 ? frondMat : frondMat2);
    const a = (i / 8) * Math.PI * 2;
    frond.position.set(x + Math.sin(a) * 0.78, topY - 0.12, Math.cos(a) * 0.78);
    frond.rotation.y = a;
    frond.rotation.x = 0.42;
    g.add(frond);
  }
  for (const dx of [-0.16, 0.16]) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 7), createPixelMaterial("#7a5a34"));
    nut.position.set(x + dx, topY - 0.28, 0.08);
    g.add(nut);
  }
  g.scale.setScalar(scale);
  return g;
}

export function createHedge(length) {
  const g = new THREE.Group();
  const greens = ["#4ca338", "#5eb844", "#429138"];
  const n = Math.max(1, Math.round(length / 0.85));
  for (let i = 0; i < n; i++) {
    const blob = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.46, 0),
      createPixelMaterial(greens[i % greens.length])
    );
    blob.position.set(-length / 2 + (i + 0.5) * (length / n), 0.42, 0);
    blob.scale.y = 0.82;
    blob.castShadow = true;
    g.add(blob);
  }
  return g;
}

export function createFlaredApron({ openingWidth = 6, flare = 1.6, depth = 1.75, thickness = 0.1, material }) {
  const hw = openingWidth * 0.5;
  const backY = 0.55; // overlaps generously inside the lot edge so there is never a gap
  const frontY = -depth; // rotateX(-PI/2) maps -Y -> +Z (toward the road)
  const shape = new THREE.Shape();
  shape.moveTo(-hw, backY);
  shape.lineTo(hw, backY);
  shape.lineTo(hw, 0);
  shape.quadraticCurveTo(hw, frontY * 0.72, hw + flare, frontY);
  shape.lineTo(-hw - flare, frontY);
  shape.quadraticCurveTo(-hw, frontY * 0.72, -hw, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 8 });
  geo.rotateX(-Math.PI / 2);
  // Keep top UVs proportional to world scale in case a textured material is passed.
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * 0.25, pos.getZ(i) * 0.25);
  uv.needsUpdate = true;
  const apronMat = material.clone();
  apronMat.polygonOffset = true;
  apronMat.polygonOffsetFactor = -1;
  apronMat.polygonOffsetUnits = -2;
  const mesh = new THREE.Mesh(geo, apronMat);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.parkingApron = true;
  return mesh;
}

export function buildShopParking({ lotW, lotDepth, stalls, doubleRow = false, theme, seed, textures }) {
  const root = new THREE.Group();
  const concreteTex = createConcreteTexture("#c9c2b2", seed + 72);
  textures.push(concreteTex);
  // Match game3d/island.js road asphalt (#4d535e) so lot, apron, and street read as one surface.
  const asphaltMat = createPixelMaterial("#4d535e");
  const concreteMat = createPixelMaterial(concreteTex);
  const lineMat = createPixelMaterial("#eef1f5");
  const yellowMat = createPixelMaterial("#f2c84b");
  const stopMat = createPixelMaterial("#cfd4da");

  // Keep concrete curb border slightly below and behind the front (+Z) asphalt edge
  // so no raised lip or z-fighting seam ever appears at the road entrance.
  const curb = createGroundPad(lotW + 0.5, 0.06, Math.max(1, lotDepth - 0.25), createPixelMaterial("#b9b4a8"));
  curb.position.set(0, 0.03, lotDepth / 2 - 0.25);
  curb.castShadow = false;
  root.add(curb);

  const lot = createGroundPad(lotW, 0.1, lotDepth, asphaltMat, Math.max(lotW, lotDepth) / 4);
  lot.position.set(0, 0.05, lotDepth / 2);
  lot.castShadow = false;
  lot.userData.parking = true;
  root.add(lot);

  // Flared curved curb-cut apron at the entrance opening between the front hedges.
  const openingWidth = Math.max(4.6, lotW * 0.4);
  const apron = createFlaredApron({ openingWidth, flare: 1.5, depth: 1.75, thickness: 0.1, material: asphaltMat });
  apron.position.set(0, 0, lotDepth);
  root.add(apron);

  // Sidewalk along the shop front.
  const sidewalk = createGroundPad(lotW - 0.6, 0.14, 1.15, concreteMat);
  sidewalk.position.set(0, 0.07, 0.58);
  sidewalk.castShadow = false;
  root.add(sidewalk);

  const stallW = 2.6;
  const stallD = 4.4;
  const startX = -(stalls * stallW) / 2;
  const rowA = 1.15 + stallD / 2; // nose-in to the shop
  const rows = doubleRow ? [rowA, lotDepth - stallD / 2 - 0.25] : [rowA];
  for (const rowZ of rows) {
    for (let i = 0; i <= stalls; i++) {
      const line = createGroundPad(0.11, 0.02, stallD, lineMat);
      line.position.set(startX + i * stallW, 0.105, rowZ);
      line.castShadow = false;
      root.add(line);
    }
    const stopDir = rowZ === rowA ? -1 : 1;
    const isRoadRow = rowZ !== rowA;
    for (let i = 0; i < stalls; i++) {
      const cx = startX + (i + 0.5) * stallW;
      // Leave the road-facing entrance opening clear of wheel stops.
      if (isRoadRow && Math.abs(cx) < openingWidth * 0.55) continue;
      const stop = createGroundPad(1.55, 0.14, 0.22, stopMat);
      stop.position.set(cx, 0.17, rowZ + stopDir * (stallD / 2 - 0.5));
      root.add(stop);
    }
  }

  // Entry arrows in the aisle.
  const aisleZ = doubleRow ? (rowA + stallD / 2 + lotDepth - stallD - 0.25) / 2 + 0.6 : lotDepth - 1.7;
  for (const ax of [-lotW * 0.26, lotW * 0.26]) {
    const shaft = createGroundPad(0.34, 0.02, 1.4, lineMat);
    shaft.position.set(ax, 0.105, aisleZ + 0.55);
    shaft.castShadow = false;
    root.add(shaft);
    for (const side of [-1, 1]) {
      const head = createGroundPad(0.3, 0.02, 0.9, lineMat);
      head.position.set(ax + side * 0.32, 0.105, aisleZ - 0.35);
      head.rotation.y = side * 0.7;
      head.castShadow = false;
      root.add(head);
    }
  }

  // Lamps at the stall-row ends.
  for (const [lx, rot] of [[-lotW / 2 + 0.55, 0], [lotW / 2 - 0.55, Math.PI]]) {
    const light = createStreetlight();
    light.position.set(lx, 0.1, rowA - stallD / 2 + 0.35);
    light.rotation.y = rot;
    root.add(light);
  }

  // Foliage: corner trees in planter islands + hedges along the street edge
  // (gap in the middle for the entry).
  const treeFor = theme === "surf" ? createPalm : createLeafyTree;
  for (const side of [-1, 1]) {
    const island = createGroundPad(1.7, 0.16, 1.7, concreteMat);
    island.position.set(side * (lotW / 2 - 1.05), 0.08, lotDepth - 1.05);
    root.add(island);
    const tree = treeFor(theme === "surf" ? 0.95 : 1.0, side * 0.1);
    tree.position.set(side * (lotW / 2 - 1.05), 0.14, lotDepth - 1.05);
    root.add(tree);
    const hedge = createHedge(lotW * 0.26);
    hedge.position.set(side * lotW * 0.33, 0.08, lotDepth - 0.42);
    root.add(hedge);
    const shrub = createPottedShrub();
    shrub.position.set(side * (lotW / 2 - 0.75), 0.12, 0.62);
    root.add(shrub);
  }

  const trash = createTrashCan();
  trash.position.set(lotW / 2 - 1.5, 0.1, 0.62);
  root.add(trash);

  // --- Theme props on/around the sidewalk ---
  const sideX = lotW / 2 - 1.9;
  if (theme === "grocery") {
    // Cart corral: rail frame + nested carts, near the entrance side.
    const railMat = createPixelMaterial("#9aa5b0");
    for (const dz of [-0.75, 0.75]) {
      const rail = createWorldBox(2.6, 0.07, 0.07, railMat);
      rail.position.set(sideX - 0.6, 0.82, 2.6 + dz);
      root.add(rail);
      for (const dx of [-1.25, 1.25]) {
        const post = createWorldBox(0.07, 0.82, 0.07, railMat);
        post.position.set(sideX - 0.6 + dx, 0.41, 2.6 + dz);
        root.add(post);
      }
    }
    for (let i = 0; i < 3; i++) {
      const cart = createShoppingCart();
      cart.position.set(sideX - 1.35 + i * 0.72, 0.1, 2.6);
      cart.rotation.y = Math.PI / 2;
      root.add(cart);
    }
    const loose = createShoppingCart();
    loose.position.set(-sideX + 0.4, 0.1, 2.2);
    loose.rotation.y = -0.5;
    root.add(loose);
    // Pallet + crate stack by the wall, bollards at the door.
    const crates = createCrateStack();
    crates.position.set(-sideX - 0.2, 0.12, 0.75);
    root.add(crates);
    const barrel = createBarrel({ color: "#2c7a73" });
    barrel.position.set(-sideX + 0.75, 0.1, 0.7);
    root.add(barrel);
    for (const bx of [-1.15, 1.15]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.62, 10), yellowMat);
      bollard.position.set(bx, 0.42, 1.05);
      bollard.castShadow = true;
      root.add(bollard);
    }
  } else if (theme === "diner") {
    for (const tx of [-sideX + 0.5, sideX - 0.5]) {
      const table = createCafeTableUmbrella();
      table.position.set(tx, 0.12, 1.55);
      root.add(table);
    }
    const bench = createParkBench();
    bench.position.set(-2.6, 0.12, 0.68);
    root.add(bench);
    const sign = createAFrameSign();
    sign.position.set(1.7, 0.12, 1.0);
    sign.rotation.y = -0.25;
    root.add(sign);
    const planter = createPlanterBox();
    planter.position.set(3.1, 0.12, 0.62);
    root.add(planter);
  } else if (theme === "surf") {
    const rack = createSurfboardRack();
    rack.position.set(-sideX + 0.7, 0.12, 0.85);
    root.add(rack);
    const beach = createBeachUmbrellaSet();
    beach.position.set(sideX - 0.5, 0.12, 1.7);
    beach.rotation.y = 0.4;
    root.add(beach);
    const sign = createAFrameSign();
    sign.position.set(1.6, 0.12, 1.0);
    sign.rotation.y = 0.2;
    root.add(sign);
    const planter = createPlanterBox();
    planter.position.set(-2.9, 0.12, 0.62);
    root.add(planter);
  } else if (theme === "barber") {
    const bench = createParkBench();
    bench.position.set(-sideX + 0.9, 0.12, 0.68);
    root.add(bench);
    const bikes = createBikeRack();
    bikes.position.set(sideX - 0.7, 0.12, 0.95);
    root.add(bikes);
    const sign = createAFrameSign();
    sign.position.set(1.55, 0.12, 1.0);
    sign.rotation.y = -0.2;
    root.add(sign);
    for (const px of [-1.5, 2.9]) {
      const planter = createPlanterBox();
      planter.position.set(px, 0.12, 0.62);
      root.add(planter);
    }
  }

  // Integrated lot surfaces must survive pad.mode "hidden" on placed
  // buildings (that setting hides yard lawns, not parking lots).
  root.traverse((m) => { if (m.userData.groundPad) m.userData.parking = true; });
  return root;
}
