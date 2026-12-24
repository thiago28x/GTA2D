import * as THREE from "three";
import { createWorldBox } from "./geometry.js";
import { createPixelMaterial } from "./textures.js";

const WALL_T = 0.24;

/**
 * Builds a hollow, drive-in garage shell (left/right/back walls, front header &
 * piers) with a clean, reusable interior (concrete floor, painted drywall,
 * overhead bay lights, and a compact back-wall workbench) sized for a sedan.
 */
export function buildGarageShellAndInterior(host, {
  w,
  d,
  h,
  slab = 0,
  wallMat,
  bays = [],
}) {
  const box = (bw, bh, bd, x, y, z, mat) => {
    const m = createWorldBox(bw, bh, bd, mat);
    m.position.set(x, y, z);
    host.add(m);
    return m;
  };

  const innerW = Math.max(1.2, w - WALL_T * 2);
  const innerD = Math.max(2.0, d - WALL_T);

  // Exterior 3-wall shell (open front for drive-in access).
  box(WALL_T, h, d, -w / 2 + WALL_T / 2, slab + h / 2, 0, wallMat);
  box(WALL_T, h, d, w / 2 - WALL_T / 2, slab + h / 2, 0, wallMat);
  box(innerW, h, WALL_T, 0, slab + h / 2, -d / 2 + WALL_T / 2, wallMat);

  // Front lintel header + vertical jamb piers framing each bay opening.
  const sorted = [...bays].sort((a, b) => a.x - b.x);
  const doorTop = sorted.length ? Math.min(h - 0.08, Math.max(...sorted.map((b) => b.h))) : h - 0.25;
  const headerH = Math.max(0.1, h - doorTop);
  box(innerW, headerH, WALL_T, 0, slab + doorTop + headerH / 2, d / 2 - WALL_T / 2, wallMat);

  let cursor = -w / 2 + WALL_T;
  for (const bay of sorted) {
    const left = bay.x - bay.w / 2;
    const right = bay.x + bay.w / 2;
    if (left - cursor > 0.04) {
      const gw = left - cursor;
      box(gw, doorTop, WALL_T, cursor + gw / 2, slab + doorTop / 2, d / 2 - WALL_T / 2, wallMat);
    }
    cursor = Math.max(cursor, right);
  }
  const rightEdge = w / 2 - WALL_T;
  if (rightEdge - cursor > 0.04) {
    const gw = rightEdge - cursor;
    box(gw, doorTop, WALL_T, cursor + gw / 2, slab + doorTop / 2, d / 2 - WALL_T / 2, wallMat);
  }

  // Reusable interior finish: concrete floor, light drywall, ceiling, shop lights, workbench.
  const floorMat = createPixelMaterial("#929794");
  const drywallMat = createPixelMaterial("#d1d5d0");
  const ceilingMat = createPixelMaterial("#bec3be");
  const benchMat = createPixelMaterial("#7d6852");
  const steelMat = createPixelMaterial("#4a5154");
  const lightMat = new THREE.MeshLambertMaterial({
    color: 0xf4fae8,
    emissive: 0xcfe8b8,
    emissiveIntensity: 0.45,
  });

  // Interior floor & ceiling
  box(innerW - 0.02, 0.03, innerD - 0.02, 0, slab + 0.015, WALL_T / 2, floorMat);
  box(innerW - 0.02, 0.04, innerD - 0.02, 0, slab + h - 0.05, WALL_T / 2, ceilingMat);

  // Subtle drywall inner lining so the open interior reads brightly
  const innerH = Math.max(1.5, h - 0.09);
  box(0.03, innerH, innerD - 0.04, -w / 2 + WALL_T + 0.015, slab + innerH / 2 + 0.02, WALL_T / 2, drywallMat);
  box(0.03, innerH, innerD - 0.04, w / 2 - WALL_T - 0.015, slab + innerH / 2 + 0.02, WALL_T / 2, drywallMat);
  box(innerW - 0.04, innerH, 0.03, 0, slab + innerH / 2 + 0.02, -d / 2 + WALL_T + 0.015, drywallMat);

  // Overhead shop light bar centered above each bay
  const lightBays = sorted.length ? sorted : [{ x: 0, w: innerW }];
  for (const bay of lightBays) {
    box(0.22, 0.05, Math.min(2.2, innerD * 0.5), bay.x, slab + h - 0.095, 0.15, lightMat);
  }

  // Compact back-wall workbench (0.34 m deep) leaving full room for a sedan
  const benchW = Math.min(innerW - 0.45, sorted.length >= 2 ? 2.6 : 1.7);
  if (benchW > 0.8) {
    const bz = -d / 2 + WALL_T + 0.20;
    box(benchW, 0.06, 0.34, 0, slab + 0.84, bz, benchMat);
    for (const sx of [-benchW / 2 + 0.08, benchW / 2 - 0.08]) {
      box(0.06, 0.82, 0.30, sx, slab + 0.41, bz, steelMat);
    }
    box(benchW - 0.16, 0.04, 0.28, 0, slab + 0.28, bz, steelMat);
  }
}
