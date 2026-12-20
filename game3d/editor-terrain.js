import * as THREE from "three";
import { coastlineVertexLimit } from "../shared/island-map-schema.js";
import { getCustomIslandPolygon, sampleAnalyticalIslandPolygon } from "../shared/island-math.js";
import { closestPointOnSegment2D } from "../shared/road-network.js";

const OUTLINE_Y = 0.52;
const HANDLE_Y = 0.58;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function clampCoord(v) {
  return Math.max(-500, Math.min(500, v));
}

export class TerrainEditorController {
  constructor({
    scene,
    getTerrain,
    setPolygon,
    onTerrainLiveChange,
    onTerrainCommit,
    onSelectionChange,
    onStatus,
  }) {
    this.scene = scene;
    this.getTerrain = getTerrain;
    this.setPolygon = setPolygon;
    this.onTerrainLiveChange = onTerrainLiveChange;
    this.onTerrainCommit = onTerrainCommit;
    this.onSelectionChange = onSelectionChange;
    this.onStatus = onStatus;

    this.active = false;
    this.selectedIndex = -1;
    this.hoverIndex = -1;
    this.hoverEdge = null; // { edgeIndex, x, z }
    this.pullRadius = 0; // 0 = single vertex, >0 = smooth falloff radius (meters)
    this.dragging = null; // { index, startGround, startPolygon, moved }
    this.lastCameraHalfH = 70;

    this.overlayGroup = new THREE.Group();
    this.overlayGroup.name = "TerrainEditorOverlay";
    this.overlayGroup.visible = false;
    this.scene.add(this.overlayGroup);

    // Reusable materials & geometries
    this.matOutline = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    this.matVertex = new THREE.MeshBasicMaterial({ color: 0x10b981, depthTest: false });
    this.matBeach = new THREE.MeshBasicMaterial({ color: 0xffb555, depthTest: false });
    this.matVertexHover = new THREE.MeshBasicMaterial({ color: 0xfbbf24, depthTest: false });
    this.matVertexSelected = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
    this.matVertexRing = new THREE.MeshBasicMaterial({
      color: 0x064e3b,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    this.matInsertPreview = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });

    this.geoVertex = new THREE.CylinderGeometry(1.0, 1.0, 0.24, 16);
    this.geoVertexRing = new THREE.RingGeometry(1.0, 1.38, 20);
    this.geoInsert = new THREE.CylinderGeometry(0.8, 0.8, 0.24, 14);

    // Radius preview ring (shown when pullRadius > 0 and a vertex is hovered/dragged)
    this.radiusRing = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1.0, 48),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthTest: false,
      })
    );
    this.radiusRing.rotation.x = -Math.PI / 2;
    this.radiusRing.position.y = OUTLINE_Y + 0.02;
    this.radiusRing.renderOrder = 999;
    this.radiusRing.visible = false;
    this.scene.add(this.radiusRing);
  }

  getPolygon() {
    return getCustomIslandPolygon({ terrain: this.getTerrain?.() });
  }

  ensurePolygon(defaultVertexCount = 32) {
    let poly = this.getPolygon();
    if (!poly) {
      const t = this.getTerrain?.();
      poly = sampleAnalyticalIslandPolygon({ terrain: t }, defaultVertexCount);
      this.setPolygon(poly);
      this.onTerrainLiveChange?.();
    }
    return poly;
  }

  setActive(flag) {
    this.active = Boolean(flag);
    this.overlayGroup.visible = this.active;
    if (!this.active) {
      this.dragging = null;
      this.hoverIndex = -1;
      this.hoverEdge = null;
      this.radiusRing.visible = false;
    } else {
      this.ensurePolygon(32);
      const poly = this.getPolygon();
      if (poly && this.selectedIndex >= poly.length) {
        this.selectedIndex = -1;
      }
      this.rebuildOverlay();
    }
    this.onSelectionChange?.();
  }

  setPullRadius(r) {
    this.pullRadius = Math.max(0, Math.min(120, Number(r) || 0));
    this.updateRadiusRing();
    this.onSelectionChange?.();
  }

  selectVertex(index) {
    const poly = this.getPolygon();
    if (!poly || index < 0 || index >= poly.length) {
      this.selectedIndex = -1;
    } else {
      this.selectedIndex = index;
    }
    this.rebuildOverlay();
    this.onSelectionChange?.();
  }

  clearSelection() {
    this.selectedIndex = -1;
    this.rebuildOverlay();
    this.onSelectionChange?.();
  }

  updateScaleForCamera(cameraHalfH) {
    if (!Number.isFinite(cameraHalfH)) return;
    const clamped = Math.max(8, Math.min(140, cameraHalfH));
    if (Math.abs(clamped - this.lastCameraHalfH) > 2.5) {
      this.lastCameraHalfH = clamped;
      if (this.active) this.rebuildOverlay();
    }
  }

  _handleRadius() {
    // Scales smoothly with camera zoom so handles are always comfortable to click
    return Math.max(0.75, Math.min(3.2, this.lastCameraHalfH * 0.028));
  }

  _pickRadius(cameraHalfH) {
    const h = Number.isFinite(cameraHalfH) ? cameraHalfH : this.lastCameraHalfH;
    return Math.max(2.0, Math.min(9.0, h * 0.065));
  }

  _findNearestVertex(x, z, maxDist) {
    const poly = this.getPolygon();
    if (!poly) return -1;
    let bestIdx = -1;
    let bestD = maxDist;
    for (let i = 0; i < poly.length; i++) {
      const d = Math.hypot(x - poly[i][0], z - poly[i][1]);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  _findNearestEdge(x, z, maxDist) {
    const poly = this.getPolygon();
    if (!poly || poly.length < 3) return null;
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const cp = closestPointOnSegment2D(x, z, a[0], a[1], b[0], b[1]);
      if (cp.dist < bestD) {
        bestD = cp.dist;
        best = { edgeIndex: i, x: round2(cp.x), z: round2(cp.z), dist: cp.dist };
      }
    }
    return best;
  }

  updateRadiusRing() {
    if (!this.active || this.pullRadius <= 0) {
      this.radiusRing.visible = false;
      return;
    }
    const poly = this.getPolygon();
    const idx = this.dragging ? this.dragging.index : (this.hoverIndex >= 0 ? this.hoverIndex : this.selectedIndex);
    if (!poly || idx < 0 || idx >= poly.length) {
      this.radiusRing.visible = false;
      return;
    }
    const [vx, vz] = poly[idx];
    this.radiusRing.position.set(vx, OUTLINE_Y + 0.03, vz);
    this.radiusRing.scale.set(this.pullRadius, this.pullRadius, 1);
    this.radiusRing.visible = true;
  }

  rebuildOverlay() {
    while (this.overlayGroup.children.length > 0) {
      const child = this.overlayGroup.children.pop();
      if (child.isLineLoop && child.geometry) child.geometry.dispose();
    }
    if (!this.active) {
      this.radiusRing.visible = false;
      return;
    }
    const poly = this.getPolygon();
    if (!poly || poly.length < 3) {
      this.radiusRing.visible = false;
      return;
    }

    // 1. Border outline loop
    const pts = poly.map(([x, z]) => new THREE.Vector3(x, OUTLINE_Y, z));
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const loop = new THREE.LineLoop(lineGeo, this.matOutline);
    loop.renderOrder = 1000;
    this.overlayGroup.add(loop);

    // 2. Vertex handles
    const r = this._handleRadius();
    for (let i = 0; i < poly.length; i++) {
      const [vx, vz] = poly[i];
      const isSelected = i === this.selectedIndex;
      const isHover = i === this.hoverIndex;
      const scale = isSelected ? r * 1.25 : isHover ? r * 1.15 : r;

      const base = this.getTerrain().beachWidths?.[i] ? this.matBeach : this.matVertex;
      const mat = isSelected ? this.matVertexSelected : isHover ? this.matVertexHover : base;
      const dot = new THREE.Mesh(this.geoVertex, mat);
      dot.position.set(vx, HANDLE_Y, vz);
      dot.scale.set(scale, 1, scale);
      dot.renderOrder = isSelected || isHover ? 1003 : 1001;
      this.overlayGroup.add(dot);

      const ring = new THREE.Mesh(this.geoVertexRing, this.matVertexRing);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(vx, HANDLE_Y - 0.04, vz);
      ring.scale.set(scale, scale, 1);
      ring.renderOrder = 1000;
      this.overlayGroup.add(ring);
    }

    // 3. Insert-vertex preview dot when Shift-hovering an edge
    if (this.hoverEdge && !this.dragging) {
      const preview = new THREE.Mesh(this.geoInsert, this.matInsertPreview);
      preview.position.set(this.hoverEdge.x, HANDLE_Y, this.hoverEdge.z);
      preview.scale.set(r * 0.95, 1, r * 0.95);
      preview.renderOrder = 1002;
      this.overlayGroup.add(preview);
    }

    this.updateRadiusRing();
  }

  handlePointerDown(e, groundPt, { gridSnap = 0.5, cameraHalfH = 70 } = {}) {
    if (!this.active || !groundPt) return false;
    this.lastCameraHalfH = cameraHalfH;
    const poly = this.ensurePolygon(32);
    const pickR = this._pickRadius(cameraHalfH);

    // Shift+click on an edge inserts a new vertex and starts dragging it immediately
    if (e.shiftKey) {
      const limit = coastlineVertexLimit(this.getTerrain());
      if (poly.length >= limit) {
        this.onStatus?.(`Maximum ${limit} coastline vertices reached.`);
        return true;
      }
      const edge = this._findNearestEdge(groundPt.x, groundPt.z, pickR * 1.25);
      if (edge) {
        const snap = (v) => (gridSnap > 0 ? Math.round(v / gridSnap) * gridSnap : v);
        const nx = clampCoord(round2(snap(edge.x)));
        const nz = clampCoord(round2(snap(edge.z)));
        const nextPoly = poly.map((pt) => [pt[0], pt[1]]);
        const insertAt = edge.edgeIndex + 1;
        nextPoly.splice(insertAt, 0, [nx, nz]);
        this.setPolygon(nextPoly);
        this.selectedIndex = insertAt;
        this.hoverIndex = insertAt;
        this.hoverEdge = null;
        this.dragging = {
          index: insertAt,
          startGround: { x: nx, z: nz },
          startPolygon: nextPoly.map((pt) => [pt[0], pt[1]]),
          moved: true,
        };
        this.onTerrainLiveChange?.();
        this.rebuildOverlay();
        this.onSelectionChange?.();
        this.onStatus?.(`Inserted coastline vertex #${insertAt + 1} (${nextPoly.length} total). Drag to position.`);
        return true;
      }
    }

    // Grab an existing vertex handle
    const hitIdx = this._findNearestVertex(groundPt.x, groundPt.z, pickR);
    if (hitIdx >= 0) {
      this.selectedIndex = hitIdx;
      this.hoverIndex = hitIdx;
      this.hoverEdge = null;
      this.dragging = {
        index: hitIdx,
        startGround: { x: groundPt.x, z: groundPt.z },
        startPolygon: poly.map((pt) => [pt[0], pt[1]]),
        moved: false,
      };
      this.rebuildOverlay();
      this.onSelectionChange?.();
      return true;
    }

    // Clicked empty space: clear selection
    this.clearSelection();
    return false;
  }

  handlePointerMove(e, groundPt, { gridSnap = 0.5, cameraHalfH = 70 } = {}) {
    if (!this.active || !groundPt) return false;
    this.lastCameraHalfH = cameraHalfH;

    if (this.dragging) {
      const { index, startGround, startPolygon } = this.dragging;
      const rawDx = groundPt.x - startGround.x;
      const rawDz = groundPt.z - startGround.z;
      if (Math.hypot(rawDx, rawDz) > 0.05) this.dragging.moved = true;

      const snap = (v) => (gridSnap > 0 ? Math.round(v / gridSnap) * gridSnap : v);
      const basePt = startPolygon[index];
      const targetX = clampCoord(round2(snap(basePt[0] + rawDx)));
      const targetZ = clampCoord(round2(snap(basePt[1] + rawDz)));
      const dx = targetX - basePt[0];
      const dz = targetZ - basePt[1];

      const nextPoly = startPolygon.map((pt, i) => {
        if (i === index) return [targetX, targetZ];
        if (this.pullRadius > 0) {
          const dist = Math.hypot(pt[0] - basePt[0], pt[1] - basePt[1]);
          if (dist < this.pullRadius) {
            const w = 0.5 * (1 + Math.cos((Math.PI * dist) / this.pullRadius));
            return [
              clampCoord(round2(pt[0] + dx * w)),
              clampCoord(round2(pt[1] + dz * w)),
            ];
          }
        }
        return [pt[0], pt[1]];
      });

      this.setPolygon(nextPoly);
      this.onTerrainLiveChange?.();
      this.rebuildOverlay();
      this.onSelectionChange?.();
      return true;
    }

    // Hover feedback
    const pickR = this._pickRadius(cameraHalfH);
    const prevHover = this.hoverIndex;
    const prevEdge = this.hoverEdge;

    if (e.shiftKey) {
      this.hoverIndex = -1;
      this.hoverEdge = this._findNearestEdge(groundPt.x, groundPt.z, pickR * 1.25);
    } else {
      this.hoverEdge = null;
      this.hoverIndex = this._findNearestVertex(groundPt.x, groundPt.z, pickR);
    }

    if (
      this.hoverIndex !== prevHover ||
      Boolean(this.hoverEdge) !== Boolean(prevEdge) ||
      (this.hoverEdge && prevEdge && (this.hoverEdge.x !== prevEdge.x || this.hoverEdge.z !== prevEdge.z))
    ) {
      this.rebuildOverlay();
    }
    return false;
  }

  handlePointerUp() {
    if (!this.dragging) return false;
    const { index, moved } = this.dragging;
    this.dragging = null;
    if (moved) {
      const poly = this.getPolygon();
      const pt = poly?.[index];
      const coord = pt ? `(${pt[0].toFixed(1)}, ${pt[1].toFixed(1)})` : "";
      this.onTerrainCommit?.(`Moved coastline vertex #${index + 1} to ${coord}.`);
    }
    this.rebuildOverlay();
    return true;
  }

  setSelectedVertexPos(x, z) {
    const poly = this.getPolygon();
    if (!poly || this.selectedIndex < 0 || this.selectedIndex >= poly.length) return false;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const nextPoly = poly.map((pt) => [pt[0], pt[1]]);
    nextPoly[this.selectedIndex] = [clampCoord(round2(x)), clampCoord(round2(z))];
    this.setPolygon(nextPoly);
    this.onTerrainLiveChange?.();
    this.rebuildOverlay();
    this.onTerrainCommit?.(`Moved coastline vertex #${this.selectedIndex + 1}.`);
    return true;
  }

  nudgeSelectedVertex(dx, dz) {
    const poly = this.getPolygon();
    if (!poly || this.selectedIndex < 0 || this.selectedIndex >= poly.length) return false;
    const [cx, cz] = poly[this.selectedIndex];
    return this.setSelectedVertexPos(cx + dx, cz + dz);
  }

  insertVertexAfterSelected() {
    const poly = this.ensurePolygon(32);
    if (!poly.length) return false;
    const limit = coastlineVertexLimit(this.getTerrain());
    if (poly.length >= limit) {
      this.onStatus?.(`Maximum ${limit} coastline vertices reached.`);
      return false;
    }
    const idx = this.selectedIndex >= 0 ? this.selectedIndex : 0;
    const a = poly[idx];
    const b = poly[(idx + 1) % poly.length];
    const mid = [round2((a[0] + b[0]) * 0.5), round2((a[1] + b[1]) * 0.5)];
    const nextPoly = poly.map((pt) => [pt[0], pt[1]]);
    nextPoly.splice(idx + 1, 0, mid);
    this.setPolygon(nextPoly);
    this.selectedIndex = idx + 1;
    this.onTerrainLiveChange?.();
    this.rebuildOverlay();
    this.onTerrainCommit?.(`Inserted coastline vertex #${idx + 2} (${nextPoly.length} total).`);
    return true;
  }

  deleteSelectedVertex() {
    const poly = this.getPolygon();
    if (!poly || this.selectedIndex < 0 || this.selectedIndex >= poly.length) return false;
    if (poly.length <= 3) {
      this.onStatus?.("Cannot delete: island polygon needs at least 3 vertices.");
      return false;
    }
    const removed = this.selectedIndex;
    const nextPoly = poly.filter((_, i) => i !== removed).map((pt) => [pt[0], pt[1]]);
    this.setPolygon(nextPoly);
    this.selectedIndex = Math.min(removed, nextPoly.length - 1);
    this.onTerrainLiveChange?.();
    this.rebuildOverlay();
    this.onTerrainCommit?.(`Deleted coastline vertex #${removed + 1} (${nextPoly.length} remaining).`);
    return true;
  }

  subdividePolygon() {
    const poly = this.ensurePolygon(32);
    if (!poly.length) return false;
    const limit = coastlineVertexLimit(this.getTerrain());
    if (poly.length >= limit) {
      this.onStatus?.(`Already at maximum ${limit} vertices.`);
      return false;
    }
    let nextPoly;
    if (poly.length * 2 <= limit) {
      nextPoly = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        nextPoly.push([a[0], a[1]]);
        nextPoly.push([round2((a[0] + b[0]) * 0.5), round2((a[1] + b[1]) * 0.5)]);
      }
    } else {
      // Leave room for ponds and detached islands in the water shader.
      nextPoly = poly.map((pt) => [pt[0], pt[1]]);
      while (nextPoly.length < limit) {
        let bestEdge = 0;
        let bestLen = -1;
        for (let i = 0; i < nextPoly.length; i++) {
          const a = nextPoly[i];
          const b = nextPoly[(i + 1) % nextPoly.length];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (len > bestLen) {
            bestLen = len;
            bestEdge = i;
          }
        }
        const a = nextPoly[bestEdge];
        const b = nextPoly[(bestEdge + 1) % nextPoly.length];
        nextPoly.splice(bestEdge + 1, 0, [round2((a[0] + b[0]) * 0.5), round2((a[1] + b[1]) * 0.5)]);
      }
    }
    this.setPolygon(nextPoly);
    this.selectedIndex = -1;
    this.onTerrainLiveChange?.();
    this.rebuildOverlay();
    this.onTerrainCommit?.(`Subdivided coastline to ${nextPoly.length} vertices.`);
    return true;
  }

  smoothPolygon() {
    const poly = this.ensurePolygon(32);
    const n = poly.length;
    if (n < 4) return false;
    const nextPoly = [];
    for (let i = 0; i < n; i++) {
      const prev = poly[(i - 1 + n) % n];
      const curr = poly[i];
      const next = poly[(i + 1) % n];
      nextPoly.push([
        clampCoord(round2(prev[0] * 0.2 + curr[0] * 0.6 + next[0] * 0.2)),
        clampCoord(round2(prev[1] * 0.2 + curr[1] * 0.6 + next[1] * 0.2)),
      ]);
    }
    this.setPolygon(nextPoly);
    this.onTerrainLiveChange?.();
    this.rebuildOverlay();
    this.onTerrainCommit?.(`Smoothed coastline polygon (${n} vertices).`);
    return true;
  }

  reseedFromSliders(vertexCount = 32) {
    const t = this.getTerrain?.();
    delete t.beachWidths;
    delete t.islets;
    delete t.holes;
    const poly = sampleAnalyticalIslandPolygon({ terrain: t }, vertexCount);
    this.setPolygon(poly);
    this.selectedIndex = -1;
    this.onTerrainLiveChange?.();
    this.rebuildOverlay();
    this.onTerrainCommit?.(`Re-seeded coastline polygon (${poly.length} vertices) from sliders.`);
    return true;
  }
}
