import * as THREE from "three";
import {
  createGrassTexture,
  createDrivewayTexture,
  createWoodPlankTexture,
  createPixelMaterial,
} from "../buildings3d/textures.js";
import { createWorldBox } from "../buildings3d/geometry.js";

export const ISLAND_HALF_LEN = 124; // X: -124 .. +124 (248m long)
export const BRIDGE_EXTENT = 175;   // Bridges extend out to +/-175

/**
 * Exact coastal contour of the 2x-wide elongated Key island (matching reference shape).
 * Returns { northZ, southZ } for any X in [-ISLAND_HALF_LEN, ISLAND_HALF_LEN], or null if in open ocean.
 */
export function getIslandBoundsZ(x) {
  if (Math.abs(x) > ISLAND_HALF_LEN) return null;
  const t = x / ISLAND_HALF_LEN; // -1 (West) .. +1 (East)

  // Smooth rounded end taper (wider/fuller in the middle, tapered to bridgeheads at ends)
  const taper = Math.pow(Math.max(0, 1 - t * t), 0.42);
  const halfWidth = 52 * taper + 9; // ~108m wide at center (2x width of narrow ref), ~18m at tips

  // Gentle organic barrier-island S-curve (slight bulge north-west, gentle sweep south-east)
  const centerShift = Math.sin(t * Math.PI) * 5.5 + t * 4.0;

  return {
    northZ: centerShift - halfWidth * 0.96,
    southZ: centerShift + halfWidth * 1.04,
  };
}

/**
 * Gentle S-curve centerline of the main east-west boulevard.
 */
export function getMainRoadZ(x) {
  const clamped = Math.max(-ISLAND_HALF_LEN, Math.min(ISLAND_HALF_LEN, x));
  const t = clamped / ISLAND_HALF_LEN;
  return Math.sin(t * Math.PI * 1.15) * 4.5 + t * 2.5;
}

export const CROSS_STREETS_X = [-82, -48, -14, 20, 54, 86];
export const NORTH_ROAD_Z = -27;
export const SOUTH_ROAD_Z = 31;

/**
 * Returns true if (x, z) is on drivable land or on the West/East bridges.
 */
export function isOnLandOrBridge(x, z, margin = 1.6) {
  // West & East bridges
  if (Math.abs(x) > ISLAND_HALF_LEN - 4 && Math.abs(x) <= BRIDGE_EXTENT - 4) {
    const bridgeZ = getMainRoadZ(x);
    return Math.abs(z - bridgeZ) < 6.2;
  }
  const b = getIslandBoundsZ(x);
  if (!b) return false;
  return z >= b.northZ + margin && z <= b.southZ - margin;
}

/**
 * Builds an asphalt road ribbon along a list of 2D [x, z] waypoints with crisp yellow/white lane markings.
 */
function createRoadRibbon(points, width, y, roadMat, lineMat, dashed = true) {
  const group = new THREE.Group();

  for (let i = 0; i < points.length - 1; i++) {
    const [x1, z1] = points[i];
    const [x2, z2] = points[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;

    const angle = Math.atan2(dx, dz);
    const seg = createWorldBox(width, 0.08, len + width * 0.42, roadMat, 4.0);
    seg.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
    seg.rotation.y = angle;
    seg.castShadow = false;
    group.add(seg);

    // Centerline stripe
    if (lineMat) {
      if (dashed) {
        const dashCount = Math.max(1, Math.floor(len / 4.2));
        for (let d = 0; d < dashCount; d++) {
          const frac = (d + 0.5) / dashCount;
          const dash = createWorldBox(0.24, 0.095, 1.9, lineMat, 2.0);
          dash.position.set(x1 + dx * frac, y + 0.005, z1 + dz * frac);
          dash.rotation.y = angle;
          dash.castShadow = false;
          group.add(dash);
        }
      } else {
        const line = createWorldBox(0.26, 0.095, len, lineMat, 2.0);
        line.position.set((x1 + x2) * 0.5, y + 0.005, (z1 + z2) * 0.5);
        line.rotation.y = angle;
        line.castShadow = false;
        group.add(line);
      }
    }
  }

  return group;
}

/**
 * Builds the entire 3D Coastal Island, Ocean, North Sandy Beach, Bridges, Docks, and Road Network.
 */
export function buildIslandTerrain() {
  const root = new THREE.Group();
  root.name = "IslandTerrain";

  const grassTex = createGrassTexture("#6aa83f", 901);
  const sandTex = createDrivewayTexture("#e8d7aa", 902);
  const woodTex = createWoodPlankTexture("#8f623d", 903);

  const grassMat = createPixelMaterial(grassTex);
  const sandMat = createPixelMaterial(sandTex);
  const shoreWallMat = createPixelMaterial("#b9a57a");
  const oceanMat = createPixelMaterial("#2c9ea3");
  const shallowOceanMat = createPixelMaterial("#44b8b5");
  const roadMat = createPixelMaterial("#4b5059");
  const sidewalkMat = createPixelMaterial("#9aa0a6");
  const yellowLineMat = createPixelMaterial("#ecc34c");
  const whiteLineMat = createPixelMaterial("#e6e3d8");
  const woodMat = createPixelMaterial(woodTex);
  const pilingMat = createPixelMaterial("#5e3e24");
  const bridgeRailMat = createPixelMaterial("#cfd4d8");

  // =========================================================
  // 1. TURQUOISE OCEAN PLANE
  // =========================================================
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(900, 700), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.85;
  ocean.receiveShadow = true;
  root.add(ocean);

  // =========================================================
  // 2. EXTRUDED ISLAND LANDMASS + SHALLOW SANDY SHOAL
  // =========================================================
  const samples = 64;
  const islandShape = new THREE.Shape();
  const shoalShape = new THREE.Shape();

  // Trace North coast (-X to +X) then South coast (+X to -X)
  const northPts = [];
  const southPts = [];
  for (let i = 0; i <= samples; i++) {
    const x = -ISLAND_HALF_LEN + (i / samples) * (ISLAND_HALF_LEN * 2);
    const b = getIslandBoundsZ(x);
    northPts.push([x, b.northZ]);
    southPts.push([x, b.southZ]);
  }

  // Note: Shape is in XY plane; rotateX(PI/2) maps shape (x, y) -> world (x, 0, y)
  islandShape.moveTo(northPts[0][0], northPts[0][1]);
  for (let i = 1; i < northPts.length; i++) islandShape.lineTo(northPts[i][0], northPts[i][1]);
  for (let i = southPts.length - 1; i >= 0; i--) islandShape.lineTo(southPts[i][0], southPts[i][1]);
  islandShape.closePath();

  shoalShape.moveTo(northPts[0][0] - 5, northPts[0][1] - 4);
  for (let i = 1; i < northPts.length; i++) shoalShape.lineTo(northPts[i][0], northPts[i][1] - 4.5);
  for (let i = southPts.length - 1; i >= 0; i--) shoalShape.lineTo(southPts[i][0], southPts[i][1] + 4.5);
  shoalShape.closePath();

  // Shallow turquoise reef ring around island (thin ExtrudeGeometry keeps +Y top normals upward)
  const shoalGeo = new THREE.ExtrudeGeometry(shoalShape, { depth: 0.06, bevelEnabled: false });
  shoalGeo.rotateX(Math.PI / 2);
  const shoalMesh = new THREE.Mesh(shoalGeo, shallowOceanMat);
  shoalMesh.position.y = -0.76;
  shoalMesh.receiveShadow = true;
  root.add(shoalMesh);

  // Main grass island plateau (extruded downward into the water so edges look solid & coastal)
  const islandGeo = new THREE.ExtrudeGeometry(islandShape, {
    depth: 1.0,
    bevelEnabled: false,
  });
  islandGeo.rotateX(Math.PI / 2);

  // World-space UV scaling for crisp tiled grass across the entire island
  const uvAttr = islandGeo.attributes.uv;
  const posAttr = islandGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    uvAttr.setXY(i, posAttr.getX(i) / 4.0, posAttr.getZ(i) / 4.0);
  }
  uvAttr.needsUpdate = true;

  const islandMesh = new THREE.Mesh(islandGeo, [grassMat, shoreWallMat]);
  islandMesh.position.y = 0.0;
  islandMesh.receiveShadow = true;
  root.add(islandMesh);

  // =========================================================
  // 3. NORTH-EAST GOLDEN SANDY BEACH STRIP (matches bright beach in ref!)
  // =========================================================
  const beachShape = new THREE.Shape();
  const beachXStart = -24;
  const beachXEnd = 108;
  const beachSteps = 28;
  const bOuter = [];
  const bInner = [];
  for (let i = 0; i <= beachSteps; i++) {
    const x = beachXStart + (i / beachSteps) * (beachXEnd - beachXStart);
    const b = getIslandBoundsZ(x);
    if (!b) continue;
    bOuter.push([x, b.northZ + 0.3]);
    bInner.push([x, Math.min(b.northZ + 13.5, NORTH_ROAD_Z - 4.2)]);
  }
  if (bOuter.length > 2) {
    beachShape.moveTo(bOuter[0][0], bOuter[0][1]);
    for (let i = 1; i < bOuter.length; i++) beachShape.lineTo(bOuter[i][0], bOuter[i][1]);
    for (let i = bInner.length - 1; i >= 0; i--) beachShape.lineTo(bInner[i][0], bInner[i][1]);
    beachShape.closePath();

    const beachGeo = new THREE.ExtrudeGeometry(beachShape, { depth: 0.06, bevelEnabled: false });
    beachGeo.rotateX(Math.PI / 2);
    const bUv = beachGeo.attributes.uv;
    const bPos = beachGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      bUv.setXY(i, bPos.getX(i) / 3.0, bPos.getZ(i) / 3.0);
    }
    bUv.needsUpdate = true;

    const beachMesh = new THREE.Mesh(beachGeo, sandMat);
    beachMesh.position.y = 0.06;
    beachMesh.receiveShadow = true;
    root.add(beachMesh);
  }

  // =========================================================
  // 4. ROAD NETWORK (Main Boulevard + North Loop + South Waterfront + Cross Streets)
  // =========================================================
  const roadGroup = new THREE.Group();

  // Central Main Boulevard (West Bridge -> Center -> East Bridge)
  const mainPts = [];
  for (let x = -BRIDGE_EXTENT; x <= BRIDGE_EXTENT; x += 10) {
    mainPts.push([x, getMainRoadZ(x)]);
  }
  roadGroup.add(createRoadRibbon(mainPts, 10.5, 0.04, roadMat, yellowLineMat, true));

  // Green/concrete boulevard median planters in the central avenue
  for (const mx of [-32, 4, 38, 70]) {
    const mz = getMainRoadZ(mx);
    const median = createWorldBox(16, 0.16, 1.35, sidewalkMat, 2.0);
    median.position.set(mx, 0.08, mz);
    median.castShadow = false;
    roadGroup.add(median);
  }

  // South Waterfront Road (connects to Main Blvd at West & East ends)
  const southRoadPts = [
    [-106, getMainRoadZ(-106)],
    [-92, SOUTH_ROAD_Z - 4],
    [-82, SOUTH_ROAD_Z],
    [-48, SOUTH_ROAD_Z],
    [-14, SOUTH_ROAD_Z],
    [20, SOUTH_ROAD_Z],
    [54, SOUTH_ROAD_Z],
    [86, SOUTH_ROAD_Z],
    [98, SOUTH_ROAD_Z - 6],
    [108, getMainRoadZ(108)],
  ];
  roadGroup.add(createRoadRibbon(southRoadPts, 7.2, 0.04, roadMat, whiteLineMat, true));

  // North Loop / Beachfront Road
  const northRoadPts = [
    [-106, getMainRoadZ(-106)],
    [-92, NORTH_ROAD_Z + 5],
    [-82, NORTH_ROAD_Z],
    [-48, NORTH_ROAD_Z],
    [-14, NORTH_ROAD_Z],
    [20, NORTH_ROAD_Z],
    [54, NORTH_ROAD_Z + 2],
    [86, NORTH_ROAD_Z + 8],
    [100, getMainRoadZ(100) - 8],
    [108, getMainRoadZ(108)],
  ];
  roadGroup.add(createRoadRibbon(northRoadPts, 7.2, 0.04, roadMat, whiteLineMat, true));

  // North–South Cross Streets
  for (const cx of CROSS_STREETS_X) {
    const nZ = cx === 86 ? NORTH_ROAD_Z + 8 : cx === 54 ? NORTH_ROAD_Z + 2 : NORTH_ROAD_Z;
    roadGroup.add(
      createRoadRibbon(
        [
          [cx, nZ],
          [cx, SOUTH_ROAD_Z],
        ],
        6.6,
        0.045,
        roadMat,
        whiteLineMat,
        true
      )
    );
  }

  root.add(roadGroup);

  // =========================================================
  // 5. WEST & EAST CAUSEWAY BRIDGES + OVERHEAD HIGHWAY GANTRY
  // =========================================================
  for (const side of [-1, 1]) {
    const startX = side * (ISLAND_HALF_LEN - 5);
    const endX = side * BRIDGE_EXTENT;
    const midX = (startX + endX) * 0.5;
    const len = Math.abs(endX - startX);
    const bz = getMainRoadZ(startX);

    const deck = createWorldBox(len, 0.45, 11.4, sidewalkMat, 4.0);
    deck.position.set(midX, -0.18, bz);
    root.add(deck);

    // Guardrails on both sides
    for (const gz of [-5.5, 5.5]) {
      const rail = createWorldBox(len, 0.65, 0.35, bridgeRailMat, 4.0);
      rail.position.set(midX, 0.35, bz + gz);
      root.add(rail);
    }

    // Bridge support piers into ocean
    for (let px = Math.min(startX, endX) + 8; px < Math.max(startX, endX); px += 14) {
      for (const pz of [-4.2, 4.2]) {
        const pier = createWorldBox(1.2, 2.2, 1.2, bridgeRailMat, 2.0);
        pier.position.set(px, -1.2, bz + pz);
        root.add(pier);
      }
    }
  }

  // East Bridge Overhead Highway Gantry Sign (visible on right side of reference image!)
  const gantryX = 114;
  const gantryZ = getMainRoadZ(gantryX);
  const gantryMat = createPixelMaterial("#cfd4d8");
  const signBoardMat = createPixelMaterial("#226b48");
  for (const gz of [-6.0, 6.0]) {
    const leg = createWorldBox(0.45, 5.4, 0.45, gantryMat);
    leg.position.set(gantryX, 2.7, gantryZ + gz);
    root.add(leg);
  }
  const crossBeam = createWorldBox(0.45, 0.45, 12.5, gantryMat);
  crossBeam.position.set(gantryX, 5.2, gantryZ);
  root.add(crossBeam);

  const gantryBoard = createWorldBox(0.3, 1.8, 7.6, signBoardMat);
  gantryBoard.position.set(gantryX - 0.15, 4.8, gantryZ);
  root.add(gantryBoard);

  // =========================================================
  // 6. WOODEN BOAT DOCKS / PIERS AROUND THE COASTLINE
  // =========================================================
  const pierGroup = new THREE.Group();

  function addPier(x, shoreZ, dirZ, length, width = 2.6) {
    const zCenter = shoreZ + dirZ * (length * 0.5 - 1.0);
    const deck = createWorldBox(width, 0.18, length, woodMat, 2.0);
    deck.position.set(x, -0.15, zCenter);
    pierGroup.add(deck);

    // Timber pilings
    const steps = Math.max(2, Math.floor(length / 4.2));
    for (let i = 1; i <= steps; i++) {
      const pz = shoreZ + dirZ * (i * (length / steps) - 1.2);
      for (const px of [-width * 0.42, width * 0.42]) {
        const post = createWorldBox(0.24, 1.35, 0.24, pilingMat);
        post.position.set(x + px, -0.45, pz);
        pierGroup.add(post);
      }
    }
  }

  // South Waterfront Piers (14 piers jutting into southern ocean, matching ref image!)
  const southPierXs = [-96, -82, -66, -52, -38, -24, -10, 6, 22, 38, 56, 72, 88, 102];
  southPierXs.forEach((px, idx) => {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    const len = idx % 3 === 0 ? 15.5 : idx % 2 === 0 ? 11.5 : 8.5;
    addPier(px, b.southZ, 1, len, 2.5);
  });

  // Northwest Bayou Piers
  const nwPierXs = [-98, -84, -70, -56, -42];
  nwPierXs.forEach((px, idx) => {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    addPier(px, b.northZ, -1, idx % 2 === 0 ? 11.0 : 8.0, 2.4);
  });

  // North Beach Long Fishing Piers (3 piers jutting out from the sandy beach, matching ref!)
  for (const px of [12, 46, 76]) {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    addPier(px, b.northZ, -1, 14.5, 2.8);
  }

  root.add(pierGroup);

  return {
    group: root,
    northPts,
    southPts,
  };
}
