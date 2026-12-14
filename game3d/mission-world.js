import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";
import { createNameTag } from "./nametag.js";

const PICKUP = 0xffd166;
const DESTINATION = 0x5bf4ed;

// Curb spot inside the objective ring where the passenger waits / gets out.
function curbSpot(objective) {
  return { x: objective.x + 3.2, z: objective.z + 3.2 };
}

export class MissionMarker {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.87, 1, 48),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.8, 12, 12, 1, true),
      new THREE.MeshBasicMaterial({
        transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    this.beacon.position.y = 6;
    this.group.add(this.ring, this.beacon);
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

    // Repo Man owner: stands by the target car, then chases it on foot for a
    // few seconds once taken before giving up.
    this.owner = null; // { presetId, name, built, tag }
    this.ownerState = "none"; // waiting | chasing
    this.ownerTime = 0;
  }

  _ensurePassenger({ name, presetId }) {
    if (this.passenger?.presetId === presetId && this.passenger?.name === name) return;
    this._removePassenger();
    const built = buildNpc(presetId);
    const tag = createNameTag(name, { y: 2.05, color: "#ffd166" });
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

  _ensureOwner({ name, presetId }) {
    if (this.owner?.presetId === presetId && this.owner?.name === name) return;
    this._removeOwner();
    const built = buildNpc(presetId);
    const tag = createNameTag(name, { y: 2.05, color: "#ff6b6b" });
    built.group.add(tag);
    built.group.visible = false;
    this.scene.add(built.group);
    this.owner = { presetId, name, built, tag };
  }

  _removeOwner() {
    if (!this.owner) return;
    this.owner.tag.userData.dispose?.();
    this.scene.remove(this.owner.built.group);
    this.owner.built.dispose();
    this.owner = null;
    this.ownerState = "none";
    this.ownerTime = 0;
  }

  _setPassengerState(state) {
    this.passengerState = state;
    this.stateTime = 0;
    if (this.passenger) {
      this.passenger.built.group.visible = state !== "riding" && state !== "none";
    }
  }

  update(run) {
    const objective = run?.objective;
    this.objective = objective;
    this.group.visible = Boolean(objective);
    if (objective) {
      this.color = objective.role === "dropoff" || objective.role === "repo_deliver"
        || run.stepIndex > 0 ? DESTINATION : PICKUP;
      this.group.position.set(objective.x, 0.2, objective.z);
      this.ring.scale.set(objective.radius, objective.radius, 1);
      this.ring.material.color.setHex(this.color);
      this.beacon.material.color.setHex(this.color);
    }

    // Repo owner: waiting by the car on the pickup step; the flip to the
    // delivery step means the car was taken, so they chase. Any run end
    // (abandon/fail/succeed/disconnect) removes them.
    if (objective?.owner && objective.role === "repo_pickup") {
      this._ensureOwner(objective.owner);
      if (this.ownerState !== "waiting") {
        const spot = objective.ownerSpot ?? curbSpot(objective);
        this.owner.built.group.position.set(spot.x, 0.04, spot.z);
        this.owner.built.group.visible = true;
        this.ownerState = "waiting";
        this.ownerTime = 0;
      }
    } else if (objective?.owner && objective.role === "repo_deliver") {
      if (this.owner && this.ownerState === "waiting") {
        this.ownerState = "chasing";
        this.ownerTime = 0;
      }
    } else if (this.owner) {
      this._removeOwner();
    }

    const passenger = objective?.passenger;
    if (passenger) {
      this._ensurePassenger(passenger);
      this.lastObjective = objective;
      if (objective.role === "pickup" && this.passengerState !== "waiting") {
        const spot = curbSpot(objective);
        this.passenger.built.group.position.set(spot.x, 0.04, spot.z);
        this._setPassengerState("waiting");
      } else if (objective.role === "dropoff"
        && (this.passengerState === "waiting" || this.passengerState === "none")) {
        // Just picked up: walk from the curb to the cab door, then ride hidden.
        const pos = this.passenger.built.group.position;
        this.from = { x: pos.x, z: pos.z };
        this._setPassengerState("boarding");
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

  _tickOwner(dt, player) {
    if (!this.owner || this.ownerState === "none") return;
    this.ownerTime += dt;
    const group = this.owner.built.group;
    const target = player?.isInVehicle && player.vehicle ? player.vehicle : player;

    if (this.ownerState === "waiting") {
      // Stand by the car, arms up, watching the player.
      if (target) {
        group.rotation.y = Math.atan2(target.x - group.position.x, target.z - group.position.z);
      }
      group.position.y = 0.04 + Math.abs(Math.sin(this.animTime * 3.2)) * 0.05;
      this.owner.built.setPose("panic", this.animTime);
      return;
    }

    // Chasing the taken car on foot; gives up after ~4 seconds.
    if (this.ownerTime > 4 || !target) {
      this._removeOwner();
      return;
    }
    const dx = target.x - group.position.x;
    const dz = target.z - group.position.z;
    const dist = Math.hypot(dx, dz);
    group.rotation.y = Math.atan2(dx, dz);
    if (dist > 2.4) {
      const step = Math.min(dist - 2.4, 6.5 * dt);
      group.position.x += (dx / dist) * step;
      group.position.z += (dz / dist) * step;
    }
    group.position.y = 0.04;
    this.owner.built.setPose("run", this.animTime * 1.6);
  }

  tick(dt, player) {
    this.animTime += dt;
    this._tickOwner(dt, player);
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
      group.position.y = 0.04 + Math.abs(Math.sin(this.animTime * 3.2)) * 0.05;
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
      group.position.set(x, 0.04, z);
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
    ctx.strokeStyle = "#181c22";
    ctx.lineWidth = 1.5;
    ctx.fillRect(-4, -4, 8, 8);
    ctx.strokeRect(-4, -4, 8, 8);
    ctx.restore();
  }
}
