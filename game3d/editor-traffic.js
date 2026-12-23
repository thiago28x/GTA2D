import * as THREE from "three";
import { buildIslandStaticLayout, StaticColliderGrid } from "../shared/island-layout.js";
import { surfaceHeight } from "../shared/island-math.js";
import { REGIONS_BY_ID } from "../shared/regions.js";
import { roadFurnitureColliders } from "../shared/road-furniture.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { buildRoadLaneGraph, samplePathAt, spawnTrafficFleet, stepTraffic } from "../shared/traffic-ai.js";
import { trafficPopulation, trafficSettings } from "../shared/traffic-settings.js";
import { getVehicleSpec } from "../shared/vehicle-catalog.js";
import { TrafficRenderer } from "./traffic-renderer.js";

import { bindPopulationNumber, populationSettingEdit } from "./editor-population-setting.js";
import { createPopulationFields } from "./editor-population-panel.js";

const el = id => document.getElementById(id);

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
  constructor(scene, readMap, onCount, status, save = null, onRedraw = null, readSettings=readMap) {
    this.scene = scene;
    this.readMap = readMap;
    this.readSettings=readSettings;
    this.populationFields=createPopulationFields("traffic",trafficSettings);
    this.previewPaused=false;this.panelDirty=true;this.panelFrame=0;
    this.onCount = onCount;
    this.status = status;
    this.save = save;
    this.onRedraw = onRedraw;
    this.renderer = new TrafficRenderer(scene, { castShadow: false, animateDetails: false });
    this.running = false;
    this.showFlow = false;
    this.diagnostics = [];
    this.bindPanel();
  }

  bindPanel() {
    const panel = el("trafficPanel");
    if (!panel) return;
    const road = el("trafficRoad");
    const routes = el("trafficLines");
    const restart = el("trafficRestart");
    const close = el("trafficClose");
    const vehiclesTab=el("trafficVehiclesTab"), pedsTab=el("trafficPedsTab");
    const setTab=pedestrians=>{
      el("trafficVehicleControls").hidden=pedestrians;
      el("pedRoadControls").hidden=!pedestrians;
      for(const [button,active] of [[vehiclesTab,!pedestrians],[pedsTab,pedestrians]]){
        button.classList.toggle("active",active);
        button.setAttribute("aria-pressed",String(active));
      }
      this.onRedraw?.();
    };
    if(vehiclesTab&&pedsTab){vehiclesTab.onclick=()=>setTab(false);pedsTab.onclick=()=>setTab(true);}
    if (close) close.onclick = () => el("btnTraffic")?.click();
    if (road) road.onchange = () => this.updateHint();
    if (routes) routes.onchange = () => {
      this.showFlow = routes.checked;
      const btnFlow = el("btnFlow");
      if (btnFlow) {
        btnFlow.classList.toggle("active", this.showFlow);
        btnFlow.setAttribute("aria-pressed", String(this.showFlow));
      }
      this.onRedraw?.();
    };
    if (restart) restart.onclick = () => {
      if (this.fleet) this.stopFleet();
      this.invalidate();
      this.onRedraw?.();
    };
    for (const id of ["trafficSpacing", "trafficLimit", "trafficWeight"]) {
      const input = el(id);
      if (!input) continue;
      bindPopulationNumber(input,()=>{
        if(!this.running||!this.save)return;
        const map=this.readSettings(),paths=map.roads?.paths??[];
        const field=id==="trafficWeight"?"weight":id==="trafficSpacing"?"spacing":"limit";
        const result=populationSettingEdit(trafficSettings,map.traffic,paths,field,input.valueAsNumber,el("trafficRoad").value);
        input.value=result.value;
        if(!result.changed)return;
        this.save(result.settings);
        this.invalidate();
        this.onRedraw?.();
      });
    }
  }

  syncPanel() {
    const panel = el("trafficPanel");
    if (!panel) return;
    if(panel.hidden===this.running)panel.hidden=!this.running;
    const routes = el("trafficLines");
    if(routes&&routes.checked!==this.showFlow)routes.checked=this.showFlow;
    if(!this.running){this.panelDirty=true;return;}
    if(!this.panelDirty)return;
    this.panelDirty=false;
    const state=this.populationFields.sync(this.readSettings());
    if(!this.graph||this.previewPaused)this.populationFields.authoringHint(state,this.previewPaused);
    else if(this.fleet)this.updatePanelStats();
  }

  requestPanelSync(){
    this.panelDirty=true;
    if(!this.running||this.panelFrame)return;
    this.panelFrame=requestAnimationFrame(()=>{this.panelFrame=0;this.syncPanel();});
  }

  setPreviewPaused(paused){
    if(this.previewPaused===paused)return;
    this.previewPaused=paused;this.requestPanelSync();
  }

  updatePanelStats() {
    if (!el("trafficPanel") || !this.graph || !this.map) return;
    const paths = this.map.roads?.paths ?? [];
    const { settings, totalLength, population } = trafficPopulation(
      this.graph.lanes,
      this.map.traffic,
      paths,
      REGIONS_BY_ID[this.map.regionId].trafficCount
    );
    this.populationFields.sync(this.map,settings);
    const spawned = this.fleet?.length ?? 0;
    const km = (totalLength / 1000).toFixed(1);
    el("trafficStats").textContent = spawned + " vehicles · " + km + " km" +
      (population === settings.limit ? " · At limit" : "");
    this.updateHint();
  }

  updateHint() {
    if(!el("trafficPanel"))return;
    if(!this.graph||!this.map||this.previewPaused){
      this.populationFields.authoringHint(this.populationFields.sync(this.readSettings()),this.previewPaused);return;
    }
    const id = el("trafficRoad").value;
    const paths = this.map.roads?.paths ?? [];
    const settings = trafficSettings(this.map.traffic, paths);
    const roadLanes = this.graph.lanes.filter(l => (l.roadId ?? l.corridor) === id);
    const available = roadLanes.length > 0;
    const laneIds = new Set(roadLanes.map(l => l.id));
    const localCount = (this.fleet ?? []).filter(v => laneIds.has(v.laneId ?? v.pathId)).length;
    el("trafficWeight").disabled = !id || !available;
    if (document.activeElement !== el("trafficWeight")) el("trafficWeight").value = settings.roads[id] ?? 1;
    el("trafficHint").textContent = !id
      ? "Select a road to adjust its share of vehicles."
      : !available
        ? "No drivable lanes on this road."
        : localCount + " vehicle spawns on this road. Set density to 0 to disable.";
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
    this.requestPanelSync();
  }

  update(dt, { runFleet = true, showFlow = true } = {}) {
    if (!this.running && !this.showFlow) {
      if (this.graph) this.invalidate();
      return;
    }
    if (!this.running && this.fleet) this.stopFleet();
    if (!this.showFlow && this.flow) this.clearFlow();
    // Layer masks pause work without changing a requested simulation or its
    // panel state, and avoid building a graph the first time while paused.
    if (!(runFleet && this.running || showFlow && this.showFlow)) return;
    if (!this.graph) {
      const map = this.map = this.readMap();
      const layout = buildIslandStaticLayout({ map });
      this.grid = new StaticColliderGrid(layout.colliders.concat(roadFurnitureColliders(map)), 24);
      this.graph = buildRoadLaneGraph(map, this.grid.all, this.diagnostics);
      this.parked = layout.initialParkedVehicles.filter(car => !isWaterCapableVehicle(getVehicleSpec(car.modelId)));
      const fallbackCount = REGIONS_BY_ID[map.regionId].trafficCount;
      const target = trafficPopulation(this.graph.lanes, map.traffic, map.roads?.paths, fallbackCount);
      this.count = target.population;
      this.trafficSettings = map.traffic ? target.settings : null;
      if (!this.graph.lanes.length) this.status("No drivable lanes on this map.");
    }
    if (showFlow && this.showFlow && !this.flow) {
      this.flow = buildFlow(this.graph, this.map);
      this.scene.add(this.flow);
    } else if (!this.showFlow && this.flow) {
      this.clearFlow();
    }

    if (runFleet && this.running) {
      if (!this.fleet) {
        this.fleet = spawnTrafficFleet(this.count, this.graph, Math.random, this.parked, this.trafficSettings);
        this.onCount(this.fleet.length, this.count);
        this.updatePanelStats();
        if (!this.fleet.length && this.graph.lanes.length) this.status("No free lanes for traffic.");
      }
      const speed = Number(el("trafficSpeed")?.value ?? 1);
      for (let i = 0; i < speed; i++) {
        stepTraffic(this.fleet, this.graph, dt, this.parked, Math.random, this.grid);
      }
      this.renderer.sync(this.fleet, dt * speed, (x, z) => surfaceHeight(x, z, this.map));
    }
    this.syncPanel();
  }
}
