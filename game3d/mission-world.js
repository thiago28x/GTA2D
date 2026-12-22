import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";
import { createNameTag } from "./nametag.js";
import { LOAD_PAUSE_MS, LOAD_WALK_MS } from "../shared/dockside-mission.js";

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
    this.chevMat = chevMat;
    this.group.add(this.ring, this.disc, this.chevron);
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
    // Exactly one objective indicator: talk steps get the chevron over the
    // NPC, take_car is owned by the car marker, everything else ring+chevron.
    this.group.visible = Boolean(objective && objective.kind !== "intro" && objective.kind !== "take_car");
    if (objective) {
      this.color = objective.role === "dropoff" || run.stepIndex > 0 ? DESTINATION : PICKUP;
      const ground = this.groundHeight?.(objective.x, objective.z) ?? 0;
      this.group.position.set(objective.x, ground + 0.2, objective.z);
      const ringVisible = objective.kind !== "talk";
      this.ring.visible = ringVisible;
      this.disc.visible = ringVisible;
      this.ring.scale.set(objective.radius, objective.radius, 1);
      this.disc.scale.set(objective.radius, objective.radius, 1);
      this.ring.material.color.setHex(this.color);
      this.disc.material.color.setHex(this.color);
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
      const pulse = 1 + Math.sin(this.animTime * 2.6) * 0.025;
      const radius = (this.objective?.radius ?? 1) * pulse;
      this.ring.scale.set(radius, radius, 1);
      this.disc.scale.set(radius, radius, 1);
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

function crateMesh(size = 0.72) {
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

/**
 * Dockside Drop loading sequence: a warehouse worker carries the crate
 * from the Citrus Fish Packing door to the back of Redban's van, loads
 * it, and walks back. Driven by the server phase clock in the objective,
 * so a reconnect mid-sequence resumes at the right beat.
 */
export class DocksideLoader {
  constructor(scene, groundHeight = null) {
    this.scene = scene;
    this.groundHeight = groundHeight;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.worker = buildNpc(WORKER_CONFIG);
    this.crate = crateMesh(0.66);
    this.crate.position.set(0, 1.42, 0.52);
    this.worker.group.add(this.crate);
    this.group.add(this.worker.group);
    // Dock dressing at the warehouse door: pallet + waiting crates.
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
    this.props.add(stackA, stackB, stackC);
    this.group.add(this.props);
    this.objective = null;
    this.animTime = 0;
    this.workerPos = null;
  }

  update(run) {
    const objective = run?.objective;
    const active = run?.status === "active" && objective?.dockside?.stage === "load";
    this.objective = active ? objective : null;
    this.group.visible = Boolean(active);
    if (!active) return;
    const door = objective.door ?? objective;
    const ground = this.groundHeight?.(door.x, door.z) ?? 0;
    this.props.position.set(door.x + 1.6, ground + 0.04, door.z + 0.6);
    if (!this.workerPos) this.workerPos = { x: door.x, z: door.z };
  }

  tick(dt, van) {
    if (!this.objective) { this.workerPos = null; return; }
    this.animTime += dt;
    const objective = this.objective;
    const door = objective.door ?? objective;
    const { phase, phaseStartedAt } = objective.dockside;
    // Rear of the van, where the crate goes in.
    const rear = van
      ? { x: van.x - Math.sin(van.heading) * 2.9, z: van.z - Math.cos(van.heading) * 2.9 }
      : { x: objective.x, z: objective.z };
    let target = door;
    let carrying = false;
    let walking = false;
    if (phase === "loading") {
      const elapsed = Date.now() - phaseStartedAt;
      if (elapsed < LOAD_WALK_MS) {
        const t = elapsed / LOAD_WALK_MS;
        target = { x: door.x + (rear.x - door.x) * t, z: door.z + (rear.z - door.z) * t };
        carrying = true; walking = true;
      } else if (elapsed < LOAD_WALK_MS + LOAD_PAUSE_MS) {
        target = rear;
        carrying = elapsed < LOAD_WALK_MS + LOAD_PAUSE_MS * 0.55;
      } else {
        const t = Math.min(1, (elapsed - LOAD_WALK_MS - LOAD_PAUSE_MS) / LOAD_WALK_MS);
        target = { x: rear.x + (door.x - rear.x) * t, z: rear.z + (door.z - rear.z) * t };
        walking = t < 1;
      }
    }
    // Smooth toward the phase target so resets (drive-off) walk back
    // instead of teleporting.
    const pos = this.workerPos ?? { ...door };
    const dx = target.x - pos.x, dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    const maxStep = (phase === "loading" ? 14 : 3.4) * dt;
    if (dist > 0.02) {
      const step = Math.min(dist, Math.max(maxStep, dist * dt * 6));
      pos.x += (dx / dist) * step;
      pos.z += (dz / dist) * step;
      walking = walking || phase !== "loading";
      this.worker.group.rotation.y = Math.atan2(dx, dz);
    } else if (phase !== "loading" && van) {
      this.worker.group.rotation.y = Math.atan2(van.x - pos.x, van.z - pos.z);
    }
    this.workerPos = pos;
    const ground = this.groundHeight?.(pos.x, pos.z) ?? 0;
    this.worker.group.position.set(pos.x, ground + 0.04, pos.z);
    this.crate.visible = carrying;
    this.worker.setPose(walking ? "walk" : "idle", this.animTime * 1.7);
  }
}
