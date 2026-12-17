import * as THREE from "three";
import { surfaceHeight } from "../shared/island-math.js";

function warningCopy({ reason, length }, blockerName) {
  if (reason === "blocked") return ["Object blocks the lane",
    (blockerName || "A solid object") + " is too close to the driving line. Move it farther from the lane."];
  if (reason === "unsupported") return ["Lane leaves land or bridge deck",
    "At least one direction has no road support here. Move the road inland or give it a supported bridge deck."];
  return ["Not enough room for a lane",
    "Only " + Math.max(0, length).toFixed(1) + " m usable; traffic needs at least 6 m. Give the road or its junctions more room."];
}

// A DOM layer keeps the markers sharp and readable even in the pixel render.
export class EditorFlowWarnings {
  constructor(root) {
    this.root = root;
    this.markers = [];
    this.projected = new THREE.Vector3();
  }

  update(diagnostics, map, camera, cameraChanged) {
    const wasHidden = this.root.hidden;
    this.root.hidden = !diagnostics?.length;
    if (this.root.hidden) return;
    if (diagnostics !== this.diagnostics) {
      this.diagnostics = diagnostics;
      this.markers = diagnostics.map((warning, i) => this.makeMarker(warning, i, map));
      this.root.replaceChildren(...this.markers.map(m => m.el));
      cameraChanged = true;
    }
    if (!cameraChanged && !wasHidden) return;
    camera.updateMatrixWorld();
    const width = this.root.clientWidth, height = this.root.clientHeight;
    const occupied = new Set();
    for (const { el, position } of this.markers) {
      const p = this.projected.copy(position).project(camera);
      const x = (p.x + 1) * width / 2, y = (1 - p.y) * height / 2;
      const cell = Math.floor(x / 22) + ":" + Math.floor(y / 22);
      el.hidden = x < 12 || x > width - 12 || y < 12 || y > height - 12
        || Math.abs(p.z) > 1 || occupied.has(cell);
      if (el.hidden) continue;
      occupied.add(cell);
      el.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
      el.classList.toggle("align-left", x > width / 2);
      el.classList.toggle("align-above", y > height / 2);
    }
  }

  makeMarker(warning, index, map) {
    const { x, z, roadName, reason } = warning;
    const blocker = warning.blocker;
    const object = blocker && map.objects?.find(o => !o.deleted && o.name &&
      Math.abs(o.pos?.[0] - blocker.x) < 0.01 && Math.abs(o.pos?.[2] - blocker.z) < 0.01);
    const [title, advice] = warningCopy(warning, object?.name);
    const el = document.createElement("div");
    el.className = "flow-warning";
    el.dataset.reason = reason;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "!";
    button.setAttribute("aria-label", roadName + ": " + title);
    const tooltip = document.createElement("div");
    tooltip.className = "flow-warning-tip";
    tooltip.id = "flow-warning-" + index;
    tooltip.setAttribute("role", "tooltip");
    button.setAttribute("aria-describedby", tooltip.id);
    const heading = document.createElement("strong");
    heading.textContent = title;
    const road = document.createElement("span");
    road.textContent = roadName;
    const detail = document.createElement("span");
    detail.textContent = advice;
    tooltip.append(heading, road, detail);
    el.append(button, tooltip);
    return { el, position: new THREE.Vector3(x, surfaceHeight(x, z, map) + 0.55, z) };
  }
}
