import { passengerProgress } from "../shared/party-follower.js";
import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";
import { getNpc } from "../shared/npc-registry.js";
import { createNameTag } from "./nametag.js";
import { BOARD_SEAT_MS } from "../shared/boarding-timing.js";
import { LOAD_PAUSE_MS, LOAD_WALK_MS, LOAD_SPRINT_MS, UNLOAD_MS } from "../shared/dockside-mission.js";
import { DEFAULT_CAR_PARKING_SIZE, isCarParkingObjective } from "../shared/building-parking.js";
import { boardingRoute, sampleBoardingRoute, vehicleLocalPoint, companionBoardingPoint } from "../shared/companions.js";
import { buildWeaponMesh, getWeaponMuzzleWorldPosition } from "./weapon-models.js";
import { DocksideVanDoors } from "./dockside-van-doors.js";

import { AVAILABLE_ACTION_COLOR, AVAILABLE_ACTION_HEX } from "./interaction-colors.js";

const PICKUP = AVAILABLE_ACTION_COLOR;
const DESTINATION = 0xf43f7f;
const PARKING_DROP = 0x22f06a;
const DASH_LEN = 0.52;
const DASH_GAP = 0.34;
const DASH_THICKNESS = 0.13;

function buildDashedRectMeshes(dashGroup, dashGeo, borderMat, w, l) {
  const t = DASH_THICKNESS;
  const borders = [];
  const addEdge = (edgeLen, horizontal, fixedCoord) => {
    const count = Math.max(2, Math.floor((edgeLen + DASH_GAP) / (DASH_LEN + DASH_GAP)));
    const dashLen = Math.max(0.24, (edgeLen - (count - 1) * DASH_GAP) / count);
    const step = dashLen + DASH_GAP;
    const start = -edgeLen * 0.5 + dashLen * 0.5;
    for (let i = 0; i < count; i++) {
      const along = start + i * step;
      const dash = new THREE.Mesh(dashGeo, borderMat);
      dash.rotation.x = -Math.PI / 2;
      if (horizontal) {
        dash.scale.set(dashLen, t, 1);
        dash.position.set(along, 0, fixedCoord);
      } else {
        dash.scale.set(t, dashLen, 1);
        dash.position.set(fixedCoord, 0, along);
      }
      dashGroup.add(dash);
      borders.push(dash);
    }
  };
  addEdge(w, true, -l * 0.5 + t * 0.5);
  addEdge(w, true, l * 0.5 - t * 0.5);
  const sideLen = Math.max(0.6, l - t * 2);
  addEdge(sideLen, false, -w * 0.5 + t * 0.5);
  addEdge(sideLen, false, w * 0.5 - t * 0.5);
  return borders;
}

/**
 * Renders one green dashed parking-bay rectangle per owned home storage bay
 * (1 bay for 1-car homes / trailers, 2 separate bays for 2-car garage homes).
 */
export class OwnedGarageBayMarkers {
  constructor(scene, groundHeight = null) {
    this.groundHeight = groundHeight;
    this.group = new THREE.Group();
    this.group.name = "OwnedGarageBays";
    this.entries = [];
    this.animTime = 0;
    this._dashGeo = new THREE.PlaneGeometry(1, 1);
    this._fillGeo = new THREE.PlaneGeometry(1, 1);
    scene.add(this.group);
  }

  _clear() {
    for (const entry of this.entries) {
      this.group.remove(entry.holder);
      entry.fillMat.dispose();
      entry.borderMat.dispose();
    }
    this.entries = [];
  }

  setBays(bays = []) {
    this._clear();
    for (const bay of bays) {
      if (!Number.isFinite(bay?.x) || !Number.isFinite(bay?.z)) continue;
      const w = Math.max(1.2, (bay.width || 2.6) - 0.14);
      const l = Math.max(1.8, (bay.length || 4.8) - 0.14);
      const holder = new THREE.Group();
      const y = (this.groundHeight?.(bay.x, bay.z) ?? 0) + (bay.source === "garage-bay" ? 0.19 : 0.14);
      holder.position.set(bay.x, y, bay.z);
      holder.rotation.y = bay.heading ?? 0;

      const fillMat = new THREE.MeshBasicMaterial({
        color: PARKING_DROP, transparent: true, opacity: 0.11, depthWrite: false, side: THREE.DoubleSide,
      });
      const fill = new THREE.Mesh(this._fillGeo, fillMat);
      fill.rotation.x = -Math.PI / 2;
      fill.position.y = -0.01;
      fill.scale.set(Math.max(0.4, w - DASH_THICKNESS * 2), Math.max(0.4, l - DASH_THICKNESS * 2), 1);

      const borderMat = new THREE.MeshBasicMaterial({
        color: PARKING_DROP, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide,
      });
      const dashGroup = new THREE.Group();
      const dashes = buildDashedRectMeshes(dashGroup, this._dashGeo, borderMat, w, l);

      holder.add(fill, dashGroup);
      holder.visible = false;
      this.group.add(holder);
      this.entries.push({ bay, holder, fillMat, borderMat, dashes, halfW: w * 0.5, halfL: l * 0.5 });
    }
  }

  isInsideBay(entry, x, z) {
    const dx = x - entry.bay.x;
    const dz = z - entry.bay.z;
    const h = entry.bay.heading ?? 0;
    const c = Math.cos(h), s = Math.sin(h);
    const localX = dx * c - dz * s;
    const localZ = dx * s + dz * c;
    return Math.abs(localX) <= entry.halfW + 0.35 && Math.abs(localZ) <= entry.halfL + 0.35;
  }

  update(player, dt = 0, visible = true, maxDist = 48) {
    this.animTime += dt;
    this.group.visible = visible && this.entries.length > 0;
    if (!this.group.visible || !player) return;
    const px = player.isInVehicle && player.vehicle ? player.vehicle.x : player.x;
    const pz = player.isInVehicle && player.vehicle ? player.vehicle.z : player.z;
    for (const entry of this.entries) {
      const dist = Math.hypot(px - entry.bay.x, pz - entry.bay.z);
      entry.holder.visible = dist <= maxDist;
      if (!entry.holder.visible) continue;
      const inside = player.isInVehicle && this.isInsideBay(entry, px, pz);
      const pulse = Math.sin(this.animTime * 3.2) * 0.04;
      entry.fillMat.opacity = (inside ? 0.28 : 0.11) + pulse;
      entry.borderMat.opacity = inside ? 1.0 : 0.88;
    }
  }

  setVisible(visible) {
    this.group.visible = visible && this.entries.length > 0;
  }
}

// Curb spot inside the objective ring where the passenger waits / gets out.
function curbSpot(objective) {
  return objective.passengerCurb ?? { x: objective.x + 3.2, z: objective.z + 3.2 };
}

export class MissionMarker {
  constructor(scene, groundHeight = null, { resolveParkingBox = null, showChevron = true } = {}) {
    this.groundHeight = groundHeight;
    this.resolveParkingBox = resolveParkingBox;
    this.showChevron = showChevron;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1, 56),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.94, 40),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.1, depthWrite: false }),
    );
    this.disc.rotation.x = -Math.PI / 2;
    this.disc.position.y = -0.02;

    // Dashed green rectangular parking-spot marker for car/parking objectives & paths.
    this.parkGroup = new THREE.Group();
    this.parkGroup.visible = false;
    this.parkFillMat = new THREE.MeshBasicMaterial({
      color: PARKING_DROP, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide,
    });
    this.parkFill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.parkFillMat);
    this.parkFill.rotation.x = -Math.PI / 2;
    this.parkFill.position.y = -0.01;
    this.parkBorderMat = new THREE.MeshBasicMaterial({
      color: PARKING_DROP, transparent: true, opacity: 0.94, depthWrite: false, side: THREE.DoubleSide,
    });
    this.parkDashGeo = new THREE.PlaneGeometry(1, 1);
    this.parkBorders = [];
    this.parkDashGroup = new THREE.Group();
    this.parkGroup.add(this.parkFill, this.parkDashGroup);
    this._parkSizeKey = "";

    // Small floating chevron: readable at distance without the old
    // 12-unit beacon cylinder swallowing the street.
    this.chevron = new THREE.Group();
    const chevMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.52, 4), chevMat);
    tip.rotation.z = Math.PI;
    tip.rotation.y = Math.PI / 4;
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.26), chevMat);
    stem.position.y = 0.44;
    this.chevron.add(tip, stem);
    this.chevron.position.y = 2.7;
    this.chevron.visible = showChevron;
    this.chevMat = chevMat;
    this.group.add(this.ring, this.disc, this.parkGroup, this.chevron);
    scene.add(this.group);

    // Taxi passenger: waiting (hailing) -> boarding -> riding (hidden in the
    // cab) -> alighting at the destination -> walks off.
    this.scene = scene;
    this.passenger = null; // { presetId, name, built, tag }
    this.passengerState = "none"; // waiting | boarding | riding | alighting | leaving
    this.stateTime = 0;
    this.animTime = 0;
    this.from = null;
    this.lastObjective = null;
  }

  _ensurePassenger({ name, presetId }) {
    if (this.passenger?.presetId === presetId && this.passenger?.name === name) return;
    this._removePassenger();
    const built = buildNpc(presetId);
    const tag = createNameTag(name, { y: 2.05, color: AVAILABLE_ACTION_HEX, maxDist: 16 });
    built.group.add(tag);
    built.group.visible = false;
    this.scene.add(built.group);
    this.passenger = { presetId, name, built, tag };
  }

  _removePassenger() {
    if (!this.passenger) return;
    this.passenger.tag.userData.dispose?.();
    this.scene.remove(this.passenger.built.group);
    this.passenger.built.dispose();
    this.passenger = null;
    this.passengerState = "none";
  }

  _setPassengerState(state) {
    this.passengerState = state;
    this.stateTime = 0;
    if (this.passenger) {
      this.passenger.built.group.visible = state !== "riding" && state !== "none";
    }
  }

  _layoutParkBox(width, length) {
    // Slightly inset inside the painted stall stripes so the dashed green frame
    // reads cleanly inside the bay without overlapping curb/stall paint.
    const w = Math.max(1.2, width - 0.14);
    const l = Math.max(1.8, length - 0.14);
    const t = DASH_THICKNESS;
    const key = w.toFixed(2) + "x" + l.toFixed(2);
    if (this._parkSizeKey === key) return;
    this._parkSizeKey = key;

    this.parkFill.scale.set(Math.max(0.4, w - t * 2), Math.max(0.4, l - t * 2), 1);

    // Rebuild evenly spaced dashed segments along all 4 perimeter edges.
    while (this.parkDashGroup.children.length) {
      this.parkDashGroup.remove(this.parkDashGroup.children.at(-1));
    }
    this.parkBorders = [];

    const addEdge = (edgeLen, horizontal, fixedCoord) => {
      const count = Math.max(2, Math.floor((edgeLen + DASH_GAP) / (DASH_LEN + DASH_GAP)));
      const dashLen = Math.max(0.24, (edgeLen - (count - 1) * DASH_GAP) / count);
      const step = dashLen + DASH_GAP;
      const start = -edgeLen * 0.5 + dashLen * 0.5;
      for (let i = 0; i < count; i++) {
        const along = start + i * step;
        const dash = new THREE.Mesh(this.parkDashGeo, this.parkBorderMat);
        dash.rotation.x = -Math.PI / 2;
        if (horizontal) {
          dash.scale.set(dashLen, t, 1);
          dash.position.set(along, 0, fixedCoord);
        } else {
          dash.scale.set(t, dashLen, 1);
          dash.position.set(fixedCoord, 0, along);
        }
        this.parkDashGroup.add(dash);
        this.parkBorders.push(dash);
      }
    };

    addEdge(w, true, -l * 0.5 + t * 0.5);
    addEdge(w, true, l * 0.5 - t * 0.5);
    const sideLen = Math.max(0.6, l - t * 2);
    addEdge(sideLen, false, -w * 0.5 + t * 0.5);
    addEdge(sideLen, false, w * 0.5 - t * 0.5);
  }

  _resolveParkBox(objective) {
    if (!objective || objective.driveThrough || objective.role==="ride") return null;
    if (objective.parkingBox) return objective.parkingBox;
    const dockStage = objective.dockside?.stage;
    if (dockStage === "load" || dockStage === "delivery") {
      return { width: 2.57, length: 4.24, heading: 0 };
    }
    if (!isCarParkingObjective(objective)) return null;
    const resolved = this.resolveParkingBox?.(objective);
    if (resolved) return resolved;
    return { width: DEFAULT_CAR_PARKING_SIZE.width, length: DEFAULT_CAR_PARKING_SIZE.length, heading: 0 };
  }

  update(run) {
    const objective = run?.objective;
    this.objective = objective;
    // Exactly one objective indicator: talk steps get the chevron over the
    // NPC, take_car is owned by the car marker, everything else ring/bay+chevron.
    this.group.visible = Boolean(objective && objective.kind !== "intro" && objective.kind !== "take_car");
    if (objective) {
      const parkBox = this._resolveParkBox(objective);
      this.parkBox = parkBox;
      this.color = parkBox ? PARKING_DROP : (objective.role === "dropoff" || run.stepIndex > 0 ? DESTINATION : PICKUP);
      const px = Number.isFinite(parkBox?.x) ? parkBox.x : objective.x;
      const pz = Number.isFinite(parkBox?.z) ? parkBox.z : objective.z;
      const ground = this.groundHeight?.(px, pz) ?? 0;
      const zoneVisible = objective.kind !== "talk" && !objective.venue;
      this.group.position.set(px, ground + (parkBox ? 0.14 : 0.2), pz);
      this.ring.visible = zoneVisible && !parkBox;
      this.disc.visible = zoneVisible && !parkBox;
      this.parkGroup.visible = zoneVisible && Boolean(parkBox);
      this.chevron.visible = this.showChevron;
      if (parkBox) {
        this._layoutParkBox(parkBox.width, parkBox.length);
        this.parkGroup.rotation.y = parkBox.heading ?? 0;
        this.parkFillMat.color.setHex(this.color);
        this.parkBorderMat.color.setHex(this.color);
      } else {
        this.ring.scale.set(objective.radius, objective.radius, 1);
        this.disc.scale.set(objective.radius, objective.radius, 1);
        this.ring.material.color.setHex(this.color);
        this.disc.material.color.setHex(this.color);
      }
      this.chevMat.color.setHex(this.color);
    }

    const passenger = objective?.passenger;
    if (passenger) {
      this._ensurePassenger(passenger);
      this.lastObjective = objective;
      const passengerAboard = objective.role === "ride" || objective.role === "dropoff";
      if (objective.role === "pickup" && this.passengerState !== "waiting") {
        const spot = curbSpot(objective);
        this.passenger.built.group.position.set(spot.x, 0.04, spot.z);
        this._setPassengerState("waiting");
      } else if (passengerAboard && this.passengerState === "waiting") {
        const pos = this.passenger.built.group.position;
        this.from = { x: pos.x, z: pos.z };
        this._setPassengerState("boarding");
      } else if (passengerAboard && this.passengerState === "none") {
        // Reconnected after picking up: already aboard, never spawn at origin.
        this._setPassengerState("riding");
      }
      return;
    }

    // No objective: fare finished (passenger gets out) or run ended some
    // other way (passenger vanishes with the contract).
    if ((run?.status === "succeeded" || run?.status === "reward_pending")
      && this.passenger && this.lastObjective?.role === "dropoff"
      && this.passengerState !== "alighting" && this.passengerState !== "leaving") {
      this.from = null; // start at the cab door, resolved in tick()
      this._setPassengerState("alighting");
    } else if (!run || (run.status !== "active" && run.status !== "succeeded"
      && run.status !== "reward_pending")) {
      this._removePassenger();
      this.lastObjective = null;
    }
  }

  tick(dt, player) {
    this.animTime += dt;
    if (this.group.visible) {
      if (this.parkGroup.visible) {
        const busy = this.objective?.dockside?.phase === "loading" || this.objective?.dockside?.phase === "unloading";
        const pulse = 1 + Math.sin(this.animTime * 2.6) * 0.012;
        this.parkGroup.scale.set(pulse, 1, pulse);
        this.parkFillMat.opacity = (busy ? 0.24 : 0.14) + Math.sin(this.animTime * 3.2) * 0.04;
      } else {
        const pulse = 1 + Math.sin(this.animTime * 2.6) * 0.025;
        const radius = (this.objective?.radius ?? 1) * pulse;
        this.ring.scale.set(radius, radius, 1);
        this.disc.scale.set(radius, radius, 1);
      }
      this.chevron.position.y = 2.7 + Math.sin(this.animTime * 2.6) * 0.16;
      this.chevron.rotation.y = this.animTime * 1.4;
      // Shrink up close so the chevron never swallows the NPC/camera.
      const near = player ? Math.hypot(player.x - this.group.position.x, player.z - this.group.position.z) : 99;
      const s = near < 4 ? 0.55 : near < 8 ? 0.8 : 1;
      this.chevron.scale.set(s, s, s);
    }
    if (!this.passenger || this.passengerState === "none" || this.passengerState === "riding") return;
    this.stateTime += dt;
    const group = this.passenger.built.group;
    const vehicle = player?.isInVehicle ? player.vehicle : null;
    const door = vehicle
      ? {
        x: vehicle.x + Math.cos(vehicle.heading) * 1.35,
        z: vehicle.z - Math.sin(vehicle.heading) * 1.35,
      }
      : { x: player?.x ?? group.position.x, z: player?.z ?? group.position.z };

    if (this.passengerState === "waiting") {
      // Hail the cab: arms up, facing the player.
      if (player) {
        group.rotation.y = Math.atan2(player.x - group.position.x, player.z - group.position.z);
      }
      group.position.y = (this.groundHeight?.(group.position.x, group.position.z) ?? 0)
        + 0.04 + Math.abs(Math.sin(this.animTime * 3.2)) * 0.05;
      this.passenger.built.setPose("panic", this.animTime);
      return;
    }

    if (this.passengerState === "boarding" || this.passengerState === "alighting") {
      const boarding = this.passengerState === "boarding";
      if (!this.from) this.from = { ...door };
      const target = boarding ? door : curbSpot(this.lastObjective);
      const duration = boarding ? 1.3 : 2.2;
      const t = Math.min(1, this.stateTime / duration);
      const x = this.from.x + (target.x - this.from.x) * t;
      const z = this.from.z + (target.z - this.from.z) * t;
      group.position.set(x, (this.groundHeight?.(x, z) ?? 0) + .04, z);
      group.rotation.y = Math.atan2(target.x - this.from.x, target.z - this.from.z);
      this.passenger.built.setPose("walk", this.animTime * 1.6);
      if (t >= 1) {
        this.from = null;
        this._setPassengerState(boarding ? "riding" : "leaving");
      }
      return;
    }

    if (this.passengerState === "leaving") {
      // Brief wave-off at the destination, then despawn.
      if (player) {
        group.rotation.y = Math.atan2(player.x - group.position.x, player.z - group.position.z);
      }
      this.passenger.built.setPose("idle", this.animTime);
      if (this.stateTime > 4) {
        this._removePassenger();
        this.lastObjective = null;
      }
    }
  }

  drawMinimap(ctx, worldToMap) {
    if (!this.objective) return;
    const [x, y] = worldToMap(this.objective.x, this.objective.z);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = `#${this.color.toString(16).padStart(6, "0")}`;
    ctx.strokeStyle = "#23203a";
    ctx.lineWidth = 1.5;
    ctx.fillRect(-4, -4, 8, 8);
    ctx.strokeRect(-4, -4, 8, 8);
    ctx.restore();
  }
}

/** Blue pickup cue follows the designated car as it moves or respawns. */
export class DocksideCarMarker {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    const blue = new THREE.MeshBasicMaterial({ color: 0x27afff });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.47, 0.66, 6), blue);
    tip.rotation.z = Math.PI;
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.59, 0.32), blue);
    stem.position.y = 0.53;
    this.group.add(tip, stem);
    scene.add(this.group);
  }
  update(car, y, time) {
    this.group.visible = Boolean(car);
    if (!car) return;
    this.group.position.set(car.x, y + 2.1 + Math.sin(time * 0.004) * 0.13, car.z);
    this.group.rotation.y = time * 0.0018;
  }
}

const WORKER_CONFIG = {
  id: "dock-worker", name: "Dock worker", body: "regular",
  skin: "#b87a50", topStyle: "tshirt", topColor: "#e8b13a", patternColor: "#3d4c66",
  bottomStyle: "pants", bottomColor: "#3d4c66", shoesColor: "#2c2f38",
  hair: "short", hairColor: "#241f29", hat: "cap", hatColor: "#2c6ea8",
};

export function crateMesh(size = 0.72) {
  const group = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0xa9743f });
  const dark = new THREE.MeshLambertMaterial({ color: 0x7d5228 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.82, size), wood);
  group.add(box);
  for (const y of [-size * 0.31, size * 0.31]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(size * 1.02, size * 0.14, size * 1.02), dark);
    band.position.y = y;
    group.add(band);
  }
  return group;
}

function buildDeliveryBayMarkings(width = 2.57, length = 4.24) {
  const group = new THREE.Group();
  const padMat = new THREE.MeshLambertMaterial({ color: 0x53565b });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.06, length + 0.5), padMat);
  pad.position.y = 0.03;
  group.add(pad);
  const ink = new THREE.MeshLambertMaterial({ color: 0xefeadf });
  const lineT = 0.1;
  const sideGeo = new THREE.BoxGeometry(lineT, 0.02, length);
  for (const sx of [-width * 0.5, width * 0.5]) {
    const side = new THREE.Mesh(sideGeo, ink);
    side.position.set(sx, 0.065, 0);
    group.add(side);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(width + lineT, 0.02, lineT), ink);
  back.position.set(0, 0.065, -length * 0.5);
  group.add(back);
  return group;
}

function smoothstep01(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

const DOCKSIDE_BOARD_ROUTE = [{side:1.32,along:-2.74},{side:1.21,along:.77}];

/**
 * Sample a point along a 2-segment polyline (start -> mid -> end) by fraction t in [0, 1].
 */
function samplePath(start, mid, end, t) {
  if (!mid) {
    return { x: start.x + (end.x - start.x) * t, z: start.z + (end.z - start.z) * t };
  }
  const d1 = Math.hypot(mid.x - start.x, mid.z - start.z);
  const d2 = Math.hypot(end.x - mid.x, end.z - mid.z);
  const total = d1 + d2 || 1;
  const dist = Math.max(0, Math.min(1, t)) * total;
  if (dist <= d1) {
    const u = d1 > 0.001 ? dist / d1 : 1;
    return { x: start.x + (mid.x - start.x) * u, z: start.z + (mid.z - start.z) * u };
  }
  const u = d2 > 0.001 ? (dist - d1) / d2 : 1;
  return { x: mid.x + (end.x - mid.x) * u, z: mid.z + (end.z - mid.z) * u };
}

/**
 * Dockside Drop loading & unloading sequence:
 * - At Citrus Fish Packing ("load"): Travis carries a crate from the
 *   warehouse staging pallet around to the back of Redban's parked van, sets
 *   it inside, then boards the passenger side.
 * - At Sundial Bait & Ice ("delivery"): a dock worker waits by the painted
 *   delivery bay, walks to the van when it stops, takes the crate, and carries
 *   it back to the shop pallet.
 * Driven by the server phase clock in the objective so reconnects resume cleanly.
 */
export class DocksideLoader {
  constructor(scene, groundHeight = null) {
    this.scene = scene;
    this.groundHeight = groundHeight;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.worker = null;
    this.crate = crateMesh(0.66);
    this.crate.position.set(0, 1.18, 0.48);

    // Staging pallet + waiting crates beside the active drop bay.
    this.props = new THREE.Group();
    const pallet = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.14, 1.7),
      new THREE.MeshLambertMaterial({ color: 0x8a6238 }),
    );
    pallet.position.y = 0.07;
    this.props.add(pallet);
    const stackA = crateMesh(0.78); stackA.position.set(-0.4, 0.46, 0.1);
    const stackB = crateMesh(0.66); stackB.position.set(0.48, 0.41, -0.25); stackB.rotation.y = 0.4;
    const stackC = crateMesh(0.6); stackC.position.set(-0.35, 1.08, 0.05); stackC.rotation.y = -0.2;
    this.deliveredCrate = crateMesh(0.66);
    this.deliveredCrate.position.set(0.42, 1.02, -0.22);
    this.deliveredCrate.rotation.y = 0.18;
    this.deliveredCrate.visible = false;
    this.props.add(stackA, stackB, stackC, this.deliveredCrate);
    this.group.add(this.props);

    // Painted delivery parking bay at Sundial Bait & Ice so both drop places
    // share the same clear parking-spot shape.
    this.deliveryBay = buildDeliveryBayMarkings(2.57, 4.24);
    this.deliveryBay.visible = false;
    this.group.add(this.deliveryBay);

    this.objective = null;
    this.stage = null;
    this.animTime = 0;
    this.workerPos = null;
    this.postDelivery = null; // { door, start, mid, elapsed }
    this.vanDoors = new DocksideVanDoors();
    this.muzzle = new THREE.Vector3();
    this.seat = new THREE.Vector3();
  }

  _placeProps(objective, stage) {
    const door = objective.door ?? objective;
    const ground = this.groundHeight?.(door.x, door.z) ?? 0;
    // Place the pallet slightly away from the parking bay center so it never
    // blocks the stall or the worker's walk path.
    const dx = door.x - objective.x, dz = door.z - objective.z;
    const d = Math.hypot(dx, dz) || 1;
    const px = door.x + (dx / d) * 1.15;
    const pz = door.z + (dz / d) * 1.15;
    const pGround = this.groundHeight?.(px, pz) ?? ground;
    this.props.position.set(px, pGround + 0.04, pz);
    this.props.rotation.y = objective.parkingBox?.heading ?? 0;
    this.deliveredCrate.visible = false;

    const showBay = stage === "delivery";
    this.deliveryBay.visible = showBay;
    if (showBay) {
      const bayGround = this.groundHeight?.(objective.x, objective.z) ?? 0;
      this.deliveryBay.position.set(objective.x, bayGround + 0.01, objective.z);
      this.deliveryBay.rotation.y = objective.parkingBox?.heading ?? 0;
    }
  }

  _vanApproach(van, objective, door) {
    if (!van) return { spot: { x: objective.x, z: objective.z }, mid: null };
    const fx = Math.sin(van.heading), fz = Math.cos(van.heading);
    const rx = Math.cos(van.heading), rz = -Math.sin(van.heading);
    let spot = { x: van.x - fx * 2.45, z: van.z - fz * 2.45 };

    // If the van backed into the bay and its rear is pressed against the back
    // wall/edge of the parking spot, approach the accessible rear-side corner
    // toward the worker instead of clipping into the warehouse wall.
    const box = objective.parkingBox;
    if (box) {
      const cos = Math.cos(box.heading ?? 0), sin = Math.sin(box.heading ?? 0);
      const relX = spot.x - objective.x, relZ = spot.z - objective.z;
      const localZ = relX * sin + relZ * cos;
      if (localZ < -box.length * 0.5 - 0.15) {
        const doorDotRight = (door.x - van.x) * rx + (door.z - van.z) * rz;
        const sideSign = doorDotRight >= 0 ? 1 : -1;
        spot = {
          x: van.x - fx * 1.35 + rx * sideSign * 1.7,
          z: van.z - fz * 1.35 + rz * sideSign * 1.7,
        };
      }
    }

    // Check whether the direct path door -> spot passes through the van body.
    const sx = spot.x - door.x, sz = spot.z - door.z;
    const segLenSq = sx * sx + sz * sz;
    let mid = null;
    if (segLenSq > 0.25) {
      const proj = Math.max(0, Math.min(1, ((van.x - door.x) * sx + (van.z - door.z) * sz) / segLenSq));
      const cx = door.x + sx * proj, cz = door.z + sz * proj;
      if (Math.hypot(cx - van.x, cz - van.z) < 1.55) {
        const doorDotRight = (door.x - van.x) * rx + (door.z - van.z) * rz;
        const sideSign = doorDotRight >= 0 ? 1 : -1;
        mid = {
          x: van.x + rx * sideSign * 2.15 - fx * 0.4,
          z: van.z + rz * sideSign * 2.15 - fz * 0.4,
        };
      }
    }
    return { spot, mid };
  }

  _applyCarryPose(carryAmount, dropAmount, walking) {
    const parts = this.worker.parts;
    if (!parts) return;
    if (carryAmount > 0.01) {
      const bob = walking ? Math.abs(Math.sin(this.animTime * 3.4)) * 0.04 : 0;
      const armX = (-1.12 + 0.36 * dropAmount) * carryAmount;
      const elbowX = (-0.42 + 0.32 * dropAmount) * carryAmount;
      if (parts.leftArmPivot) parts.leftArmPivot.rotation.x = armX;
      if (parts.rightArmPivot) parts.rightArmPivot.rotation.x = armX;
      if (parts.leftElbow) parts.leftElbow.rotation.x = elbowX;
      if (parts.rightElbow) parts.rightElbow.rotation.x = elbowX;
      if (parts.bodyPivot) parts.bodyPivot.rotation.x = (0.08 + 0.26 * dropAmount) * carryAmount;
      this.crate.position.set(
        0,
        1.18 + bob - 0.2 * dropAmount,
        0.48 + 0.42 * dropAmount,
      );
      this.crate.rotation.x = 0.14 * dropAmount;
    } else {
      if (parts.bodyPivot) parts.bodyPivot.rotation.x = 0;
      this.crate.position.set(0, 1.18, 0.48);
      this.crate.rotation.x = 0;
    }
  }

  update(run) {
    const dockside = run?.objective?.dockside;
    const objective = dockside?.site ? {...dockside.site, dockside} : run?.objective;
    const stage = run?.status === "active" ? dockside?.stage : null;
    const active = stage === "load" || stage === "delivery";
    if (stage !== "delivery" && this.travis) {
      this.firing = false;
      this.travis.group.visible = stage === "load";
      if (this.pistol) this.pistol.group.visible = false;
      this.lastShot = null;
      this.recoil = 0;
    }
    if (!active && run?.status !== "succeeded" && run?.status !== "reward_pending") {
      this.vanDoors.clear();
      this.setPassengerDoor(null, false);
      this.workerPos = null;
    }

    // When delivery completes, let the receiving worker finish carrying the
    // crate back to the Sundial Bait & Ice pallet and setting it down.
    if (!active && this.stage === "delivery"
      && (run?.status === "succeeded" || run?.status === "reward_pending")
      && this.objective) {
      const door = this.objective.door ?? this.objective;
      this.postDelivery = {
        door,
        start: this.workerPos ? { ...this.workerPos } : { ...door },
        elapsed: 0,
      };
      this.objective = null;
      this.stage = null;
      this.group.visible = true;
      return;
    }

    if (!active) {
      if (!this.postDelivery || !run || (run.status !== "succeeded" && run.status !== "reward_pending")) {
        this.postDelivery = null;
        this.objective = null;
        this.stage = null;
        this.group.visible = false;
      }
      return;
    }

    const stageChanged = this.stage !== stage;
    if (stageChanged) {
      this.travis ??= buildNpc(getNpc("travis-philips").bodyPreset);
      const actor = stage === "load"
        ? this.travis
        : (this.receiver ??= buildNpc(WORKER_CONFIG));
      if (this.worker !== actor) {
        this.worker?.group.removeFromParent();
        this.worker = actor;
        actor.group.add(this.crate);
        this.group.add(actor.group);
        if (stage === "delivery") this.group.add(this.travis.group);
      }
    }
    this.postDelivery = null;
    this.objective = objective;
    this.stage = stage;
    this.group.visible = true;
    const door = objective.door ?? objective;
    if (stageChanged || !this.workerPos) {
      this.workerPos = { x: door.x, z: door.z };
      this._placeProps(objective, stage);
    }
  }

  setPassengerDoor(van, open) {
    if (this.doorVan === (open ? van : null) && this.doorOpen === open) return;
    if (this.doorVan && this.doorVan !== van) {
      for (const d of this.doorVan.doors ?? []) if (d.side === 1) d.target = 0;
    }
    this.doorVan = open ? van : null;
    this.doorOpen = open;
    if (van) for (const d of van.doors ?? []) if (d.side === 1) d.target = open ? 1 : 0;
  }

  seatTravis(van, dt, progress, chase) {
    const actor = this.travis;
    actor.group.visible = !!van;
    if (!van) return;
    const victim = chase?.bikers.find(b => b.id === chase.travisTarget && b.hp > 0);
    const shooting = !!victim && chase.phase === "chasing";
    // Only the gunner leaning out of the window is visible after boarding.
    if (!shooting && progress >= 1) {
      actor.group.visible = false;
      this.firing = false;
      return;
    }
    if (shooting && !this.pistol) {
      this.pistol = buildWeaponMesh("pistol");
      actor.parts.rightHandMount.add(this.pistol.group);
    }
    if (this.pistol) this.pistol.group.visible = shooting;
    if (this.lastShot != null && chase?.travisShots > this.lastShot) this.recoil = 1;
    else this.recoil = Math.max(0,(this.recoil || 0)-dt*6);
    this.lastShot = chase?.travisShots ?? 0;
    // Body-local +Z points out the passenger window. Lean the torso past
    // the opaque side glass, leaving the legs inside the cab.
    this.seat.set(.77, .61*progress, 1.21 + ((shooting ? .97 : .75)-1.21)*progress);
    if (van.bodyGroup) van.bodyGroup.localToWorld(this.seat);
    else {
      const p = companionBoardingPoint(van,{side:this.seat.z,along:this.seat.x});
      this.seat.set(p.x,this.seat.y,p.z);
    }
    actor.group.position.copy(this.seat);
    const yaw = victim ? Math.atan2(victim.x-this.seat.x,victim.z-this.seat.z)-van.heading : 0;
    const aim = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const twist = shooting ? Math.max(-1.95,Math.min(1.95,aim)) : 0;
    actor.group.rotation.y = van.heading + twist;
    actor.setPose("sit_companion",this.animTime,{boarding:progress,weapon:shooting ? {
      id:"pistol",holdStyle:"pistol",driveBy:true,aimActive:true,aimYaw:aim-twist,recoil:this.recoil,
    } : null});
    if (shooting) getWeaponMuzzleWorldPosition(this.pistol,this.muzzle);
    this.firing = shooting;
  }

  tick(dt, van) {
    if (!this.objective && !this.postDelivery) { this.vanDoors.clear(); this.workerPos = null; return; }
    this.vanDoors.setVehicle(van);
    const dockside = this.objective?.dockside;
    const elapsed = dockside ? Date.now() - dockside.phaseStartedAt : 0;
    const loadingDoors = this.stage === "load" && dockside?.phase === "loading"
      && elapsed >= LOAD_WALK_MS - 650 && elapsed < LOAD_WALK_MS + LOAD_PAUSE_MS + 350;
    const unloadingDoors = this.stage === "delivery" && dockside?.phase === "unloading"
      && elapsed >= UNLOAD_MS * 0.25;
    this.vanDoors.tick(dt, loadingDoors || unloadingDoors ? 1 : 0);
    const boardTime = elapsed - LOAD_WALK_MS - LOAD_PAUSE_MS;
    const boarding = this.stage === "load" && dockside.phase === "loading" && van && boardTime >= 0;
    this.setPassengerDoor(boarding ? van : null, !!boarding && boardTime > LOAD_SPRINT_MS - 230 && boardTime < LOAD_SPRINT_MS + BOARD_SEAT_MS);
    if (this.stage === "delivery") this.seatTravis(van,dt,1,dockside.chase);
    if (boarding && boardTime >= LOAD_SPRINT_MS) {
      this.animTime += dt;
      this.crate.visible = false;
      this.seatTravis(van,dt,smoothstep01(passengerProgress(boardTime,LOAD_SPRINT_MS)));
      return;
    }
    if (this.postDelivery) {
      this.animTime += dt;
      this.postDelivery.elapsed += dt;
      const { start, door, elapsed } = this.postDelivery;
      const walkSec = 1.6;
      const dropSec = 0.85;
      let pos = door;
      let walking = false;
      let carrying = false;
      let carryAmount = 0;
      let dropAmount = 0;
      if (elapsed < walkSec) {
        const t = smoothstep01(elapsed / walkSec);
        pos = { x: start.x + (door.x - start.x) * t, z: start.z + (door.z - start.z) * t };
        walking = true;
        carrying = true;
        carryAmount = 1;
        this.worker.group.rotation.y = Math.atan2(door.x - start.x, door.z - start.z);
      } else if (elapsed < walkSec + dropSec) {
        const p = (elapsed - walkSec) / dropSec;
        this.worker.group.rotation.y = Math.atan2(this.props.position.x - door.x, this.props.position.z - door.z);
        if (p < 0.65) {
          carrying = true;
          carryAmount = 1;
          dropAmount = smoothstep01(p / 0.65);
        } else {
          this.deliveredCrate.visible = true;
          carryAmount = 1 - smoothstep01((p - 0.65) / 0.35);
          dropAmount = 1;
        }
      } else {
        this.deliveredCrate.visible = true;
        if (van) this.worker.group.rotation.y = Math.atan2(van.x - door.x, van.z - door.z);
        if (elapsed > 6) {
          this.postDelivery = null;
          this.group.visible = false;
          return;
        }
      }
      this.workerPos = pos;
      const ground = this.groundHeight?.(pos.x, pos.z) ?? 0;
      this.worker.group.position.set(pos.x, ground + 0.04, pos.z);
      this.crate.visible = carrying;
      this.worker.setPose(walking ? "walk" : "idle", this.animTime * 1.7);
      this._applyCarryPose(carryAmount, dropAmount, walking);
      return;
    }

    if (!this.objective) { this.workerPos = null; return; }
    this.animTime += dt;
    const objective = this.objective;
    const door = objective.door ?? objective;
    const { phase, phaseStartedAt } = objective.dockside;
    const { spot: rear, mid } = this._vanApproach(van, objective, door);

    let target = door;
    let carrying = false;
    let walking = false;
    let carryAmount = 0;
    let dropAmount = 0;
    let faceVan = false;

    if (this.stage === "load" && phase === "loading") {
      const elapsed = Date.now() - phaseStartedAt;
      if (elapsed < LOAD_WALK_MS) {
        const t = elapsed / LOAD_WALK_MS;
        target = samplePath(door, mid, rear, t);
        carrying = true;
        walking = true;
        carryAmount = 1;
      } else if (elapsed < LOAD_WALK_MS + LOAD_PAUSE_MS) {
        target = rear;
        faceVan = true;
        const p = (elapsed - LOAD_WALK_MS) / LOAD_PAUSE_MS;
        if (p < 0.65) {
          carrying = true;
          carryAmount = 1;
          dropAmount = smoothstep01(p / 0.65);
        } else {
          carrying = false;
          carryAmount = 1 - smoothstep01((p - 0.65) / 0.35);
          dropAmount = 1;
        }
      } else {
        if (van) {
          // The crate handoff fixes the approach and timing. Use the same
          // car-relative path sampler as ordinary passengers.
          const start = vehicleLocalPoint(rear,van);
          const cached = this.boardRoute;
          if (!cached || Math.abs(cached.origin.side-start.side) > .001 ||
              Math.abs(cached.origin.along-start.along) > .001) {
            this.boardRoute = {...boardingRoute(start,DOCKSIDE_BOARD_ROUTE),
              origin:start, walkMs:LOAD_SPRINT_MS};
          }
          this.boardRoute.start = rear;
          target = sampleBoardingRoute(van,this.boardRoute,boardTime);
          walking = true;
        }
      }
    } else if (this.stage === "delivery" && phase === "unloading") {
      const elapsed = Date.now() - phaseStartedAt;
      const walkMs = UNLOAD_MS * 0.55;
      if (elapsed < walkMs) {
        const t = elapsed / walkMs;
        target = samplePath(door, mid, rear, t);
        walking = true;
      } else {
        target = rear;
        faceVan = true;
        const p = Math.min(1, (elapsed - walkMs) / (UNLOAD_MS - walkMs));
        carrying = p > 0.25;
        carryAmount = smoothstep01(p);
        dropAmount = 1 - smoothstep01(p);
      }
    }

    // Smooth toward the phase target so resets (drive-off) walk back
    // instead of teleporting.
    const pos = this.workerPos ?? { ...door };
    const dx = target.x - pos.x, dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    const activePhase = phase === "loading" || phase === "unloading";
    const maxStep = (activePhase ? 14 : 3.4) * dt;
    if (dist > 0.02) {
      const step = Math.min(dist, Math.max(maxStep, dist * dt * 6));
      pos.x += (dx / dist) * step;
      pos.z += (dz / dist) * step;
      walking = walking || !activePhase;
      this.worker.group.rotation.y = Math.atan2(dx, dz);
    } else if ((faceVan || !activePhase) && van) {
      this.worker.group.rotation.y = Math.atan2(van.x - pos.x, van.z - pos.z);
    } else if (!activePhase) {
      this.worker.group.rotation.y = Math.atan2(objective.x - pos.x, objective.z - pos.z);
    }
    this.workerPos = pos;
    const ground = this.groundHeight?.(pos.x, pos.z) ?? 0;
    this.worker.group.position.set(pos.x, ground + 0.04, pos.z);
    this.crate.visible = carrying;
    if (boarding) this.worker.setPose("run",this.animTime * 7.6);
    else this.worker.setPose(walking ? "walk" : "idle", this.animTime * 1.7);
    this._applyCarryPose(carryAmount, dropAmount, walking);
  }
}
