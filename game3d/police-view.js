import { unpackUnit } from "../shared/police-wire.js";
import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import { batchVehicleBody } from "./static-batches.js";

function cruiser(scene, heavy) {
  const model = buildCar(heavy ? "policeSUV" : "policeCruiser", { forwardAxis: "z" });
  batchVehicleBody(model);
  const roof = new THREE.Box3().setFromObject(model.group).max.y;
  model.lights = [0xff2349, 0x318aff].map((color, i) => {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.1, 0.23),
      new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    );
    lamp.position.set(i ? 0.31 : -0.31, roof, 0.06);
    model.group.add(lamp);
    return lamp;
  });
  scene.add(model.group);
  return model;
}

export class PoliceView {
  constructor(scene) {
    this.scene = scene;
    this.entries = new Map();
    this.units = [];
    this.people = [];
    this.hud = document.getElementById("pursuit");
    this.stars = document.getElementById("wantedStars");
    this.status = document.getElementById("wantedStatus");
    this.health = document.getElementById("wantedHealth");
  }

  sync(state, onShot) {
    this.hud.hidden = !state.stars && !state.outcome;
    this.hud.classList.toggle("search", !!state.search);
    this.hud.classList.toggle("danger", state.arrest > 0 || state.hp < 30);
    this.stars.textContent = state.stars
      ? "\u2605".repeat(state.stars) + "\u2606".repeat(5 - state.stars)
      : "";
    this.status.textContent = state.outcome
      ? state.outcome + (state.fine ? "  -$" + state.fine : "")
      : state.arrest
        ? "BREAK FREE  " + Math.round(state.arrest * 100) + "%"
        : state.search
          ? "HIDE  " + Math.ceil(state.search) + "s"
          : state.stars === 1
            ? "LOSE THE COPS"
            : "IN PURSUIT";
    this.health.style.width = state.hp + "%";
    this.health.style.background = state.hp < 30 ? "#ff5868" : "#54e6ad";
    this.last = state.last;
    if (!state.units) return;
    this.units = [];
    this.people = [];
    const seen = new Set();
    const people = state.people.map(
      ([id, x, z, heading, presetId, pose, animPhase, patrol, dead, ejection]) => ({
        id: "town_" + id,
        x,
        z,
        heading,
        presetId,
        pose,
        animPhase,
        ejection,
        dead: !!dead,
        routineId: patrol ? "police_patrol" : "stroll",
      }),
    );
    for (const target of [...state.units.map(unpackUnit), ...people]) {
      seen.add(target.id);
      let entry = this.entries.get(target.id);
      if (!entry) {
        entry = { actor: { ...target } };
        this.entries.set(target.id, entry);
      }
      const a = entry.actor;
      entry.target = target;
      if ((target.car || target.parked) && !entry.model) entry.model = cruiser(this.scene, target.heavy);

      if (target.shot && a.shot !== target.shot) onShot(target);
      Object.assign(a, target, { x: a.x, z: a.z, heading: a.heading });
      if (target.owner) {
        this.units.push(a);
        if (!target.car) {
          a.presetId = target.heavy ? "police_sgt" : "police_officer";
          a.pose = a.speed > 0.2 ? "run" : "idle";
          a.animPhase = a.phase;
          a.armed = true;
        }
      }
      if (!target.car) this.people.push(a);
    }
    for (const [id, entry] of this.entries) {
      if (!seen.has(id)) {
        this.dispose(entry);
        this.entries.delete(id);
      }
    }
  }

  dispose(entry) {
    if (!entry.model) return;
    this.scene.remove(entry.model.group);
    entry.model.dispose();
  }

  update(dt, now) {
    const alpha = 1 - Math.exp(-dt * 17);
    for (const { actor: a, target: t, model } of this.entries.values()) {
      a.x += (t.x - a.x) * alpha;
      a.z += (t.z - a.z) * alpha;
      const diff = t.heading - a.heading;
      a.heading += Math.atan2(Math.sin(diff), Math.cos(diff)) * alpha;
      if (!model) continue;
      const car = a.parked || a;
      model.group.position.set(car.x, 0.06, car.z);
      model.group.rotation.y = car.heading;
      model.lights[0].visible = now % 320 < 160;
      model.lights[1].visible = !model.lights[0].visible;
    }
  }
}
