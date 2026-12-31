import { padHeight } from "./ground-pads.js";
import { poolSwimmerY, poolWalkingY } from "../shared/pool-depth.js";
import * as THREE from "three";
import { buildNpc, NPC_PRESETS_BY_ID } from "../npcs3d/index.js";
import { resolveLookConfig } from "../shared/player-look.js";
import { PLAYER_MODE } from "../shared/protocol.js";
import { surfaceHeight, isOnPier, boatRampSurfaceHeight } from "../shared/island-math.js";
import { createNameTag } from "./nametag.js";
import {
  computeSeatedRiderWorldTransform,
  getSeatedRiderPose,
  isSeatedOpenVehicle,
} from "./seated-rider.js";

function disposeEntry(entry) {
  entry.tag?.userData.dispose?.();
  entry.npc?.dispose?.();
}

function shortestAngleDiff(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Renders other connected players completely decoupled from vehicles:
 * - When mode === "foot": renders their chosen animated 3D NPC mesh + nametag.
 * - When mode === "vehicle": hides the standing NPC and floats the nametag above the driven car.
 */
export class RemotePlayersManager {
  constructor(scene, map = null) {
    this.scene = scene;
    this.map = map;
    this.group = new THREE.Group();
    this.group.name = "RemotePlayers";
    this.scene.add(this.group);
    this.metaByNetId = new Map(); // netId -> { n, id, username, level, avatar, playerMesh }
    this.players = new Map(); // netId -> render entry
  }

  applyMetaList(metaList = []) {
    for (let i = 0; i < metaList.length; i++) {
      const m = metaList[i];
      if (!m || !m.n) continue;
      this.metaByNetId.set(m.n, m);
      const entry = this.players.get(m.n);
      if (
        entry &&
        (entry.playerMesh !== m.playerMesh || entry.username !== m.username || entry.level !== m.level || entry.title !== m.title)
      ) {
        this._rebuildEntry(entry, m);
      }
    }
  }

  _buildVisuals(meta) {
    const root = new THREE.Group();
    let npc = null;
    try {
      npc = buildNpc(resolveLookConfig(meta?.playerMesh, NPC_PRESETS_BY_ID) || "jason_coastal");
      npc.setPose?.("idle", 0);
      root.add(npc.group);
    } catch {
      npc = null;
    }
    const tag = createNameTag(meta?.username || "Driver", { level: meta?.level ?? 1, title: meta?.title ?? null, y: 1.75 });
    root.add(tag);
    return { root, npc, tag };
  }

  _rebuildEntry(entry, meta) {
    this.group.remove(entry.root);
    disposeEntry(entry);
    const { root, npc, tag } = this._buildVisuals(meta);
    root.position.set(entry.x, 0, entry.z);
    if (npc) npc.group.rotation.y = entry.heading;
    this.group.add(root);
    entry.root = root;
    entry.npc = npc;
    entry.tag = tag;
    entry.username = meta?.username || "Driver";
    entry.level = meta?.level ?? 1;
    entry.title = meta?.title ?? null;
    entry.playerMesh = meta?.playerMesh || null;
  }

  applySnapshot(playersList = []) {
    const seen = new Set();

    for (let i = 0; i < playersList.length; i++) {
      const p = playersList[i];
      const netId = p.n;
      seen.add(netId);
      const meta = this.metaByNetId.get(netId) || {
        n: netId,
        id: p.id,
        username: "Player",
        level: 1,
        playerMesh: null,
      };
      let entry = this.players.get(netId);

      if (!entry) {
        const { root, npc, tag } = this._buildVisuals(meta);
        root.position.set(p.x, 0, p.z);
        if (npc) npc.group.rotation.y = p.h;
        this.group.add(root);

        entry = {
          netId,
          id: p.id || meta.id,
          username: meta.username,
          level: meta.level,
          playerMesh: meta.playerMesh,
          root,
          npc,
          tag,
          mode: p.m || PLAYER_MODE.ON_FOOT,
          vehicleId: p.v || 0,
          prevVehicleId: p.v || 0,
          animState: p.a || "idle",
          animPhase: 0,
          x: p.x,
          z: p.z,
          elevY: p.y || 0,
          heading: p.h,
          targetX: p.x,
          targetZ: p.z,
          targetElevY: p.y || 0,
          targetHeading: p.h,
        };
        this.players.set(netId, entry);
      } else {
        entry.mode = p.m || PLAYER_MODE.ON_FOOT;
        entry.vehicleId = p.v || 0;
        if (p.a === "falling" && entry.animState !== "falling") entry.elevY = p.y || 0;
        entry.animState = p.a || "idle";
        entry.targetX = p.x;
        entry.targetZ = p.z;
        entry.targetElevY = p.y || 0;
        entry.targetHeading = p.h;
      }
    }

    for (const [netId, entry] of this.players.entries()) {
      if (!seen.has(netId)) {
        this.group.remove(entry.root);
        disposeEntry(entry);
        this.players.delete(netId);
      }
    }
  }

  update(dt, getVehiclePos = null) {
    const alpha = Math.min(1, dt * 14);
    for (const entry of this.players.values()) {
      const inVehicle = entry.mode === PLAYER_MODE.IN_VEHICLE;
      const curVehId = inVehicle ? (entry.vehicleId || 0) : 0;
      if (curVehId !== (entry.prevVehicleId || 0) && getVehiclePos) {
        const changedId = curVehId || entry.prevVehicleId;
        const changedVeh = changedId ? getVehiclePos(changedId) : null;
        changedVeh?.pulseDriverDoorExit?.();
        entry.prevVehicleId = curVehId;
      }

      let seatedVehicle = null;
      if (inVehicle && entry.vehicleId && getVehiclePos) {
        const vp = getVehiclePos(entry.vehicleId);
        if (vp) {
          entry.x = vp.x;
          entry.z = vp.z;
          entry.heading = vp.heading;
          if (isSeatedOpenVehicle(vp)) {
            seatedVehicle = vp;
          }
        } else {
          entry.x += (entry.targetX - entry.x) * alpha;
          entry.z += (entry.targetZ - entry.z) * alpha;
        }
      } else {
        const dist = Math.hypot(entry.targetX - entry.x, entry.targetZ - entry.z);
        if (dist > 12) {
          entry.x = entry.targetX;
          entry.z = entry.targetZ;
          entry.elevY = entry.targetElevY || 0;
          entry.heading = entry.targetHeading;
        } else {
          entry.x += (entry.targetX - entry.x) * alpha;
          entry.z += (entry.targetZ - entry.z) * alpha;
          entry.heading += shortestAngleDiff(entry.heading, entry.targetHeading) * alpha;
        }
      }

      const isSwimming =
        entry.mode === PLAYER_MODE.SWIMMING ||
        entry.animState === "swim" ||
        entry.animState === "swim_idle";
      const seatedTransform = seatedVehicle ? computeSeatedRiderWorldTransform(seatedVehicle) : null;
      if (seatedTransform) {
        entry.root.position.copy(seatedTransform.position);
        entry.root.rotation.order = "YXZ";
        entry.root.rotation.set(seatedTransform.pitch, seatedTransform.heading, seatedTransform.roll);

        if (entry.npc) {
          entry.npc.group.visible = true;
          entry.npc.group.rotation.set(0, 0, 0);
          const pose = getSeatedRiderPose(
            seatedVehicle,
            seatedVehicle.speed || 0,
            seatedVehicle.suspension?.steerVisual || 0
          );
          const rate = pose.isIdle ? 1.8 : 3.2 + Math.min(4.0, pose.speed * 0.14);
          entry.animPhase = (entry.animPhase + dt * rate) % (Math.PI * 2);
          entry.npc.setPose?.(pose.state, entry.animPhase, pose);
        }

        if (entry.tag) {
          entry.tag.position.y = seatedTransform.tagOffsetY;
        }
        continue;
      }

      if (!inVehicle) {
        entry.elevY = (entry.elevY || 0) + ((entry.targetElevY || 0) - (entry.elevY || 0)) * alpha;
      } else {
        entry.elevY = 0;
      }
      const elev = !inVehicle ? (entry.elevY || 0) : 0;
      const targetY = elev > 0.01
        ? (surfaceHeight(entry.x, entry.z, this.map) || 0) + elev
        : !inVehicle && isSwimming ? (poolSwimmerY(entry.x,entry.z,this.map) ?? -1.70) :
          (!inVehicle ? poolWalkingY(entry.x,entry.z,this.map) : null) ??
          boatRampSurfaceHeight(entry.x,entry.z,this.map) ??
          (Math.max(surfaceHeight(entry.x, entry.z, this.map) || 0, inVehicle ? 0 : padHeight(this.map, entry.x, entry.z)) || (isOnPier(entry.x, entry.z, 0.7, this.map) ? -0.06 : 0));
      entry.root.position.set(entry.x, targetY, entry.z);
      entry.root.rotation.set(0, 0, 0);

      if (entry.npc) {
        entry.npc.group.visible = !inVehicle;
        if (!inVehicle) {
          entry.npc.group.rotation.y = entry.heading;
          if (entry.animState === "falling") {
            entry.animPhase += dt * 9;
          } else if (entry.animState === "run") {
            entry.animPhase = (entry.animPhase + dt * 11) % (Math.PI * 2);
          } else if (entry.animState === "walk") {
            entry.animPhase = (entry.animPhase + dt * 9.75) % (Math.PI * 2);
          } else if (entry.animState === "swim") {
            entry.animPhase = (entry.animPhase + dt * 7.2) % (Math.PI * 2);
          } else if (entry.animState === "swim_idle") {
            entry.animPhase = (entry.animPhase + dt * 2.4) % (Math.PI * 2);
          } else {
            entry.animPhase = 0;
          }
          entry.npc.setPose?.(entry.animState, entry.animPhase);
        }
      }

      if (entry.tag) {
        entry.tag.position.y = inVehicle ? 2.45 : isSwimming ? 1.95 : 1.75;
      }
    }
  }

  clear() {
    for (const entry of this.players.values()) {
      this.group.remove(entry.root);
      disposeEntry(entry);
    }
    this.players.clear();
    this.metaByNetId.clear();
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
