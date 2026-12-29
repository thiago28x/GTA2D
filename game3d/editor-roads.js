import * as THREE from "three";
import { EditorRoadSnap } from "./editor-road-snap.js";
import { roadAIAccessRange } from "../shared/road-ai-access.js";
import {
  ROAD_TYPE_LIST,
  ROAD_TYPES,
  SIDEWALK_STYLES,
  MEDIAN_STYLES,
  createRoadPath,
  ROAD_BUILDING_DEFAULTS,
  getRoadTypeSpec,
  sampleRoadCurve,
  closestPointOnSegment2D,
} from "../shared/road-network.js";

const OVERLAY_Y = 0.34;
const NODE_Y = 0.48;
const CUT_MIN_LENGTH = 0.75;
const CUT_CURVE_TOLERANCE = 0.12;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function hasDistinctRoadPoints(points) {
  if (!Array.isArray(points) || points.length < 2) return false;
  const [x0, z0] = points[0];
  return points.some(([x, z], i) => i > 0 && Math.hypot(x - x0, z - z0) > 0.05);
}

function traceRoad(road, maxStep = 3.5) {
  const spans = [];
  const points = sampleRoadCurve(road.points, road.smooth, maxStep, spans);
  for (let i = 0; i < spans.length; i++) spans[i].end = spans[i + 1]?.start ?? points.length - 1;
  return { road, points, spans };
}

function traceRoadForCut(road) {
  if (!road.smooth || road.points.length < 3) return { points: road.points, pinned: null };
  const { points, spans } = traceRoad(road, 1.5);
  const pinned = new Set();
  // Preserve authored waypoints exactly, independently of the curve samples.
  for (const span of spans) {
    points[span.start] = road.points[span.from];
    pinned.add(points[span.start]);
  }
  return { points, spans, pinned };
}

function simplifyCutFragment(points, pinned) {
  if (!pinned || points.length < 3) return points;
  // Error-bounded polyline simplification between authored handles. A straight
  // run adds no editable vertices just for being long; bends keep the samples
  // that matter. First/last (including cut points) are always retained.
  const keep = new Set([0, points.length - 1]);
  const ranges = [];
  let a = 0;
  for (let b = 1; b < points.length; b++) {
    if (b !== points.length - 1 && !pinned.has(points[b])) continue;
    keep.add(b);
    ranges.push([a, b]);
    a = b;
  }
  while (ranges.length) {
    const [a, b] = ranges.pop();
    let furthest = -1, maxError = CUT_CURVE_TOLERANCE;
    for (let i = a + 1; i < b; i++) {
      const { dist } = closestPointOnSegment2D(...points[i], ...points[a], ...points[b]);
      if (dist <= maxError) continue;
      maxError = dist;
      furthest = i;
    }
    if (furthest < 0) continue;
    keep.add(furthest);
    ranges.push([a, furthest], [furthest, b]);
  }
  return points.filter((_, i) => keep.has(i));
}

export class RoadEditorController {
  constructor({ scene, getCamera, getRoads, setRoads, onRoadsLiveChange, onRoadsCommit, onRoadDragPreview, onRoadDragCommit, onRoadDragCancel, onSelectionChange, onStatus }) {
    this.scene = scene;
    this.getCamera = getCamera;
    this.getRoads = getRoads;
    this.setRoads = setRoads;
    this.onRoadsLiveChange = onRoadsLiveChange;
    this.onRoadsCommit = onRoadsCommit;
    this.onRoadDragPreview = onRoadDragPreview;
    this.onRoadDragCommit = onRoadDragCommit;
    this.onRoadDragCancel = onRoadDragCancel;
    this.onSelectionChange = onSelectionChange;
    this.onStatus = onStatus;

    this.active = false;
    this.tool = "select"; // "select" | "draw" | "cut"
    this.cut = null;
    this.drawOptions = {
      type: "suburb",
      sidewalk: "standard",
      median: "planter",
      crosswalks: true,
      poles: false,
      smooth: true,
      culDeSac: false,
      lampSpacing: 30,
      treeSpacing: 30,
      ...ROAD_BUILDING_DEFAULTS,
    };
    this.lastDrawnRoadId = null;

    this.selectedRoadId = null;
    this.selectedNodeIndex = -1;
    this.selectedSectionIndex = -1;
    this.selectedNodes = new Map(); // roadId -> Set<nodeIndex>
    this.drawingPoints = [];
    this.drawingRoadId = null;
    this.hoverPoint = null;
    this.hoverSnap = null;
    this.draggingNode = null;
    this.roadSeq = 1;
    this.roadSnap = new EditorRoadSnap();

    this.overlayGroup = new THREE.Group();
    this.overlayGroup.name = "RoadEditorOverlay";
    this.overlayGroup.visible = false;
    this.scene.add(this.overlayGroup);

    this.nodeHandles = []; // { mesh, roadId, nodeIndex }
    this.sectionPaths = new Map();
    this.roadOverlayEntries = new Map();
    this.drawingOverlay = new THREE.Group();
    this.drawingOverlay.name = "RoadDrawingPreview";
    this.overlayGroup.add(this.drawingOverlay);

    // Materials
    this.matLineIdle = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.65, depthTest: false });
    this.matLineSelected = new THREE.LineBasicMaterial({ color: 0xf6c667, depthTest: false });
    this.closedPaths = [];
    this.matLineDraw = new THREE.LineBasicMaterial({ color: 0x34d399, depthTest: false });

    this.geoNodeBig = new THREE.CylinderGeometry(0.95, 0.95, 0.25, 16);
    this.geoNodeSmall = new THREE.CylinderGeometry(0.55, 0.55, 0.2, 12);
    this.matNodeSelectedRoad = new THREE.MeshBasicMaterial({ color: 0xf59e0b, depthTest: false });
    this.matNodeActive = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
    this.matNodeIdleEnd = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75, depthTest: false });
    this.matNodeDraw = new THREE.MeshBasicMaterial({ color: 0x34d399, depthTest: false });

    this.snapRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.55, 28),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, depthTest: false })
    );
    this.snapRing.rotation.x = -Math.PI / 2;
    this.snapRing.position.y = NODE_Y + 0.08;
    this.snapRing.renderOrder = 1002;
    this.snapRing.visible = false;
    this.scene.add(this.snapRing);

    // Reuse one high-contrast halo; hovering shouldn't rebuild all roads.
    this.nodeHover = new THREE.Group();
    const halo = (inner, outer, color, order, height) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 32),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = height;
      ring.renderOrder = order;
      this.nodeHover.add(ring);
    };
    halo(1.02, 1.58, 0x172632, 1004, 0);
    halo(1.14, 1.46, 0x7cf4ff, 1005, 0.01);
    this.nodeHover.visible = false;
    this.scene.add(this.nodeHover);

    const highlight = (color, order, opacity) => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
        color, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, opacity,
      }));
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.scene.add(mesh);
      return mesh;
    };
    this.hoverSectionMesh = highlight(0x7cf4ff, 1002, 0.78);
    this.selectedSectionMesh = highlight(0xffa347, 1003, 0.94);

    this.cutOverlay = new THREE.Group();
    this.cutOverlay.visible = false;
    const cutMaterial = new THREE.MeshBasicMaterial({ color: 0xff4e67, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    const cutBarGeometry = new THREE.PlaneGeometry(1, 0.36).rotateX(-Math.PI / 2);
    this.cutBars = [0, 1].map(() => {
      const bar = new THREE.Mesh(cutBarGeometry, cutMaterial);
      bar.renderOrder = 1007;
      this.cutOverlay.add(bar);
      return bar;
    });
    this.cutBand = new THREE.Mesh(new THREE.BufferGeometry(), cutMaterial.clone());
    this.cutBand.material.transparent = true;
    this.cutBand.material.opacity = 0.55;
    this.cutBand.renderOrder = 1006;
    this.cutBand.frustumCulled = false;
    this.cutOverlay.add(this.cutBand);
    this.scene.add(this.cutOverlay);
  }

  setActive(flag) {
    this.active = Boolean(flag);
    this.overlayGroup.visible = this.active;
    this.updateNodeHover(null);
    if (!this.active) {
      this.cancelDrawing(false);
      this.snapRing.visible = false;
      this.cancelNodeDrag();
    } else {
      this.rebuildOverlay();
    }
    this.onSelectionChange?.();
  }

  setTool(tool) {
    this.cancelNodeDrag();
    const road = tool === "cut" ? this.getSelectedRoad() : null;
    if (tool === "cut" && !road) {
      this.onStatus?.("Select the road you want to cut first.");
      return;
    }
    this.cut = null;
    this.cutOverlay.visible = false;
    this.tool = tool === "draw" || tool === "cut" ? tool : "select";
    if (this.tool !== "draw") {
      if (this.drawingRoadId) this.cancelDrawing(false);
      this.drawingPoints = [];
      this.hoverPoint = null;
      this.hoverSnap = null;
      this.snapRing.visible = false;
    }
    this.rebuildOverlay();
    if (road) {
      // Trace the original spline for aiming the cut, not for storing handles.
      const { points, pinned } = traceRoadForCut(road);
      const arc = [0];
      for (let i = 1; i < points.length; i++) {
        arc.push(arc[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
      }
      this.cut = { road, points, arc, pinned, first: null, hover: null };
      this.onStatus?.("Cut Section: click the first cut on the selected road. Esc or right-click cancels.");
    }
    this.onSelectionChange?.();
  }

  getSelectedRoad() {
    if (!this.selectedRoadId) return null;
    return this.getRoads().find((r) => r.id === this.selectedRoadId) || null;
  }

  getSelectedNodeCount() {
    let total = 0;
    for (const set of this.selectedNodes.values()) total += set.size;
    return total;
  }

  getSelectedRoadCount() {
    let count = 0;
    for (const set of this.selectedNodes.values()) {
      if (set.size > 0) count++;
    }
    return count;
  }

  isNodeSelected(roadId, nodeIndex) {
    return Boolean(this.selectedNodes.get(roadId)?.has(nodeIndex));
  }

  pruneSelection() {
    const roadsById = new Map(this.getRoads().map((r) => [r.id, r]));
    for (const [roadId, set] of [...this.selectedNodes.entries()]) {
      const road = roadsById.get(roadId);
      if (!road) {
        this.selectedNodes.delete(roadId);
        continue;
      }
      for (const idx of [...set]) {
        if (idx < 0 || idx >= road.points.length) set.delete(idx);
      }
      if (set.size === 0) this.selectedNodes.delete(roadId);
    }
    if (this.selectedRoadId && !roadsById.has(this.selectedRoadId)) {
      this.selectedRoadId = null;
      this.selectedNodeIndex = -1;
      this.selectedSectionIndex = -1;
    }
    if (!this.selectedRoadId && this.selectedNodes.size > 0) {
      this.selectedRoadId = this.selectedNodes.keys().next().value;
    }
    const road = this.selectedRoadId ? roadsById.get(this.selectedRoadId) : null;
    if (!road || this.selectedNodeIndex >= road.points.length) {
      this.selectedNodeIndex = -1;
    }
    if (this.selectedNodes.size === 1) {
      const [onlyRoadId, onlySet] = this.selectedNodes.entries().next().value;
      this.selectedRoadId = onlyRoadId;
      this.selectedNodeIndex = onlySet.size === 1 ? onlySet.values().next().value : -1;
    } else if (this.selectedNodes.size > 1) {
      this.selectedNodeIndex = -1;
    }
  }

  selectNodes(entries, { additive = false } = {}) {
    if (!additive) this.selectedNodes.clear();
    const roadsById = new Map(this.getRoads().map((r) => [r.id, r]));
    for (const entry of entries || []) {
      if (!entry) continue;
      const road = roadsById.get(entry.roadId);
      if (!road || entry.nodeIndex < 0 || entry.nodeIndex >= road.points.length) continue;
      let set = this.selectedNodes.get(road.id);
      if (!set) {
        set = new Set();
        this.selectedNodes.set(road.id, set);
      }
      set.add(entry.nodeIndex);
    }
    this.selectedSectionIndex = -1;
    if (this.selectedNodes.size > 0) {
      if (!this.selectedRoadId || !this.selectedNodes.has(this.selectedRoadId)) {
        this.selectedRoadId = this.selectedNodes.keys().next().value;
      }
    } else if (!additive) {
      this.selectedRoadId = null;
    }
    this.pruneSelection();
    this.rebuildOverlay();
    this.onSelectionChange?.();

    const count = this.getSelectedNodeCount();
    const roadCount = this.getSelectedRoadCount();
    if (count > 0) {
      const roadLabel = roadCount === 1 ? "1 road" : `${roadCount} roads`;
      this.onStatus?.(
        count === 1
          ? "Selected 1 road vertex. Press Delete or Backspace to remove."
          : `Selected ${count} road vertices (${roadLabel}). Press Delete or Backspace to remove.`
      );
    } else {
      this.onStatus?.("No road vertices in selection box.");
    }
  }

  toggleNodeSelection(roadId, nodeIndex) {
    const road = this.getRoads().find((r) => r.id === roadId);
    if (!road || nodeIndex < 0 || nodeIndex >= road.points.length) return false;
    let set = this.selectedNodes.get(road.id);
    if (set?.has(nodeIndex)) {
      set.delete(nodeIndex);
      if (set.size === 0) this.selectedNodes.delete(road.id);
    } else {
      if (!set) {
        set = new Set();
        this.selectedNodes.set(road.id, set);
      }
      set.add(nodeIndex);
      this.selectedRoadId = road.id;
    }
    this.selectedSectionIndex = -1;
    this.pruneSelection();
    this.rebuildOverlay();
    this.onSelectionChange?.();
    const count = this.getSelectedNodeCount();
    if (count > 0) {
      this.onStatus?.(`${count} road ${count === 1 ? "vertex" : "vertices"} selected. Press Delete or Backspace to remove.`);
    }
    return true;
  }

  handleShiftClick(groundPt, { cameraHalfH = 50 } = {}) {
    if (!this.active || this.tool !== "select" || !groundPt) return false;
    const hit = this.pickAtGround(groundPt.x, groundPt.z, cameraHalfH);
    if (hit?.kind === "node") {
      return this.toggleNodeSelection(hit.road.id, hit.nodeIndex);
    }
    if (hit && hit.kind !== "node" && hit.road.id === this.selectedRoadId) {
      const insertAt = this.findInsertIndex(hit.road, hit.proj.x, hit.proj.z);
      hit.road.points.splice(insertAt, 0, [round2(hit.proj.x), round2(hit.proj.z)]);
      this.selectedNodeIndex = insertAt;
      this.selectedSectionIndex = -1;
      this.selectedNodes.clear();
      this.selectedNodes.set(hit.road.id, new Set([insertAt]));
      this.onRoadsLiveChange?.();
      this.rebuildOverlay();
      this.onSelectionChange?.();
      this.onRoadsCommit?.(`Inserted control node #${insertAt + 1} on ${hit.road.name}.`);
      return true;
    }
    return false;
  }

  getSelectedSection() {
    if (this.selectedNodeIndex >= 0 || this.getSelectedNodeCount() > 0 || this.selectedSectionIndex < 0) return null;
    return this.sectionPaths.get(this.selectedRoadId)?.spans.find(s => s.from === this.selectedSectionIndex) || null;
  }

  selectRoad(roadId, nodeIndex = -1, sectionIndex = -1) {
    this.cancelNodeDrag();
    const road = roadId ? this.getRoads().find((r) => r.id === roadId) : null;
    this.selectedRoadId = road ? road.id : null;
    this.selectedNodeIndex =
      road && nodeIndex >= 0 && nodeIndex < road.points.length ? nodeIndex : -1;
    this.selectedSectionIndex = road && this.selectedNodeIndex < 0 ? sectionIndex : -1;
    this.selectedNodes.clear();
    if (road && this.selectedNodeIndex >= 0) {
      this.selectedNodes.set(road.id, new Set([this.selectedNodeIndex]));
    }
    this.rebuildOverlay();
    this.onSelectionChange?.();
  }

  clearSelection() {
    this.cancelNodeDrag();
    this.selectedRoadId = null;
    this.selectedNodeIndex = -1;
    this.selectedSectionIndex = -1;
    this.selectedNodes.clear();
    this.rebuildOverlay();
    this.onSelectionChange?.();
  }

  /**
   * Snaps world (x, z) to nearby road control points or road centerlines, else grid snap.
   */
  snapPoint(x, z, options) {
    return this.roadSnap.snap(this.getRoads(),x,z,options);
  }

  pickRoadNode(x, z, cameraHalfH) {
    const selected = this.getSelectedRoad();
    const range = Math.max(1.8, Math.min(4.2, cameraHalfH * 0.045));
    let best = null, bestDist = Infinity;
    const check = (road, i, radius) => {
      const p = road.points[i];
      if (!p) return;
      // Small spans (including points left by Cut Section) still have a hittable middle.
      for (const neighbor of [road.points[i - 1], road.points[i + 1]]) {
        if (neighbor) radius = Math.min(radius, Math.max(0.08, Math.hypot(p[0] - neighbor[0], p[1] - neighbor[1]) * 0.34));
      }
      const dist = Math.hypot(x - p[0], z - p[1]);
      if (dist < radius && dist < bestDist) {
        bestDist = dist;
        best = { kind: "node", road, nodeIndex: i };
      }
    };
    if (selected) for (let i = 0; i < selected.points.length; i++) check(selected, i, range);
    if (best) return best;
    for (const road of this.getRoads()) {
      if (road === selected || !road.points?.length) continue;
      if (this.selectedNodes.has(road.id)) {
        for (let i = 0; i < road.points.length; i++) check(road, i, range);
      } else {
        check(road, 0, range * 0.72);
        if (road.points.length > 1) check(road, road.points.length - 1, range * 0.72);
      }
    }
    return best;
  }

  pickRoadSection(x, z, cameraHalfH) {
    const radius = Math.max(1.15, Math.min(3.7, cameraHalfH * 0.04));
    let best = null, limit = radius;
    for (const { road, points, spans, bounds } of this.sectionPaths.values()) {
      if (x < bounds.minX - radius || x > bounds.maxX + radius || z < bounds.minZ - radius || z > bounds.maxZ + radius) continue;
      for (const span of spans) {
        for (let i = span.start; i < span.end; i++) {
          const proj = closestPointOnSegment2D(x, z, ...points[i], ...points[i + 1]);
          if (proj.dist >= limit) continue;
          limit = proj.dist;
          best = { kind: "section", road, span, proj };
        }
      }
    }
    return best;
  }

  highlightSection(mesh, roadId, span) {
    if (mesh.userData.span === span) return false;
    mesh.userData.span = span;
    const path = this.sectionPaths.get(roadId);
    mesh.visible = Boolean(span && path);
    if (!mesh.visible) return true;
    const geo = mesh.geometry;
    const count = (span.end - span.start) * 6;
    let position = geo.getAttribute("position");
    if (!position || position.count < count) {
      geo.dispose();
      position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("position", position);
    }
    const half = mesh === this.selectedSectionMesh ? 0.52 : 0.33;
    const y = NODE_Y + 0.15;
    let n = 0;
    for (let i = span.start; i < span.end; i++) {
      const [x, z] = path.points[i], [nx, nz] = path.points[i + 1];
      const len = Math.hypot(nx - x, nz - z);
      if (len < 0.05) continue;
      const ox = (nz - z) * half / len, oz = (x - nx) * half / len;
      position.setXYZ(n++, x + ox, y, z + oz);
      position.setXYZ(n++, x - ox, y, z - oz);
      position.setXYZ(n++, nx + ox, y, nz + oz);
      position.setXYZ(n++, nx + ox, y, nz + oz);
      position.setXYZ(n++, x - ox, y, z - oz);
      position.setXYZ(n++, nx - ox, y, nz - oz);
    }
    geo.setDrawRange(0, n);
    position.needsUpdate = true;
    return true;
  }

  updatePickHover(groundPt, cameraHalfH = 50) {
    const node = groundPt && this.pickRoadNode(groundPt.x, groundPt.z, cameraHalfH);
    const hit = !node && groundPt ? this.pickRoadSection(groundPt.x, groundPt.z, cameraHalfH) : null;
    const changed = this.updateNodeHover(node, cameraHalfH);
    const span = hit && hit.road.id === this.selectedRoadId && hit.span.from === this.selectedSectionIndex ? null : hit?.span || null;
    return this.highlightSection(this.hoverSectionMesh, hit?.road?.id, span) || changed;
  }

  updateNodeHover(hit, cameraHalfH = 50) {
    const halo = this.nodeHover;
    if (!hit) {
      const changed = halo.visible;
      halo.visible = false;
      return changed;
    }
    const [x, z] = hit.road.points[hit.nodeIndex];
    const scale = THREE.MathUtils.clamp(cameraHalfH / 20, 1, 2.3);
    if (halo.visible && halo.position.x === x && halo.position.z === z && halo.scale.x === scale) return false;
    halo.position.set(x, NODE_Y + 0.16, z);
    halo.scale.setScalar(scale);
    halo.visible = true;
    return true;
  }

  /** Finds the selected control node or road under the pointer. */
  pickAtGround(x, z, cameraHalfH = 50) {
    const node = this.pickRoadNode(x, z, cameraHalfH);
    if (node) return node;
    const section = this.pickRoadSection(x, z, cameraHalfH);
    if (section) return section;

    // Check all roads by distance to their sampled centerline.
    let bestRoad = null;
    let bestScore = Infinity;
    let bestSegIdx = -1;
    let bestProj = null;

    for (const { road, points: samples } of this.sectionPaths.values()) {
      const spec = getRoadTypeSpec(road.type);
      const hitRadius = Math.max(spec.width * 0.55, 2.8);
      for (let i = 0; i < samples.length - 1; i++) {
        const cp = closestPointOnSegment2D(x, z, samples[i][0], samples[i][1], samples[i + 1][0], samples[i + 1][1]);
        if (cp.dist <= hitRadius && cp.dist < bestScore) {
          bestScore = cp.dist;
          bestRoad = road;
          bestProj = cp;
          bestSegIdx = i;
        }
      }
    }

    if (bestRoad) {
      return { kind: "road", road: bestRoad, proj: bestProj, sampleSeg: bestSegIdx };
    }
    return null;
  }

  /**
   * Finds the best control-point segment index to insert a new waypoint near (x, z).
   */
  findInsertIndex(road, x, z) {
    let bestIdx = road.points.length - 1;
    let bestDist = Infinity;
    for (let i = 0; i < road.points.length - 1; i++) {
      const cp = closestPointOnSegment2D(
        x,
        z,
        road.points[i][0],
        road.points[i][1],
        road.points[i + 1][0],
        road.points[i + 1][1]
      );
      if (cp.dist < bestDist) {
        bestDist = cp.dist;
        bestIdx = i + 1;
      }
    }
    return bestIdx;
  }

  cutPointAt(groundPt) {
    const cut = this.cut;
    if (!cut || !groundPt) return null;
    const { points, arc, road } = cut;
    let best = null;
    let limit = getRoadTypeSpec(road.type).width / 2 + 1;
    for (let i = 1; i < points.length; i++) {
      if (arc[i] - arc[i - 1] < 0.05) continue;
      const cp = closestPointOnSegment2D(groundPt.x, groundPt.z, ...points[i - 1], ...points[i]);
      if (cp.dist >= limit) continue;
      limit = cp.dist;
      best = { x: round2(cp.x), z: round2(cp.z), i, s: arc[i - 1] + cp.t * (arc[i] - arc[i - 1]) };
    }
    return best && best.s >= CUT_MIN_LENGTH && arc.at(-1) - best.s >= CUT_MIN_LENGTH ? best : null;
  }

  showCutPreview(groundPt) {
    const cut = this.cut;
    if (!cut) return false;
    const hover = this.cutPointAt(groundPt);
    if (cut.hover?.x === hover?.x && cut.hover?.z === hover?.z && cut.hover?.i === hover?.i) return false;
    cut.hover = hover;
    this.updateCutOverlay();
    return true;
  }

  updateCutOverlay() {
    const { first, hover, points, road } = this.cut;
    const y = NODE_Y + 0.2;
    this.cutOverlay.visible = Boolean(first || hover);
    for (const [index, pt] of [first, hover].entries()) {
      const bar = this.cutBars[index];
      bar.visible = Boolean(pt);
      if (!pt) continue;
      const [ax, az] = points[pt.i - 1], [bx, bz] = points[pt.i];
      bar.position.set(pt.x, y + 0.01, pt.z);
      bar.rotation.y = Math.atan2(bx - ax, bz - az);
      bar.scale.x = getRoadTypeSpec(road.type).width + 0.4;
    }
    this.cutBand.visible = Boolean(first && hover);
    if (!this.cutBand.visible) return;
    const [a, b] = first.s <= hover.s ? [first, hover] : [hover, first];
    const band = [[a.x, a.z], ...points.slice(a.i, b.i), [b.x, b.z]];
    const geo = this.cutBand.geometry;
    let position = geo.getAttribute("position");
    if (!position || position.count < (band.length - 1) * 6) {
      geo.dispose();
      position = new THREE.BufferAttribute(new Float32Array(points.length * 18), 3).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("position", position);
    }
    const width = getRoadTypeSpec(road.type).width * 0.28;
    let index = 0;
    for (let i = 1; i < band.length; i++) {
      const [x, z] = band[i - 1], [nx, nz] = band[i];
      const len = Math.hypot(nx - x, nz - z);
      if (len < 0.05) continue;
      const ox = (nz - z) * width / len, oz = (x - nx) * width / len;
      position.setXYZ(index++, x + ox, y, z + oz);
      position.setXYZ(index++, x - ox, y, z - oz);
      position.setXYZ(index++, nx + ox, y, nz + oz);
      position.setXYZ(index++, nx + ox, y, nz + oz);
      position.setXYZ(index++, x - ox, y, z - oz);
      position.setXYZ(index++, nx - ox, y, nz - oz);
    }
    geo.setDrawRange(0, index);
    position.needsUpdate = true;
  }

  cutSectionAt(groundPt) {
    const cut = this.cut;
    const hit = this.cutPointAt(groundPt);
    if (!cut || !hit) {
      this.onStatus?.("Click the selected road, away from either original endpoint.");
      return true;
    }
    if (!cut.first) {
      cut.first = hit;
      cut.hover = null;
      this.updateCutOverlay();
      this.onStatus?.("Click the other end of the section to remove. Esc or right-click cancels.");
      return true;
    }
    const [a, b] = cut.first.s < hit.s ? [cut.first, hit] : [hit, cut.first];
    if (b.s - a.s < CUT_MIN_LENGTH || Math.hypot(b.x - a.x, b.z - a.z) < 0.25) {
      this.onStatus?.("Move the second cut farther along the road to leave a gap.");
      return true;
    }
    const { road, points, pinned } = cut;
    const left = points.slice(0, a.i);
    const right = points.slice(b.i);
    const leftEdge = left.at(-1), rightEdge = right[0];
    const closeLeft = Math.hypot(leftEdge[0] - a.x, leftEdge[1] - a.z) < 0.06;
    const closeRight = Math.hypot(rightEdge[0] - b.x, rightEdge[1] - b.z) < 0.06;
    // A cut within a few centimeters of an authored handle reuses it.
    if (!closeLeft || (pinned && !pinned.has(leftEdge))) {
      if (closeLeft) left.pop();
      left.push([a.x, a.z]);
    }
    if (!closeRight || (pinned && !pinned.has(rightEdge))) {
      if (closeRight) right.shift();
      right.unshift([b.x, b.z]);
    }
    if (left.length < 2 || right.length < 2) return true;
    return this.removeRoadSpan(road, left, right, pinned);
  }

  removeRoadSpan(road, left, right, pinned) {
    const roads = this.getRoads();
    const index = roads.indexOf(road);
    if (index < 0 || (!left.length && !right.length)) return false;
    left = simplifyCutFragment(left, pinned);
    right = simplifyCutFragment(right, pinned);
    if (!hasDistinctRoadPoints(left)) left = [];
    if (!hasDistinctRoadPoints(right)) right = [];
    if (!left.length && !right.length) return this.deleteSelectedRoad();
    const smooth = pinned ? false : road.smooth;
    const start = left.length ? {
      ...road, points: left, smooth, culDeSac: false, culDeSacStart: road.culDeSacStart ?? road.culDeSac,
      culDeSacEnd: false, cutEnd: true,
    } : null;
    const end = right.length ? {
      ...road, points: right, smooth, culDeSac: false, culDeSacStart: false,
      culDeSacEnd: road.culDeSacEnd ?? road.culDeSac, cutStart: true,
    } : null;
    Object.assign(road, start || end);
    if (start && end) {
      let id;
      do { id = road.id.slice(0, 60) + "-cut-" + (this.roadSeq++).toString(36); } while (roads.some(r => r.id === id));
      roads.splice(index + 1, 0, { ...end, id, name: road.name.slice(0, 78) + " B" });
    }
    this.tool = "select";
    this.selectedSectionIndex = -1;
    this.selectedNodeIndex = start ? left.length - 1 : 0;
    this.selectedNodes.clear();
    this.selectedNodes.set(road.id, new Set([this.selectedNodeIndex]));
    this.onRoadsLiveChange?.();
    this.rebuildOverlay();
    this.onSelectionChange?.();
    this.onRoadsCommit?.(start && end ? "Removed the road section and kept both ends." : "Removed the road section and kept the rest.");
    return true;
  }

  deleteSelectedPart() {
    if (this.tool !== "select" || this.draggingNode) return false;
    if (this.getSelectedNodeCount() > 0) return this.deleteSelectedNode();
    const section = this.getSelectedSection();
    if (!section) {
      if (this.getSelectedRoad()) return this.deleteSelectedRoad();
      return false;
    }
    const road = this.getSelectedRoad();
    const trace = this.sectionPaths.get(road.id);
    if (!trace || trace.spans.length <= 1) return this.deleteSelectedRoad();
    const baked = road.smooth && road.points.length > 2;
    const dense = baked ? traceRoadForCut(road) : trace;
    const span = dense.spans.find(s => s.from === section.from);
    if (!span) return false;
    const left = span.start > 0 ? (baked ? dense.points.slice(0, span.start + 1) : road.points.slice(0, span.from + 1)) : [];
    const right = span.end < dense.points.length - 1 ? (baked ? dense.points.slice(span.end) : road.points.slice(span.to)) : [];
    return this.removeRoadSpan(road, left, right, dense.pinned);
  }

  // ---------- pointer handlers ----------
  handlePointerDown(e, groundPt, { gridSnap = 0.5, cameraHalfH = 50 } = {}) {
    if (!this.active || !groundPt) return false;
    if (this.draggingNode) {
      if (e.button === 2) this.cancelNodeDrag();
      return true;
    }
    if (this.tool === "cut") return e.button === 0 && this.cutSectionAt(groundPt);

    if (this.tool === "draw") {
      if (e.button === 2) {
        if (this.drawingPoints.length >= 2) this.finishDrawing();
        else this.cancelDrawing();
        return true;
      }
      if (e.button !== 0) return false;

      const snapped = this.snapPoint(groundPt.x, groundPt.z, { gridSnap });
      const prev = this.drawingPoints[this.drawingPoints.length - 1];
      if (prev && Math.hypot(snapped.x - prev[0], snapped.z - prev[1]) < 1.2) {
        if (this.drawingPoints.length >= 2) this.finishDrawing();
        return true;
      }
      this.drawingPoints.push([snapped.x, snapped.z]);
      if (this.drawingRoadId) {
        this.onRoadsLiveChange?.();
      } else if (this.drawingPoints.length >= 2) {
        this.createLiveRoad();
        this.onRoadsLiveChange?.();
      }
      this.rebuildOverlay();
      this.onSelectionChange?.();
      this.onStatus?.(
        `Drawing ${getRoadTypeSpec(this.drawOptions.type).label}: ${this.drawingPoints.length} point(s), road is live. Click to extend, Enter / Right-click to finish.`
      );
      return true;
    }

    // Select / Edit tool
    if (e.button !== 0) return false;
    const hit = this.pickAtGround(groundPt.x, groundPt.z, cameraHalfH);

    // Shift+Click on selected road inserts a control point right there
    if (e.shiftKey && hit && hit.kind !== "node" && hit.road.id === this.selectedRoadId) {
      const insertAt = this.findInsertIndex(hit.road, hit.proj.x, hit.proj.z);
      hit.road.points.splice(insertAt, 0, [round2(hit.proj.x), round2(hit.proj.z)]);
      this.selectedNodeIndex = insertAt;
      this.selectedSectionIndex = -1;
      this.selectedNodes.clear();
      this.selectedNodes.set(hit.road.id, new Set([insertAt]));
      this.onRoadsLiveChange?.();
      this.rebuildOverlay();
      this.onSelectionChange?.();
      this.onRoadsCommit?.(`Inserted control node #${insertAt + 1} on ${hit.road.name}.`);
      return true;
    }

    if (hit?.kind === "node") {
      this.selectedRoadId = hit.road.id;
      this.selectedNodeIndex = hit.nodeIndex;
      this.selectedSectionIndex = -1;
      this.selectedNodes.clear();
      this.selectedNodes.set(hit.road.id, new Set([hit.nodeIndex]));
      this.draggingNode = {
        roadId: hit.road.id,
        road: hit.road,
        pointerId: e.pointerId,
        nodeIndex: hit.nodeIndex,
        startPt: [...hit.road.points[hit.nodeIndex]],
        clientX: e.clientX,
        clientY: e.clientY,
        moved: false,
      };
      this.rebuildOverlay();
      this.onSelectionChange?.();
      return true;
    }

    if (hit?.kind === "section") {
      this.selectRoad(hit.road.id, -1, hit.span.from);
      this.onStatus?.("Road section selected. N adds a node nearest your cursor; Delete removes the section.");
      return true;
    }

    if (hit?.kind === "road") {
      this.selectRoad(hit.road.id, -1);
      this.onStatus?.(`Selected ${hit.road.name} (${getRoadTypeSpec(hit.road.type).label}). Drag nodes to curve, Shift+click road to insert node.`);
      return true;
    }

    this.clearSelection();
    return false;
  }

  handlePointerMove(e, groundPt, { gridSnap = 0.5, cameraHalfH = 50 } = {}) {
    if (this.tool === "cut") return this.showCutPreview(this.active ? groundPt : null);
    if (!this.active || !groundPt) return this.updatePickHover(null);

    if (this.tool === "draw") {
      const snapped = this.snapPoint(groundPt.x, groundPt.z, { gridSnap });
      const moved = !this.hoverPoint || this.hoverPoint[0] !== snapped.x || this.hoverPoint[1] !== snapped.z;
      const changedSnap = this.hoverSnap?.kind !== (snapped.kind === "grid" ? undefined : snapped.kind) ||
        this.hoverSnap?.roadId !== snapped.roadId || this.hoverSnap?.nodeIndex !== snapped.nodeIndex;
      this.hoverPoint = [snapped.x, snapped.z];
      this.hoverSnap = snapped.kind !== "grid" ? snapped : null;
      this.snapRing.visible = Boolean(this.hoverSnap);
      if (this.hoverSnap) {
        this.snapRing.position.set(this.hoverSnap.x, NODE_Y + 0.08, this.hoverSnap.z);
      }
      if (moved) this.rebuildDrawingOverlay();
      return moved || changedSnap;
    }

    if (this.draggingNode) {
      if (e.pointerId != null && this.draggingNode.pointerId != null && e.pointerId !== this.draggingNode.pointerId) return false;
      // Pointer-up is also a final move sample. A click off the exact
      // handle centre must not snap the vertex to the cursor or grid.
      const drag = this.draggingNode;
      if (!drag.moved && Math.hypot(e.clientX - drag.clientX, e.clientY - drag.clientY) < 3) return false;
      const road = this.getRoads().find((r) => r.id === this.draggingNode.roadId);
      // A map or road replacement during a drag must never mutate the new
      // region merely because it happens to have the same road id.
      if (!road || road !== this.draggingNode.road || !road.points[this.draggingNode.nodeIndex]) {
        this.cancelNodeDrag();
        return false;
      }
      const snapped = this.snapPoint(groundPt.x, groundPt.z, {
        ignoreRoadId: road.id,
        ignoreNodeIndex: this.draggingNode.nodeIndex,
        gridSnap,
      });
      const cur = road.points[this.draggingNode.nodeIndex];
      if (Math.hypot(snapped.x - cur[0], snapped.z - cur[1]) > 0.05) {
        this.draggingNode.moved = true;
        road.points[this.draggingNode.nodeIndex] = [snapped.x, snapped.z];
        this.snapRing.visible = snapped.kind !== "grid";
        if (snapped.kind !== "grid") {
          this.snapRing.position.set(snapped.x, NODE_Y + 0.08, snapped.z);
        }
        if (this.onRoadDragPreview) {
          this.draggingNode.previewDirty = true;
          this.onRoadDragPreview(road);
        } else {
          this.onRoadsLiveChange?.();
          this.rebuildOverlay();
          this.onSelectionChange?.();
        }
      }
      return true;
    }

    return this.updatePickHover(groundPt, cameraHalfH);
  }

  flushRoadDragPreview() {
    if (!this.draggingNode?.previewDirty) return false;
    this.draggingNode.previewDirty = false;
    this.rebuildOverlay();
    this.onSelectionChange?.();
    return true;
  }

  handlePointerUp(pointerId = null) {
    const drag = this.draggingNode;
    if (!drag || pointerId != null && drag.pointerId != null && pointerId !== drag.pointerId) return false;
    const road = this.getRoads().find(r => r.id === drag.roadId);
    const point = road === drag.road ? road.points[drag.nodeIndex] : null;
    if (point) this.flushRoadDragPreview();
    this.draggingNode = null;
    this.snapRing.visible = false;
    const changed = point && (point[0] !== drag.startPt[0] || point[1] !== drag.startPt[1]);
    if (drag.moved && changed) {
      // Preview mode changes only the live spline/overlay. Run the expensive
      // final road/foliage build once, before the one history commit.
      if (this.onRoadDragPreview) {
        if (this.onRoadDragCommit) this.onRoadDragCommit(road);
        else this.onRoadsLiveChange?.();
      }
      this.onRoadsCommit?.(`Reshaped ${road.name}.`);
    } else if (drag.moved && this.onRoadDragPreview) this.onRoadDragCancel?.();
    return true;
  }

  cancelNodeDrag(pointerId = null) {
    const drag = this.draggingNode;
    if (!drag || pointerId != null && drag.pointerId != null && pointerId !== drag.pointerId) return false;
    this.draggingNode = null;
    this.snapRing.visible = false;
    const road = this.getRoads().find(r => r.id === drag.roadId);
    if (drag.moved) {
      const sameRoad = road === drag.road && Boolean(road?.points[drag.nodeIndex]);
      if (sameRoad) road.points[drag.nodeIndex] = [...drag.startPt];
      if (this.onRoadDragPreview) this.onRoadDragCancel?.();
      else if (sameRoad) this.onRoadsLiveChange?.();
      this.rebuildOverlay();
      this.onSelectionChange?.();
    }
    return true;
  }

  // ---------- drawing actions ----------
  /** Creates the road in the live network as soon as it has two points; further clicks extend it. */
  createLiveRoad() {
    const spec = getRoadTypeSpec(this.drawOptions.type);
    const roads = this.getRoads();
    const num = roads.length + 1;
    let id = `road-${this.drawOptions.type}-${Date.now().toString(36)}-${this.roadSeq++}`;
    while (roads.some((r) => r.id === id)) {
      id = `road-${this.drawOptions.type}-${Date.now().toString(36)}-${this.roadSeq++}`;
    }
    const newRoad = createRoadPath({
      id,
      name: `${spec.shortLabel} ${num}`,
      type: this.drawOptions.type,
      sidewalk: this.drawOptions.sidewalk,
      median: this.drawOptions.median,
      crosswalks: this.drawOptions.crosswalks,
      poles: this.drawOptions.poles,
      smooth: this.drawOptions.smooth,
      culDeSac: this.drawOptions.culDeSac,
      lampSpacing: this.drawOptions.lampSpacing,
      treeSpacing: this.drawOptions.treeSpacing,
      homeSetback: this.drawOptions.homeSetback,
      homeSpacing: this.drawOptions.homeSpacing,
      commerceSetback: this.drawOptions.commerceSetback,
      commerceSpacing: this.drawOptions.commerceSpacing,
      points: this.drawingPoints.map((p) => [round2(p[0]), round2(p[1])]),
    });
    roads.push(newRoad);
    this.drawingRoadId = newRoad.id;
    // Share the array so further clicks extend the real road.
    this.drawingPoints = newRoad.points;
    return newRoad;
  }

  // Remember a drawn road's options so the next Draw session starts from them
  // (type, sidewalk, median, crosswalks, poles, smooth), including any later
  // Inspector edits made to that road while it remains the last drawn one.
  syncDrawOptionsFromRoad(road) {
    if (!road) return;
    this.drawOptions = {
      type: road.type,
      sidewalk: road.sidewalk,
      median: road.median,
      crosswalks: Boolean(road.crosswalks),
      poles: Boolean(road.poles),
      smooth: road.smooth !== false,
      culDeSac: Boolean(road.culDeSac),
      lampSpacing: road.lampSpacing ?? 30,
      treeSpacing: road.treeSpacing ?? 30,
      homeSetback: road.homeSetback ?? ROAD_BUILDING_DEFAULTS.homeSetback,
      homeSpacing: road.homeSpacing ?? ROAD_BUILDING_DEFAULTS.homeSpacing,
      commerceSetback: road.commerceSetback ?? ROAD_BUILDING_DEFAULTS.commerceSetback,
      commerceSpacing: road.commerceSpacing ?? ROAD_BUILDING_DEFAULTS.commerceSpacing,
    };
    this.lastDrawnRoadId = road.id;
  }

  finishDrawing() {
    if (this.drawingPoints.length < 2) {
      this.cancelDrawing();
      return null;
    }
    if (!this.drawingRoadId) this.createLiveRoad();
    const newRoad = this.getRoads().find((r) => r.id === this.drawingRoadId);
    const spec = getRoadTypeSpec(this.drawOptions.type);
    this.drawingRoadId = null;
    this.drawingPoints = [];
    this.hoverPoint = null;
    this.hoverSnap = null;
    this.snapRing.visible = false;
    if (!newRoad) return null;
    this.selectedRoadId = newRoad.id;
    this.selectedNodeIndex = newRoad.points.length - 1;
    this.selectedSectionIndex = -1;
    this.selectedNodes.clear();
    this.selectedNodes.set(newRoad.id, new Set([this.selectedNodeIndex]));
    this.tool = "select";
    this.syncDrawOptionsFromRoad(newRoad);

    this.onRoadsLiveChange?.();
    this.rebuildOverlay();
    this.onSelectionChange?.();
    this.onRoadsCommit?.(`Created ${newRoad.name} (${spec.label}, ${newRoad.points.length} nodes).`);
    return newRoad;
  }

  cancelDrawing(notify = true) {
    const keptRoad = this.drawingRoadId
      ? this.getRoads().find((r) => r.id === this.drawingRoadId)
      : null;
    this.drawingRoadId = null;
    this.drawingPoints = [];
    this.hoverPoint = null;
    this.hoverSnap = null;
    this.snapRing.visible = false;
    if (keptRoad) this.syncDrawOptionsFromRoad(keptRoad);
    this.rebuildOverlay();
    this.onSelectionChange?.();
    if (keptRoad) {
      this.onRoadsCommit?.(`Kept ${keptRoad.name} (${keptRoad.points.length} nodes).`);
    } else if (notify) {
      this.onStatus?.("Road drawing cancelled.");
    }
  }

  undoLastDrawPoint() {
    if (this.tool === "draw" && this.drawingPoints.length > 0) {
      this.drawingPoints.pop();
      if (this.drawingRoadId && this.drawingPoints.length < 2) {
        const roads = this.getRoads();
        const idx = roads.findIndex((r) => r.id === this.drawingRoadId);
        if (idx >= 0) roads.splice(idx, 1);
        this.drawingRoadId = null;
        this.drawingPoints = this.drawingPoints.map((p) => [...p]);
      }
      this.onRoadsLiveChange?.();
      this.rebuildOverlay();
      this.onSelectionChange?.();
      return true;
    }
    return false;
  }

  // ---------- road editing operations ----------
  canBlockTo(key) {
    const road = this.getSelectedRoad();
    const node = this.selectedNodeIndex;
    if (!road || this.tool !== "select" || this.getSelectedNodeCount() !== 1 ||
        node <= 0 || node >= road.points.length - 1) return false;
    const samples = this.sectionPaths.get(road.id)?.points;
    return !!samples && roadAIAccessRange({ ...road, [key]: road.points[node] }, samples).samples.length > 1;
  }

  updateSelectedRoad(patch, { syncTypeDefaults = false, message = null } = {}) {
    const road = this.getSelectedRoad();
    if (!road) return false;

    if (patch.type && ROAD_TYPES[patch.type] && patch.type !== road.type) {
      const nextSpec = ROAD_TYPES[patch.type];
      road.type = nextSpec.id;
      if (syncTypeDefaults) {
        road.sidewalk = nextSpec.defaultSidewalk;
        road.crosswalks = nextSpec.defaultCrosswalks;
        road.poles = nextSpec.defaultPoles;
        road.median = nextSpec.defaultMedian;
      }
    }
    if (patch.name !== undefined) road.name = String(patch.name).trim().slice(0, 80) || road.name;
    if (patch.sidewalk && SIDEWALK_STYLES[patch.sidewalk]) road.sidewalk = patch.sidewalk;
    if (patch.median && MEDIAN_STYLES[patch.median]) road.median = patch.median;
    if (patch.bridgeStyle) road.bridgeStyle = patch.bridgeStyle;
    if (patch.bridgeHeight !== undefined && Number.isFinite(Number(patch.bridgeHeight))) {
      road.bridgeHeight = Math.max(0.25, Math.min(6, Number(patch.bridgeHeight)));
    }
    for (const key of ["allowVehicles", "allowPedestrians"]) {
      if (patch[key] !== undefined) {
        if (patch[key]) delete road[key];
        else road[key] = false;
      }
    }
    for (const key of ["aiClosedStart", "aiClosedEnd"]) {
      if (patch[key] === null) delete road[key];
      else if (Array.isArray(patch[key])) road[key] = [...patch[key]];
    }
    if (patch.crosswalks !== undefined) road.crosswalks = Boolean(patch.crosswalks);
    if (patch.poles !== undefined) road.poles = Boolean(patch.poles);
    if (patch.smooth !== undefined) road.smooth = Boolean(patch.smooth);
    if (patch.culDeSacStart !== undefined) road.culDeSacStart = Boolean(patch.culDeSacStart);
    if (patch.culDeSacEnd !== undefined) road.culDeSacEnd = Boolean(patch.culDeSacEnd);
    if (patch.skipSidewalkAtBridge !== undefined) road.skipSidewalkAtBridge = Boolean(patch.skipSidewalkAtBridge);
    if (patch.lampSpacing !== undefined && Number.isFinite(Number(patch.lampSpacing))) {
      road.lampSpacing = Math.max(0, Math.min(80, Number(patch.lampSpacing)));
    }
    if (patch.treeSpacing !== undefined && Number.isFinite(Number(patch.treeSpacing))) {
      road.treeSpacing = Math.max(0, Math.min(80, Number(patch.treeSpacing)));
    }
    for (const key of ["homeSetback", "homeSpacing", "commerceSetback", "commerceSpacing"]) {
      if (patch[key] !== undefined && Number.isFinite(Number(patch[key]))) {
        road[key] = Math.max(0, Math.min(20, Number(patch[key])));
      }
    }

    if (road.id === this.lastDrawnRoadId) this.syncDrawOptionsFromRoad(road);
    this.onRoadsLiveChange?.();
    this.rebuildOverlay();
    this.onSelectionChange?.();
    this.onRoadsCommit?.(message || `Updated ${road.name}.`);
    return true;
  }

  stepSelectedRoadType(delta, syncTypeDefaults = true) {
    const road = this.getSelectedRoad();
    if (!road) return false;
    const ordered = [...ROAD_TYPE_LIST].sort((a, b) => a.upgradeRank - b.upgradeRank);
    const idx = ordered.findIndex((t) => t.id === road.type);
    const nextIdx = Math.max(0, Math.min(ordered.length - 1, idx + delta));
    if (nextIdx === idx) return false;
    const next = ordered[nextIdx];
    return this.updateSelectedRoad(
      { type: next.id },
      {
        syncTypeDefaults,
        message: `${delta > 0 ? "Upgraded" : "Downgraded"} ${road.name} to ${next.label}.`,
      }
    );
  }

  insertNodeOnSelected(groundPt = null) {
    const road = this.getSelectedRoad();
    if (!road || road.points.length < 2) return false;
    const section = this.getSelectedSection();
    if (section && this.tool !== "select") return false;
    const segIdx = section?.from ?? (
      this.selectedNodeIndex >= 0 && this.selectedNodeIndex < road.points.length - 1
        ? this.selectedNodeIndex
        : Math.max(0, Math.floor((road.points.length - 1) / 2))
    );
    const a = road.points[segIdx];
    const b = road.points[section?.to ?? segIdx + 1];
    let point = [round2((a[0] + b[0]) * 0.5), round2((a[1] + b[1]) * 0.5)];
    if (section) {
      // Project only onto the highlighted span, including any curve in it.
      const { points } = this.sectionPaths.get(road.id);
      const x = groundPt?.x ?? point[0], z = groundPt?.z ?? point[1];
      let nearest = null;
      for (let i = section.start; i < section.end; i++) {
        const proj = closestPointOnSegment2D(x, z, ...points[i], ...points[i + 1]);
        if (!nearest || proj.dist < nearest.dist) nearest = proj;
      }
      if (!nearest) return false;
      point = [round2(nearest.x), round2(nearest.z)];
      if ([a, b].some(([x, z]) => Math.hypot(x - point[0], z - point[1]) <= 0.05)) {
        this.onStatus?.("Aim a little farther from the existing road node.");
        return false;
      }
    }
    road.points.splice(segIdx + 1, 0, point);
    this.selectedNodeIndex = segIdx + 1;
    this.selectedSectionIndex = -1;
    this.selectedNodes.clear();
    this.selectedNodes.set(road.id, new Set([this.selectedNodeIndex]));
    this.onRoadsLiveChange?.();
    this.rebuildOverlay();
    this.onSelectionChange?.();
    this.onRoadsCommit?.(`Inserted node #${segIdx + 2} on ${road.name}.`);
    return true;
  }

  splitSelectedRoadAtNode() {
    const road = this.getSelectedRoad();
    if (!road || this.selectedNodeIndex <= 0 || this.selectedNodeIndex >= road.points.length - 1) {
      this.onStatus?.("Select a middle node (not an endpoint) to split the road.");
      return false;
    }
    const splitIdx = this.selectedNodeIndex;
    const firstPts = road.points.slice(0, splitIdx + 1).map((p) => [...p]);
    const secondPts = road.points.slice(splitIdx).map((p) => [...p]);
    road.points = firstPts;

    const copy = createRoadPath({
      id: `${road.id}-part-${Date.now().toString(36)}`,
      name: `${road.name} B`,
      type: road.type,
      sidewalk: road.sidewalk,
      median: road.median,
      crosswalks: road.crosswalks,
      poles: road.poles,
      smooth: road.smooth,
      skipSidewalkAtBridge: road.skipSidewalkAtBridge,
      planterDensity: road.planterDensity,
      points: secondPts,
    });
    this.getRoads().push(copy);
    this.selectedRoadId = copy.id;
    this.selectedNodeIndex = 0;
    this.selectedSectionIndex = -1;
    this.selectedNodes.clear();
    this.selectedNodes.set(copy.id, new Set([0]));

    this.onRoadsLiveChange?.();
    this.rebuildOverlay();
    this.onSelectionChange?.();
    this.onRoadsCommit?.(`Split road into ${road.name} and ${copy.name}.`);
    return true;
  }

  deleteSelectedNode() {
    if (this.tool !== "select" || this.draggingNode) return false;
    this.pruneSelection();

    // Ensure a single selectedNodeIndex is included even if set externally.
    if (this.getSelectedNodeCount() === 0 && this.selectedRoadId && this.selectedNodeIndex >= 0) {
      const road = this.getSelectedRoad();
      if (road && this.selectedNodeIndex < road.points.length) {
        this.selectedNodes.set(road.id, new Set([this.selectedNodeIndex]));
      }
    }

    if (this.getSelectedNodeCount() === 0) {
      const road = this.getSelectedRoad();
      if (road && road.points.length <= 2) return this.deleteSelectedRoad();
      this.onStatus?.("Select one or more road vertices to remove (Shift+drag to box-select).");
      return false;
    }

    const roads = this.getRoads();
    let removedVertices = 0;
    let removedRoads = 0;
    let modifiedRoads = 0;
    let lastKeptRoadId = null;
    let lastKeptNodeIndex = -1;

    for (let rIdx = roads.length - 1; rIdx >= 0; rIdx--) {
      const road = roads[rIdx];
      const indices = this.selectedNodes.get(road.id);
      if (!indices || indices.size === 0) continue;

      let count = 0;
      const remaining = [];
      for (let i = 0; i < road.points.length; i++) {
        if (indices.has(i)) count++;
        else remaining.push(road.points[i]);
      }
      if (count === 0) continue;
      removedVertices += count;

      // No minimum road length / vertex requirement: if fewer than 2 distinct
      // vertices remain, delete the road immediately instead of blocking.
      if (!hasDistinctRoadPoints(remaining)) {
        roads.splice(rIdx, 1);
        removedRoads++;
      } else {
        road.points = remaining;
        modifiedRoads++;
        lastKeptRoadId = road.id;
        const minDeleted = Math.min(...indices);
        lastKeptNodeIndex = Math.max(0, Math.min(remaining.length - 1, minDeleted - 1));
      }
    }

    if (removedVertices === 0) return false;

    this.selectedNodes.clear();
    this.selectedSectionIndex = -1;
    if (modifiedRoads === 1 && removedRoads === 0 && lastKeptRoadId) {
      this.selectedRoadId = lastKeptRoadId;
      this.selectedNodeIndex = lastKeptNodeIndex;
      this.selectedNodes.set(lastKeptRoadId, new Set([lastKeptNodeIndex]));
    } else {
      this.selectedRoadId = null;
      this.selectedNodeIndex = -1;
    }

    this.onRoadsLiveChange?.();
    this.rebuildOverlay();
    this.onSelectionChange?.();

    let message;
    if (removedRoads > 0 && modifiedRoads === 0) {
      message = removedRoads === 1 ? "Deleted road." : `Deleted ${removedRoads} roads.`;
    } else if (removedRoads > 0) {
      message = `Removed ${removedVertices} vertices and deleted ${removedRoads} road(s).`;
    } else {
      message = removedVertices === 1 ? "Removed 1 road vertex." : `Removed ${removedVertices} road vertices.`;
    }
    this.onRoadsCommit?.(message);
    return true;
  }

  deleteSelectedRoad() {
    const road = this.getSelectedRoad();
    if (!road) return false;
    const roads = this.getRoads();
    const idx = roads.findIndex((r) => r.id === road.id);
    if (idx < 0) return false;
    const name = road.name;
    roads.splice(idx, 1);
    this.selectedRoadId = null;
    this.selectedNodeIndex = -1;
    this.selectedSectionIndex = -1;
    this.selectedNodes.clear();
    this.onRoadsLiveChange?.();
    this.rebuildOverlay();
    this.onSelectionChange?.();
    this.onRoadsCommit?.(`Deleted road ${name}.`);
    return true;
  }

  // ---------- 3D overlay ----------
  disposeRoadOverlayEntry(entry) {
    for (const child of entry.children) {
      child.removeFromParent();
      if (child.geometry && child.geometry !== this.geoNodeBig && child.geometry !== this.geoNodeSmall) child.geometry.dispose();
    }
  }

  resetRoadOverlay() {
    for (const entry of this.roadOverlayEntries.values()) this.disposeRoadOverlayEntry(entry);
    this.roadOverlayEntries.clear();
    this.sectionPaths.clear();
    this.closedPaths = [];
    this.nodeHandles.length = 0;
  }

  roadOverlayEntry(road, isSel, activeNodes) {
    const prev = this.roadOverlayEntries.get(road.id);
    const samePoint = (a,b) => a === b || Boolean(a && b && Object.is(a[0],b[0]) && Object.is(a[1],b[1]));
    if (prev && prev.road === road && prev.isSel === isSel &&
      prev.activeNodes.length === activeNodes.length && prev.activeNodes.every((v,i)=>v===activeNodes[i]) &&
      Object.is(prev.smooth,road.smooth) && prev.allowVehicles===road.allowVehicles &&
      prev.allowPedestrians===road.allowPedestrians && samePoint(prev.aiClosedStart,road.aiClosedStart) &&
      samePoint(prev.aiClosedEnd,road.aiClosedEnd) && prev.controlPoints.length===road.points.length &&
      prev.controlPoints.every((p,i)=>samePoint(p,road.points[i]))) return prev;
    if (prev) this.disposeRoadOverlayEntry(prev);
    const entry = {
      road,isSel,activeNodes,smooth:road.smooth,allowVehicles:road.allowVehicles,allowPedestrians:road.allowPedestrians,
      aiClosedStart:road.aiClosedStart?.slice()??road.aiClosedStart,aiClosedEnd:road.aiClosedEnd?.slice()??road.aiClosedEnd,
      controlPoints:road.points.map(p=>p.slice()),children:[],handles:[],closedPaths:[],path:null,
    };
    const add = obj => { entry.children.push(obj); this.overlayGroup.add(obj); };
    const trace = traceRoad(road);
    const samples = trace.points;
    if (samples.length >= 2) {
      const bounds = {minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity};
      for (const [x,z] of samples) {
        bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,x);
        bounds.minZ=Math.min(bounds.minZ,z);bounds.maxZ=Math.max(bounds.maxZ,z);
      }
      entry.path={...trace,bounds};
      const access=road.allowVehicles===false&&road.allowPedestrians===false
        ? {samples:[],closedSamples:[samples]} : roadAIAccessRange(road,samples);
      entry.closedPaths=access.closedSamples;
      if(access.samples.length>=2){
        const verts=access.samples.map(([x,z])=>new THREE.Vector3(x,OVERLAY_Y+(isSel?.04:0),z));
        const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(verts),isSel?this.matLineSelected:this.matLineIdle);
        line.renderOrder=isSel?1000:995;
        add(line);
      }
    }
    if(isSel)road.points.forEach(([x,z],idx)=>{
      const active=activeNodes[idx];
      const mesh=new THREE.Mesh(this.geoNodeBig,active?this.matNodeActive:this.matNodeSelectedRoad);
      mesh.position.set(x,NODE_Y+(active?.02:0),z);
      mesh.renderOrder=active?1002:1001;
      add(mesh);entry.handles.push({mesh,roadId:road.id,nodeIndex:idx});
    });
    else if(road.points.length>=2)for(const idx of [0,road.points.length-1]){
      const [x,z]=road.points[idx],mesh=new THREE.Mesh(this.geoNodeSmall,this.matNodeIdleEnd);
      mesh.position.set(x,NODE_Y-.06,z);mesh.renderOrder=996;add(mesh);
    }
    this.roadOverlayEntries.set(road.id,entry);
    return entry;
  }

  rebuildOverlay() {
    if(this.cut){this.cut=null;if(this.tool==="cut")this.tool="select";}
    this.cutOverlay.visible=false;
    this.updateNodeHover(null);
    this.highlightSection(this.hoverSectionMesh,null,null);
    this.highlightSection(this.selectedSectionMesh,null,null);
    this.sectionPaths.clear();this.closedPaths=[];this.nodeHandles.length=0;
    if(!this.active){this.resetRoadOverlay();this.rebuildDrawingOverlay();return;}
    const ids=new Set(),ordered=[];
    for(const road of this.getRoads()){
      ids.add(road.id);
      const roadSelNodes=this.selectedNodes.get(road.id);
      const isSel=road.id===this.selectedRoadId||Boolean(roadSelNodes?.size);
      const activeNodes=isSel?road.points.map((_,idx)=>Boolean(roadSelNodes?.has(idx))||(road.id===this.selectedRoadId&&idx===this.selectedNodeIndex)):[];
      const entry=this.roadOverlayEntry(road,isSel,activeNodes);
      if(entry.path)this.sectionPaths.set(road.id,entry.path);
      this.closedPaths.push(...entry.closedPaths);
      this.nodeHandles.push(...entry.handles);
      ordered.push(...entry.children);
    }
    for(const [id,entry] of this.roadOverlayEntries)if(!ids.has(id)){
      this.disposeRoadOverlayEntry(entry);this.roadOverlayEntries.delete(id);
    }
    // Preserve authored order for visitors while leaving unchanged object
    // identities and GPU buffers intact. No child changes parent here.
    ordered.push(this.drawingOverlay);
    if(this.overlayGroup.children.some((obj,i)=>obj!==ordered[i])){
      const order=new Map(ordered.map((obj,i)=>[obj,i]));
      this.overlayGroup.children.sort((a,b)=>order.get(a)-order.get(b));
    }
    if(this.tool==="select")this.highlightSection(this.selectedSectionMesh,this.selectedRoadId,this.getSelectedSection());
    this.rebuildDrawingOverlay();
  }

  rebuildDrawingOverlay(){
    for(const child of [...this.drawingOverlay.children]){
      child.removeFromParent();if(child.geometry!==this.geoNodeBig)child.geometry.dispose();
    }
    if(!this.active||this.tool!=="draw"||!this.drawingPoints.length)return;
    const previewPts=this.hoverPoint?[...this.drawingPoints,this.hoverPoint]:[...this.drawingPoints];
    const sampled=sampleRoadCurve(previewPts,this.drawOptions.smooth,3);
    if(sampled.length>=2){
      const verts=sampled.map(([x,z])=>new THREE.Vector3(x,OVERLAY_Y+.08,z));
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(verts),this.matLineDraw);
      line.renderOrder=1002;this.drawingOverlay.add(line);
    }
    for(const [x,z] of this.drawingPoints){
      const dot=new THREE.Mesh(this.geoNodeBig,this.matNodeDraw);
      dot.position.set(x,NODE_Y+.04,z);dot.renderOrder=1003;this.drawingOverlay.add(dot);
    }
  }
}
