import { renderNpcFall, clearNpcFall } from "./npc-fall.js";
import { BOAT_OVERBOARD } from "../shared/boat-takeover.js";
import { renderNpcOverboard } from "./npc-overboard.js";
import { isOnLandOrBridge, surfaceHeight } from "../shared/island-math.js";
import { buildWeaponMesh } from "./weapon-models.js";
import * as THREE from "three";
import { renderEjection } from "./ejection.js";
import { buildNpc } from "../npcs3d/builders.js";
import { applyDancePose, dancerTiming } from "./interior-dance.js";
import { padHeight } from "./ground-pads.js";
import { batchNpcBody } from "./static-batches.js";
import {
  computeSeatedRiderWorldTransform,
  getSeatedRiderPose,
  isSeatedOpenVehicle,
} from "./seated-rider.js";

function addSceneryProp(built, type) {
  if (type === "rod") {
    const rod = new THREE.Group();
    const tip = new THREE.Vector3(0, 0.49, 1.88);
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.031, tip.length(), 5),
      new THREE.MeshStandardMaterial({ color: "#614227", roughness: 0.88 }),
    );
    shaft.position.copy(tip).multiplyScalar(0.5);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().normalize());
    rod.add(shaft);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([tip, new THREE.Vector3(0.05, -1.24, 2.7)]),
      new THREE.LineBasicMaterial({ color: "#d8e8c9", transparent: true, opacity: 0.78 }),
    );
    rod.add(line);
    const float = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055),
      new THREE.MeshStandardMaterial({ color: "#e65350", roughness: 0.85 }),
    );
    float.position.set(0.05, -1.24, 2.7);
    rod.add(float);
    built.parts.rightHandMount.add(rod);
    return rod;
  }
  if (type === "board") {
    const gear = new THREE.Group();
    const board = new THREE.Mesh(
      new THREE.SphereGeometry(1, 9, 6),
      new THREE.MeshStandardMaterial({ color: "#f6ce54", roughness: 0.82, flatShading: true }),
    );
    board.scale.set(0.045, 0.38, 1.05);
    gear.add(board);
    for (const z of [-0.16, 0.16]) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.10, 0.68, 0.12),
        new THREE.MeshStandardMaterial({ color: "#2d9a96", roughness: 0.82 }),
      );
      stripe.position.z = z;
      gear.add(stripe);
    }
    gear.position.set(-0.53, 0.86, 0.05);
    gear.rotation.x = -0.12;
    built.group.add(gear);
    return gear;
  }
  return null;
}

/**
 * Visual counterpart of shared/npc-manager.js. Keeps one modular 3D pixel-art
 * townsperson mesh per NPC id, updates transform/visibility/pose every frame,
 * and disposes meshes when NPCs leave the simulation.
 */
export class NpcRenderer {
  constructor(scene, map = null, { onWaterImpact } = {}) {
    this.map = map;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "NPCs";
    this.scene.add(this.group);
    this.entries = new Map();
    this._seenIds = new Set();
    this._vehiclesById = new Map();
    this._overboardVehicleIds = new Set();
    this.onWaterImpact = onWaterImpact;
  }

  sync(npcs = [], vehicles = [], now = performance.now() / 1000) {
    const seen = this._seenIds;
    seen.clear();
    const vehiclesById = this._vehiclesById;
    vehiclesById.clear();
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (v) vehiclesById.set(v.id, v);
    }

    const overboardVehicleIds = this._overboardVehicleIds;
    overboardVehicleIds.clear();
    for (const npc of npcs) {
      if (npc?.ejection?.variant === BOAT_OVERBOARD) overboardVehicleIds.add(npc.ejection.vehicleNetId);
    }
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (!npc) continue;
      seen.add(npc.id);
      const floor = npc.floorY ?? Math.max(surfaceHeight(npc.x, npc.z, this.map),
        npc.dance ? padHeight(this.map,npc.x,npc.z) : -Infinity);

      let entry = this.entries.get(npc.id);
      const newlySeen = !entry || entry.presetId !== npc.presetId;
      if (newlySeen) {
        if (entry) this._remove(entry);
        const dance = npc.dance ? dancerTiming(npc) : null;
        const built = buildNpc(npc.presetId,dance ? {articulated:true} : undefined);
        if (dance) built.group.name = npc.id;
        built.group.position.set(npc.x, floor + 0.04, npc.z);
        built.group.rotation.y = npc.heading;
        this.group.add(built.group);
        entry = { presetId: npc.presetId, built, dance, disposeAtlas: batchNpcBody(built) };
        if (npc.sceneryProp) entry.prop = addSceneryProp(built, npc.sceneryProp);
        if (npc.armed) {
          entry.sidearm = buildWeaponMesh("pistol");
          built.parts.rightHandMount.add(entry.sidearm.group);
        }
        this.entries.set(npc.id, entry);
      }

      if (entry.fall && !npc.dead) clearNpcFall(entry);
      const vehicle = npc.inVehicle ? vehiclesById.get(npc.vehicleId) ?? null : null;
      const seated = vehicle && !overboardVehicleIds.has(vehicle.netId) && isSeatedOpenVehicle(vehicle)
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
        } else if (npc.dead) {
          renderNpcFall(entry, npc, floor, now, newlySeen, isOnLandOrBridge(npc.x, npc.z, 0, this.map), this.map);
        } else if (npc.ejection?.variant === BOAT_OVERBOARD) {
          renderNpcOverboard(entry, npc, now, this.onWaterImpact);
        } else if (npc.ejection) {
          renderEjection(entry.built.group, entry.built, npc.ejection, npc.x, floor + 0.04, npc.z);
          if (npc.ejection.variant === "bike_crash") {
            const { t, cfg } = npc.ejection;
            const p = (t - cfg.dur * cfg.fallSplit) / 0.28;
            if (p > 0 && p < 1) entry.built.group.position.y += 0.12 * 4 * p * (1 - p);
          }
        } else {
          entry.built.group.position.set(npc.x, floor + 0.04, npc.z);
          entry.built.group.rotation.set(0, npc.heading, 0);
          if (entry.dance) {
            entry.built.setPose("idle",npc.animPhase);
            applyDancePose(entry.built.parts,entry.dance,npc.animPhase);
          } else {
            entry.built.setPose(npc.pose || "idle", npc.animPhase || 0, npc.armed
              ? { weapon: { holdStyle: "pistol", aimActive: true } } : {});
          }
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
    clearNpcFall(entry);
    this.group.remove(entry.built.group);
    entry.sidearm?.group.removeFromParent();
    entry.sidearm?.dispose();
    if (entry.prop) {
      entry.prop.traverse((part) => {
        part.geometry?.dispose();
        part.material?.dispose();
      });
      entry.prop.removeFromParent();
    }
    entry.disposeAtlas?.();
    entry.built.dispose();
  }

  clear() {
    for (const entry of this.entries.values()) this._remove(entry);
    this.entries.clear();
  }
}
