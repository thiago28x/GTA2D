import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { createRoadPath, getRoadTypeSpec, getSidewalkSpec } from "../../shared/road-network.js";
mock.module("three", () => THREE);
const { buildRoadAndPoleGroups } = await import("../../game3d/island.js");

test("rebuild releases road, pole and lamp resources, preserves shared foliage and wires", () => {
  const path = createRoadPath({ id:"park", type:"parkway", median:"grass", points:[[-60,0],[60,0]], poles:true, lampSpacing:10, treeSpacing:10 });
  const map = {terrain:{halfLen:124}, roads:{paths:[path]}};
  const mat = new THREE.MeshLambertMaterial();
  const mats = {roadMat:mat, sidewalkMat:mat, grassMat:mat, shoulderMat:mat, whiteLineMat:mat, yellowLineMat:mat, poleMat:mat, armMat:mat, wireMat:mat};
  const scene = new THREE.Scene();
  const world = buildRoadAndPoleGroups(map,mats,[],[]);
  scene.add(world.roadGroup,world.poleGroup);
  const privateGeo = new Set(), sharedGeo = new Set(), lampMat = new Set();
  function visit(o, shared=false, lamp=false) {
    lamp ||= !!o.userData.ownsRoadLampMaterials;
    shared ||= o.name==="RoadMedianTree" || o.geometry?.parameters?.width===0.018;
    if (o.isMesh) {
      (shared?sharedGeo:privateGeo).add(o.geometry);
      if(lamp) lampMat.add(o.material);
    }
    for(const c of o.children) visit(c,shared,lamp);
  }
  visit(world.roadGroup);
  visit(world.poleGroup);
  expect(privateGeo.size).toBeGreaterThan(0);
  expect(sharedGeo.size).toBeGreaterThan(0);
  expect(lampMat.size).toBeGreaterThan(0);
  const count = new Map();
  for(const res of [...privateGeo,...sharedGeo,...lampMat,mat]) {
    count.set(res,0);
    res.addEventListener("dispose",()=>count.set(res,count.get(res)+1));
  }
  world.dispose();
  world.dispose();
  expect(scene.children).toHaveLength(0);
  expect(world.setPlanterDensity(path.id,1)).toBe(false);
  for(const res of [...privateGeo,...lampMat]) expect(count.get(res)).toBe(1);
  for(const res of [...sharedGeo,mat]) expect(count.get(res)).toBe(0);
  const next=buildRoadAndPoleGroups(map,mats,[],[]);
  next.dispose();
  for(const res of [...sharedGeo,mat]) expect(count.get(res)).toBe(0);
});

test("residential streets render white center dashes while narrow lanes stay unmarked", () => {
  const res = createRoadPath({ id:"res-fixture", type:"residential", points:[[-30,0],[30,0]] });
  const lane = createRoadPath({ id:"lane-fixture", type:"lane", points:[[-30,20],[30,20]] });
  const map = { terrain:{halfLen:124}, roads:{paths:[res,lane]} };
  const makeMat = () => new THREE.MeshLambertMaterial();
  const mats = {
    roadMat:makeMat(), sidewalkMat:makeMat(), grassMat:makeMat(),
    shoulderMat:makeMat(), whiteLineMat:makeMat(), yellowLineMat:makeMat(),
    poleMat:makeMat(), armMat:makeMat(), wireMat:makeMat(),
  };
  const world = buildRoadAndPoleGroups(map,mats,[],[]);
  try {
    const countMat = (roadId, target) => {
      let total = 0;
      world.roadGroup.traverse(o => {
        if (o.isMesh && o.userData.roadId === roadId && o.material === target) total++;
      });
      return total;
    };
    expect(countMat("res-fixture", mats.whiteLineMat)).toBeGreaterThan(0);
    expect(countMat("res-fixture", mats.yellowLineMat)).toBe(0);
    expect(countMat("res-fixture", mats.shoulderMat)).toBe(0);
    expect(countMat("lane-fixture", mats.whiteLineMat)).toBe(0);
    expect(countMat("lane-fixture", mats.yellowLineMat)).toBe(0);
  } finally {
    world.dispose();
  }
});

test("sidewalks use wider slabs, ribbon UVs, raised curbs, crosswalk ramps, and unpaved concrete aprons", () => {
  const main = createRoadPath({ id: "diag-main", type: "suburb", sidewalk: "standard", crosswalks: true, poles: true, points: [[-40, -40], [40, 40]] });
  const cross = createRoadPath({ id: "diag-cross", type: "residential", sidewalk: "standard", crosswalks: true, points: [[-30, 30], [30, -30]] });
  const sand = createRoadPath({ id: "sand-branch", type: "sand", sidewalk: "none", points: [[22, 22], [38, 6]] });
  const map = {
    regionId: "vice-key-1",
    terrain: { halfLen: 124 },
    roads: { paths: [main, cross, sand] },
  };
  const makeMat = () => new THREE.MeshLambertMaterial();
  const mats = {
    roadMat: makeMat(), sidewalkMat: makeMat(), curbSidewalkMat: makeMat(), apronMat: makeMat(),
    grassMat: makeMat(), shoulderMat: makeMat(), whiteLineMat: makeMat(), yellowLineMat: makeMat(),
    fadedJunctionMat: makeMat(), sandRoadMat: makeMat(), sandRutMat: makeMat(),
    poleMat: makeMat(), armMat: makeMat(), wireMat: makeMat(),
  };
  mats.roadMat.userData.viceKeyUniformPaving = true;
  const world = buildRoadAndPoleGroups(map, mats, [], []);
  try {
    const walkPerSide = getSidewalkSpec("standard").extraWidth / 2;
    expect(walkPerSide).toBeGreaterThanOrEqual(1.5);

    const walkMeshes = [];
    const roadMeshes = [];
    let apronCount = 0;
    let crosswalkPaint = null;
    world.roadGroup.traverse(o => {
      if (!o.isMesh) return;
      if (o.material === mats.curbSidewalkMat) walkMeshes.push(o);
      if (o.material === mats.roadMat && o.userData.roadId === "diag-main") roadMeshes.push(o);
      if (o.material === mats.apronMat && o.userData.roadId === "diag-main") apronCount++;
      if (o.name === "ViceKeyJunctionPaint") crosswalkPaint = o;
    });
    expect(walkMeshes.length).toBeGreaterThan(0);
    expect(apronCount).toBeGreaterThan(0);
    expect(crosswalkPaint).toBeTruthy();

    let maxRoadY = -Infinity;
    for (const m of roadMeshes) {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) maxRoadY = Math.max(maxRoadY, pos.getY(i));
    }
    let maxWalkY = -Infinity;
    let minCrossRampTopY = Infinity;
    for (const m of walkMeshes) {
      const pos = m.geometry.attributes.position;
      const uv = m.geometry.attributes.uv;
      const norm = m.geometry.attributes.normal;
      for (let i = 0; i < pos.count; i++) {
        // Ribbon-aligned UVs stay strictly within [0, 1] across the sidewalk width even on 45-deg roads.
        expect(uv.getX(i)).toBeGreaterThanOrEqual(-1e-5);
        expect(uv.getX(i)).toBeLessThanOrEqual(1 + 1e-5);
        if (norm.getY(i) > 0.5) {
          const y = pos.getY(i);
          maxWalkY = Math.max(maxWalkY, y);
          if (m.userData.roadId === "diag-cross") minCrossRampTopY = Math.min(minCrossRampTopY, y);
        }
      }
    }
    // Raised curb step above asphalt, and lowered curb ramp at the zebra crossing.
    expect(maxWalkY - maxRoadY).toBeGreaterThanOrEqual(0.06);
    expect(maxWalkY - minCrossRampTopY).toBeGreaterThanOrEqual(0.04);

    // Auto utility poles stay clear of the widened sidewalk walking lane.
    const halfMain = getRoadTypeSpec("suburb").width / 2;
    for (const child of world.poleGroup.children) {
      if (!child.isGroup) continue;
      const { x, z } = child.position;
      const distToDiag = Math.abs(x - z) / Math.SQRT2;
      if (Math.hypot(x, z) < 35 && Math.abs(x + z) / Math.SQRT2 > 8) {
        expect(distToDiag).toBeGreaterThanOrEqual(halfMain + walkPerSide);
      }
    }
  } finally {
    world.dispose();
  }
});

test("secondary sidewalks stop cleanly at primary sidewalk outer edges with mitered non-folded corners", async () => {
  const { loadRegionMap } = await import("../world/map-loader.js");
  const primary = createRoadPath({ id: "primary-ew", type: "suburb", sidewalk: "standard", points: [[-30, 0], [30, 0]] });
  const secondary = createRoadPath({ id: "secondary-skew", type: "residential", sidewalk: "standard", points: [[-10, 26], [10, -26]] });
  const makeMat = () => new THREE.MeshLambertMaterial();
  const makeMats = () => ({
    bridgeStyles: { concrete: makeMat(), teal: makeMat(), coral: makeMat() },
    bridgeSlab: makeMat(),
    roadMat: makeMat(), sidewalkMat: makeMat(), curbSidewalkMat: makeMat(), apronMat: makeMat(),
    grassMat: makeMat(), shoulderMat: makeMat(), whiteLineMat: makeMat(), yellowLineMat: makeMat(),
    fadedJunctionMat: makeMat(), sandRoadMat: makeMat(), sandRutMat: makeMat(),
    dirtMat: makeMat(), dirtRutMat: makeMat(), cobbleMat: makeMat(), woodMat: makeMat(),
    poleMat: makeMat(), armMat: makeMat(), wireMat: makeMat(),
  });
  const mats = makeMats();
  const world = buildRoadAndPoleGroups({ regionId: "vice-key-1", terrain: { halfLen: 124 }, roads: { paths: [primary, secondary] } }, mats, [], []);
  try {
    const primaryOuter = getRoadTypeSpec("suburb").width / 2 + getSidewalkSpec("standard").extraWidth / 2;
    let secondaryTopVerts = 0;
    let flippedTopTris = 0;
    world.roadGroup.traverse(o => {
      if (!o.isMesh || o.material !== mats.curbSidewalkMat) return;
      const pos = o.geometry.attributes.position;
      const norm = o.geometry.attributes.normal;
      if (o.userData.roadId === "secondary-skew") {
        for (let i = 0; i < pos.count; i++) {
          if (norm.getY(i) <= 0.5) continue;
          secondaryTopVerts++;
          // Secondary sidewalk must not overlap primary road's sidewalk corner square.
          expect(Math.abs(pos.getZ(i))).toBeGreaterThanOrEqual(primaryOuter - 0.08);
        }
      }
      const idx = o.geometry.index;
      if (idx) {
        for (let i = 0; i < idx.count; i += 3) {
          const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
          if (norm.getY(a) > 0.5 && norm.getY(b) > 0.5 && norm.getY(c) > 0.5) {
            const ny = (pos.getZ(b) - pos.getZ(a)) * (pos.getX(c) - pos.getX(a)) -
              (pos.getX(b) - pos.getX(a)) * (pos.getZ(c) - pos.getZ(a));
            if (ny < -1e-4) flippedTopTris++;
          }
        }
      }
    });
    expect(secondaryTopVerts).toBeGreaterThan(0);
    expect(flippedTopTris).toBe(0);
  } finally {
    world.dispose();
  }

  // Also verify full Vice Key road build has finite, non-folded sidewalk geometry.
  const vkMats = makeMats();
  vkMats.roadMat.userData.viceKeyUniformPaving = true;
  const vk = buildRoadAndPoleGroups(loadRegionMap("vice-key-1"), vkMats, [], []);
  try {
    let walkMeshes = 0, flipped = 0;
    vk.roadGroup.traverse(o => {
      if (!o.isMesh || o.material !== vkMats.curbSidewalkMat) return;
      walkMeshes++;
      const pos = o.geometry.attributes.position;
      const norm = o.geometry.attributes.normal;
      for (let i = 0; i < pos.count; i++) {
        expect(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i))).toBe(true);
      }
      const idx = o.geometry.index;
      if (idx) {
        for (let i = 0; i < idx.count; i += 3) {
          const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
          if (norm.getY(a) > 0.5 && norm.getY(b) > 0.5 && norm.getY(c) > 0.5) {
            const ny = (pos.getZ(b) - pos.getZ(a)) * (pos.getX(c) - pos.getX(a)) -
              (pos.getX(b) - pos.getX(a)) * (pos.getZ(c) - pos.getZ(a));
            if (ny < -1e-4) flipped++;
          }
        }
      }
    });
    expect(walkMeshes).toBeGreaterThan(40);
    expect(flipped).toBe(0);
  } finally {
    vk.dispose();
  }
});
