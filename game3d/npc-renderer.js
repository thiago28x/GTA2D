import { renderNpcFall, clearNpcFall } from "./npc-fall.js";
import { activeCompanionEmote, companionEmote } from "./companion-emotes.js";
import { fitCompanionSeat } from "../cars3d/passenger-seat.js";
import { COMPANION_PICKUP, companionBoardingPoint, companionPassengerDoor, companionProfile, isRooflessCompanionCar } from "../shared/companions.js";
import { createNameTag } from "./nametag.js";
import { CAR_SPECS } from "../cars3d/builders.js";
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

const passengerPoint = new THREE.Vector3();
const passengerFits = new WeakMap();
function passengerTransform(vehicle) {
  if (!passengerFits.has(vehicle)) {
    passengerFits.set(vehicle, fitCompanionSeat(vehicle.carId, CAR_SPECS[vehicle.carId], vehicle.group.userData.carMeta));
  }
  const seat = passengerFits.get(vehicle);
  if (!seat) return null;
  vehicle.group.updateMatrixWorld(true);
  if (vehicle.bodyGroup) vehicle.bodyGroup.localToWorld(passengerPoint.set(seat.x,seat.y,seat.z));
  else vehicle.group.localToWorld(passengerPoint.set(-seat.z,seat.y,seat.x));
  return {position:passengerPoint,heading:vehicle.heading,pitch:-(vehicle.suspension?.pitch||0),roll:-(vehicle.suspension?.roll||0)};
}

function aimPassengerDoor(vehicle, target) {
  for (const door of vehicle.doors ?? []) {
    if (door.side === 1) door.target = target;
  }
  for (const door of vehicle.closeupModel?.doors ?? []) {
    if (door.side === 1) door.target = target;
  }
}

const HEART_COLORS = ["#ff4f8b", "#ff7aa8", "#ff2f73"];
const HEART_SPAWN_INTERVAL = 0.34;
const HEART_LIFE_SECONDS = 1.35;

function createHeartTexture() {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const rows = [
    "................",
    "....ooo..ooo....",
    "...oxxxooxxxo...",
    "..oxxxxxxxxxxo..",
    "..oxxxxxxxxxxo..",
    "..oxxxxxxxxxxo..",
    "...oxxxxxxxxo...",
    "....oxxxxxxo....",
    ".....oxxxxo.....",
    "......oxxo......",
    ".......oo.......",
  ];
  const offsetY = 2;
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === "o") {
        ctx.fillStyle = "#272136";
        ctx.fillRect(x, y + offsetY, 1, 1);
      } else if (ch === "x") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, y + offsetY, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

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
    this._openPassengerDoors = new Set();
    this._enteringPassengerDoors = new Set();
    this._hearts = [];
    this._heartTex = createHeartTexture();
    this._lastSyncTime = null;
    this.onWaterImpact = onWaterImpact;
  }

  _spawnHeart(x, y, z, now) {
    if (!this._heartTex) return;
    const color = HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)];
    const mat = new THREE.SpriteMaterial({
      map: this._heartTex,
      color,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const ox = (Math.random() - 0.5) * 0.44;
    const oz = (Math.random() - 0.5) * 0.34;
    sprite.position.set(x + ox, y + 1.9 + Math.random() * 0.16, z + oz);
    sprite.scale.set(0.28, 0.28, 1);
    this.group.add(sprite);
    this._hearts.push({
      sprite,
      mat,
      baseX: sprite.position.x,
      birth: now,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 0.08 + Math.random() * 0.08,
    });
  }

  _updateHearts(now, dt) {
    for (let i = this._hearts.length - 1; i >= 0; i--) {
      const h = this._hearts[i];
      const age = now - h.birth;
      if (age >= HEART_LIFE_SECONDS) {
        this.group.remove(h.sprite);
        h.mat.dispose();
        this._hearts.splice(i, 1);
        continue;
      }
      const t = age / HEART_LIFE_SECONDS;
      h.sprite.position.y += dt * 0.85;
      h.sprite.position.x = h.baseX + Math.sin(age * 4.5 + h.swayPhase) * h.swayAmp;
      const pop = t < 0.2 ? 0.65 + (t / 0.2) * 0.55 : 1.2 - (t - 0.2) * 0.25;
      const s = 0.28 * pop;
      h.sprite.scale.set(s, s, 1);
      h.mat.opacity = t < 0.55 ? 0.96 : Math.max(0, 0.96 * (1 - (t - 0.55) / 0.45));
    }
  }

  playCompanionEmote(id,clip,delay=0) {
    const entry=this.entries.get("town_"+id);
    if(entry?.articulated)entry.socialEmote=companionEmote(clip,performance.now()/1000,delay);
  }

  sync(npcs = [], vehicles = [], now = performance.now() / 1000) {
    const dt = this._lastSyncTime == null ? 0 : Math.min(0.1, Math.max(0, now - this._lastSyncTime));
    this._lastSyncTime = now;
    const openingDoors = this._enteringPassengerDoors;
    openingDoors.clear();
    const seen = this._seenIds;
    seen.clear();
    const vehiclesById = this._vehiclesById;
    vehiclesById.clear();
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v) continue;
      vehiclesById.set(v.id, v);
      // Network passengers carry the numeric netId, unlike ambient driver IDs.
      if (v.netId != null) vehiclesById.set(v.netId, v);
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
      const articulated = Boolean(npc.dance || npc.companionBusy || (npc.companionId && npc.inVehicle));
      const newlySeen = !entry || entry.presetId !== npc.presetId;
      if (newlySeen || entry.articulated !== articulated) {
        if (entry) this._remove(entry);
        const dance = npc.dance ? dancerTiming(npc) : null;
        const built = buildNpc(npc.presetId,articulated ? {articulated:true} : undefined);
        if (dance) built.group.name = npc.id;
        built.group.position.set(npc.x, floor + 0.04, npc.z);
        built.group.rotation.y = npc.heading;
        this.group.add(built.group);
        entry = { presetId: npc.presetId, built, dance, articulated, disposeAtlas: batchNpcBody(built) };
        if (npc.sceneryProp) entry.prop = addSceneryProp(built, npc.sceneryProp);
        if (npc.armed) {
          entry.sidearm = buildWeaponMesh("pistol");
          built.parts.rightHandMount.add(entry.sidearm.group);
        }
        this.entries.set(npc.id, entry);
      }

      if (entry.fall && !npc.dead) clearNpcFall(entry);
      const vehicle = npc.inVehicle ? vehiclesById.get(npc.vehicleId) ?? null : null;
      const seated = vehicle && !overboardVehicleIds.has(vehicle.netId)
        ? (npc.companionId ? (isRooflessCompanionCar(vehicle) ? passengerTransform(vehicle) : null)
          : isSeatedOpenVehicle(vehicle) ? computeSeatedRiderWorldTransform(vehicle) : null)
        : null;
      const boardingVehicle = npc.companionBoarding && vehiclesById.get(npc.companionBoarding[0]);
      const boardingSeat = boardingVehicle && passengerTransform(boardingVehicle);
      if (!boardingSeat) entry.boardT = undefined;
      const visible = !npc.inVehicle || Boolean(seated) || Boolean(npc.ejection);
      entry.seated = Boolean(seated);
      entry.built.group.visible = visible;
      const partyName = npc.companionBusy && !npc.dead
        ? npc.companionName || companionProfile(npc.companionId)?.name : null;
      if (partyName !== entry.tagName) {
        entry.tag?.userData.dispose();
        entry.tag?.removeFromParent();
        entry.tag = partyName ? createNameTag(partyName,{y:1.75,maxDist:16}) : null;
        if (entry.tag) entry.built.group.add(entry.tag);
        entry.tagName = partyName;
      }
      // On-foot companions are labelled; don't stack two names above the same car.
      if (entry.tag) entry.tag.visible = visible && !seated && !boardingSeat;
      if (visible) {
        if (seated) {
          entry.built.group.position.copy(seated.position);
          entry.built.group.rotation.order = "YXZ";
          entry.built.group.rotation.set(seated.pitch, seated.heading, seated.roll);
          const pose = getSeatedRiderPose(vehicle, vehicle.speed || 0, vehicle.suspension?.steerVisual || 0);
          entry.built.setPose(npc.companionId ? "sit_companion" : pose?.state || "sit_speedboat_idle", npc.animPhase || 0, pose || {});
        } else if (boardingSeat && !npc.dead) {
          // Keep the NPC visible while she ducks and moves in from the
          // passenger door. Predict only this brief cosmetic transition.
          const syncedT = npc.companionBoarding[1];
          const t = entry.boardT = Math.min(1,Math.max(syncedT,
            (entry.boardT ?? syncedT)+dt*1000/COMPANION_PICKUP.seatMs));
          const step = Math.max(0,(t-.12)/.88);
          const slide = step*step*(3-2*step);
          const facing = Math.PI/2*(1-slide);
          const doorSpec = companionPassengerDoor(boardingVehicle);
          const door = companionBoardingPoint(boardingVehicle,doorSpec);
          const ground = surfaceHeight(door.x,door.z,this.map)+.04;
          const to = boardingSeat.position;
          entry.built.group.position.set(door.x+(to.x-door.x)*slide,ground+(to.y-ground)*slide,door.z+(to.z-door.z)*slide);
          entry.built.group.rotation.order = "YXZ";
          entry.built.group.rotation.set(boardingSeat.pitch*slide,boardingSeat.heading+facing,boardingSeat.roll*slide);
          entry.built.setPose("sit_companion",npc.animPhase || 0,{boarding:Math.min(1,t*1.4)});
          // Enclosed cabins never show their occupants. Hide the mesh just
          // before it crosses the sill, but keep the door transition running.
          const side = doorSpec.side + ((door.x-to.x)*Math.cos(boardingVehicle.heading) +
            (to.z-door.z)*Math.sin(boardingVehicle.heading))*slide;
          if (!isRooflessCompanionCar(boardingVehicle) && side <= doorSpec.side-.22)
            entry.built.group.visible = false;
          openingDoors.add(boardingVehicle);
          aimPassengerDoor(boardingVehicle,t<.88?1:0);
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
          if (npc.companionBusy && npc.pose!=="walk" && activeCompanionEmote(entry.socialEmote,now,entry.built)) {
            // The emote is private, transient and never overrides locomotion or a fall.
          } else if (entry.dance) {
            entry.built.setPose("idle",npc.animPhase);
            applyDancePose(entry.built.parts,entry.dance,npc.animPhase);
          } else {
            entry.built.setPose(npc.pose || "idle", npc.animPhase || 0, npc.armed
              ? { weapon: { holdStyle: "pistol", aimActive: true } } : {});
            // Emit floating heart particles only while actively interacting (beckoning).
            if (npc.pose === "beckon" && now >= (entry.nextHeartAt || 0)) {
              this._spawnHeart(npc.x, floor, npc.z, now);
              entry.nextHeartAt = now + HEART_SPAWN_INTERVAL;
            }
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
    for (const vehicle of this._openPassengerDoors) {
      if (!openingDoors.has(vehicle)) aimPassengerDoor(vehicle,0);
    }
    this._enteringPassengerDoors = this._openPassengerDoors;
    this._openPassengerDoors = openingDoors;
    this._updateHearts(now, dt);
  }

  _remove(entry) {
    entry.tag?.userData.dispose();
    entry.tag?.removeFromParent();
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
    for (const vehicle of this._openPassengerDoors) aimPassengerDoor(vehicle,0);
    this._openPassengerDoors.clear();
    this._enteringPassengerDoors.clear();
    for (const entry of this.entries.values()) this._remove(entry);
    this.entries.clear();
    for (const h of this._hearts) {
      this.group.remove(h.sprite);
      h.mat.dispose();
    }
    this._hearts = [];
  }
}
