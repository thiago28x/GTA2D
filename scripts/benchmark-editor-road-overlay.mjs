// Compare exact authored road overlay data, geometry and CPU update costs.
import fs from "node:fs";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {roadAIAccessRange} from "../shared/road-ai-access.js";
import {sampleRoadCurve} from "../shared/road-network.js";
import {normalizeIslandMap} from "../shared/island-map-schema.js";
registerHooks({resolve(s,c,n){return s==="three"?{url:new URL("../game3d/vendor/three.module.min.js",import.meta.url).href,shortCircuit:true}:n(s,c);}});
const THREE=await import("three");
const {RoadEditorController}=await import("../game3d/editor-roads.js");
const OVERLAY_Y=.34,NODE_Y=.48;
function traceRoad(road, maxStep = 3.5) {
  const spans = [];
  const points = sampleRoadCurve(road.points, road.smooth, maxStep, spans);
  for (let i = 0; i < spans.length; i++) spans[i].end = spans[i + 1]?.start ?? points.length - 1;
  return { road, points, spans };
}

function rebuildReference() {
    if (this.cut) {
      this.cut = null;
      if (this.tool === "cut") this.tool = "select";
    }
    this.cutOverlay.visible = false;
    this.updateNodeHover(null);
    this.highlightSection(this.hoverSectionMesh, null, null);
    this.highlightSection(this.selectedSectionMesh, null, null);
    this.sectionPaths.clear();
    this.closedPaths = [];
    while (this.overlayGroup.children.length > 0) {
      const child = this.overlayGroup.children[0];
      this.overlayGroup.remove(child);
      if (child.geometry && child.geometry !== this.geoNodeBig && child.geometry !== this.geoNodeSmall) {
        child.geometry.dispose();
      }
    }
    this.nodeHandles.length = 0;
    if (!this.active) return;

    const roads = this.getRoads();
    for (const road of roads) {
      const roadSelNodes = this.selectedNodes.get(road.id);
      const hasSelNodes = Boolean(roadSelNodes && roadSelNodes.size > 0);
      const isSel = road.id === this.selectedRoadId || hasSelNodes;
      const trace = traceRoad(road);
      const samples = trace.points;
      if (samples.length >= 2) {
        const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
        for (const [x, z] of samples) {
          bounds.minX = Math.min(bounds.minX, x); bounds.maxX = Math.max(bounds.maxX, x);
          bounds.minZ = Math.min(bounds.minZ, z); bounds.maxZ = Math.max(bounds.maxZ, z);
        }
        this.sectionPaths.set(road.id, { ...trace, bounds });
        // Keep picking the whole road. The editor projects closed paths separately
        // so the dash width and gaps stay readable at every zoom level.
        const access = road.allowVehicles === false && road.allowPedestrians === false
          ? { samples: [], closedSamples: [samples] }
          : roadAIAccessRange(road, samples);
        this.closedPaths.push(...access.closedSamples);
        if (access.samples.length >= 2) {
          const verts = access.samples.map(([x, z]) => new THREE.Vector3(x, OVERLAY_Y + (isSel ? 0.04 : 0), z));
          const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(verts), isSel ? this.matLineSelected : this.matLineIdle);
          line.renderOrder = isSel ? 1000 : 995;
          this.overlayGroup.add(line);
        }
      }

      if (isSel) {
        road.points.forEach(([x, z], idx) => {
          const isActiveNode = Boolean(roadSelNodes?.has(idx)) || (road.id === this.selectedRoadId && idx === this.selectedNodeIndex);
          const m = new THREE.Mesh(
            this.geoNodeBig,
            isActiveNode ? this.matNodeActive : this.matNodeSelectedRoad
          );
          m.position.set(x, NODE_Y + (isActiveNode ? 0.02 : 0), z);
          m.renderOrder = isActiveNode ? 1002 : 1001;
          this.overlayGroup.add(m);
          this.nodeHandles.push({ mesh: m, roadId: road.id, nodeIndex: idx });
        });
      } else if (road.points.length >= 2) {
        // Subtle endpoint dots on unselected roads so snap points are visible
        for (const idx of [0, road.points.length - 1]) {
          const [x, z] = road.points[idx];
          const m = new THREE.Mesh(this.geoNodeSmall, this.matNodeIdleEnd);
          m.position.set(x, NODE_Y - 0.06, z);
          m.renderOrder = 996;
          this.overlayGroup.add(m);
        }
      }
    }

    if (this.tool === "select") this.highlightSection(this.selectedSectionMesh, this.selectedRoadId, this.getSelectedSection());

    // Live drawing preview
    if (this.tool === "draw" && this.drawingPoints.length > 0) {
      const previewPts = this.hoverPoint
        ? [...this.drawingPoints, this.hoverPoint]
        : [...this.drawingPoints];
      const sampled = sampleRoadCurve(previewPts, this.drawOptions.smooth, 3.0);
      if (sampled.length >= 2) {
        const verts = sampled.map(([x, z]) => new THREE.Vector3(x, OVERLAY_Y + 0.08, z));
        const geo = new THREE.BufferGeometry().setFromPoints(verts);
        const line = new THREE.Line(geo, this.matLineDraw);
        line.renderOrder = 1002;
        this.overlayGroup.add(line);
      }
      for (const [x, z] of this.drawingPoints) {
        const dot = new THREE.Mesh(this.geoNodeBig, this.matNodeDraw);
        dot.position.set(x, NODE_Y + 0.04, z);
        dot.renderOrder = 1003;
        this.overlayGroup.add(dot);
      }
    }
  }
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
function state(c){
 const meshes=[];
 c.overlayGroup.traverse(o=>{
  if(!o.isMesh&&!o.isLine)return;
  meshes.push([o.type,o.position.toArray(),o.renderOrder,o.material.color.getHex(),o.material.opacity,Array.from(o.geometry.attributes.position.array)]);
 });
 return {meshes,paths:[...c.sectionPaths],closed:c.closedPaths,handles:c.nodeHandles.map(h=>[h.roadId,h.nodeIndex,h.mesh.position.toArray()])};
}
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
 const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
 const roads=map.roads.paths,selected=roads[0],scene=new THREE.Scene();
 const opts={scene,getRoads:()=>roads,getCamera:()=>null};
 const a=new RoadEditorController(opts),b=new RoadEditorController(opts);b.rebuildOverlay=rebuildReference;
 for(const c of [a,b]){c.active=true;c.selectedRoadId=selected.id;c.selectedNodeIndex=0;c.rebuildOverlay();}
 assert.deepEqual(state(a),state(b));
 const unchanged=roads.at(-1),cached=a.roadOverlayEntries.get(unchanged.id),initial=a.roadOverlayEntries.get(selected.id),full=[],fast=[];
 let released=0;initial.children.find(o=>o.isLine)?.geometry.addEventListener("dispose",()=>released++);
 for(let i=0;i<24;i++){
  selected.points[0][0]+=.125;
  for(const c of i%2?[a,b]:[b,a]){const t=performance.now();c.rebuildOverlay();(c===a?fast:full).push(performance.now()-t);}
  assert.deepEqual(state(a),state(b));
  assert.equal(a.roadOverlayEntries.get(unchanged.id),cached);
 }
 if(initial.children.some(o=>o.isLine))assert.equal(released,1);
 // In-place closure, selection and smoothness updates reproduce the original.
 selected.aiClosedStart=selected.points[1]?.slice();selected.allowVehicles=false;selected.allowPedestrians=false;selected.smooth=!selected.smooth;
 for(const c of [a,b]){c.selectedRoadId=roads.at(-1).id;c.selectedNodeIndex=-1;c.rebuildOverlay();}
 assert.deepEqual(state(a),state(b));
 // Draw hover should not dispose any static line buffers.
 for(const c of [a,b]){c.tool="draw";c.drawingPoints=[[1,2],[20,23]];c.hoverPoint=[25,25];c.rebuildOverlay();}
 assert.deepEqual(state(a),state(b));
 const drawA=[],drawB=[],staticEntries=[...a.roadOverlayEntries.values()];
 for(let j=0;j<30;j++){
  const hover=[25+j*.25,25-j*.125];
  for(const c of j%2?[a,b]:[b,a]){c.hoverPoint=hover;const t=performance.now();if(c===a)c.rebuildDrawingOverlay();else c.rebuildOverlay();(c===a?drawA:drawB).push(performance.now()-t);}
  assert.deepEqual(state(a),state(b));
 }
 assert.deepEqual([...a.roadOverlayEntries.values()],staticEntries);
 const last=roads.pop();
 a.rebuildOverlay();b.rebuildOverlay();assert.deepEqual(state(a),state(b));assert.equal(a.roadOverlayEntries.has(last.id),false);
 a.active=b.active=false;a.rebuildOverlay();b.rebuildOverlay();assert.deepEqual(state(a),state(b));assert.equal(a.roadOverlayEntries.size,0);
 console.log(JSON.stringify({name,roads:roads.length+1,fullDragMedianMs:+median(full).toFixed(3),incrementalDragMedianMs:+median(fast).toFixed(3),fullHoverMedianMs:+median(drawB).toFixed(3),incrementalHoverMedianMs:+median(drawA).toFixed(3),exact:true}));
}
