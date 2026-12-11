import * as THREE from "three";
import {
  createGrassTexture,
  createDrivewayTexture,
  createWoodPlankTexture,
  createConcreteTexture,
  createPixelMaterial,
} from "../buildings3d/textures.js";
import { createWorldBox } from "../buildings3d/geometry.js";
import { WaterSystem } from "./water.js";

import {
  ISLAND_HALF_LEN,
  BRIDGE_EXTENT,
  CROSS_STREETS_X,
  NORTH_ROAD_Z,
  SOUTH_ROAD_Z,
  getIslandHalfLen,
  getBridgeExtent,
  getCrossStreetsX,
  getNorthRoadBaseZ,
  getSouthRoadZ,
  getIslandBoundsZ,
  getMainRoadZ,
  getNorthRoadZ,
  getPierDefs,
  isOnLandOrBridge,
} from "../shared/island-math.js";

export {
  ISLAND_HALF_LEN,
  BRIDGE_EXTENT,
  CROSS_STREETS_X,
  NORTH_ROAD_Z,
  SOUTH_ROAD_Z,
  getIslandBoundsZ,
  getMainRoadZ,
  getNorthRoadZ,
  isOnLandOrBridge,
};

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
    map = null,
  }
) {
  const group = new THREE.Group();
  const halfLen = getIslandHalfLen(map);
  const crossStreetsX = getCrossStreetsX(map);
  const southRoadZ = getSouthRoadZ(map);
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
    if (sidewalkMat && !(skipSidewalkAtBridge && Math.abs(midX) > halfLen - 3)) {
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
          for (const cx of crossStreetsX) {
            if (Math.abs(dxPos - cx) < 6.2) {
              const mz = getMainRoadZ(cx, map);
              if (
                Math.abs(dzPos - mz) < 7.5 ||
                Math.abs(dzPos - southRoadZ) < 5.6 ||
                Math.abs(dzPos - getNorthRoadZ(cx, map)) < 5.6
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

const SHARED_WIRE_GEO = new THREE.BoxGeometry(0.018, 0.018, 1);

/**
 * Adds a sagging dark overhead power wire between two 3D points as a single
 * cullable group. Uses layer 1 to skip the redundant normal-outline pass.
 */
function addPowerWire(group, p1, p2, wireMat, sag = 0.28, segments = 4, cullables = null) {
  const spanGroup = new THREE.Group();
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

    const seg = new THREE.Mesh(SHARED_WIRE_GEO, wireMat);
    seg.scale.z = len + 0.04;
    seg.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    seg.lookAt(bx, by, bz);
    seg.castShadow = false;
    seg.receiveShadow = false;
    seg.layers.set(1);
    spanGroup.add(seg);
  }
  group.add(spanGroup);
  if (cullables) {
    cullables.push({
      obj: spanGroup,
      x: (p1.x + p2.x) * 0.5,
      z: (p1.z + p2.z) * 0.5,
      x1: p1.x,
      z1: p1.z,
      x2: p2.x,
      z2: p2.z,
      tier: "wire",
    });
  }
  return spanGroup;
}

/**
 * Builds the entire 3D Coastal Island, Ocean, Layered Shoreline, Beach,
 * Sidewalk-lined Road Network, Crosswalks, Bridges, Piers, and Utility Poles/Power Lines.
 */
export function buildIslandTerrain(map = null) {
  const root = new THREE.Group();
  root.name = "IslandTerrain";

  const halfLen = getIslandHalfLen(map);
  const bridgeExtent = getBridgeExtent(map);
  const crossStreetsX = getCrossStreetsX(map);
  const northRoadBaseZ = getNorthRoadBaseZ(map);
  const southRoadZ = getSouthRoadZ(map);
  const scaleX = halfLen / ISLAND_HALF_LEN;

  const grassTex = createGrassTexture("#7dc243", 901);
  const sandTex = createDrivewayTexture("#eedca8", 902);
  const sidewalkTex = createConcreteTexture("#cfd4d8", 904);
  const woodTex = createWoodPlankTexture("#9c6b42", 903);

  const grassMat = createPixelMaterial(grassTex);
  const sandMat = createPixelMaterial(sandTex);
  const shoreSandMat = createPixelMaterial("#ecd8a4");
  const shoreWallMat = createPixelMaterial("#c9b386");
  const water = new WaterSystem(map);
  const oceanMat = water.oceanMaterial;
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
  // 1. STYLIZED 2.5D OCEAN PLANE (includes analytical shallow reef, foam, and bridge/seawall AO)
  // =========================================================
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.74;
  ocean.receiveShadow = true;
  root.add(ocean);

  // =========================================================
  // 2. EXTRUDED ISLAND LANDMASS + SAND RIM
  // =========================================================
  const samples = 72;
  const islandShape = new THREE.Shape();
  const sandRimShape = new THREE.Shape();

  const northPts = [];
  const southPts = [];
  for (let i = 0; i <= samples; i++) {
    const x = -halfLen + (i / samples) * (halfLen * 2);
    const b = getIslandBoundsZ(x, map);
    northPts.push([x, b.northZ]);
    southPts.push([x, b.southZ]);
  }

  islandShape.moveTo(northPts[0][0], northPts[0][1]);
  for (let i = 1; i < northPts.length; i++) islandShape.lineTo(northPts[i][0], northPts[i][1]);
  for (let i = southPts.length - 1; i >= 0; i--) islandShape.lineTo(southPts[i][0], southPts[i][1]);
  islandShape.closePath();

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
  const beachXStart = -24 * scaleX;
  const beachXEnd = 108 * scaleX;
  const beachSteps = 28;
  const bOuter = [];
  const bInner = [];
  for (let i = 0; i <= beachSteps; i++) {
    const x = beachXStart + (i / beachSteps) * (beachXEnd - beachXStart);
    const b = getIslandBoundsZ(x, map);
    if (!b) continue;
    bOuter.push([x, b.northZ + 0.1]);
    bInner.push([x, Math.min(b.northZ + 14.0, northRoadBaseZ - 4.8)]);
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
  for (let x = -bridgeExtent; x <= bridgeExtent; x += 10) {
    mainPts.push([x, getMainRoadZ(x, map)]);
  }
  if (mainPts[mainPts.length - 1][0] < bridgeExtent) {
    mainPts.push([bridgeExtent, getMainRoadZ(bridgeExtent, map)]);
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
      map,
    })
  );

  // Boulevard median planters
  for (const rawMx of [-31, 3, 37, 70]) {
    const mx = rawMx * scaleX;
    const mz = getMainRoadZ(mx, map);
    const median = createWorldBox(12.5, 0.16, 1.35, sidewalkMat, 2.0);
    median.position.set(mx, 0.09, mz);
    median.castShadow = false;
    roadGroup.add(median);
  }

  // South Waterfront Road
  const minCross = crossStreetsX[0] ?? -82;
  const maxCross = crossStreetsX[crossStreetsX.length - 1] ?? 86;
  const westEnd = Math.max(-(halfLen - 16), minCross - 24);
  const eastEnd = Math.min(halfLen - 14, maxCross + 22);
  const southRoadPts = [
    [westEnd, getMainRoadZ(westEnd, map)],
    [minCross - 10, southRoadZ - 4],
    ...crossStreetsX.map((cx) => [cx, southRoadZ]),
    [maxCross + 12, southRoadZ - 6],
    [eastEnd, getMainRoadZ(eastEnd, map)],
  ];
  roadGroup.add(
    createRoadRibbon(southRoadPts, 7.2, 0.08, {
      roadMat,
      sidewalkMat,
      lineMat: whiteLineMat,
      shoulderMat,
      dashed: true,
      sidewalkExtra: 2.0,
      map,
    })
  );

  // North Loop / Beachfront Road
  const northRoadPts = [
    [westEnd, getMainRoadZ(westEnd, map)],
    [minCross - 10, northRoadBaseZ + 5],
    ...crossStreetsX.map((cx) => [cx, getNorthRoadZ(cx, map)]),
    [eastEnd - 8, getMainRoadZ(eastEnd - 8, map) - 8],
    [eastEnd, getMainRoadZ(eastEnd, map)],
  ];
  roadGroup.add(
    createRoadRibbon(northRoadPts, 7.2, 0.08, {
      roadMat,
      sidewalkMat,
      lineMat: whiteLineMat,
      shoulderMat,
      dashed: true,
      sidewalkExtra: 2.0,
      map,
    })
  );

  // North-South Cross Streets (slightly higher top Y so intersections layer cleanly)
  for (const cx of crossStreetsX) {
    const nZ = getNorthRoadZ(cx, map);
    roadGroup.add(
      createRoadRibbon(
        [
          [cx, nZ],
          [cx, southRoadZ],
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
          map,
        }
      )
    );

    // Crosswalks around Main Boulevard intersection
    const mz = getMainRoadZ(cx, map);
    const slope = (getMainRoadZ(cx + 1, map) - getMainRoadZ(cx - 1, map)) * 0.5;
    const ewAngle = Math.atan2(1, slope);
    addCrosswalk(roadGroup, cx - 5.1, mz - slope * 5.1, 9.6, ewAngle, whiteLineMat);
    addCrosswalk(roadGroup, cx + 5.1, mz + slope * 5.1, 9.6, ewAngle, whiteLineMat);
    addCrosswalk(roadGroup, cx, mz - 6.8, 5.8, 0, whiteLineMat);
    addCrosswalk(roadGroup, cx, mz + 6.8, 5.8, 0, whiteLineMat);

    // Crosswalks around South Road & North Road T/4-way intersections
    addCrosswalk(roadGroup, cx - 4.7, southRoadZ, 6.4, Math.PI * 0.5, whiteLineMat);
    addCrosswalk(roadGroup, cx + 4.7, southRoadZ, 6.4, Math.PI * 0.5, whiteLineMat);
    addCrosswalk(roadGroup, cx, southRoadZ - 5.0, 5.8, 0, whiteLineMat);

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
  const cullables = [];
  const poleXs = [-96, -65, -31, 3, 37, 70, 100].map((px) => px * scaleX);

  function addPoleAt(x, z, armRotY = 0) {
    const pole = createUtilityPole(poleMat, armMat, wireMat, armRotY);
    pole.position.set(x, 0, z);
    poleGroup.add(pole);
    poleColliders.push({ x, z, halfW: 0.28, halfD: 0.28 });
    cullables.push({ obj: pole, x, z, tier: "pole" });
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

  const mainSouthPoles = [];
  const mainNorthPoles = [];
  for (const px of poleXs) {
    const mz = getMainRoadZ(px, map);
    mainSouthPoles.push(addPoleAt(px, mz + 6.45, Math.PI * 0.5));
    mainNorthPoles.push(addPoleAt(px, mz - 6.45, Math.PI * 0.5));
  }

  for (let i = 0; i < mainSouthPoles.length - 1; i++) {
    const a = wirePointsForPole(mainSouthPoles[i]);
    const b = wirePointsForPole(mainSouthPoles[i + 1]);
    addPowerWire(poleGroup, a[0], b[0], wireMat, 0.30, 4, cullables);

    const na = wirePointsForPole(mainNorthPoles[i]);
    const nb = wirePointsForPole(mainNorthPoles[i + 1]);
    addPowerWire(poleGroup, na[0], nb[0], wireMat, 0.30, 4, cullables);
  }

  const secPoleXs = [-76, -42, -8, 26, 60, 90].map((px) => px * scaleX);
  const southPoles = [];
  const northPoles = [];
  for (const px of secPoleXs) {
    southPoles.push(addPoleAt(px, southRoadZ - 4.65, Math.PI * 0.5));
    northPoles.push(addPoleAt(px, getNorthRoadZ(px, map) + 4.65, Math.PI * 0.5));
  }
  for (let i = 0; i < southPoles.length - 1; i++) {
    const sa = wirePointsForPole(southPoles[i]);
    const sb = wirePointsForPole(southPoles[i + 1]);
    addPowerWire(poleGroup, sa[0], sb[0], wireMat, 0.28, 4, cullables);

    const na = wirePointsForPole(northPoles[i]);
    const nb = wirePointsForPole(northPoles[i + 1]);
    addPowerWire(poleGroup, na[0], nb[0], wireMat, 0.28, 4, cullables);
  }

  root.add(poleGroup);

  // =========================================================
  // 6. WEST & EAST CAUSEWAY BRIDGES + OVERHEAD HIGHWAY GANTRY
  // =========================================================
  for (const side of [-1, 1]) {
    const startX = side * (halfLen - 5);
    const endX = side * bridgeExtent;
    const midX = (startX + endX) * 0.5;
    const len = Math.abs(endX - startX);
    const bz = getMainRoadZ(startX, map);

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
  const gantryX = halfLen - 10;
  const gantryZ = getMainRoadZ(gantryX, map);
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
    const pier = new THREE.Group();
    const zCenter = shoreZ + dirZ * (length * 0.5 - 1.0);
    const deck = createWorldBox(width, 0.18, length, woodMat, 2.0);
    deck.position.set(x, -0.15, zCenter);
    pier.add(deck);

    const steps = Math.max(2, Math.floor(length / 4.2));
    for (let i = 1; i <= steps; i++) {
      const pz = shoreZ + dirZ * (i * (length / steps) - 1.2);
      for (const px of [-width * 0.42, width * 0.42]) {
        const post = createWorldBox(0.24, 1.35, 0.24, pilingMat);
        post.position.set(x + px, -0.45, pz);
        pier.add(post);
      }
    }
    pierGroup.add(pier);
    cullables.push({ obj: pier, x, z: zCenter, tier: "pier" });
  }

  for (const p of getPierDefs(map)) {
    addPier(p.x, p.shoreZ, p.dirZ, p.length, p.width);
  }

  root.add(pierGroup);

  return {
    group: root,
    northPts,
    southPts,
    poleColliders,
    water,
    cullables,
  };
}
