import { surfaceHeight } from "../shared/island-math.js";
import { unpackPedestrian, unpackUnit } from "../shared/police-wire.js";
import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import { batchVehicleBody } from "./static-batches.js";
import { createPoliceSirenRig } from "./police-siren-lights.js";

function cruiser(scene, heavy, id) {
  const model = buildCar(heavy ? "policeSUV" : "policeCruiser", { forwardAxis: "z" });
  batchVehicleBody(model);
  model.sirenRig = createPoliceSirenRig(model, { seed: id });
  scene.add(model.group);
  return model;
}

export class PoliceView {
  constructor(scene, map = null) {
    this.map = map;
    this.scene = scene;
    this.entries = new Map();
    this.units = [];
    this.people = [];
    this.wantedStars = 0;
    this.hud = document.getElementById("pursuit");
    this.stars = document.getElementById("wantedStars");
    this.health = document.getElementById("hudHpFill");
  }

  sync(state, onShot) {
    this.wantedStars = Number(state.stars) || 0;
    this.hud.hidden = !state.stars;
    this.hud.classList.toggle("search", !!state.search);
    this.stars.textContent = state.stars
      ? "\u2605".repeat(state.stars) + "\u2606".repeat(5 - state.stars)
      : "";
    if (this.health) this.health.style.width = state.hp + "%";
    this.last = state.last;
    if (!state.units) return;
    this.units = [];
    this.people = [];
    const seen = new Set();
    const people = state.people.map(unpackPedestrian);
    for (const target of [...state.units.map(unpackUnit), ...people]) {
      seen.add(target.id);
      let entry = this.entries.get(target.id);
      if (!entry) {
        entry = { actor: { ...target }, sinceSync: 0, steerVisual: 0 };
        this.entries.set(target.id, entry);
      }
      const a = entry.actor;
      entry.target = target;
      entry.sinceSync = 0;
      if (!target.car && !target.parked && entry.model) this.dispose(entry);
      if ((target.car || target.parked) && !entry.model) entry.model = cruiser(this.scene, target.heavy, target.id);

      if (target.shot && a.shot !== target.shot) onShot(target);
      Object.assign(a, target, { x: a.x, z: a.z, heading: a.heading, speed: a.speed });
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
    entry.model.sirenRig?.dispose();
    this.scene.remove(entry.model.group);
    entry.model.dispose();
    entry.model = null;
  }

  getActiveSirenRigs() {
    const out = [];
    for (const entry of this.entries.values()) {
      const rig = entry.model?.sirenRig;
      if (!rig?.active) continue;
      const car = entry.actor.parked || entry.actor;
      out.push({ x: car.x, z: car.z, sirenRig: rig });
    }
    return out;
  }

  update(dt, now, camera = null, nightFactor = 0) {
    const step = Math.min(0.06, Math.max(0, dt || 0));
    const posAlpha = 1 - Math.exp(-step * 12);
    const rotAlpha = 1 - Math.exp(-step * 10);
    for (const entry of this.entries.values()) {
      const { actor: a, target: t, model } = entry;
      entry.sinceSync = Math.min(0.18, (entry.sinceSync || 0) + step);
      let predX = t.x;
      let predZ = t.z;
      if (t.car && !t.block && Math.abs(t.speed || 0) > 0.1) {
        predX += Math.sin(t.heading) * t.speed * entry.sinceSync;
        predZ += Math.cos(t.heading) * t.speed * entry.sinceSync;
      }
      const diff = Math.atan2(Math.sin(t.heading - a.heading), Math.cos(t.heading - a.heading));
      if (Math.hypot(predX - a.x, predZ - a.z) > 14) {
        a.x = predX;
        a.z = predZ;
        a.heading = t.heading;
        a.speed = t.speed || 0;
      } else {
        a.x += (predX - a.x) * posAlpha;
        a.z += (predZ - a.z) * posAlpha;
        a.heading += diff * rotAlpha;
        a.speed = (a.speed || 0) + ((t.speed || 0) - (a.speed || 0)) * posAlpha;
      }
      if (!model) continue;
      const car = a.parked || a;
      // Keep prediction, wheel spin and steering continuous across a visit.
      if (this.scene.visible) {
        model.group.position.set(car.x, surfaceHeight(car.x,car.z,this.map) + 0.06, car.z);
        model.group.rotation.y = car.heading;
      }
      const wheels = model.wheels || model.group.userData?.wheels;
      if (wheels?.length) {
        const wheelSpeed = a.parked ? 0 : a.speed || 0;
        const targetSteer =
          a.parked || Math.abs(wheelSpeed) < 0.3 ? 0 : Math.max(-1, Math.min(1, diff * 2.2));
        entry.steerVisual = (entry.steerVisual || 0) + (targetSteer - (entry.steerVisual || 0)) * Math.min(1, step * 10);
        for (let i = 0; i < wheels.length; i++) {
          const w = wheels[i];
          if (!w) continue;
          if (w.isFront && w.pivot) w.pivot.rotation.y = entry.steerVisual * 0.38;
          if (w.mesh) w.mesh.rotation.z -= (wheelSpeed * step) / Math.max(0.12, w.radius || 0.24);
        }
      }
      if (this.scene.visible) model.sirenRig?.update(true, now * 0.001, camera, nightFactor);
    }
  }
}
