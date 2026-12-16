import * as THREE from "three";
import { buildIslandStaticLayout, StaticColliderGrid } from "../shared/island-layout.js";
import { surfaceHeight } from "../shared/island-math.js";
import { REGIONS_BY_ID } from "../shared/regions.js";
import { roadFurnitureColliders } from "../shared/road-furniture.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { buildRoadLaneGraph, samplePathAt, spawnTrafficFleet, stepTraffic } from "../shared/traffic-ai.js";
import { getVehicleSpec } from "../shared/vehicle-catalog.js";
import { TrafficRenderer } from "./traffic-renderer.js";

const turnColors = { straight: 0x54fa78, left: 0xffdf42, right: 0xff4848, uturn: 0xff4848 };

// Batch the ribbons and arrowheads into one ground mesh. Depth testing keeps
// vehicles and buildings visible above the routes, even with an oblique camera.
function buildFlow(graph, map) {
  const positions = [], colors = [], indices = [];
  const color = new THREE.Color();
  function vertex(p, side, forward = 0) {
    const x = p.x + p.dz * side + p.dx * forward;
    const z = p.z - p.dx * side + p.dz * forward;
    // Drape each corner, not just the centerline: the arrow can straddle a grade change.
    positions.push(x, surfaceHeight(x, z, map) + 0.24, z);
    colors.push(color.r, color.g, color.b);
  }

  function ribbon(path, hex, width) {
    color.setHex(hex);
    for (const [i, p] of path.samples.entries()) {
      const n = positions.length / 3;
      vertex(p, -width / 2);
      vertex(p, width / 2);
      if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
  }

  for (const lane of graph.lanes) {
    ribbon(lane, "EW".includes(lane.direction) ? 0x26e6ea : 0x449aff, 0.43);
    if (lane.length < 1.5) continue;
    const count = Math.max(1, Math.round(lane.length / 9));
    for (let i = 0; i < count; i++) {
      const p = samplePathAt(lane, lane.length * (i + 0.5) / count);
      const n = positions.length / 3;
      vertex(p, 0, 0.7);
      vertex(p, -0.68, -0.55);
      vertex(p, 0, -0.09);
      vertex(p, 0.68, -0.55);
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  for (const turn of graph.turns) {
    if (turn.length > 0) ribbon(turn, turnColors[turn.type], 0.31);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  return new THREE.Mesh(geometry, material);
}

export class EditorTraffic {
  constructor(scene, readMap, onCount, status) {
    this.scene = scene;
    this.readMap = readMap;
    this.onCount = onCount;
    this.status = status;
    this.renderer = new TrafficRenderer(scene, { castShadow: false, animateDetails: false });
    this.running = false;
    this.showFlow = false;
    this.diagnostics = [];
  }

  clearFlow() {
    this.scene.remove(this.flow);
    this.flow.geometry.dispose();
    this.flow.material.dispose();
    this.flow = null;
  }

  stopFleet() {
    this.renderer.clear();
    this.fleet = null;
    this.onCount(null);
  }

  invalidate() {
    if (this.flow) this.clearFlow();
    if (this.fleet) this.stopFleet();
    this.map = this.graph = this.grid = this.parked = null;
    this.diagnostics = [];
  }

  update(dt) {
    if (!this.running && !this.showFlow) {
      if (this.graph) this.invalidate();
      return;
    }
    if (!this.graph) {
      const map = this.map = this.readMap();
      const layout = buildIslandStaticLayout({ map });
      this.grid = new StaticColliderGrid(layout.colliders.concat(roadFurnitureColliders(map)), 24);
      this.graph = buildRoadLaneGraph(map, this.grid.all, this.diagnostics);
      this.parked = layout.initialParkedVehicles.filter(car => !isWaterCapableVehicle(getVehicleSpec(car.modelId)));
      this.count = REGIONS_BY_ID[map.regionId].trafficCount;
      if (!this.graph.lanes.length) this.status("No drivable lanes on this map.");
    }
    if (this.showFlow && !this.flow) {
      this.flow = buildFlow(this.graph, this.map);
      this.scene.add(this.flow);
    } else if (!this.showFlow && this.flow) {
      this.clearFlow();
    }

    if (this.running) {
      if (!this.fleet) {
        this.fleet = spawnTrafficFleet(this.count, this.graph, Math.random, this.parked);
        this.onCount(this.fleet.length, this.count);
        if (!this.fleet.length && this.graph.lanes.length) this.status("No free lanes for traffic.");
      }
      stepTraffic(this.fleet, this.graph, dt, this.parked, Math.random, this.grid);
      this.renderer.sync(this.fleet, dt, (x, z) => surfaceHeight(x, z, this.map));
    } else if (this.fleet) {
      this.stopFleet();
    }
  }
}
