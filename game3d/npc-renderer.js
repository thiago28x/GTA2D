import { surfaceHeight } from "../shared/island-math.js";
import { buildWeaponMesh } from "./weapon-models.js";
import * as THREE from "three";
import { renderEjection } from "./ejection.js";
import { buildNpc } from "../npcs3d/builders.js";
import {
  computeSeatedRiderWorldTransform,
  getSeatedRiderPose,
  isSeatedOpenVehicle,
} from "./seated-rider.js";

/**
 * Visual counterpart of shared/npc-manager.js. Keeps one modular 3D pixel-art
 * townsperson mesh per NPC id, updates transform/visibility/pose every frame,
 * and disposes meshes when NPCs leave the simulation.
 */
export class NpcRenderer {
  constructor(scene, map = null) {
    this.map = map;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "NPCs";
    this.scene.add(this.group);
    this.entries = new Map();
  }

  sync(npcs = [], vehicles = []) {
    const seen = new Set();

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (!npc) continue;
      seen.add(npc.id);
      const floor = surfaceHeight(npc.x,npc.z,this.map);

      let entry = this.entries.get(npc.id);
      if (!entry || entry.presetId !== npc.presetId) {
        if (entry) this._remove(entry);
        const built = buildNpc(npc.presetId);
        built.group.position.set(npc.x, floor + 0.04, npc.z);
        built.group.rotation.y = npc.heading;
        this.group.add(built.group);
        entry = { presetId: npc.presetId, built };
        if (npc.armed) {
          entry.sidearm = buildWeaponMesh("pistol");
          built.parts.rightHandMount.add(entry.sidearm.group);
        }
        this.entries.set(npc.id, entry);
      }

      const vehicle = npc.inVehicle ? vehicles.find((v) => v.id === npc.vehicleId) : null;
      const seated = vehicle && isSeatedOpenVehicle(vehicle)
        ? computeSeatedRiderWorldTransform(vehicle)
        : null;
      const visible = !npc.inVehicle || Boolean(seated) || Boolean(npc.ejection);
      entry.seated = Boolean(seated);
      entry.built.group.visible = visible;
      if (visible) {
        if (seated) {
          entry.built.group.position.copy(seated.position);
          entry.built.group.rotation.order = "YXZ";
          entry.built.group.rotation.set(seated.pitch, seated.heading, seated.roll);
          const pose = getSeatedRiderPose(vehicle, vehicle.speed || 0, vehicle.suspension?.steerVisual || 0);
          entry.built.setPose(pose?.state || "sit_speedboat_idle", npc.animPhase || 0, pose || {});
        } else if (npc.ejection) {
          renderEjection(entry.built.group, entry.built, npc.ejection, npc.x, floor + 0.04, npc.z);
        } else if (npc.dead) {
          entry.built.group.position.set(npc.x, floor + 0.24, npc.z);
          entry.built.group.rotation.set(Math.PI * 0.5, npc.heading, 0);
          entry.built.setPose("idle", 0);
        } else {
          entry.built.group.position.set(npc.x, floor + 0.04, npc.z);
          entry.built.group.rotation.set(0, npc.heading, 0);
          entry.built.setPose(npc.pose || "idle", npc.animPhase || 0, npc.armed
            ? { weapon: { holdStyle: "pistol", aimActive: true } } : {});
        }
      }
    }

    for (const [id, entry] of this.entries.entries()) {
      if (!seen.has(id)) {
        this._remove(entry);
        this.entries.delete(id);
      }
    }
  }

  _remove(entry) {
    this.group.remove(entry.built.group);
    entry.sidearm?.group.removeFromParent();
    entry.sidearm?.dispose();
    entry.built.dispose();
  }

  clear() {
    for (const entry of this.entries.values()) this._remove(entry);
    this.entries.clear();
  }
}
