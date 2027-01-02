import * as THREE from "three";
import { DOCKSIDE_BIKE, DOCKSIDE_BIKE_PAINTS } from "../shared/dockside-bikes.js";
import { buildCar } from "../cars3d/builders.js";
import { buildNpc } from "../npcs3d/builders.js";
import { applySeatedRiderTransform, getSeatedRiderPose } from "./seated-rider.js";
import { VehicleSuspension } from "./suspension.js";
import { buildWeaponMesh, getWeaponMuzzleWorldPosition } from "./weapon-models.js";

// Owner-only snapshots. These actors never enter traffic or local hit detection.
export class DocksideBikers {
  constructor(scene, groundHeight) {
    this.scene = scene;
    this.groundHeight = groundHeight;
    this.actors = new Map();
    this.spares = new Map();
    this.muzzle = new THREE.Vector3();
    this.time = 0;
  }

  // Prepare at most one detached rig per loading frame and use it in both waves.
  prepare() {
    if (this.spares.size < 2) {
      const lead = this.spares.size;
      this.spares.set(lead,this.build(lead));
    }
  }

  build(lead) {
    const bike = buildCar(DOCKSIDE_BIKE, { forwardAxis:"z", color:DOCKSIDE_BIKE_PAINTS[lead ? 1 : 0] });
    bike.carId = DOCKSIDE_BIKE;

    bike.group.rotation.order = "YXZ";

    const rider = buildNpc(lead ? "biker_heavy" : "biker_babe");
    const gun = buildWeaponMesh("pistol");
    rider.parts.rightHandMount.add(gun.group);
    return {bike,rider,gun,suspension:new VehicleSuspension()};
  }

  spawn(b) {
    const lead = b.id % 2;
    const actor = this.spares.get(lead) ?? this.build(lead);
    this.spares.delete(lead);
    const {bike,rider,gun} = actor;
    bike.heading = b.heading;
    bike.group.position.set(b.x,0,b.z);
    bike.group.rotation.set(0,b.heading,0);
    gun.group.visible = true;
    this.scene.add(bike.group,rider.group);
    Object.assign(actor,{shots:b.shots,recoil:0,fall:0});
    this.actors.set(b.id, actor);
    return actor;
  }

  remove(id) {
    const actor = this.actors.get(id);
    this.scene.remove(actor.bike.group,actor.rider.group);
    this.actors.delete(id);
    this.spares.set(id % 2,actor);
  }

  dispose({bike,rider,gun}) {
    gun.group.removeFromParent();
    gun.dispose();
    rider.dispose();
    bike.dispose();
  }

  clear() {
    for (const id of this.actors.keys()) this.remove(id);
    for (const actor of this.spares.values()) this.dispose(actor);
    this.spares.clear();
    this.travisShots = undefined;
  }

  tick(dt, van, chase, fx, travisMuzzle) {
    this.time += dt;
    for (const id of this.actors.keys()) {
      if (!chase.bikers.some(b => b.id === id)) this.remove(id);
    }
    for (const b of chase.bikers) {
      const actor = this.actors.get(b.id) ?? this.spawn(b);
      const { bike, rider, gun, suspension } = actor;
      const p = bike.group.position;
      const blend = 1 - Math.exp(-22 * dt);
      p.x += (b.x - p.x) * blend;
      p.z += (b.z - p.z) * blend;
      const ground = this.groundHeight(p.x, p.z) ?? 0;
      const delta = b.heading - bike.heading;
      bike.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * blend;
      bike.group.rotation.y = bike.heading;
      p.y = ground;

      if (chase.travisShots > this.travisShots && b.id === chase.travisTarget) {
        const h = van.heading;
        fx.spawnShot(travisMuzzle ?? {
          x:van.x - Math.cos(h) + .7*Math.sin(h), y:(van.groundY ?? 0)+1.5,
          z:van.z + Math.sin(h) + .7*Math.cos(h),
        }, { x:p.x, y:ground + (chase.travisHit ? 1.3 : 2.3), z:p.z },
        chase.travisHit, { tracerColor:"#fff280", muzzleLight:false, shake:0 });
      }
      if (b.hp <= 0) {
        gun.group.visible = false;
        const t = actor.fall = Math.min(1, actor.fall + dt * 2.4);
        bike.group.rotation.z = Math.min(1, t * 1.5) * 1.42;
        p.y += .24 * t;
        rider.group.position.set(p.x + Math.cos(bike.heading)*t,
          ground + Math.sin(t*Math.PI)*.65, p.z - Math.sin(bike.heading)*t);
        rider.group.rotation.y = bike.heading;
        rider.setPose(t < 1 ? "eject" : "downed", this.time);
        continue;
      }
      suspension.animateWheels(bike.wheels, b.speed, dt);
      suspension.animateKickstand(bike.kickstand, 1, dt);
      applySeatedRiderTransform(rider.group, bike);
      const fired = b.shots > actor.shots;
      actor.shots = b.shots;
      actor.recoil = fired ? 1 : Math.max(0, actor.recoil - dt*6);
      const yaw = Math.atan2(van.x-p.x, van.z-p.z) - bike.heading;
      const pose = getSeatedRiderPose(bike, b.speed);
      pose.weapon = { id:"pistol", holdStyle:"pistol", driveBy:true, aimActive:true,
        aimYaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)), recoil:actor.recoil };
      rider.setPose(pose.state, this.time, pose);
      if (fired) {
        getWeaponMuzzleWorldPosition(gun, this.muzzle);
        fx.spawnShot(this.muzzle, { x:van.x, y:(van.groundY ?? 0)+(b.hit ? 1.3 : 2.95),
          z:van.z }, b.hit, { tracerColor:"#ff6944", muzzleLight:false, shake:0 });
      }
    }
    this.travisShots = chase.travisShots;
  }
}
