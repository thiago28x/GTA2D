import * as THREE from "three";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { surfaceHeight, OCEAN_SURFACE_Y, isOnLandOrBridge } from "../shared/island-math.js";
import { VEHICLE_STATE } from "../shared/protocol.js";
import { NpcManager } from "../shared/npc-manager.js";
import { pedestrianSettings } from "../shared/pedestrian-settings.js";
import { bindPopulationNumber, populationSettingEdit } from "./editor-population-setting.js";
import { EditorPopulationModels } from "./editor-population-models.js";
import { createPopulationFields } from "./editor-population-panel.js";

const el = id => document.getElementById(id);

// Display the real population, with optional movement, routes and island-scale markers.
export class EditorPedestrians {
  constructor(scene, readMap, save, redraw, readSettings=readMap) {
    this.scene = scene;
    this.redraw=redraw;
    this.readMap = readMap;
    this.readSettings=readSettings;
    this.populationFields=createPopulationFields("ped",pedestrianSettings,{statsId:"pedRoadStats"});
    this.previewPaused=false;this.panelFrame=0;
    this.active = false; this.running=false;
    this.models=new EditorPopulationModels(scene,redraw);
    el("pedRun").onclick=()=>{
      this.running=!this.running;
      el("pedRun").textContent=this.running?"Pause movement":"Play movement";
      this.syncPanel();redraw();
    };
    el("pedTime").onchange=()=>{this.invalidate();redraw();};
    el("pedRoad").onchange = () => this.highlight();
    el("pedLines").onchange = () => { if (this.lines) this.lines.visible = el("pedLines").checked; redraw(); };
    el("pedDots").onchange=()=>{if(this.dots)this.dots.visible=el("pedDots").checked;el("pedDotLegend").hidden=!el("pedDots").checked;redraw();};
    el("pedRestart").onclick = () => {this.invalidate();redraw();};
    for (const id of ["pedSpacing", "pedLimit", "pedWeight"]) {
      const input = el(id);
      bindPopulationNumber(input,()=>{
        if(el("trafficPanel").hidden)return;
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

  get wantsFrame(){return this.active&&(!this.manager||this.visualDirty||this.running&&Number(el("pedSpeed").value)>0);}
  actorPosition(id){
    const a=this.manager?.authoredActors.get("anchor:"+id);
    if(a)return {x:a.x,z:a.z,heading:a.heading,presetId:a.presetId};
    const plan=[...(this.manager?.authoredPlan.people??[]),...(this.manager?.authoredPlan.wildlife??[])].find(s=>s.id==="anchor:"+id);
    return plan?{x:plan.x,z:plan.z,heading:plan.heading,presetId:plan.preset}:null;
  }
  previewActor(id,pos){
    this.dragOverride=pos?{id:"anchor:"+id,...pos}:null;
    this.visualDirty=true;
    this.redraw();
  }

  setActive(active){
    this.active=active;
    el("pedPanel").hidden=!active;
    el("btnPeds").classList.toggle("active",active);
    el("btnPeds").setAttribute("aria-pressed",String(active));
    if(!active){this.dragOverride=null;this.visualDirty=false;this.running=false;el("pedRun").textContent="Play movement";this.invalidate();this.models.hide();}
    else {this.models.group.visible=true;this.syncPanel();}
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
    if((!this.active&&el("trafficPanel").hidden)||this.panelFrame)return;
    this.panelFrame=requestAnimationFrame(()=>{this.panelFrame=0;this.syncPanel();});
  }

  setPreviewPaused(paused){
    if(this.previewPaused===paused)return;
    this.previewPaused=paused;this.requestPanelSync();
  }

  syncPanel(){
    if(this.active)el("pedStats").textContent=this.manager?this.previewStats:"Preparing population…";
    this.syncRoadPanel();
  }

  syncRoadPanel(){
    if(el("trafficPanel").hidden&&!this.active)return;
    const state=this.populationFields.sync(this.readSettings());
    if(!this.manager||this.previewPaused){
      this.populationFields.authoringHint(state,true);
      el("pedRoadStats").textContent="Density settings save with the map.";
    }else this.highlight();
  }

  start() {
    const map = this.map = this.readMap();
    this.models.setMap(map);
    const { colliders } = buildIslandStaticLayout({ map });
    const manager = this.manager = new NpcManager({ map, colliders });
    const people = manager.spawnDefaultPopulation({ drivers: 0 });
    const beaches = manager.spawnBeachPopulation();
    manager.syncNightWorkers(el("pedTime").value==="night");
    const { nodes, sidewalkLength, population } = manager.network;
    const settings = pedestrianSettings(map.pedestrians, map.roads.paths);
    this.populationFields.sync(map,settings);
    this.previewStats="";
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
    const capacity=Math.max(1,manager.npcs.length+manager.wildlife.length+64);
    points.setAttribute("position", new THREE.BufferAttribute(new Float32Array(capacity*3), 3));
    points.setAttribute("color",new THREE.BufferAttribute(new Float32Array(capacity*3),3));
    this.dots = new THREE.Points(points, new THREE.PointsMaterial({ ...overlay, vertexColors:true, size: 3, sizeAttenuation: false }));
    this.dots.frustumCulled = false;
    this.dots.visible = el("pedDots").checked;
    this.dots.renderOrder = 101;
    this.scene.add(this.lines, this.dots);
    this.updateMarkers();
    this.highlight();
  }

  highlight() {
    if(!this.manager||this.previewPaused){this.populationFields.authoringHint(this.populationFields.sync(this.readSettings()),true);el("pedRoadStats").textContent="Density settings save with the map.";return;}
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
    el("pedRoadStats").textContent=this.manager.npcs.filter(n=>n.routineId==="stroll").length+" road pedestrians in the preview";
    el("pedWeight").disabled = !id || !available;
    if (document.activeElement !== el("pedWeight")) el("pedWeight").value = settings.roads[id] ?? 1;
    el("pedHint").textContent = !id ? "Select a road to adjust its share of civilians." :
      !available ? "No usable sidewalk here. Check curb style and obstacles." :
      localCount + " civilian spawns on this road (orange). Set density to 0 to disable.";
  }

  update(dt, fleet) {
    if (!this.active) return;
    if (!this.manager) this.start();
    const speed = this.running&&!this.previewPaused&&!this.dragOverride?Number(el("pedSpeed").value):0;
    // Editor cars are raw traffic data, without the room's vehicle state wrapper.
    const trafficVehicles = fleet?.map(({ id, x, z, speed, heading }) =>
      ({ id, x, z, speed, heading, state: VEHICLE_STATE.TRAFFIC })) ?? [];
    const options = { trafficVehicles };
    for(let i=0;i<speed;i++)this.manager.update(dt,options);
    if(speed>0||this.visualDirty)this.updateMarkers();
  }

  updateMarkers(){
    const manager=this.manager,override=this.dragOverride;
    const actors=[...manager.npcs,...manager.wildlife].map(a=>override&&a.authoredPopulation?.id===override.id?{...a,x:override.x,z:override.z,pose:"idle"}:a);
    if(override&&!actors.some(a=>a.authoredPopulation?.id===override.id)&&override.presetId){
      actors.push({id:"editor-drag:"+override.id,presetId:override.presetId,x:override.x,z:override.z,heading:override.heading??0,pose:"idle",animPhase:0,authoredPopulation:{id:override.id}});
    }
    this.visualDirty=false;
    this.models.sync(actors);
    const g=this.dots.geometry;
    if(g.attributes.position.count<actors.length){
      g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(actors.length*3),3));
      g.setAttribute("color",new THREE.BufferAttribute(new Float32Array(actors.length*3),3));
    }
    const positions=g.attributes.position,colors=g.attributes.color,color=new THREE.Color();
    let authored=0,automatic=0,wild=0;
    actors.forEach((npc,i)=>{
      const animal=npc.presetId?.startsWith("wildlife_");if(animal)wild++;else if(npc.authoredPopulation)authored++;else automatic++;
      color.setHex(animal?0x94e18e:npc.authoredPopulation?0xff9848:0xffde52);
      colors.setXYZ(i,color.r,color.g,color.b);
      const y=animal&&!isOnLandOrBridge(npc.x,npc.z,0,this.map)?OCEAN_SURFACE_Y:surfaceHeight(npc.x,npc.z,this.map);
      positions.setXYZ(i,npc.x,y+.5,npc.z);
    });
    g.setDrawRange(0,actors.length);positions.needsUpdate=colors.needsUpdate=true;
    const {rejected,capped}=manager.authoredPlan;
    const text=actors.length+" active · "+automatic+" automatic · "+authored+" placed · "+wild+" wildlife"+(rejected?" · "+rejected+" blocked sites":"")+(capped?" · "+capped+" capped":"");
    if(text!==this.previewStats){this.previewStats=text;el("pedStats").textContent=text;}
  }
}
