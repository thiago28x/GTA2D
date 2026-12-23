import * as THREE from "three";
import { landHeight } from "../shared/island-math.js";
import { ZONE_BY_ID } from "../shared/island-zones.js";
import { plotCorners } from "./road-plots.js";

function drawPlotMeshes(group, plots, map) {
  const fills = new Map(), borders = new Map();
  const append = (m, color, vertices) => {
    if (!m.has(color)) m.set(color, []);
    m.get(color).push(...vertices);
  };
  for (const plot of plots) {
    const free = plot.status === "free";
    const color = free ? ZONE_BY_ID[plot.zoneId]?.color ?? "#52e58c" : "#ef5b5b";
    const [a,b,c,d] = plotCorners(plot,.25).map(([x,z]) => [x,landHeight(x,z,map)+.22,z]);
    if (free) append(fills,color,[...a,...b,...c,...a,...c,...d]);
    append(borders,color,[...a,...b,...b,...c,...c,...d,...d,...a]);
  }
  for (const [color, positions] of fills) {
    const geometry = new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    const mesh = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
      color,transparent:true,opacity:.24,side:THREE.DoubleSide,depthWrite:false,
    }));
    mesh.renderOrder=950;
    group.add(mesh);
  }
  for (const [color, positions] of borders) {
    const geometry = new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    const lines = new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({
      color,transparent:true,opacity:.9,depthTest:false,
    }));
    lines.renderOrder=960;
    group.add(lines);
  }
}

// A preview can pause without running the solver or disposing its last result.
// It never owns the actual population action, which evaluates current inputs.
export class EditorRoadPlotOverlay {
  constructor(group) {
    this.group=group;
    this.key=null;
    this.counts=null;
  }

  clear() {
    for (const mesh of [...this.group.children]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.group.visible=false;
    this.counts=this.key=null;
  }

  sync({ road, map, revision, recordVersion, enabled, paused, resolve }) {
    if (!enabled || !road) {
      if (this.key) this.clear();
      else this.group.visible=false;
      return null;
    }
    if (paused) {
      this.group.visible=false;
      return null;
    }
    const key=this.key;
    if (!key || key.road!==road || key.map!==map || key.revision!==revision || key.recordVersion!==recordVersion) {
      this.clear();
      const { plots,counts }=resolve(road);
      drawPlotMeshes(this.group,plots,map);
      this.counts=counts;
      this.key={road,map,revision,recordVersion};
    }
    this.group.visible=true;
    return this.counts;
  }
}
