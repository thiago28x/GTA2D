import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";
import { createNameTag } from "./nametag.js";
import { LOAD_PAUSE_MS, LOAD_WALK_MS, UNLOAD_MS } from "../shared/dockside-mission.js";

const PICKUP = 0xffc61a;
const DESTINATION = 0xf43f7f;
const PARKING_DROP = 0x22f06a;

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

    // Rectangular green parking-spot marker for Dockside Drop bays.
    this.parkGroup = new THREE.Group();
    this.parkGroup.visible = false;
    this.parkFillMat = new THREE.MeshBasicMaterial({
      color: PARKING_DROP, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide,
    });
    this.parkFill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.parkFillMat);
    this.parkFill.rotation.x = -Math.PI / 2;
    this.parkFill.position.y = -0.01;
    this.parkBorderMat = new THREE.MeshBasicMaterial({
      color: PARKING_DROP, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide,
    });
    const borderGeo = new THREE.PlaneGeometry(1, 1);
    this.parkBorders = Array.from({ length: 4 }, () => {
      const bar = new THREE.Mesh(borderGeo, this.parkBorderMat);
      bar.rotation.x = -Math.PI / 2;
      return bar;
    });
    this.parkGroup.add(this.parkFill, ...this.parkBorders);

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

  _layoutParkBox(width, length) {
    // Slightly inset inside the painted stall stripes so the green frame reads
    // cleanly inside the bay without overlapping the white paint.
    const w = Math.max(1.2, width - 0.18);
    const l = Math.max(1.8, length - 0.18);
    const t = 0.13;
    this.parkFill.scale.set(w - t * 2, l - t * 2, 1);
    const [north, south, west, east] = this.parkBorders;
    north.scale.set(w, t, 1);
    north.position.set(0, 0, -l * 0.5 + t * 0.5);
    south.scale.set(w, t, 1);
    south.position.set(0, 0, l * 0.5 - t * 0.5);
    west.scale.set(t, l - t * 2, 1);
    west.position.set(-w * 0.5 + t * 0.5, 0, 0);
    east.scale.set(t, l - t * 2, 1);
    east.position.set(w * 0.5 - t * 0.5, 0, 0);
  }

  update(run) {
    const objective = run?.objective;
    this.objective = objective;
    // Exactly one objective indicator: talk steps get the chevron over the
    // NPC, take_car is owned by the car marker, everything else ring/bay+chevron.
    this.group.visible = Boolean(objective && objective.kind !== "intro" && objective.kind !== "take_car");
    if (objective) {
      const dockStage = objective.dockside?.stage;
      const parkBox = objective.parkingBox
        ?? ((dockStage === "load" || dockStage === "delivery")
          ? { width: 2.57, length: 4.24, heading: 0 }
          : null);
      this.parkBox = parkBox;
      this.color = parkBox ? PARKING_DROP : (objective.role === "dropoff" || run.stepIndex > 0 ? DESTINATION : PICKUP);
      const ground = this.groundHeight?.(objective.x, objective.z) ?? 0;
      const zoneVisible = objective.kind !== "talk";
      this.group.position.set(objective.x, ground + (parkBox ? 0.14 : 0.2), objective.z);
      this.ring.visible = zoneVisible && !parkBox;
      this.disc.visible = zoneVisible && !parkBox;
      this.parkGroup.visible = zoneVisible && Boolean(parkBox);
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
 * - At Citrus Fish Packing ("load"): a dock worker carries a crate from the
 *   warehouse staging pallet around to the back of Redban's parked van, sets
 *   it inside, and walks back.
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
    this.worker = buildNpc(WORKER_CONFIG);
    this.crate = crateMesh(0.66);
    this.crate.position.set(0, 1.18, 0.48);
    this.worker.group.add(this.crate);
    this.group.add(this.worker.group);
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
    const objective = run?.objective;
    const stage = run?.status === "active" ? objective?.dockside?.stage : null;
    const active = stage === "load" || stage === "delivery";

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

  tick(dt, van) {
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
        const t = Math.min(1, (elapsed - LOAD_WALK_MS - LOAD_PAUSE_MS) / LOAD_WALK_MS);
        target = samplePath(rear, mid, door, t);
        walking = t < 1;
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
    this.worker.setPose(walking ? "walk" : "idle", this.animTime * 1.7);
    this._applyCarryPose(carryAmount, dropAmount, walking);
  }
}
