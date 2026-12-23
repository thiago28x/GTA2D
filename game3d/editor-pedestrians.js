import * as THREE from "three";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { surfaceHeight } from "../shared/island-math.js";
import { VEHICLE_STATE } from "../shared/protocol.js";
import { NpcManager } from "../shared/npc-manager.js";
import { pedestrianSettings } from "../shared/pedestrian-settings.js";
import { bindPopulationNumber, populationSettingEdit } from "./editor-population-setting.js";
import { createPopulationFields } from "./editor-population-panel.js";

const el = id => document.getElementById(id);

// Run the room's pedestrian simulation with inexpensive markers visible at island scale.
export class EditorPedestrians {
  constructor(scene, readMap, save, redraw, readSettings=readMap) {
    this.scene = scene;
    this.readMap = readMap;
    this.readSettings=readSettings;
    this.populationFields=createPopulationFields("ped",pedestrianSettings);
    this.previewPaused=false;this.panelFrame=0;
    this.active = false;
    const toggle = el("btnPeds");
    toggle.onclick = () => {
      this.active = !this.active;
      el("pedPanel").hidden = !this.active;
      toggle.classList.toggle("active", this.active);
      toggle.setAttribute("aria-pressed", String(this.active));
      if (!this.active) this.invalidate();
      else this.syncPanel();
      redraw();
    };
    el("pedClose").onclick = () => toggle.click();
    el("pedRoad").onchange = () => this.highlight();
    el("pedLines").onchange = () => { if (this.lines) this.lines.visible = el("pedLines").checked; };
    el("pedRestart").onclick = () => this.invalidate();
    for (const id of ["pedSpacing", "pedLimit", "pedWeight"]) {
      const input = el(id);
      bindPopulationNumber(input,()=>{
        if(!this.active)return;
        const map=this.readSettings(),paths=map.roads?.paths??[];
        const field=id==="pedWeight"?"weight":id==="pedSpacing"?"spacing":"limit";
        const result=populationSettingEdit(pedestrianSettings,map.pedestrians,paths,field,input.valueAsNumber,el("pedRoad").value);
        input.value=result.value;
        if(!result.changed)return;
        save(result.settings);
        this.invalidate();
        redraw();
      });
    }
  }

  invalidate() {
    for (const mesh of [this.lines, this.dots]) {
      if (!mesh) continue;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.manager = this.lines = this.dots = null;
    this.requestPanelSync();
  }

  requestPanelSync(){
    if(!this.active||this.panelFrame)return;
    this.panelFrame=requestAnimationFrame(()=>{this.panelFrame=0;this.syncPanel();});
  }

  setPreviewPaused(paused){
    if(this.previewPaused===paused)return;
    this.previewPaused=paused;this.requestPanelSync();
  }

  syncPanel(){
    if(!this.active)return;
    const state=this.populationFields.sync(this.readSettings());
    if(!this.manager||this.previewPaused)this.populationFields.authoringHint(state,this.previewPaused);
    else {
      el("pedStats").textContent=this.previewStats;
      this.highlight();
    }
  }

  start() {
    const map = this.map = this.readMap();
    const { colliders } = buildIslandStaticLayout({ map });
    const manager = this.manager = new NpcManager({ map, colliders });
    const people = manager.spawnDefaultPopulation({ drivers: 0 });
    const streetCount = people.length;
    const beaches = manager.spawnBeachPopulation();
    const { nodes, sidewalkLength, population } = manager.network;
    const settings = pedestrianSettings(map.pedestrians, map.roads.paths);
    this.populationFields.sync(map,settings);
    const count = people.filter(n => n.routineId === "stroll").length;
    this.previewStats=el("pedStats").textContent = count + " civilians · " + (streetCount - count) + " patrols · " +
      (people.length - streetCount) + " beach · " +
      (sidewalkLength / 1000).toFixed(1) + " km" + (population === settings.limit ? " · At limit" : "");

    const vertices = [];
    this.segments = [];
    for (const a of nodes) {
      for (const { to } of manager.network.getNeighbors(a.id)) {
        if (to <= a.id) continue;
        for (const n of [a, nodes[to]]) vertices.push(n.x, surfaceHeight(n.x, n.z, map) + 0.15, n.z);
        this.segments.push(a.roadId);
      }
    }
    for (const route of beaches) {
      for (let i = 1; i < route.length; i++) {
        for (const n of [route[i - 1], route[i]]) vertices.push(n.x, surfaceHeight(n.x, n.z, map) + 0.15, n.z);
        this.segments.push(null);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(vertices.length), 3));
    const overlay = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false };
    this.lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ ...overlay, vertexColors: true, opacity: 0.85 }));
    this.lines.visible = el("pedLines").checked;
    this.lines.renderOrder = 100;
    const points = new THREE.BufferGeometry();
    points.setAttribute("position", new THREE.BufferAttribute(new Float32Array(people.length * 3), 3));
    this.dots = new THREE.Points(points, new THREE.PointsMaterial({ ...overlay, color: 0xffde52, size: 5, sizeAttenuation: false }));
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 101;
    this.scene.add(this.lines, this.dots);
    this.highlight();
  }

  highlight() {
    if(!this.manager||this.previewPaused){this.populationFields.authoringHint(this.populationFields.sync(this.readSettings()),this.previewPaused);return;}
    const id = el("pedRoad").value;
    const settings = pedestrianSettings(this.map.pedestrians, this.map.roads.paths);
    const colors = this.lines.geometry.attributes.color;
    const color = new THREE.Color();
    this.segments.forEach((road, i) => {
      color.setHex(road === null ? 0xff98c8 : id && id === road ? 0xff784a : settings.roads[road] === 0 ? 0x89929c : 0x42ffe0);
      for (const j of [2 * i, 2 * i + 1]) colors.setXYZ(j, color.r, color.g, color.b);
    });
    colors.needsUpdate = true;
    const available = this.segments.includes(id);
    const localCount = this.manager.npcs.filter(n => n.routineId === "stroll" &&
      this.manager.network.nodes[n.routineState.currentNodeId]?.roadId === id).length;
    el("pedWeight").disabled = !id || !available;
    if (document.activeElement !== el("pedWeight")) el("pedWeight").value = settings.roads[id] ?? 1;
    el("pedHint").textContent = !id ? "Select a road to adjust its share of civilians." :
      !available ? "No usable sidewalk here. Check curb style and obstacles." :
      localCount + " civilian spawns on this road (orange). Set density to 0 to disable.";
  }

  update(dt, fleet) {
    if (!this.active) return;
    if (!this.manager) this.start();
    const speed = Number(el("pedSpeed").value);
    // Editor cars are raw traffic data, without the room's vehicle state wrapper.
    const trafficVehicles = fleet?.map(({ id, x, z, speed, heading }) =>
      ({ id, x, z, speed, heading, state: VEHICLE_STATE.TRAFFIC })) ?? [];
    const options = { trafficVehicles };
    for (let i = 0; i < speed; i++) this.manager.update(dt, options);
    const positions = this.dots.geometry.attributes.position;
    this.manager.npcs.forEach(({ x, z }, i) => positions.setXYZ(i, x, surfaceHeight(x, z, this.map) + 0.5, z));
    positions.needsUpdate = true;
  }
}
