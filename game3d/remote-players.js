import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import { buildNpc } from "../npcs3d/index.js";
import { createNameTag } from "./nametag.js";

function disposeEntry(entry) {
  entry.tag?.userData.dispose?.();
  entry.npc?.dispose?.();
  entry.built.dispose();
}

function shortestAngleDiff(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export class RemotePlayersManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "RemotePlayers";
    this.scene.add(this.group);
    this.players = new Map();
  }

  applySnapshot(playersList = []) {
    const seen = new Set();

    for (let i = 0; i < playersList.length; i++) {
      const p = playersList[i];
      seen.add(p.id);
      let entry = this.players.get(p.id);

      if (!entry || entry.vehicleModel !== p.vehicleModel || entry.playerMesh !== p.playerMesh || entry.level !== p.level || entry.username !== p.username) {
        if (entry) {
          this.group.remove(entry.built.group);
          disposeEntry(entry);
        }
        const built = buildCar(p.vehicleModel, { forwardAxis: "z" });
        built.group.position.set(p.x, 0.04, p.z);
        built.group.rotation.y = p.heading;
        this.group.add(built.group);

        const tag = createNameTag(p.username || "Driver", { level: p.level });
        built.group.add(tag);
        let npc = null;
        if (p.playerMesh) {
          try {
            npc = buildNpc(p.playerMesh);
            npc.group.position.set(2.2, 0, 0);
            npc.setPose?.("idle", 0);
            built.group.add(npc.group);
          } catch {
            npc = null;
          }
        }

        entry = {
          tag,
          npc,
          playerMesh: p.playerMesh,
          level: p.level,
          id: p.id,
          username: p.username,
          vehicleModel: p.vehicleModel,
          built,
          x: p.x,
          z: p.z,
          heading: p.heading,
          targetX: p.x,
          targetZ: p.z,
          targetHeading: p.heading,
        };
        this.players.set(p.id, entry);
      } else {
        entry.username = p.username;
        entry.targetX = p.x;
        entry.targetZ = p.z;
        entry.targetHeading = p.heading;
      }
    }

    for (const [id, entry] of this.players.entries()) {
      if (!seen.has(id)) {
        this.group.remove(entry.built.group);
        disposeEntry(entry);
        this.players.delete(id);
      }
    }
  }

  update(dt) {
    const alpha = Math.min(1, dt * 12);
    for (const entry of this.players.values()) {
      entry.x += (entry.targetX - entry.x) * alpha;
      entry.z += (entry.targetZ - entry.z) * alpha;
      entry.heading += shortestAngleDiff(entry.heading, entry.targetHeading) * alpha;

      entry.built.group.position.set(entry.x, 0.04, entry.z);
      entry.built.group.rotation.y = entry.heading;
    }
  }

  clear() {
    for (const entry of this.players.values()) {
      this.group.remove(entry.built.group);
      disposeEntry(entry);
    }
    this.players.clear();
  }

  getMarkers() {
    const out = [];
    for (const entry of this.players.values()) {
      out.push({
        x: entry.x,
        z: entry.z,
        heading: entry.heading,
        username: entry.username,
      });
    }
    return out;
  }
}
