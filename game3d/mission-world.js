import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";
import { createNameTag } from "./nametag.js";

const PICKUP = 0xffc61a;
const DESTINATION = 0xf43f7f;

// Curb spot inside the objective ring where the passenger waits / gets out.
function curbSpot(objective) {
  return objective.passengerCurb ?? { x: objective.x + 3.2, z: objective.z + 3.2 };
}

export class MissionMarker {
  constructor(scene, groundHeight = null) {
    this.groundHeight = groundHeight;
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
  }

  _ensurePassenger({ name, presetId }) {
    if (this.passenger?.presetId === presetId && this.passenger?.name === name) return;
    this._removePassenger();
    const built = buildNpc(presetId);
    const tag = createNameTag(name, { y: 2.05, color: "#ffc61a", maxDist: 16 });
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

  update(run) {
    const objective = run?.objective;
    this.objective = objective;
    this.group.visible = Boolean(objective && !["intro", "talk", "take_car"].includes(objective.kind));
    if (objective) {
      this.color = objective.role === "dropoff" || run.stepIndex > 0 ? DESTINATION : PICKUP;
      const ground = this.groundHeight?.(objective.x, objective.z) ?? 0;
      this.group.position.set(objective.x, ground + 0.2, objective.z);
      this.ring.scale.set(objective.radius, objective.radius, 1);
      this.ring.material.color.setHex(this.color);
      this.beacon.material.color.setHex(this.color);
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
    if (!this.passenger || this.passengerState === "none" || this.passengerState === "riding") return;
    this.animTime += dt;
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
