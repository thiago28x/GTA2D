import { poolSwimmerY } from "../shared/pool-depth.js";
import { openPassengerSeat } from "../shared/rider-config.js";
import { applyAmbientLifePose, clearAmbientLifePose } from "./ambient-life-pose.js";
import { ambientPrecisionHands } from "../shared/ambient-life-activities.js";
import { ambientTowelPose, nearestAmbientTowel } from "../shared/ambient-towel.js";
import { ambientBenchPose, nearestAmbientBench } from "../shared/ambient-bench.js";
import { createNpcFishingRod } from "./npc-fishing-prop.js";
import { WildlifeRenderer } from "./wildlife-renderer.js";
import { isWildlife } from "../shared/population-authoring.js";
import { renderNpcFall, clearNpcFall } from "./npc-fall.js";
import { NpcHeartParticles } from "./npc-heart-particles.js";
import { beachPedestrianLook } from "../npcs3d/presets.js";
import { NpcAtlasCache } from "./npc-atlas-cache.js";
import { activeCompanionEmote, companionEmote } from "./companion-emotes.js";
import { fitCompanionSeat } from "../cars3d/passenger-seat.js";
import { COMPANION_PICKUP, companionBoardingPoint, companionPassengerDoor, companionProfile } from "../shared/companions.js";
import { carReactionHeartProfile } from "../shared/night-workers.js";
import { VEHICLE_STATE } from "../shared/protocol.js";
import { createNameTag } from "./nametag.js";
import { CAR_SPECS } from "../cars3d/builders.js";
import { BOAT_OVERBOARD } from "../shared/boat-takeover.js";
import { renderNpcOverboard } from "./npc-overboard.js";
import { isOnLandOrBridge, surfaceHeight } from "../shared/island-math.js";
import { buildWeaponMesh } from "./weapon-models.js";
import * as THREE from "three";
import { renderEjection } from "./ejection.js";
import {readyOutfit} from "./companion-look.js";
import { applyDancePose, dancerTiming } from "./interior-dance.js";
import { padHeight } from "./ground-pads.js";
import { buildWorldNpc, NPC_FLOOR_OFFSET } from "./world-npc-look.js";
import {
  computeSeatedRiderWorldTransform,
  getSeatedRiderPose,
  isSeatedOpenVehicle,
} from "./seated-rider.js";

const passengerPoint = new THREE.Vector3();
const boardingPassengerPoint = new THREE.Vector3();
const riderPoint = new THREE.Vector3();
const passengerFits = new WeakMap();
function passengerTransform(vehicle, outPoint = passengerPoint) {
  if (!passengerFits.has(vehicle)) {
    const seat = openPassengerSeat(vehicle) ??
      fitCompanionSeat(vehicle.carId, CAR_SPECS[vehicle.carId], vehicle.group.userData.carMeta);
    // Enclosed service vehicles only need a target just inside the passenger door.
    passengerFits.set(vehicle, seat ?? (vehicle.spec?.category==="emergency"
      ? {x:0,y:.55,z:companionPassengerDoor(vehicle).side-.55} : null));
  }
  const seat = passengerFits.get(vehicle);
  if (!seat) return null;
  // localToWorld updates the required ancestor chain. Recomputing the
  // complete vehicle/door/wheel subtree first was redundant.
  if (vehicle.bodyGroup) vehicle.bodyGroup.localToWorld(outPoint.set(seat.x,seat.y,seat.z));
  else vehicle.group.localToWorld(outPoint.set(-seat.z,seat.y,seat.x));
  return {position:outPoint,heading:vehicle.heading,tandem:seat.tandem,pitch:-(vehicle.suspension?.pitch||0)+(vehicle.wavePitch||0),roll:-(vehicle.suspension?.roll||0)+(vehicle.waveRoll||0)};
}

function aimPassengerDoor(vehicle, target) {
  for (const door of vehicle.doors ?? []) {
    if (door.side === 1) door.target = target;
  }
  for (const door of vehicle.closeupModel?.doors ?? []) {
    if (door.side === 1) door.target = target;
  }
}

const DISGUST_SPAWN_INTERVAL = 1.65;
const REACTION_VEHICLE_MAX_DIST_SQ = 16 * 16;

function addSceneryProp(built, type) {
  if (type === "rod") return createNpcFishingRod(built);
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
  constructor(scene, map = null, { onWaterImpact, reuseNpcAtlases } = {}) {
    this.map = map;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "NPCs";
    this.scene.add(this.group);
    this.entries = new Map();
    this.wildlife = new WildlifeRenderer(this.group,map);
    this._seenIds = new Set();
    this._vehiclesById = new Map();
    this._drivenVehicles = [];
    this._overboardVehicleIds = new Set();
    this._openPassengerDoors = new Set();
    this._enteringPassengerDoors = new Set();
    this.heartParticles = new NpcHeartParticles(this.group);
    this.autoAtlasCache = reuseNpcAtlases === undefined;
    this.atlasCache = reuseNpcAtlases === true ? new NpcAtlasCache() : null;
    this._lastSyncTime = null;
    this.onWaterImpact = onWaterImpact;
  }

  playSocialEmote(id, clip, { hearts = false, disgust = false } = {}) {
    const entry = this.entries.get(id);
    if (!entry || !clip) return false;
    const now = performance.now() / 1000;
    entry.socialEmote = companionEmote(clip, now, 0);
    entry.worldSocialEmote = true;
    if (hearts) {
      const p = entry.built.group.position;
      this._spawnHeart(p.x, p.y, p.z, now, { colors: ["#ff4f8b", "#ff7aa8", "#ff2f73"], spreadX: 0.44, spreadZ: 0.34 });
      this._spawnHeart(p.x, p.y + 0.15, p.z, now + 0.08, { colors: ["#ff4f8b", "#ff7aa8", "#ff2f73"], spreadX: 0.48, spreadZ: 0.36 });
    } else if (disgust) {
      const p = entry.built.group.position;
      this._spawnDisgust(p.x, p.y, p.z, now);
    }
    return true;
  }

  _spawnHeart(x, y, z, now, options) {
    this.heartParticles.spawn(x, y, z, now, options);
  }

  _spawnDisgust(x, y, z, now) {
    this.heartParticles.spawnDisgust(x, y, z, now);
  }

  _nearestDrivenVehicle(x, z) {
    let best = null;
    let bestDistSq = REACTION_VEHICLE_MAX_DIST_SQ;
    const list = this._drivenVehicles;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      const dx = (v.x ?? 0) - x;
      const dz = (v.z ?? 0) - z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        best = v;
      }
    }
    return best;
  }

  _updateHearts(now, dt) {
    this.heartParticles.update(now, dt);
  }

  playCompanionEmote(id,clip,delay=0) {
    const entry=this.entries.get("town_"+id);
    if(entry?.articulated)entry.socialEmote=companionEmote(clip,performance.now()/1000,delay);
  }

  sync(npcs = [], vehicles = [], now = performance.now() / 1000, playerVehicle = null) {
    // Small cohorts retain the original path. Once a renderer sees a large
    // population, retain its bounded cache across smaller interest windows.
    if (this.autoAtlasCache && !this.atlasCache && npcs.length >= 128) this.atlasCache = new NpcAtlasCache();
    this.wildlife.sync(npcs);
    const dt = this._lastSyncTime == null ? 0 : Math.min(0.1, Math.max(0, now - this._lastSyncTime));
    this._lastSyncTime = now;
    const outdoorVisible=this.group.visible;
    const openingDoors = this._enteringPassengerDoors;
    openingDoors.clear();
    const seen = this._seenIds;
    seen.clear();
    const vehiclesById = this._vehiclesById;
    vehiclesById.clear();
    const drivenVehicles = this._drivenVehicles;
    drivenVehicles.length = 0;
    let hasPlayerVehicle = false;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v) continue;
      vehiclesById.set(v.id, v);
      // Network passengers carry the numeric netId, unlike ambient driver IDs.
      if (v.netId != null) vehiclesById.set(v.netId, v);
      if (v === playerVehicle || v.netState === VEHICLE_STATE.DRIVEN || v.driverNetId > 0) {
        drivenVehicles.push(v);
        if (v === playerVehicle) hasPlayerVehicle = true;
      }
    }
    if (playerVehicle && !hasPlayerVehicle) drivenVehicles.push(playerVehicle);

    const overboardVehicleIds = this._overboardVehicleIds;
    overboardVehicleIds.clear();
    for (const npc of npcs) {
      if (npc?.ejection?.variant === BOAT_OVERBOARD) overboardVehicleIds.add(npc.ejection.vehicleNetId);
    }
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (!npc || isWildlife(npc.presetId)) continue;
      seen.add(npc.id);
      const floor = npc.floorY ?? Math.max(surfaceHeight(npc.x, npc.z, this.map) + (npc.elevY ?? 0),
        npc.dance ? padHeight(this.map,npc.x,npc.z) : -Infinity);

      let entry = this.entries.get(npc.id);
      const benchPose=outdoorVisible&&ambientBenchPose(npc.pose);
      const preciseHands=outdoorVisible&&ambientPrecisionHands(npc.pose);
      const articulated = Boolean(benchPose||preciseHands||npc.dance||npc.companionBusy||npc.storyPassenger||(npc.companionId&&npc.inVehicle));
      const outfitId=npc.companionBusy?readyOutfit(npc.outfitId):null;
      const newlySeen = !entry || entry.presetId !== npc.presetId || entry.outfitId!==outfitId;
      if (newlySeen || entry.articulated !== articulated) {
        if (entry) this._remove(entry);
        const dance = npc.dance ? dancerTiming(npc) : null;
        // Reuse only ordinary immutable preset paint atlases. Companion/
        // articulated actors keep their fully private texture path.
        const atlasCache = !articulated && !npc.companionId && !npc.companionName && !npc.displayName && !npc.npcId && !npc.name && typeof npc.presetId === "string" ? this.atlasCache : null;
        const look = beachPedestrianLook(npc.presetId, npc.companionId || npc.id);
        const built = buildWorldNpc(look,{outfitId,articulated,atlasCache});
        if (dance) built.group.name = npc.id;
        built.group.position.set(npc.x, floor + NPC_FLOOR_OFFSET, npc.z);
        built.group.rotation.y = npc.heading;
        this.group.add(built.group);
        entry = { presetId: npc.presetId, outfitId, built, dance, articulated };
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
        ? (npc.storyPassenger || npc.companionId ? (isSeatedOpenVehicle(vehicle) ? passengerTransform(vehicle) : null)
          : isSeatedOpenVehicle(vehicle) ? computeSeatedRiderWorldTransform(vehicle, riderPoint) : null)
        : null;
      const swimming = npc.pose==="swim" || npc.pose==="swim_idle";
      const boardingVehicle = npc.companionBoarding && vehiclesById.get(npc.companionBoarding.vehicleId ?? npc.companionBoarding[0]);
      const boardingSeat = boardingVehicle && passengerTransform(boardingVehicle, boardingPassengerPoint);
      if (entry.boardVehicle !== (boardingSeat ? boardingVehicle : undefined)) {
        entry.boardT = undefined;
        entry.boardVehicle = boardingSeat ? boardingVehicle : undefined;
      }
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
      // Shift seated companion tags to the side so they don't overlap the driver's tag.
      if (entry.tag) {
        entry.tag.visible = visible && !boardingSeat;
        if (entry.tag.userData) entry.tag.userData.side = seated ? 1 : 0;
      }
      if (!outdoorVisible || !visible || seated || boardingSeat || npc.dead || npc.ejection || npc.companionBusy) clearAmbientLifePose(entry);
      if (visible) {
        if (seated) {
          entry.built.group.position.copy(seated.position);
          entry.built.group.rotation.order = "YXZ";
          entry.built.group.rotation.set(seated.pitch, seated.heading, seated.roll);
          const pose = getSeatedRiderPose(vehicle, vehicle.speed || 0, vehicle.suspension?.steerVisual || 0);
          const passenger = npc.companionId || npc.storyPassenger;
          if (seated.tandem && pose) pose.tandemPassenger = true;
          const state = passenger && !seated.tandem ? "sit_companion" : pose?.state || "sit_speedboat_idle";
          entry.built.setPose(state,npc.animPhase || 0,pose || {});
        } else if (boardingSeat && !npc.dead) {
          // Keep the NPC visible while she ducks and moves in from the
          // passenger door. Predict only this brief cosmetic transition.
          const syncedT = npc.companionBoarding.t ?? npc.companionBoarding[1];
          const t = entry.boardT = Math.min(1,Math.max(syncedT,
            (entry.boardT ?? syncedT)+dt*1000/COMPANION_PICKUP.seatMs));
          const step = Math.max(0,(t-.12)/.88);
          const slide = step*step*(3-2*step);
          const facing = Math.PI/2*(1-slide);
          const doorSpec = companionPassengerDoor(boardingVehicle);
          const watercraft = boardingVehicle.spec?.category==="watercraft";
          const door = watercraft ? npc : companionBoardingPoint(boardingVehicle,doorSpec);
          const ground = swimming ? poolSwimmerY(npc.x,npc.z,this.map) ?? -1.70
            : surfaceHeight(door.x,door.z,this.map)+.04;
          const to = boardingSeat.position;
          entry.built.group.position.set(door.x+(to.x-door.x)*slide,ground+(to.y-ground)*slide,door.z+(to.z-door.z)*slide);
          entry.built.group.rotation.order = "YXZ";
          entry.built.group.rotation.set(boardingSeat.pitch*slide,boardingSeat.heading+facing,boardingSeat.roll*slide);
          entry.built.setPose("sit_companion",npc.animPhase || 0,{boarding:Math.min(1,t*1.4)});
          // Enclosed cabins never show their occupants. Hide the mesh just
          // before it crosses the sill, but keep the door transition running.
          const side = doorSpec.side + ((door.x-to.x)*Math.cos(boardingVehicle.heading) +
            (to.z-door.z)*Math.sin(boardingVehicle.heading))*slide;
          if (!isSeatedOpenVehicle(boardingVehicle) && side <= doorSpec.side-.22)
            entry.built.group.visible = false;
          if (!watercraft && !boardingSeat.tandem) {
            openingDoors.add(boardingVehicle);
            aimPassengerDoor(boardingVehicle,t<.88?1:0);
          }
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
          entry.built.group.position.set(npc.x, swimming
            ? poolSwimmerY(npc.x,npc.z,this.map) ?? -1.70 : floor + NPC_FLOOR_OFFSET, npc.z);
          entry.built.group.rotation.set(0, npc.heading, 0);
          if(benchPose&&(!entry.ambientBench||entry.ambientBench.map!==this.map)){
            const station=nearestAmbientBench(this.map,npc);
            entry.ambientBench={map:this.map,height:station?.height,edge:station?.edge};
          }else if(!benchPose&&entry.ambientBench)entry.ambientBench=null;
          const towelPose=outdoorVisible&&ambientTowelPose(npc.pose);
          if(towelPose&&(!entry.ambientTowel||entry.ambientTowel.map!==this.map)){
            entry.ambientTowel={map:this.map,height:nearestAmbientTowel(this.map,npc)?.height};
          }else if(!towelPose&&entry.ambientTowel)entry.ambientTowel=null;
          if (!swimming && (npc.companionBusy && npc.pose!=="walk" || entry.worldSocialEmote) && activeCompanionEmote(entry.socialEmote,now,entry.built)) {
            // The emote is private, transient and never overrides locomotion or a fall.
          } else {
            entry.worldSocialEmote = false;
            if (entry.dance) {
              entry.built.setPose("idle",npc.animPhase);
              applyDancePose(entry.built.parts,entry.dance,npc.animPhase);
            } else if (!outdoorVisible || !applyAmbientLifePose(entry,npc,addSceneryProp,entry.ambientBench?.height??entry.ambientTowel?.height,entry.ambientBench?.edge)) {
              entry.built.setPose(npc.pose || "idle", npc.animPhase || 0, npc.armed
                ? { weapon: { holdStyle: "pistol", aimActive: true } } : {});
              // Emit car-price-scaled hearts when beckoning and random disgusted
              // face emojis when rejecting a nearby vehicle.
              if (npc.pose === "beckon") {
                const profile = carReactionHeartProfile(this._nearestDrivenVehicle(npc.x, npc.z));
                if (entry.lastReactionPose !== "beckon") {
                  entry.lastReactionPose = "beckon";
                  entry.lastHeartTier = profile.tier;
                  entry.nextHeartAt = Math.min(entry.nextHeartAt || 0, now);
                } else if (entry.lastHeartTier !== profile.tier) {
                  entry.lastHeartTier = profile.tier;
                  entry.nextHeartAt = Math.min(entry.nextHeartAt || 0, now + profile.interval);
                }
                if (now >= (entry.nextHeartAt || 0)) {
                  this._spawnHeart(npc.x, floor, npc.z, now, profile);
                  entry.nextHeartAt = now + profile.interval;
                }
              } else if (npc.pose === "reject") {
                entry.lastReactionPose = "reject";
                entry.lastHeartTier = null;
                if (this._nearestDrivenVehicle(npc.x, npc.z) && now >= (entry.nextDisgustAt || 0)) {
                  this._spawnDisgust(npc.x, floor, npc.z, now);
                  entry.nextDisgustAt = now + DISGUST_SPAWN_INTERVAL;
                }
              } else {
                entry.lastReactionPose = null;
                entry.lastHeartTier = null;
              }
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
    clearAmbientLifePose(entry);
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
    entry.built.dispose();
  }

  clear() {
    for (const vehicle of this._openPassengerDoors) aimPassengerDoor(vehicle,0);
    this._openPassengerDoors.clear();
    this._enteringPassengerDoors.clear();
    for (const entry of this.entries.values()) this._remove(entry);
    this.entries.clear();
    this.wildlife.clear();
    this.atlasCache?.clearIdle();
    this.heartParticles.clear();
  }
}
