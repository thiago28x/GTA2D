import { getAssetApproxSize } from "./building-footprints.js";
import {
  isOnLandOrBridge,
  bridgeHeight,
  getIslandHalfLen,
  getBridgeExtent,
  getCrossStreetsX,
  getSouthRoadZ,
  getMainRoadZ,
  getNorthRoadZ,
} from "./island-math.js";

import {
  getEffectiveRoadPaths,
  getRoadTypeSpec,
  getSidewalkSpec,
  sampleRoadCurve,
  computeRoadIntersections,
  closestPointOnSegment2D,
} from "./road-network.js";

export function furnitureKey(x, z) {
  return `${Math.round(x * 10) / 10}_${Math.round(z * 10) / 10}`;
}

/**
 * Checks whether (x, z) is inside any intersection exclusion zone.
 */
export function isNearJunction(x, z, junctions, extraPad = 1.2) {
  for (let i = 0; i < junctions.length; i++) {
    const jc = junctions[i];
    const r = jc.radius + extraPad;
    const dx = x - jc.x;
    const dz = z - jc.z;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

// The client calls layout during terrain, ground, lighting and minimap
// startup. Explicit opt-in for the final immutable gameplay map only;
// server and live editor maps keep their normal uncached computation.
const gameplayLayouts = new WeakMap();

export function registerStaticRoadLayout(map, { preserveExisting = false } = {}) {
  if (map && typeof map === "object" && (!preserveExisting || !gameplayLayouts.has(map))) {
    gameplayLayouts.set(map, null);
  }
}

// Temporary synchronous reuse for a full validation of one map snapshot.
// Never let a mutable editor map retain a registration created by validation;
// restore an existing gameplay registration even if validation throws.
export function withStaticRoadLayout(map, validate) {
  if (!map || typeof map !== "object") return validate();
  const had = gameplayLayouts.has(map);
  const previous = gameplayLayouts.get(map);
  gameplayLayouts.set(map, null);
  try { return validate(); }
  finally {
    if (had) gameplayLayouts.set(map, previous);
    else gameplayLayouts.delete(map);
  }
}

function layoutInputs(map) {
  const furniture=map.furniture;
  return [map.regionId,map.terrain,map.roads,map.roads?.paths,map.roads?.paths?.length,
    map.objects,map.objects?.length,furniture,furniture?.hiddenPoles,furniture?.hiddenPoles?.length,
    furniture?.addedPoles,furniture?.addedPoles?.length,furniture?.movedPoles];
}

// The server needs the same road samples and exclusion zones as the renderer.
export function getRoadLayout(map) {
  if (!gameplayLayouts.has(map)) return computeRoadLayout(map);
  const inputs=layoutInputs(map);
  const cached=gameplayLayouts.get(map);
  if (cached && inputs.every((value,index)=>value===cached.inputs[index])) return cached.layout;
  const layout=computeRoadLayout(map);
  gameplayLayouts.set(map,{inputs,layout});
  return layout;
}

function computeRoadLayout(map) {
  const halfLen = getIslandHalfLen(map);
  const roadPaths = getEffectiveRoadPaths(map);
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

  const lines = [];
  const poles = [];
  // Vice Key has tight authored shop frontages. Keep the pole model and its
  // matching server collider out of walls, paved bays and driveway mouths.
  const viceKeySites = map?.regionId === "vice-key-1" ? (map.objects ?? [])
    .filter(o => !o.deleted && o.assetType?.startsWith("house:"))
    .map(o => ({ o, size: getAssetApproxSize(o.assetType, o.seed, o.scale, o.shopMassing) })) : null;
  const poleSiteClear = (x,z) => !viceKeySites?.some(({o,size}) => {
    const [ox,,oz] = o.pos, c=Math.cos(o.rotY ?? 0), s=Math.sin(o.rotY ?? 0);
    const lx=(x-ox)*c-(z-oz)*s, lz=(x-ox)*s+(z-oz)*c;
    const body=size.body;
    if (Math.abs(lx)<size.radiusX+.58 && Math.abs(lz)<size.radiusZ+.60) return true;
    // A marked frontage lot also needs its curb-side entrance kept open.
    return size.isFlat && /parking|drive|apron/i.test(o.name ?? "") &&
      Math.abs(lx)<body.halfW+.8 && Math.abs(lz-(body.offsetZ ?? 0))<body.halfD+1.35;
  });
  const poleTravelClear = (x,z) => !sampledRoads.some(({road,samples,width}) => {
    const walk = getSidewalkSpec(road.sidewalk).extraWidth * 0.5;
    const limit = width * 0.5 + (walk > 0 ? walk + 0.25 : 0.40);
    for (let i=1; i<samples.length; i++) {
      const [ax,az]=samples[i-1], [bx,bz]=samples[i];
      if (x<Math.min(ax,bx)-limit || x>Math.max(ax,bx)+limit ||
          z<Math.min(az,bz)-limit || z>Math.max(az,bz)+limit) continue;
      if (closestPointOnSegment2D(x,z,ax,az,bx,bz).dist<limit) return true;
    }
    return false;
  });
  // Keep saved/moved poles out of the concrete sidewalk walking lane by
  // nudging any pole that falls inside a sidewalk strip onto its outer verge.
  const clearSidewalkLane = (x, z) => {
    let px = x, pz = z;
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (const { road, samples, width } of sampledRoads) {
        const walk = getSidewalkSpec(road.sidewalk).extraWidth * 0.5;
        if (!(walk > 0)) continue;
        const inner = width * 0.5 - 0.15;
        const target = width * 0.5 + walk + 0.28;
        let best = null;
        for (let i = 1; i < samples.length; i++) {
          const [ax, az] = samples[i - 1], [bx, bz] = samples[i];
          if (px < Math.min(ax, bx) - target || px > Math.max(ax, bx) + target ||
              pz < Math.min(az, bz) - target || pz > Math.max(az, bz) + target) continue;
          const cp = closestPointOnSegment2D(px, pz, ax, az, bx, bz);
          if (!best || cp.dist < best.dist) best = cp;
        }
        if (best && best.dist > inner && best.dist < target - 0.08) {
          const dx = px - best.x, dz = pz - best.z;
          const len = Math.hypot(dx, dz);
          if (len > 1e-4) {
            px = best.x + (dx / len) * target;
            pz = best.z + (dz / len) * target;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
    return [px, pz];
  };
  const furniture = map?.furniture;
  const hiddenPoles = new Set(furniture?.hiddenPoles ?? []);
  const movedPoles = furniture?.movedPoles ?? {};
  const poleSpacing = map?.terrain?.roadsideLights ? 25 : 32;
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

        if (Math.abs(px) > halfLen - 6 || bridgeHeight(px, pz, map)) continue;
        if (isNearJunction(px, pz, junctions, 2.4)) continue;

        for (const s of sides) {
          const ax = px + nx * sideOffset * s;
          const az = pz + nz * sideOffset * s;
          let ox = ax, oz = az;
          if (viceKeySites) {
            const candidate = [0, -1.8, 1.8, -3.6, 3.6, -5.4, 5.4].map(shift =>
              [ax + dx / segLen * shift, az + dz / segLen * shift]).find(([x,z]) =>
                isOnLandOrBridge(x,z,0,map) && poleSiteClear(x,z) &&
                !isNearJunction(x,z,junctions,1.0) && poleTravelClear(x,z));
            if (!candidate) continue;
            [ox,oz] = candidate;
          } else if (!isOnLandOrBridge(ox, oz, 1.4, map)) continue;
          // Avoid overlapping poles from intersecting roads
          let tooClose = false;
          for (let k = 0; k < poles.length; k++) {
            if (Math.hypot(poles[k].x - ox, poles[k].z - oz) < 7.5) {
              tooClose = true;
              break;
            }
          }
          if (tooClose) continue;
          const key = furnitureKey(ox, oz);
          if (hiddenPoles.has(key)) continue;
          const moved = movedPoles[key];
          const [pxFinal, pzFinal] = Array.isArray(moved) ? clearSidewalkLane(moved[0], moved[1]) : [ox, oz];
          const pole = { x: pxFinal, z: pzFinal, key, source: "auto", armRotY: angle, roadwardX: -nx * s, roadwardZ: -nz * s };
          poles.push(pole);
          poleLines[s].push(pole);
        }
      }
      distSincePole += segLen - walk;
    }

    for (const side of sides) lines.push(poleLines[side]);
  }
  for (const ap of furniture?.addedPoles ?? []) {
    const [px, pz] = clearSidewalkLane(ap.x, ap.z);
    poles.push({
      x: px,
      z: pz,
      key: ap.id,
      source: "added",
      armRotY: ap.armRotY ?? 0,
      roadwardX: ap.roadwardX ?? 1,
      roadwardZ: ap.roadwardZ ?? 0,
    });
  }
  return { sampledRoads, junctions, lines, poles };
}

function* roadPavementSamples(map) {
  for (const road of getEffectiveRoadPaths(map)) {
    const { width } = getRoadTypeSpec(road.type);
    const points = sampleRoadCurve(road.points, road.smooth, 3.0);
    let medianHalf = 0;
    if (road.median === "grass" || road.median === "grass_wide") medianHalf = road.type === "parkway" ? 1.7 : 0.775;
    if (road.median === "planter") medianHalf = road.type === "parkway" ? 1.6 : road.type === "boulevard" ? 0.775 : 0;
    yield { points, roadHalf: width / 2, medianHalf };
  }
}

function pointOnRoadPavement(x, z, samples, margin) {
  for (const { points, roadHalf, medianHalf } of samples) {
    const max = roadHalf + margin, min = Math.max(0, medianHalf - margin);
    if (max < min) continue;
    let nearest = Infinity;
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i], b = points[i + 1];
      if (x < Math.min(a[0], b[0]) - max || x > Math.max(a[0], b[0]) + max ||
          z < Math.min(a[1], b[1]) - max || z > Math.max(a[1], b[1]) + max) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], len2 = dx * dx + dz * dz;
      const t = len2 > 1e-8 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / len2)) : 0;
      const distance = Math.hypot(x - (a[0] + t * dx), z - (a[1] + t * dz));
      if (distance <= max && !min) return true;
      // A neighbouring span's end can be several metres from a point
      // on the median. Only the closest span determines its lateral offset.
      nearest = Math.min(nearest, distance);
      if (nearest < min) break;
    }
    if (nearest <= max && nearest >= min) return true;
  }
  return false;
}

// Sidewalks and planted medians are not drivable pavement.
export function isRoadPavement(x, z, map, margin = 0) {
  return pointOnRoadPavement(x, z, roadPavementSamples(map), margin);
}

// Brush strokes and bulk cleanup evaluate many points without editing roads.
export function createRoadPavementTest(map) {
  const samples = [...roadPavementSamples(map)];
  return (x, z, margin = 0) => pointOnRoadPavement(x, z, samples, margin);
}

export function getLampSpots(map, utilityPoles) {
  if (map?.regionId === "rust-harbor-3" || map?.terrain?.roadsideLights || Array.isArray(map?.roads?.paths)) {
    // Light authored streets from existing poles rather than the legacy grid.
    return (utilityPoles ?? getRoadLayout(map).poles).map(pole => ({
      x: pole.x, z: pole.z, dirX: pole.roadwardX, dirZ: pole.roadwardZ,
      onUtilityPole: true,
    }));
  }
  const halfLen = getIslandHalfLen(map);
  const bridgeExtent = getBridgeExtent(map);
  const crossXs = getCrossStreetsX(map);
  const southRoadZ = getSouthRoadZ(map);
  const mainSpan = Math.max(40, halfLen - 16);
  const secSpan = Math.max(30, halfLen - 34);

  const spots = []; // { x, z, dirX, dirZ } dir = arm direction toward road
  // Main Boulevard, alternating sides. Offset follows the main road's actual
  // type width (e.g. a wider Parkway), so lamps stay off the carriageway.
  const mainRoad = getEffectiveRoadPaths(map).find((r) => r.id === "road-main-boulevard");
  const mainLampOffset = mainRoad
    ? (getRoadTypeSpec(mainRoad.type).width + getSidewalkSpec(mainRoad.sidewalk).extraWidth) / 2 + 0.25
    : 6.3;
  let side = 1;
  for (let x = -mainSpan; x <= mainSpan; x += 18) {
    spots.push({ x, z: getMainRoadZ(x, map) + side * mainLampOffset, dirX: 0, dirZ: -side });
    side *= -1;
  }
  // North & South waterfront roads.
  side = 1;
  for (let x = -secSpan; x <= secSpan; x += 24) {
    spots.push({ x, z: southRoadZ + side * 4.45, dirX: 0, dirZ: -side });
    spots.push({ x: x + 12, z: getNorthRoadZ(x + 12, map) - side * 4.45, dirX: 0, dirZ: side });
    side *= -1;
  }
  // Cross streets.
  for (const cx of crossXs) {
    let s = 1;
    for (let z = getNorthRoadZ(cx, map) + 9; z <= southRoadZ - 7; z += 17) {
      if (Math.abs(z - getMainRoadZ(cx, map)) < 8) continue; // main blvd lamps cover it
      spots.push({ x: cx + s * 4.25, z, dirX: -s, dirZ: 0 });
      s *= -1;
    }
  }
  // Bridges.
  const applyLampFurniture = (list) => {
    const f = map?.furniture;
    if (!f) return list.map(s => ({ ...s, key: furnitureKey(s.x, s.z), source: "auto" }));
    const hidden = new Set(f.hiddenLamps ?? []);
    const moved = f.movedLamps ?? {};
    const out = [];
    for (const s of list) {
      const key = furnitureKey(s.x, s.z);
      if (hidden.has(key)) continue;
      const m = moved[key];
      out.push({ ...s, x: Array.isArray(m) ? m[0] : s.x, z: Array.isArray(m) ? m[1] : s.z, key, source: "auto" });
    }
    for (const al of f.addedLamps ?? []) {
      out.push({ x: al.x, z: al.z, dirX: al.dirX ?? 1, dirZ: al.dirZ ?? 0, key: al.id, source: "added" });
    }
    return out;
  };
  if (Array.isArray(map?.roads?.paths)) return applyLampFurniture(spots.filter(p => !bridgeHeight(p.x, p.z, map)));
  for (const sign of [-1, 1]) {
    for (let x = halfLen + 6; x <= bridgeExtent - 8; x += 16) {
      const bx = sign * x;
      const bz = getMainRoadZ(bx, map);
      spots.push({ x: bx, z: bz + 5.1, dirX: 0, dirZ: -1 });
      spots.push({ x: bx + sign * 8, z: bz - 5.1, dirX: 0, dirZ: 1 });
    }
  }
  return applyLampFurniture(spots);
}

export function roadFurnitureColliders(map) {
  const { poles } = getRoadLayout(map);
  return [
    ...poles.map(({ x, z }) => ({ x, z, halfW: 0.28, halfD: 0.28 })),
    ...getLampSpots(map, poles).filter(spot => !spot.onUtilityPole).map(({ x, z }) => ({ x, z, halfW: 0.22, halfD: 0.22 })),
  ];
}
