import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";

/**
 * Visual counterpart of shared/npc-manager.js. Keeps one modular 3D pixel-art
 * townsperson mesh per NPC id, updates transform/visibility/pose every frame,
 * and disposes meshes when NPCs leave the simulation.
 */
export class NpcRenderer {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "NPCs";
    this.scene.add(this.group);
    this.entries = new Map();
  }

  sync(npcs = []) {
    const seen = new Set();

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (!npc) continue;
      seen.add(npc.id);

      let entry = this.entries.get(npc.id);
      if (!entry || entry.presetId !== npc.presetId) {
        if (entry) this._remove(entry);
        const built = buildNpc(npc.presetId);
        built.group.position.set(npc.x, 0.04, npc.z);
        built.group.rotation.y = npc.heading;
        this.group.add(built.group);
        entry = { presetId: npc.presetId, built };
        this.entries.set(npc.id, entry);
      }

      const visible = !npc.inVehicle;
      entry.built.group.visible = visible;
      if (visible) {
        if (npc.dead) {
          entry.built.group.position.set(npc.x, 0.24, npc.z);
          entry.built.group.rotation.set(Math.PI * 0.5, npc.heading, 0);
          entry.built.setPose("idle", 0);
        } else {
          entry.built.group.position.set(npc.x, 0.04, npc.z);
          entry.built.group.rotation.set(0, npc.heading, 0);
          entry.built.setPose(npc.pose || "idle", npc.animPhase || 0);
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
    entry.built.dispose();
  }

  clear() {
    for (const entry of this.entries.values()) this._remove(entry);
    this.entries.clear();
  }
}
