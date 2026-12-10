import * as THREE from "three";
import {
  createGrassTexture,
  createDrivewayTexture,
  createWoodPlankTexture,
  createConcreteTexture,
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
  const halfWidth = 52 * taper + 9; // ~108m wide at center, ~18m at tips

  // Gentle organic barrier-island S-curve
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

export function getNorthRoadZ(x) {
  if (x <= 20) return NORTH_ROAD_Z;
  if (x <= 54) return NORTH_ROAD_Z + ((x - 20) / 34) * 2;
  if (x <= 86) return NORTH_ROAD_Z + 2 + ((x - 54) / 32) * 6;
  return NORTH_ROAD_Z + 8;
}

/**
 * Returns true if (x, z) is on drivable land or on the West/East bridges.
 */
export function isOnLandOrBridge(x, z, margin = 1.6) {
  if (Math.abs(x) > ISLAND_HALF_LEN - 4 && Math.abs(x) <= BRIDGE_EXTENT - 4) {
    const bridgeZ = getMainRoadZ(x);
    return Math.abs(z - bridgeZ) < 6.2;
  }
  const b = getIslandBoundsZ(x);
  if (!b) return false;
  return z >= b.northZ + margin && z <= b.southZ - margin;
}

/**
 * Builds an asphalt road ribbon along 2D [x, z] waypoints with:
 * - Light-gray sidewalk/curb borders
 * - White/light-gray shoulder edge stripes
 * - Dashed yellow or white centerline
 */
function createRoadRibbon(
  points,
  width,
  asphaltTopY,
  {
    roadMat,
    sidewalkMat,
    lineMat,
    shoulderMat,
    dashed = true,
    sidewalkExtra = 2.2,
    skipSidewalkAtBridge = false,
  }
) {
  const group = new THREE.Group();
  const sidewalkTopY = 0.062;
  const shoulderTopY = asphaltTopY + 0.002;
  const centerTopY = asphaltTopY + 0.005;

  for (let i = 0; i < points.length - 1; i++) {
    const [x1, z1] = points[i];
    const [x2, z2] = points[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;

    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const angle = Math.atan2(dx, dz);
    const nx = -dz / len;
    const nz = dx / len;

    // 1. Light-gray concrete sidewalk/curb border underneath asphalt
    if (sidewalkMat && !(skipSidewalkAtBridge && Math.abs(midX) > ISLAND_HALF_LEN - 3)) {
      const swH = 0.06;
      const sw = createWorldBox(width + sidewalkExtra, swH, len + width * 0.48, sidewalkMat, 4.0);
      sw.position.set(midX, sidewalkTopY - swH * 0.5, midZ);
      sw.rotation.y = angle;
      sw.castShadow = false;
      group.add(sw);
    }

    // 2. Asphalt surface
    const roadH = 0.06;
    const seg = createWorldBox(width, roadH, len + width * 0.42, roadMat, 4.0);
    seg.position.set(midX, asphaltTopY - roadH * 0.5, midZ);
    seg.rotation.y = angle;
    seg.castShadow = false;
    group.add(seg);

    // 3. Outer shoulder stripes
    if (shoulderMat) {
      const off = width * 0.5 - 0.36;
      for (const side of [-1, 1]) {
        const sh = createWorldBox(0.16, 0.02, len + width * 0.15, shoulderMat, 2.0);
        sh.position.set(midX + nx * off * side, shoulderTopY - 0.01, midZ + nz * off * side);
        sh.rotation.y = angle;
        sh.castShadow = false;
        group.add(sh);
      }
    }

    // 4. Centerline stripe (skip right inside intersections so crosswalks stay clean)
    if (lineMat) {
      if (dashed) {
        const dashCount = Math.max(1, Math.floor(len / 4.2));
        for (let d = 0; d < dashCount; d++) {
          const frac = (d + 0.5) / dashCount;
          const dxPos = x1 + dx * frac;
          const dzPos = z1 + dz * frac;
          let nearX = false;
          for (const cx of CROSS_STREETS_X) {
            if (Math.abs(dxPos - cx) < 6.2) {
              const mz = getMainRoadZ(cx);
              if (
                Math.abs(dzPos - mz) < 7.5 ||
                Math.abs(dzPos - SOUTH_ROAD_Z) < 5.6 ||
                Math.abs(dzPos - getNorthRoadZ(cx)) < 5.6
              ) {
                nearX = true;
                break;
              }
            }
          }
          if (nearX) continue;
          const dash = createWorldBox(0.24, 0.02, 1.9, lineMat, 2.0);
          dash.position.set(dxPos, centerTopY - 0.01, dzPos);
          dash.rotation.y = angle;
          dash.castShadow = false;
          group.add(dash);
        }
      } else {
        const line = createWorldBox(0.24, 0.02, len, lineMat, 2.0);
        line.position.set(midX, centerTopY - 0.01, midZ);
        line.rotation.y = angle;
        line.castShadow = false;
        group.add(line);
      }
    }
  }

  return group;
}

/**
 * Adds a crisp zebra crosswalk bar cluster at (cx, cz) oriented along `angle`.
 */
function addCrosswalk(group, cx, cz, roadWidth, angle, stripeMat, yTop = 0.094) {
  const stripeCount = Math.max(4, Math.floor((roadWidth - 1.2) / 1.15));
  const span = (stripeCount - 1) * 1.1;
  const perpX = Math.cos(angle);
  const perpZ = -Math.sin(angle);

  for (let i = 0; i < stripeCount; i++) {
    const offset = -span * 0.5 + i * 1.1;
    const stripe = createWorldBox(0.46, 0.02, 1.45, stripeMat, 2.0);
    stripe.position.set(cx + perpX * offset, yTop - 0.01, cz + perpZ * offset);
    stripe.rotation.y = angle;
    stripe.castShadow = false;
    group.add(stripe);
  }
}

/**
 * Creates a wooden utility pole with cross-arm and dark insulators.
 */
function createUtilityPole(poleMat, armMat, insulatorMat, armRotY = 0) {
  const g = new THREE.Group();
  const poleH = 5.1;

  const pole = createWorldBox(0.22, poleH, 0.22, poleMat, 2.0);
  pole.position.y = poleH * 0.5;
  g.add(pole);

  const arm = createWorldBox(1.55, 0.14, 0.14, armMat, 2.0);
  arm.position.y = poleH - 0.42;
  arm.rotation.y = armRotY;
  g.add(arm);

  const cosR = Math.cos(armRotY);
  const sinR = Math.sin(armRotY);
  for (const off of [-0.58, 0.58]) {
    const ins = createWorldBox(0.1, 0.16, 0.1, insulatorMat, 1.0);
    ins.position.set(off * cosR, poleH - 0.28, -off * sinR);
    g.add(ins);
  }

  return g;
}

/**
 * Adds a sagging dark overhead power wire between two 3D points.
 */
function addPowerWire(group, p1, p2, wireMat, sag = 0.28, segments = 4) {
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const s0 = sag * 4 * t0 * (1 - t0);
    const s1 = sag * 4 * t1 * (1 - t1);

    const ax = THREE.MathUtils.lerp(p1.x, p2.x, t0);
    const ay = THREE.MathUtils.lerp(p1.y, p2.y, t0) - s0;
    const az = THREE.MathUtils.lerp(p1.z, p2.z, t0);

    const bx = THREE.MathUtils.lerp(p1.x, p2.x, t1);
    const by = THREE.MathUtils.lerp(p1.y, p2.y, t1) - s1;
    const bz = THREE.MathUtils.lerp(p1.z, p2.z, t1);

    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.05) continue;

    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, len + 0.04), wireMat);
    seg.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    seg.lookAt(bx, by, bz);
    seg.castShadow = false;
    seg.receiveShadow = false;
    group.add(seg);
  }
}

/**
 * Builds the entire 3D Coastal Island, Ocean, Layered Shoreline, Beach,
 * Sidewalk-lined Road Network, Crosswalks, Bridges, Piers, and Utility Poles/Power Lines.
 */
export function buildIslandTerrain() {
  const root = new THREE.Group();
  root.name = "IslandTerrain";

  const grassTex = createGrassTexture("#7dc243", 901);
  const sandTex = createDrivewayTexture("#eedca8", 902);
  const sidewalkTex = createConcreteTexture("#cfd4d8", 904);
  const woodTex = createWoodPlankTexture("#9c6b42", 903);

  const grassMat = createPixelMaterial(grassTex);
  const sandMat = createPixelMaterial(sandTex);
  const shoreSandMat = createPixelMaterial("#ecd8a4");
  const shoreWallMat = createPixelMaterial("#c9b386");
  const oceanMat = createPixelMaterial("#2bb5b8");
  const shallowOceanMat = createPixelMaterial("#52d6ce");
  const foamMat = createPixelMaterial("#daf8f0");
  const roadMat = createPixelMaterial("#4d535e");
  const sidewalkMat = createPixelMaterial(sidewalkTex);
  const yellowLineMat = createPixelMaterial("#f5ca48");
  const whiteLineMat = createPixelMaterial("#f0ede2");
  const shoulderMat = createPixelMaterial("#d8dce0");
  const woodMat = createPixelMaterial(woodTex);
  const pilingMat = createPixelMaterial("#664428");
  const bridgeRailMat = createPixelMaterial("#d7dce0");
  const poleMat = createPixelMaterial("#6b4a30");
  const armMat = createPixelMaterial("#573b26");
  const wireMat = createPixelMaterial("#252038");

  // =========================================================
  // 1. BRIGHT TURQUOISE OCEAN PLANE
  // =========================================================
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.85;
  ocean.receiveShadow = true;
  root.add(ocean);

  // =========================================================
  // 2. EXTRUDED ISLAND LANDMASS + SHALLOW REEF + SEAFOAM + SAND RIM
  // =========================================================
  const samples = 72;
  const islandShape = new THREE.Shape();
  const shoalShape = new THREE.Shape();
  const foamShape = new THREE.Shape();
  const sandRimShape = new THREE.Shape();

  const northPts = [];
  const southPts = [];
  for (let i = 0; i <= samples; i++) {
    const x = -ISLAND_HALF_LEN + (i / samples) * (ISLAND_HALF_LEN * 2);
    const b = getIslandBoundsZ(x);
    northPts.push([x, b.northZ]);
    southPts.push([x, b.southZ]);
  }

  islandShape.moveTo(northPts[0][0], northPts[0][1]);
  for (let i = 1; i < northPts.length; i++) islandShape.lineTo(northPts[i][0], northPts[i][1]);
  for (let i = southPts.length - 1; i >= 0; i--) islandShape.lineTo(southPts[i][0], southPts[i][1]);
  islandShape.closePath();

  // Shallow turquoise reef ring (~6m beyond shore)
  shoalShape.moveTo(northPts[0][0] - 6.5, northPts[0][1] - 5.2);
  for (let i = 1; i < northPts.length; i++) shoalShape.lineTo(northPts[i][0], northPts[i][1] - 6.2);
  for (let i = southPts.length - 1; i >= 0; i--) shoalShape.lineTo(southPts[i][0], southPts[i][1] + 6.2);
  shoalShape.closePath();

  const shoalGeo = new THREE.ExtrudeGeometry(shoalShape, { depth: 0.06, bevelEnabled: false });
  shoalGeo.rotateX(Math.PI / 2);
  const shoalMesh = new THREE.Mesh(shoalGeo, shallowOceanMat);
  shoalMesh.position.y = -0.76;
  shoalMesh.receiveShadow = true;
  root.add(shoalMesh);

  // Crisp seafoam surf ribbon hugging shoreline with gentle organic ripple
  foamShape.moveTo(northPts[0][0] - 1.6, northPts[0][1] - 1.2);
  for (let i = 1; i < northPts.length; i++) {
    const wave = Math.sin(i * 0.9) * 0.4;
    foamShape.lineTo(northPts[i][0], northPts[i][1] - (1.45 + wave));
  }
  for (let i = southPts.length - 1; i >= 0; i--) {
    const wave = Math.cos(i * 0.85) * 0.4;
    foamShape.lineTo(southPts[i][0], southPts[i][1] + (1.45 + wave));
  }
  foamShape.closePath();

  const foamGeo = new THREE.ExtrudeGeometry(foamShape, { depth: 0.06, bevelEnabled: false });
  foamGeo.rotateX(Math.PI / 2);
  const foamMesh = new THREE.Mesh(foamGeo, foamMat);
  foamMesh.position.y = -0.68;
  foamMesh.receiveShadow = true;
  root.add(foamMesh);

  // Warm sand beach rim peeking out around the whole island edge
  sandRimShape.moveTo(northPts[0][0] - 0.4, northPts[0][1] - 0.35);
  for (let i = 1; i < northPts.length; i++) sandRimShape.lineTo(northPts[i][0], northPts[i][1] - 0.35);
  for (let i = southPts.length - 1; i >= 0; i--) sandRimShape.lineTo(southPts[i][0], southPts[i][1] + 0.35);
  sandRimShape.closePath();

  const sandRimGeo = new THREE.ExtrudeGeometry(sandRimShape, { depth: 0.45, bevelEnabled: false });
  sandRimGeo.rotateX(Math.PI / 2);
  const sandRimMesh = new THREE.Mesh(sandRimGeo, shoreSandMat);
  sandRimMesh.position.y = -0.22;
  sandRimMesh.receiveShadow = true;
  root.add(sandRimMesh);

  // Main grass island plateau
  const islandGeo = new THREE.ExtrudeGeometry(islandShape, {
    depth: 1.0,
    bevelEnabled: false,
  });
  islandGeo.rotateX(Math.PI / 2);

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
  // 3. NORTH-EAST GOLDEN SANDY BEACH STRIP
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
    bOuter.push([x, b.northZ + 0.1]);
    bInner.push([x, Math.min(b.northZ + 14.0, NORTH_ROAD_Z - 4.8)]);
  }
  if (bOuter.length > 2) {
    beachShape.moveTo(bOuter[0][0], bOuter[0][1]);
    for (let i = 1; i < bOuter.length; i++) beachShape.lineTo(bOuter[i][0], bOuter[i][1]);
    for (let i = bInner.length - 1; i >= 0; i--) beachShape.lineTo(bInner[i][0], bInner[i][1]);
    beachShape.closePath();

    const beachGeo = new THREE.ExtrudeGeometry(beachShape, { depth: 0.055, bevelEnabled: false });
    beachGeo.rotateX(Math.PI / 2);
    const bUv = beachGeo.attributes.uv;
    const bPos = beachGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      bUv.setXY(i, bPos.getX(i) / 3.0, bPos.getZ(i) / 3.0);
    }
    bUv.needsUpdate = true;

    const beachMesh = new THREE.Mesh(beachGeo, sandMat);
    beachMesh.position.y = 0.055;
    beachMesh.receiveShadow = true;
    root.add(beachMesh);
  }

  // =========================================================
  // 4. ROAD NETWORK (Sidewalks, Shoulder Stripes, Crosswalks)
  // =========================================================
  const roadGroup = new THREE.Group();

  // Central Main Boulevard
  const mainPts = [];
  for (let x = -BRIDGE_EXTENT; x <= BRIDGE_EXTENT; x += 10) {
    mainPts.push([x, getMainRoadZ(x)]);
  }
  roadGroup.add(
    createRoadRibbon(mainPts, 10.5, 0.08, {
      roadMat,
      sidewalkMat,
      lineMat: yellowLineMat,
      shoulderMat,
      dashed: true,
      sidewalkExtra: 2.3,
      skipSidewalkAtBridge: true,
    })
  );

  // Boulevard median planters
  for (const mx of [-31, 3, 37, 70]) {
    const mz = getMainRoadZ(mx);
    const median = createWorldBox(12.5, 0.16, 1.35, sidewalkMat, 2.0);
    median.position.set(mx, 0.09, mz);
    median.castShadow = false;
    roadGroup.add(median);
  }

  // South Waterfront Road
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
  roadGroup.add(
    createRoadRibbon(southRoadPts, 7.2, 0.08, {
      roadMat,
      sidewalkMat,
      lineMat: whiteLineMat,
      shoulderMat,
      dashed: true,
      sidewalkExtra: 2.0,
    })
  );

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
  roadGroup.add(
    createRoadRibbon(northRoadPts, 7.2, 0.08, {
      roadMat,
      sidewalkMat,
      lineMat: whiteLineMat,
      shoulderMat,
      dashed: true,
      sidewalkExtra: 2.0,
    })
  );

  // North-South Cross Streets (slightly higher top Y so intersections layer cleanly)
  for (const cx of CROSS_STREETS_X) {
    const nZ = getNorthRoadZ(cx);
    roadGroup.add(
      createRoadRibbon(
        [
          [cx, nZ],
          [cx, SOUTH_ROAD_Z],
        ],
        6.6,
        0.084,
        {
          roadMat,
          sidewalkMat,
          lineMat: whiteLineMat,
          shoulderMat,
          dashed: true,
          sidewalkExtra: 1.9,
        }
      )
    );

    // Crosswalks around Main Boulevard intersection
    const mz = getMainRoadZ(cx);
    const slope = (getMainRoadZ(cx + 1) - getMainRoadZ(cx - 1)) * 0.5;
    const ewAngle = Math.atan2(1, slope);
    addCrosswalk(roadGroup, cx - 5.1, mz - slope * 5.1, 9.6, ewAngle, whiteLineMat);
    addCrosswalk(roadGroup, cx + 5.1, mz + slope * 5.1, 9.6, ewAngle, whiteLineMat);
    addCrosswalk(roadGroup, cx, mz - 6.8, 5.8, 0, whiteLineMat);
    addCrosswalk(roadGroup, cx, mz + 6.8, 5.8, 0, whiteLineMat);

    // Crosswalks around South Road & North Road T/4-way intersections
    addCrosswalk(roadGroup, cx - 4.7, SOUTH_ROAD_Z, 6.4, Math.PI * 0.5, whiteLineMat);
    addCrosswalk(roadGroup, cx + 4.7, SOUTH_ROAD_Z, 6.4, Math.PI * 0.5, whiteLineMat);
    addCrosswalk(roadGroup, cx, SOUTH_ROAD_Z - 5.0, 5.8, 0, whiteLineMat);

    addCrosswalk(roadGroup, cx - 4.7, nZ, 6.4, Math.PI * 0.5, whiteLineMat);
    addCrosswalk(roadGroup, cx + 4.7, nZ, 6.4, Math.PI * 0.5, whiteLineMat);
    addCrosswalk(roadGroup, cx, nZ + 5.0, 5.8, 0, whiteLineMat);
  }

  root.add(roadGroup);

  // =========================================================
  // 5. UTILITY POLES & OVERHEAD POWER LINES
  // =========================================================
  const poleGroup = new THREE.Group();
  const poleColliders = [];
  const poleXs = [-96, -65, -31, 3, 37, 70, 100];

  function addPoleAt(x, z, armRotY = 0) {
    const pole = createUtilityPole(poleMat, armMat, wireMat, armRotY);
    pole.position.set(x, 0, z);
    poleGroup.add(pole);
    poleColliders.push({ x, z, halfW: 0.28, halfD: 0.28 });
    return { x, z, armRotY };
  }

  function wirePointsForPole(p) {
    const cosR = Math.cos(p.armRotY);
    const sinR = Math.sin(p.armRotY);
    return [
      new THREE.Vector3(p.x - 0.58 * cosR, 4.82, p.z + 0.58 * sinR),
      new THREE.Vector3(p.x + 0.58 * cosR, 4.82, p.z - 0.58 * sinR),
    ];
  }

  // Main Boulevard: poles on South curb AND North curb with street-spanning lines
  const mainSouthPoles = [];
  const mainNorthPoles = [];
  for (const px of poleXs) {
    const mz = getMainRoadZ(px);
    mainSouthPoles.push(addPoleAt(px, mz + 6.45, Math.PI * 0.5));
    mainNorthPoles.push(addPoleAt(px, mz - 6.45, Math.PI * 0.5));
  }

  for (let i = 0; i < mainSouthPoles.length - 1; i++) {
    const a = wirePointsForPole(mainSouthPoles[i]);
    const b = wirePointsForPole(mainSouthPoles[i + 1]);
    addPowerWire(poleGroup, a[0], b[0], wireMat, 0.34);
    addPowerWire(poleGroup, a[1], b[1], wireMat, 0.34);

    const na = wirePointsForPole(mainNorthPoles[i]);
    const nb = wirePointsForPole(mainNorthPoles[i + 1]);
    addPowerWire(poleGroup, na[0], nb[0], wireMat, 0.34);
    addPowerWire(poleGroup, na[1], nb[1], wireMat, 0.34);
  }

  // Overhead power lines spanning across Main Boulevard between North & South poles
  for (let i = 1; i < mainSouthPoles.length - 1; i++) {
    const sPts = wirePointsForPole(mainSouthPoles[i]);
    const nPts = wirePointsForPole(mainNorthPoles[i]);
    addPowerWire(poleGroup, sPts[0], nPts[0], wireMat, 0.26);
    if (i % 2 === 1) {
      addPowerWire(poleGroup, sPts[1], nPts[1], wireMat, 0.22);
    }
  }

  // South Waterfront Road & North Road utility lines
  const secPoleXs = [-76, -42, -8, 26, 60, 90];
  const southPoles = [];
  const northPoles = [];
  for (const px of secPoleXs) {
    southPoles.push(addPoleAt(px, SOUTH_ROAD_Z - 4.65, Math.PI * 0.5));
    northPoles.push(addPoleAt(px, getNorthRoadZ(px) + 4.65, Math.PI * 0.5));
  }
  for (let i = 0; i < southPoles.length - 1; i++) {
    const sa = wirePointsForPole(southPoles[i]);
    const sb = wirePointsForPole(southPoles[i + 1]);
    addPowerWire(poleGroup, sa[0], sb[0], wireMat, 0.32);
    addPowerWire(poleGroup, sa[1], sb[1], wireMat, 0.32);

    const na = wirePointsForPole(northPoles[i]);
    const nb = wirePointsForPole(northPoles[i + 1]);
    addPowerWire(poleGroup, na[0], nb[0], wireMat, 0.32);
    addPowerWire(poleGroup, na[1], nb[1], wireMat, 0.32);
  }

  // Cross-island feeder lines linking Main Blvd poles to South & North road poles
  for (const idx of [1, 3, 5]) {
    const ms = wirePointsForPole(mainSouthPoles[idx]);
    const sp = wirePointsForPole(southPoles[idx]);
    addPowerWire(poleGroup, ms[0], sp[0], wireMat, 0.28);

    const mn = wirePointsForPole(mainNorthPoles[idx]);
    const np = wirePointsForPole(northPoles[idx]);
    addPowerWire(poleGroup, mn[1], np[1], wireMat, 0.28);
  }

  root.add(poleGroup);

  // =========================================================
  // 6. WEST & EAST CAUSEWAY BRIDGES + OVERHEAD HIGHWAY GANTRY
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

    for (const gz of [-5.5, 5.5]) {
      const rail = createWorldBox(len, 0.65, 0.35, bridgeRailMat, 4.0);
      rail.position.set(midX, 0.35, bz + gz);
      root.add(rail);
    }

    for (let px = Math.min(startX, endX) + 8; px < Math.max(startX, endX); px += 14) {
      for (const pz of [-4.2, 4.2]) {
        const pier = createWorldBox(1.2, 2.2, 1.2, bridgeRailMat, 2.0);
        pier.position.set(px, -1.2, bz + pz);
        root.add(pier);
      }
    }
  }

  // East Bridge Overhead Highway Gantry Sign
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
  // 7. WOODEN BOAT DOCKS / PIERS AROUND THE COASTLINE
  // =========================================================
  const pierGroup = new THREE.Group();

  function addPier(x, shoreZ, dirZ, length, width = 2.6) {
    const zCenter = shoreZ + dirZ * (length * 0.5 - 1.0);
    const deck = createWorldBox(width, 0.18, length, woodMat, 2.0);
    deck.position.set(x, -0.15, zCenter);
    pierGroup.add(deck);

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

  const southPierXs = [-96, -82, -65, -52, -38, -24, -10, 6, 22, 37, 56, 72, 88, 102];
  southPierXs.forEach((px, idx) => {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    const len = idx % 3 === 0 ? 15.5 : idx % 2 === 0 ? 11.5 : 8.5;
    addPier(px, b.southZ, 1, len, px === -65 || px === 37 ? 3.2 : 2.5);
  });

  const nwPierXs = [-98, -84, -70, -56, -42];
  nwPierXs.forEach((px, idx) => {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    addPier(px, b.northZ, -1, idx % 2 === 0 ? 11.0 : 8.0, 2.4);
  });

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
    poleColliders,
  };
}
