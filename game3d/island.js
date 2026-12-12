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
  getCustomIslandPolygon,
  getMainRoadZ,
  getNorthRoadZ,
  getPierDefs,
  isOnLandOrBridge,
} from "../shared/island-math.js";
import {
  getEffectiveRoadPaths,
  getRoadTypeSpec,
  getSidewalkSpec,
  sampleRoadCurve,
  computeRoadIntersections,
} from "../shared/road-network.js";

export {
  ISLAND_HALF_LEN,
  BRIDGE_EXTENT,
  CROSS_STREETS_X,
  NORTH_ROAD_Z,
  SOUTH_ROAD_Z,
  getIslandBoundsZ,
  getCustomIslandPolygon,
  getMainRoadZ,
  getNorthRoadZ,
  isOnLandOrBridge,
};

/**
 * Checks whether (x, z) is inside any intersection exclusion zone.
 */
function isNearJunction(x, z, junctions, extraPad = 1.2) {
  for (let i = 0; i < junctions.length; i++) {
    const jc = junctions[i];
    const r = jc.radius + extraPad;
    const dx = x - jc.x;
    const dz = z - jc.z;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

/**
 * Builds a single editable road path mesh group (surface, sidewalks, shoulders,
 * lane stripes, boulevard median, or dirt ruts).
 */
function buildSingleRoadMesh(road, samples, junctions, mats, halfLen) {
  const spec = getRoadTypeSpec(road.type);
  const swSpec = getSidewalkSpec(road.sidewalk);
  const group = new THREE.Group();
  group.name = `Road:${road.id}`;
  group.userData.roadId = road.id;

  const width = spec.width;
  const asphaltTopY = spec.yOffset;
  const sidewalkTopY = swSpec.id === "boardwalk" ? 0.066 : swSpec.id === "wide" ? 0.064 : 0.062;
  const shoulderTopY = asphaltTopY + 0.003;
  const centerTopY = asphaltTopY + 0.006;

  const surfaceMat =
    spec.surface === "dirt"
      ? mats.dirtMat
      : spec.surface === "cobble"
        ? mats.cobbleMat
        : mats.roadMat;
  const sidewalkMat =
    swSpec.material === "wood"
      ? mats.woodMat
      : swSpec.material === "concrete"
        ? mats.sidewalkMat
        : null;

  let accumDist = 0;

  for (let i = 0; i < samples.length - 1; i++) {
    const [x1, z1] = samples[i];
    const [x2, z2] = samples[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;

    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const angle = Math.atan2(dx, dz);
    const nx = -dz / len;
    const nz = dx / len;
    const onBridge = road.skipSidewalkAtBridge && Math.abs(midX) > halfLen - 3;

    // 1. Sidewalk / boardwalk border underneath road
    if (sidewalkMat && swSpec.extraWidth > 0 && !onBridge) {
      const swH = 0.06;
      const sw = createWorldBox(width + swSpec.extraWidth, swH, len + width * 0.48, sidewalkMat, 4.0);
      sw.position.set(midX, sidewalkTopY - swH * 0.5, midZ);
      sw.rotation.y = angle;
      sw.castShadow = false;
      sw.userData.roadId = road.id;
      group.add(sw);
    }

    // 2. Road surface
    const roadH = 0.06;
    const seg = createWorldBox(width, roadH, len + width * 0.42, surfaceMat, 4.0);
    seg.position.set(midX, asphaltTopY - roadH * 0.5, midZ);
    seg.rotation.y = angle;
    seg.castShadow = false;
    seg.userData.roadId = road.id;
    group.add(seg);

    // 3. Outer shoulder stripes
    if (spec.shoulder) {
      const off = width * 0.5 - 0.36;
      for (const side of [-1, 1]) {
        const sh = createWorldBox(0.16, 0.02, len + width * 0.12, mats.shoulderMat, 2.0);
        sh.position.set(midX + nx * off * side, shoulderTopY - 0.01, midZ + nz * off * side);
        sh.rotation.y = angle;
        sh.castShadow = false;
        group.add(sh);
      }
    }

    // 4. Road markings / median / dirt ruts
    if (spec.lineStyle === "dirt-ruts") {
      const rutOff = width * 0.24;
      for (const side of [-1, 1]) {
        const rut = createWorldBox(0.55, 0.014, len + 0.3, mats.dirtRutMat, 2.0);
        rut.position.set(midX + nx * rutOff * side, asphaltTopY + 0.002 - 0.007, midZ + nz * rutOff * side);
        rut.rotation.y = angle;
        rut.castShadow = false;
        group.add(rut);
      }
    } else if (spec.lineStyle === "boulevard") {
      // Dashed white lane dividers in each direction (4-lane divided boulevard)
      const laneOff = width * 0.25;
      const dashCount = Math.max(1, Math.floor(len / 4.2));
      for (let d = 0; d < dashCount; d++) {
        const frac = (d + 0.5) / dashCount;
        const px = x1 + dx * frac;
        const pz = z1 + dz * frac;
        if (isNearJunction(px, pz, junctions, 1.4)) continue;
        for (const side of [-1, 1]) {
          const dash = createWorldBox(0.2, 0.02, 1.8, mats.whiteLineMat, 2.0);
          dash.position.set(px + nx * laneOff * side, centerTopY - 0.01, pz + nz * laneOff * side);
          dash.rotation.y = angle;
          dash.castShadow = false;
          group.add(dash);
        }
      }

      // Center median divider
      if (!isNearJunction(midX, midZ, junctions, 1.6)) {
        if (road.median === "double_yellow") {
          for (const side of [-0.22, 0.22]) {
            const line = createWorldBox(0.2, 0.02, len + 0.25, mats.yellowLineMat, 2.0);
            line.position.set(midX + nx * side, centerTopY - 0.01, midZ + nz * side);
            line.rotation.y = angle;
            line.castShadow = false;
            group.add(line);
          }
        } else if (road.median === "grass" && !onBridge) {
          const curb = createWorldBox(1.55, 0.14, len + 0.35, mats.sidewalkMat, 2.0);
          curb.position.set(midX, 0.08, midZ);
          curb.rotation.y = angle;
          curb.castShadow = false;
          group.add(curb);
          const turf = createWorldBox(1.05, 0.16, len + 0.2, mats.grassMat, 2.0);
          turf.position.set(midX, 0.09, midZ);
          turf.rotation.y = angle;
          turf.castShadow = false;
          group.add(turf);
        } else if (road.median === "planter" && !onBridge) {
          // Periodic raised concrete planter islands (with yellow edge lines on bridge)
          const cycle = (accumDist + len * 0.5) % 24;
          if (cycle > 4 && cycle < 18) {
            const planter = createWorldBox(1.35, 0.16, Math.min(len + 0.2, 4.6), mats.sidewalkMat, 2.0);
            planter.position.set(midX, 0.09, midZ);
            planter.rotation.y = angle;
            planter.castShadow = false;
            group.add(planter);
          } else {
            const dash = createWorldBox(0.24, 0.02, Math.min(1.9, len * 0.7), mats.yellowLineMat, 2.0);
            dash.position.set(midX, centerTopY - 0.01, midZ);
            dash.rotation.y = angle;
            dash.castShadow = false;
            group.add(dash);
          }
        } else {
          // On bridges, fall back to clean double yellow
          for (const side of [-0.22, 0.22]) {
            const line = createWorldBox(0.2, 0.02, len + 0.25, mats.yellowLineMat, 2.0);
            line.position.set(midX + nx * side, centerTopY - 0.01, midZ + nz * side);
            line.rotation.y = angle;
            line.castShadow = false;
            group.add(line);
          }
        }
      }
    } else if (spec.lineStyle === "yellow-dashed" || spec.lineStyle === "white-dashed") {
      const lineMat = spec.lineStyle === "yellow-dashed" ? mats.yellowLineMat : mats.whiteLineMat;
      const dashCount = Math.max(1, Math.floor(len / 4.2));
      for (let d = 0; d < dashCount; d++) {
        const frac = (d + 0.5) / dashCount;
        const px = x1 + dx * frac;
        const pz = z1 + dz * frac;
        if (isNearJunction(px, pz, junctions, 1.3)) continue;
        const dash = createWorldBox(0.24, 0.02, 1.9, lineMat, 2.0);
        dash.position.set(px, centerTopY - 0.01, pz);
        dash.rotation.y = angle;
        dash.castShadow = false;
        group.add(dash);
      }
    }

    accumDist += len;
  }

  return group;
}

/**
 * Builds the complete road network + crosswalks + road-side utility poles from map.roads.paths
 * (or auto-seeded legacy roads).
 */
function buildRoadAndPoleGroups(map, mats, poleColliders, cullables) {
  const halfLen = getIslandHalfLen(map);
  const roadPaths = getEffectiveRoadPaths(map);
  const roadGroup = new THREE.Group();
  roadGroup.name = "RoadNetwork";
  const poleGroup = new THREE.Group();
  poleGroup.name = "UtilityPoles";

  const sampledRoads = roadPaths
    .map((road) => {
      const spec = getRoadTypeSpec(road.type);
      const samples = sampleRoadCurve(road.points, road.smooth, 4.2);
      return {
        road,
        spec,
        id: road.id,
        type: road.type,
        width: spec.width,
        crosswalks: road.crosswalks,
        samples,
      };
    })
    .filter((entry) => entry.samples.length >= 2);

  const junctions = computeRoadIntersections(sampledRoads);

  // Render roads in elevation order so dirt/alley sit cleanly under paved streets
  const ordered = [...sampledRoads].sort((a, b) => a.spec.yOffset - b.spec.yOffset);
  for (const entry of ordered) {
    roadGroup.add(buildSingleRoadMesh(entry.road, entry.samples, junctions, mats, halfLen));
  }

  // Render auto-populated zebra crosswalks at detected intersections
  for (const jc of junctions) {
    for (const arm of jc.arms) {
      if (!arm.crosswalks) continue;
      if (arm.type === "dirt" || arm.type === "alley") continue;
      addCrosswalk(roadGroup, arm.x, arm.z, Math.max(4.8, arm.width - 1.0), arm.angle, mats.whiteLineMat, 0.094);
    }
  }

  // Render auto-populated utility poles & sagging overhead power lines along roads with poles: true
  function addPoleAt(x, z, armRotY = 0) {
    const pole = createUtilityPole(mats.poleMat, mats.armMat, mats.wireMat, armRotY);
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

  const poleSpacing = 32;
  for (const entry of sampledRoads) {
    const { road, spec, samples } = entry;
    if (!road.poles) continue;
    const swSpec = getSidewalkSpec(road.sidewalk);
    const sideOffset = spec.width * 0.5 + swSpec.extraWidth * 0.5 + 0.55;
    const sides = spec.id === "boulevard" || spec.id === "avenue" ? [-1, 1] : [1];
    const poleLines = Object.fromEntries(sides.map((s) => [s, []]));

    let distSincePole = poleSpacing * 0.65;
    for (let i = 0; i < samples.length - 1; i++) {
      const [x1, z1] = samples[i];
      const [x2, z2] = samples[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.05) continue;
      const nx = -dz / segLen;
      const nz = dx / segLen;
      const angle = Math.atan2(dx, dz);

      let walk = 0;
      while (walk + (poleSpacing - distSincePole) <= segLen) {
        const step = poleSpacing - distSincePole;
        walk += step;
        const frac = walk / segLen;
        const px = x1 + dx * frac;
        const pz = z1 + dz * frac;
        distSincePole = 0;

        if (Math.abs(px) > halfLen - 6) continue;
        if (isNearJunction(px, pz, junctions, 2.4)) continue;

        for (const s of sides) {
          const ox = px + nx * sideOffset * s;
          const oz = pz + nz * sideOffset * s;
          if (!isOnLandOrBridge(ox, oz, 1.4, map)) continue;
          // Avoid overlapping poles from intersecting roads
          let tooClose = false;
          for (let k = 0; k < poleColliders.length; k++) {
            if (Math.hypot(poleColliders[k].x - ox, poleColliders[k].z - oz) < 7.5) {
              tooClose = true;
              break;
            }
          }
          if (tooClose) continue;
          poleLines[s].push(addPoleAt(ox, oz, angle));
        }
      }
      distSincePole += segLen - walk;
    }

    for (const s of sides) {
      const line = poleLines[s];
      for (let i = 0; i < line.length - 1; i++) {
        if (Math.hypot(line[i + 1].x - line[i].x, line[i + 1].z - line[i].z) > 48) continue;
        const a = wirePointsForPole(line[i]);
        const b = wirePointsForPole(line[i + 1]);
        addPowerWire(poleGroup, a[0], b[0], mats.wireMat, 0.28, 4, cullables);
      }
    }
  }

  return { roadGroup, poleGroup, junctions };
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
  const dirtTex = createDrivewayTexture("#b78f5c", 906);
  const cobbleTex = createConcreteTexture("#666c75", 907);

  const grassMat = createPixelMaterial(grassTex);
  const sandMat = createPixelMaterial(sandTex);
  const shoreSandMat = createPixelMaterial("#ecd8a4");
  const shoreWallMat = createPixelMaterial("#c9b386");
  const water = new WaterSystem(map);
  const oceanMat = water.oceanMaterial;
  const roadMat = createPixelMaterial("#4d535e");
  const dirtMat = createPixelMaterial(dirtTex);
  const dirtRutMat = createPixelMaterial("#967145");
  const cobbleMat = createPixelMaterial(cobbleTex);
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

  const roadMaterials = {
    grassMat,
    roadMat,
    dirtMat,
    dirtRutMat,
    cobbleMat,
    sidewalkMat,
    yellowLineMat,
    whiteLineMat,
    shoulderMat,
    woodMat,
    poleMat,
    armMat,
    wireMat,
  };

  // =========================================================
  // 1. STYLIZED 2.5D OCEAN PLANE (includes analytical shallow reef, foam, and bridge/seawall AO)
  // =========================================================
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.74;
  ocean.receiveShadow = true;
  root.add(ocean);

  // =========================================================
  // 2 & 3. EXTRUDED ISLAND LANDMASS + SAND RIM + BEACH
  // =========================================================
  function offsetPolygonOutward(poly, dist) {
    const n = poly.length;
    if (n < 3) return poly;
    let area2 = 0;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      area2 += a[0] * b[1] - b[0] * a[1];
    }
    const sign = area2 >= 0 ? 1 : -1;
    const out = [];
    for (let i = 0; i < n; i++) {
      const prev = poly[(i - 1 + n) % n];
      const curr = poly[i];
      const next = poly[(i + 1) % n];
      const d1x = curr[0] - prev[0];
      const d1z = curr[1] - prev[1];
      const l1 = Math.hypot(d1x, d1z) || 1;
      const n1x = (sign * d1z) / l1;
      const n1z = (-sign * d1x) / l1;

      const d2x = next[0] - curr[0];
      const d2z = next[1] - curr[1];
      const l2 = Math.hypot(d2x, d2z) || 1;
      const n2x = (sign * d2z) / l2;
      const n2z = (-sign * d2x) / l2;

      let nx = n1x + n2x;
      let nz = n1z + n2z;
      const nl = Math.hypot(nx, nz);
      if (nl < 1e-4) {
        nx = n1x;
        nz = n1z;
      } else {
        nx /= nl;
        nz /= nl;
      }
      out.push([curr[0] + nx * dist, curr[1] + nz * dist]);
    }
    return out;
  }

  function disposeGroupGeometries(grp) {
    if (!grp) return;
    grp.traverse((child) => {
      if (child.isMesh && child.geometry) {
        child.geometry.dispose();
      }
    });
  }

  let northPts = [];
  let southPts = [];
  let landGroup = new THREE.Group();
  landGroup.name = "IslandLandGroup";
  root.add(landGroup);

  function buildLandMeshes(activeMap) {
    const grp = new THREE.Group();
    grp.name = "IslandLandGroup";
    const activeHalfLen = getIslandHalfLen(activeMap);
    const activeScaleX = activeHalfLen / ISLAND_HALF_LEN;
    const activeNorthRoadBaseZ = getNorthRoadBaseZ(activeMap);
    const customPoly = getCustomIslandPolygon(activeMap);

    const islandShape = new THREE.Shape();
    const sandRimShape = new THREE.Shape();

    const nextNorthPts = [];
    const nextSouthPts = [];

    if (customPoly) {
      islandShape.moveTo(customPoly[0][0], customPoly[0][1]);
      for (let i = 1; i < customPoly.length; i++) {
        islandShape.lineTo(customPoly[i][0], customPoly[i][1]);
      }
      islandShape.closePath();

      const rimPoly = offsetPolygonOutward(customPoly, 0.38);
      sandRimShape.moveTo(rimPoly[0][0], rimPoly[0][1]);
      for (let i = 1; i < rimPoly.length; i++) {
        sandRimShape.lineTo(rimPoly[i][0], rimPoly[i][1]);
      }
      sandRimShape.closePath();

      for (let i = 0; i < customPoly.length; i++) {
        nextNorthPts.push(customPoly[i]);
      }
    } else {
      const samples = 72;
      for (let i = 0; i <= samples; i++) {
        const x = -activeHalfLen + (i / samples) * (activeHalfLen * 2);
        const b = getIslandBoundsZ(x, activeMap);
        if (!b) continue;
        nextNorthPts.push([x, b.northZ]);
        nextSouthPts.push([x, b.southZ]);
      }

      islandShape.moveTo(nextNorthPts[0][0], nextNorthPts[0][1]);
      for (let i = 1; i < nextNorthPts.length; i++) islandShape.lineTo(nextNorthPts[i][0], nextNorthPts[i][1]);
      for (let i = nextSouthPts.length - 1; i >= 0; i--) islandShape.lineTo(nextSouthPts[i][0], nextSouthPts[i][1]);
      islandShape.closePath();

      // Warm sand beach rim peeking out around the whole island edge
      sandRimShape.moveTo(nextNorthPts[0][0] - 0.4, nextNorthPts[0][1] - 0.35);
      for (let i = 1; i < nextNorthPts.length; i++) sandRimShape.lineTo(nextNorthPts[i][0], nextNorthPts[i][1] - 0.35);
      for (let i = nextSouthPts.length - 1; i >= 0; i--) sandRimShape.lineTo(nextSouthPts[i][0], nextSouthPts[i][1] + 0.35);
      sandRimShape.closePath();
    }

    northPts = nextNorthPts;
    southPts = nextSouthPts;

    const sandRimGeo = new THREE.ExtrudeGeometry(sandRimShape, { depth: 0.45, bevelEnabled: false });
    sandRimGeo.rotateX(Math.PI / 2);
    const sandRimMesh = new THREE.Mesh(sandRimGeo, shoreSandMat);
    sandRimMesh.position.y = -0.22;
    sandRimMesh.receiveShadow = true;
    grp.add(sandRimMesh);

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
    grp.add(islandMesh);

    // North-east golden sandy beach strip (skip if custom polygon is concave/small around north)
    if (!customPoly) {
      const beachShape = new THREE.Shape();
      const beachXStart = -24 * activeScaleX;
      const beachXEnd = 108 * activeScaleX;
      const beachSteps = 28;
      const bOuter = [];
      const bInner = [];
      for (let i = 0; i <= beachSteps; i++) {
        const x = beachXStart + (i / beachSteps) * (beachXEnd - beachXStart);
        const b = getIslandBoundsZ(x, activeMap);
        if (!b) continue;
        bOuter.push([x, b.northZ + 0.1]);
        bInner.push([x, Math.min(b.northZ + 14.0, activeNorthRoadBaseZ - 4.8)]);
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
        grp.add(beachMesh);
      }
    }

    return grp;
  }

  root.remove(landGroup);
  landGroup = buildLandMeshes(map);
  root.add(landGroup);

  // =========================================================
  // 4 & 5. ROAD NETWORK (Sidewalks, Medians, Crosswalks) + UTILITY POLES
  // =========================================================
  const poleColliders = [];
  const cullables = [];
  let { roadGroup, poleGroup } = buildRoadAndPoleGroups(map, roadMaterials, poleColliders, cullables);
  root.add(roadGroup);
  root.add(poleGroup);

  function rebuildRoads(nextMap) {
    root.remove(roadGroup);
    root.remove(poleGroup);
    poleColliders.length = 0;
    for (let i = cullables.length - 1; i >= 0; i--) {
      if (cullables[i].tier === "pole" || cullables[i].tier === "wire") {
        cullables.splice(i, 1);
      }
    }
    const built = buildRoadAndPoleGroups(nextMap, roadMaterials, poleColliders, cullables);
    roadGroup = built.roadGroup;
    poleGroup = built.poleGroup;
    root.add(roadGroup);
    root.add(poleGroup);
    return { roadGroup, poleGroup, junctions: built.junctions };
  }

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
  function buildPierGroup(activeMap) {
    const grp = new THREE.Group();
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
      grp.add(pier);
      cullables.push({ obj: pier, x, z: zCenter, tier: "pier" });
    }
    for (const p of getPierDefs(activeMap)) {
      addPier(p.x, p.shoreZ, p.dirZ, p.length, p.width);
    }
    return grp;
  }

  let pierGroup = buildPierGroup(map);
  root.add(pierGroup);

  function rebuildTerrain(nextMap) {
    root.remove(landGroup);
    disposeGroupGeometries(landGroup);
    landGroup = buildLandMeshes(nextMap);
    root.add(landGroup);

    root.remove(pierGroup);
    disposeGroupGeometries(pierGroup);
    for (let i = cullables.length - 1; i >= 0; i--) {
      if (cullables[i].tier === "pier") cullables.splice(i, 1);
    }
    pierGroup = buildPierGroup(nextMap);
    root.add(pierGroup);

    water.updateTerrain(nextMap);
  }

  return {
    group: root,
    get roadGroup() { return roadGroup; },
    get poleGroup() { return poleGroup; },
    rebuildRoads,
    rebuildTerrain,
    get northPts() { return northPts; },
    get southPts() { return southPts; },
    poleColliders,
    water,
    cullables,
  };
}
