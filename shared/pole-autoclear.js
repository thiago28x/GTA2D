import { isOnLandOrBridge, bridgeHeight } from "./island-math.js";
import { getRoadTypeSpec, getSidewalkSpec, closestPointOnSegment2D } from "./road-network.js";
import { getRoadLayout, isNearJunction, furnitureKey } from "./road-furniture.js";

/**
 * Checks whether point (x, z) falls inside a convex polygon produced by
 * game3d/editor-foliage.js `footprint()` ({ points, minX, minZ, maxX, maxZ }).
 */
export function pointInPoly(x, z, poly) {
  if (x < poly.minX || x > poly.maxX || z < poly.minZ || z > poly.maxZ) return false;
  const pts = poly.points;
  let pos = 0;
  let neg = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[(i + 1) % pts.length];
    const cross = (bx - ax) * (z - az) - (bz - az) * (x - ax);
    if (cross > 1e-6) pos++;
    else if (cross < -1e-6) neg++;
    if (pos && neg) return false;
  }
  return true;
}

function buildPolylineStations(samples) {
  const stations = [0];
  let total = 0;
  for (let i = 1; i < samples.length; i++) {
    total += Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]);
    stations.push(total);
  }
  return { stations, total };
}

function sampleAtStation(samples, stations, s) {
  const maxS = stations[stations.length - 1];
  const target = Math.max(0, Math.min(maxS, s));
  for (let i = 1; i < samples.length; i++) {
    if (target <= stations[i] || i === samples.length - 1) {
      const len = stations[i] - stations[i - 1];
      const t = len > 1e-6 ? (target - stations[i - 1]) / len : 0;
      const [x1, z1] = samples[i - 1];
      const [x2, z2] = samples[i];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const segLen = Math.hypot(dx, dz) || 1;
      const tx = dx / segLen;
      const tz = dz / segLen;
      const nx = -tz;
      const nz = tx;
      return {
        x: x1 + dx * t,
        z: z1 + dz * t,
        tx,
        tz,
        nx,
        nz,
        armRotY: Math.atan2(dx, dz),
      };
    }
  }
  return null;
}

function projectToRoad(x, z, entry) {
  const { samples, stations } = entry;
  let bestDist = Infinity;
  let best = null;
  for (let i = 1; i < samples.length; i++) {
    const [ax, az] = samples[i - 1];
    const [bx, bz] = samples[i];
    const cp = closestPointOnSegment2D(x, z, ax, az, bx, bz);
    if (cp.dist < bestDist) {
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const signed = (x - cp.x) * nx + (z - cp.z) * nz;
      bestDist = cp.dist;
      best = {
        entry,
        dist: cp.dist,
        station: stations[i - 1] + cp.t * (stations[i] - stations[i - 1]),
        side: signed >= 0 ? 1 : -1,
        sideOffset: Math.abs(signed),
        nx,
        nz,
        armRotY: Math.atan2(dx, dz),
      };
    }
  }
  return best;
}

function isNearDriveway(x, z, driveways, pad = 1.0) {
  for (const d of driveways) {
    const pts = d.points;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    const limit = (Number(d.width) || 1.65) * 0.5 + pad;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1];
      const [bx, bz] = pts[i];
      if (x < Math.min(ax, bx) - limit || x > Math.max(ax, bx) + limit ||
          z < Math.min(az, bz) - limit || z > Math.max(az, bz) + limit) continue;
      if (closestPointOnSegment2D(x, z, ax, az, bx, bz).dist < limit) return true;
    }
  }
  return false;
}

function isOnRoadPavement(x, z, sampledRoads, extraPad = 0.40) {
  for (const { road, samples, width } of sampledRoads) {
    const walk = road ? getSidewalkSpec(road.sidewalk).extraWidth * 0.5 : 0;
    const limit = width * 0.5 + (walk > 0 ? walk + 0.25 : extraPad);
    for (let i = 1; i < samples.length; i++) {
      const [ax, az] = samples[i - 1];
      const [bx, bz] = samples[i];
      if (x < Math.min(ax, bx) - limit || x > Math.max(ax, bx) + limit ||
          z < Math.min(az, bz) - limit || z > Math.max(az, bz) + limit) continue;
      if (closestPointOnSegment2D(x, z, ax, az, bx, bz).dist < limit) return true;
    }
  }
  return false;
}

/**
 * Checks every utility pole in `mapState` against buildings, parking lots/aprons,
 * driveways, props, and tree trunks. Slides blocked poles along their road's
 * sidewalk to the nearest free spot, removes duplicates or unplaceable poles,
 * and fills large gaps along pole-enabled roads with new poles when a free spot
 * exists.
 *
 * Returns `{ furniture, stats: { checked, kept, moved, removed, added } }`.
 */
export function autoClearPoles(mapState, {
  buildingBoxes = [],
  propBoxes = [],
  trunks = [],
  driveways = [],
  minPoleSpacing = 8.0,
  maxSlideDist = 36,
  slideStep = 1.5,
  maxGapForAdd = 46,
  minAddSpacing = 14,
  trunkRadius = 0.95,
} = {}) {
  const layout = getRoadLayout(mapState);
  const { sampledRoads, junctions, poles } = layout;

  const roadEntries = sampledRoads.map((r) => {
    const { stations, total } = buildPolylineStations(r.samples);
    const spec = r.spec || getRoadTypeSpec(r.road.type);
    const swSpec = getSidewalkSpec(r.road.sidewalk);
    const defaultOffset = spec.width * 0.5 + swSpec.extraWidth * 0.5 + 0.55;
    return { ...r, stations, total, spec, defaultOffset };
  });
  const poleRoads = roadEntries.filter((r) => r.road.poles);

  const prevF = mapState.furniture ?? {};
  const hiddenPoles = new Set(prevF.hiddenPoles ?? []);
  const movedPoles = { ...(prevF.movedPoles ?? {}) };
  const addedPoles = (prevF.addedPoles ?? []).map((p) => ({ ...p }));
  const hiddenLamps = [...(prevF.hiddenLamps ?? [])];
  const movedLamps = { ...(prevF.movedLamps ?? {}) };
  const addedLamps = (prevF.addedLamps ?? []).map((l) => ({ ...l }));

  function isBlocked(x, z) {
    if (!isOnLandOrBridge(x, z, 0.35, mapState)) return true;
    if (bridgeHeight(x, z, mapState)) return true;
    if (isNearJunction(x, z, junctions, 1.2)) return true;
    if (isOnRoadPavement(x, z, roadEntries, 0.40)) return true;
    if (isNearDriveway(x, z, driveways, 1.0)) return true;
    for (const poly of buildingBoxes) {
      if (pointInPoly(x, z, poly)) return true;
    }
    for (const poly of propBoxes) {
      if (pointInPoly(x, z, poly)) return true;
    }
    for (const t of trunks) {
      if (Math.hypot(x - t.x, z - t.z) < (t.r ?? trunkRadius)) return true;
    }
    return false;
  }

  function hasPoleNearby(x, z, list, minDist, ignoreIdx = -1) {
    for (let i = 0; i < list.length; i++) {
      if (i === ignoreIdx) continue;
      if (Math.hypot(list[i].x - x, list[i].z - z) < minDist) return true;
    }
    return false;
  }

  function findBestRoad(x, z) {
    let best = null;
    const searchList = poleRoads.length ? poleRoads : roadEntries;
    for (const entry of searchList) {
      const proj = projectToRoad(x, z, entry);
      if (proj && (!best || proj.dist < best.dist)) best = proj;
    }
    if ((!best || best.dist > 14) && poleRoads.length && roadEntries.length > poleRoads.length) {
      for (const entry of roadEntries) {
        const proj = projectToRoad(x, z, entry);
        if (proj && (!best || proj.dist < best.dist)) best = proj;
      }
    }
    return best;
  }

  const kept = [];
  let moved = 0;
  let removed = 0;
  let alreadyClear = 0;

  // Keep already-clear poles first so blocked poles slide around them naturally.
  const pendingBlocked = [];
  for (const p of poles) {
    const blocked = isBlocked(p.x, p.z);
    const crowded = hasPoleNearby(p.x, p.z, kept, minPoleSpacing);
    if (!blocked && !crowded) {
      kept.push({ ...p });
      alreadyClear++;
    } else {
      pendingBlocked.push(p);
    }
  }

  function removePole(p) {
    if (p.source === "added") {
      const idx = addedPoles.findIndex((item) => item.id === p.key);
      if (idx >= 0) addedPoles.splice(idx, 1);
    } else {
      hiddenPoles.add(p.key);
      delete movedPoles[p.key];
    }
    removed++;
  }

  function movePoleTo(p, nx, nz, armRotY, roadwardX, roadwardZ) {
    const rx = Math.round(nx * 100) / 100;
    const rz = Math.round(nz * 100) / 100;
    if (p.source === "added") {
      const item = addedPoles.find((ap) => ap.id === p.key);
      if (item) {
        item.x = rx;
        item.z = rz;
        if (Number.isFinite(armRotY)) item.armRotY = Math.round(armRotY * 1000) / 1000;
        if (Number.isFinite(roadwardX)) item.roadwardX = Math.round(roadwardX * 1000) / 1000;
        if (Number.isFinite(roadwardZ)) item.roadwardZ = Math.round(roadwardZ * 1000) / 1000;
      }
    } else {
      movedPoles[p.key] = [rx, rz];
    }
    kept.push({
      ...p,
      x: rx,
      z: rz,
      armRotY: armRotY ?? p.armRotY,
      roadwardX: roadwardX ?? p.roadwardX,
      roadwardZ: roadwardZ ?? p.roadwardZ,
    });
    moved++;
  }

  for (const p of pendingBlocked) {
    const proj = findBestRoad(p.x, p.z);
    if (!proj) {
      removePole(p);
      continue;
    }
    const { entry, station, side } = proj;
    // Keep poles along the road's authored sidewalk offset (clamped to sane range).
    const baseOffset = Math.max(entry.spec.width * 0.5 + 0.85, entry.defaultOffset);
    let found = null;
    for (let d = 0; d <= maxSlideDist; d += slideStep) {
      const shifts = d === 0 ? [0] : [d, -d];
      for (const shift of shifts) {
        const targetS = station + shift;
        if (targetS < 2 || targetS > entry.total - 2) continue;
        const sample = sampleAtStation(entry.samples, entry.stations, targetS);
        if (!sample) continue;
        const cx = sample.x + sample.nx * baseOffset * side;
        const cz = sample.z + sample.nz * baseOffset * side;
        if (isBlocked(cx, cz)) continue;
        if (hasPoleNearby(cx, cz, kept, minPoleSpacing)) continue;
        found = {
          x: cx,
          z: cz,
          armRotY: sample.armRotY,
          roadwardX: -sample.nx * side,
          roadwardZ: -sample.nz * side,
        };
        break;
      }
      if (found) break;
    }
    if (found) {
      movePoleTo(p, found.x, found.z, found.armRotY, found.roadwardX, found.roadwardZ);
    } else {
      removePole(p);
    }
  }

  // Fill large interior gaps created by removed or shifted poles.
  let added = 0;
  let idSeq = 1;
  const nowTag = Date.now().toString(36);
  for (const entry of poleRoads) {
    if (entry.total < maxGapForAdd + 8) continue;
    const sides = entry.spec.id === "boulevard" || entry.spec.id === "avenue" ? [-1, 1] : [1];
    const baseOffset = Math.max(entry.spec.width * 0.5 + 0.85, entry.defaultOffset);
    for (const side of sides) {
      const lineStations = [];
      for (const p of kept) {
        const proj = projectToRoad(p.x, p.z, entry);
        if (proj && proj.side === side && Math.abs(proj.sideOffset - baseOffset) < 4.5) {
          lineStations.push(proj.station);
        }
      }
      lineStations.sort((a, b) => a - b);
      for (let i = 0; i + 1 < lineStations.length; i++) {
        const gap = lineStations[i + 1] - lineStations[i];
        if (gap <= maxGapForAdd) continue;
        const mid = (lineStations[i] + lineStations[i + 1]) * 0.5;
        const maxShift = Math.min(14, gap * 0.35);
        for (let d = 0; d <= maxShift; d += slideStep) {
          const shifts = d === 0 ? [0] : [d, -d];
          let placed = false;
          for (const shift of shifts) {
            const s = mid + shift;
            if (s < 3 || s > entry.total - 3) continue;
            const sample = sampleAtStation(entry.samples, entry.stations, s);
            if (!sample) continue;
            const cx = sample.x + sample.nx * baseOffset * side;
            const cz = sample.z + sample.nz * baseOffset * side;
            if (isBlocked(cx, cz)) continue;
            if (hasPoleNearby(cx, cz, kept, minAddSpacing)) continue;
            const id = `pole-auto-${nowTag}-${idSeq++}`;
            const rx = Math.round(cx * 100) / 100;
            const rz = Math.round(cz * 100) / 100;
            const newPole = {
              id,
              x: rx,
              z: rz,
              armRotY: Math.round(sample.armRotY * 1000) / 1000,
              roadwardX: Math.round(-sample.nx * side * 1000) / 1000,
              roadwardZ: Math.round(-sample.nz * side * 1000) / 1000,
            };
            addedPoles.push(newPole);
            kept.push({ ...newPole, key: id, source: "added" });
            lineStations.splice(i + 1, 0, s);
            added++;
            placed = true;
            break;
          }
          if (placed) break;
        }
      }
    }
  }

  const out = {};
  if (hiddenPoles.size) out.hiddenPoles = [...hiddenPoles];
  if (Object.keys(movedPoles).length) out.movedPoles = movedPoles;
  if (addedPoles.length) out.addedPoles = addedPoles;
  if (hiddenLamps.length) out.hiddenLamps = hiddenLamps;
  if (Object.keys(movedLamps).length) out.movedLamps = movedLamps;
  if (addedLamps.length) out.addedLamps = addedLamps;

  return {
    furniture: Object.keys(out).length ? out : null,
    stats: { checked: poles.length, kept: alreadyClear, moved, removed, added },
  };
}
