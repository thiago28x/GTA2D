import { editorPreviewSampleMap } from "./editor-preview-map.js";
import {
  HEIGHT_EDIT_CELL,
  baseLandHeight,
  landHeight,
  onCustomLand,
  sculptHeightCap,
} from "../shared/island-math.js";

export const SCULPT_MODES = Object.freeze(["raise", "lower", "flatten", "smooth"]);

function gradeEase(v) {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

export function resolveSculptMode(mode, shift = false) {
  if (mode === "raise") return shift ? "lower" : "raise";
  if (mode === "lower") return shift ? "raise" : "lower";
  if (mode === "flatten") return shift ? "restore" : "flatten";
  if (mode === "smooth") return shift ? "restore" : "smooth";
  return null;
}

/**
 * Apply a single circular terrain-height sculpt dab onto a sparse 2 m delta grid.
 * Returns an immutable next heightEdits map (or null if all edits cleared) and
 * the world-space dirty bounds so the graded terrain mesh can update in-place.
 */
export function applyHeightBrushDab(terrain, {
  x,
  z,
  radius = 12,
  strength = 0.5,
  mode = "raise",
  shift = false,
  targetHeight = 0,
  useSamplingSnapshot = true,
}) {
  if (!terrain?.polygon) return { changed: false, heightEdits: terrain?.heightEdits ?? null, grassCuts: terrain?.grassCuts ?? null, bounds: null };
  const effective = resolveSculptMode(mode, shift);
  if (!effective) return { changed: false, heightEdits: terrain.heightEdits ?? null, grassCuts: terrain.grassCuts ?? null, bounds: null };

  const effRadius = Math.max(HEIGHT_EDIT_CELL, Number(radius) || 12);
  const str = Math.max(0.05, Math.min(1, Number(strength) || 0.5));
  const minIx = Math.max(-250, Math.floor((x - effRadius) / HEIGHT_EDIT_CELL));
  const maxIx = Math.min(250, Math.ceil((x + effRadius) / HEIGHT_EDIT_CELL));
  const minIz = Math.max(-250, Math.floor((z - effRadius) / HEIGHT_EDIT_CELL));
  const maxIz = Math.min(250, Math.ceil((z + effRadius) / HEIGHT_EDIT_CELL));

  const prevEdits = terrain.heightEdits || {};
  const nextEdits = { ...prevEdits };
  // One read-only coastline/grade snapshot for the synchronous dab. The
  // source edits and grass cuts below retain their original ownership.
  const sampleTerrain = useSamplingSnapshot ? editorPreviewSampleMap({ terrain }).terrain : terrain;
  const map = { terrain: sampleTerrain };
  let changed = false;

  // Snapshot heights before smoothing so the 3x3 kernel is direction-independent.
  let smoothSamples = null;
  if (effective === "smooth") {
    smoothSamples = new Map();
    for (let ix = minIx - 1; ix <= maxIx + 1; ix++) {
      if (Math.abs(ix) > 250) continue;
      for (let iz = minIz - 1; iz <= maxIz + 1; iz++) {
        if (Math.abs(iz) > 250) continue;
        const wx = ix * HEIGHT_EDIT_CELL, wz = iz * HEIGHT_EDIT_CELL;
        if (!onCustomLand(wx, wz, 0, sampleTerrain)) continue;
        smoothSamples.set(ix + "," + iz, landHeight(wx, wz, map));
      }
    }
  }

  for (let ix = minIx; ix <= maxIx; ix++) {
    const wx = ix * HEIGHT_EDIT_CELL;
    for (let iz = minIz; iz <= maxIz; iz++) {
      const wz = iz * HEIGHT_EDIT_CELL;
      const dist = Math.hypot(wx - x, wz - z);
      if (dist >= effRadius) continue;
      const key = ix + "," + iz;
      const oldDelta = prevEdits[key] ?? 0;

      if (effective === "restore") {
        if (!oldDelta) continue;
        const falloff = gradeEase(1 - dist / effRadius);
        const alpha = Math.min(1, falloff * (0.35 + str * 0.65));
        const nextDelta = round3(oldDelta * (1 - alpha));
        if (Math.abs(nextDelta) < 0.004) {
          delete nextEdits[key];
          changed = true;
        } else if (Math.abs(nextDelta - oldDelta) >= 0.001) {
          nextEdits[key] = nextDelta;
          changed = true;
        }
        continue;
      }

      if (!onCustomLand(wx, wz, 0, sampleTerrain)) continue;

      const baseH = baseLandHeight(wx, wz, map);
      const maxH = Math.min(18, Math.max(baseH, sculptHeightCap(wx, wz, sampleTerrain)));
      const curH = Math.max(0, Math.min(maxH, baseH + oldDelta));
      let nextH = curH;

      if (effective === "raise" || effective === "lower") {
        const falloff = gradeEase(1 - dist / effRadius);
        const step = (0.12 + str * 0.68) * falloff;
        nextH = effective === "raise" ? curH + step : curH - step;
      } else if (effective === "flatten") {
        const t = dist / effRadius;
        const falloff = t <= 0.45 ? 1 : gradeEase(1 - (t - 0.45) / 0.55);
        const alpha = Math.min(1, falloff * (0.3 + str * 0.7));
        const clampedTarget = Math.max(0, Math.min(maxH, Number(targetHeight) || 0));
        nextH = curH + (clampedTarget - curH) * alpha;
      } else if (effective === "smooth") {
        let sum = 0, weightSum = 0;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const sample = smoothSamples.get((ix + dx) + "," + (iz + dz));
            if (sample === undefined) continue;
            const w = (dx === 0 ? 2 : 1) * (dz === 0 ? 2 : 1);
            sum += sample * w;
            weightSum += w;
          }
        }
        if (weightSum > 0) {
          const avg = sum / weightSum;
          const falloff = gradeEase(1 - dist / effRadius);
          const alpha = Math.min(1, falloff * (0.2 + str * 0.7));
          nextH = curH + (avg - curH) * alpha;
        }
      }

      nextH = Math.max(0, Math.min(maxH, nextH));
      const nextDelta = round3(nextH - baseH);
      if (Math.abs(nextDelta) < 0.002) {
        if (key in nextEdits) {
          delete nextEdits[key];
          changed = true;
        }
      } else if (Math.abs(nextDelta - oldDelta) >= 0.001) {
        nextEdits[key] = nextDelta;
        changed = true;
      }
    }
  }

  // Clear stale grass-cut ceilings inside the sculpted footprint so old trims don't dent new heights.
  let nextGrassCuts = terrain.grassCuts ?? null;
  if (changed && terrain.grassCuts) {
    let trimmed = false;
    const kept = {};
    for (const [k, v] of Object.entries(terrain.grassCuts)) {
      const comma = k.indexOf(",");
      const cx = Number(k.slice(0, comma)) / 2;
      const cz = Number(k.slice(comma + 1)) / 2;
      if (Math.hypot(cx - x, cz - z) < effRadius) {
        trimmed = true;
      } else {
        kept[k] = v;
      }
    }
    if (trimmed) nextGrassCuts = Object.keys(kept).length ? kept : null;
  }

  const hasEdits = Object.keys(nextEdits).length > 0;
  return {
    changed,
    heightEdits: hasEdits ? nextEdits : null,
    grassCuts: nextGrassCuts,
    bounds: changed ? {
      minX: x - effRadius - HEIGHT_EDIT_CELL,
      maxX: x + effRadius + HEIGHT_EDIT_CELL,
      minZ: z - effRadius - HEIGHT_EDIT_CELL,
      maxZ: z + effRadius + HEIGHT_EDIT_CELL,
    } : null,
  };
}
