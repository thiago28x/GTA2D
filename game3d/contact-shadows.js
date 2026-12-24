import * as THREE from "three";

const CAPACITY = 128;
const RANGE_SQ = 65 ** 2;

function makeBlob() {
  const size = 32;
  const bytes = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const a = (y * size + x) * 4;
    const r = Math.hypot((x + 0.5) * 2 / size - 1, (y + 0.5) * 2 / size - 1);
    bytes.set([255, 255, 255, Math.round(160 * (1 - THREE.MathUtils.smoothstep(r, 0.18, 0.98)))], a);
  }
  const texture = new THREE.DataTexture(bytes, size, size);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// One color-pass draw, no scene-depth readback, shadow map or normal pass.
export class ContactShadows {
  constructor(scene) {
    const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.texture = makeBlob();
    const material = new THREE.MeshBasicMaterial({
      map: this.texture, color: 0x161226, transparent: true, opacity: 1, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
    this.mesh.name = "Contact shadows";
    this.mesh.layers.set(1);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.pose = new THREE.Object3D();
    this.pose.rotation.order = "YXZ";
    scene.add(this.mesh);
  }

  setStrength(opacity = 1) {
    this.mesh.material.opacity = THREE.MathUtils.clamp(opacity, 0, 1);
  }

  hide() {
    this.mesh.visible = false;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }

  add(group, y, width, length, yaw = 0, pitch = 0, roll = 0) {
    if (!group?.visible || !Number.isFinite(y) || this.mesh.count >= CAPACITY) return;
    const { x, z } = group.position;
    if ((x - this.target.x) ** 2 + (z - this.target.z) ** 2 > RANGE_SQ) return;
    const pose = this.pose;
    pose.position.set(x, y + 0.033, z);
    pose.rotation.set(pitch, yaw, roll, "YXZ");
    pose.scale.set(width, 1, length);
    pose.updateMatrix();
    this.mesh.setMatrixAt(this.mesh.count++, pose.matrix);
  }

  addVehicle(car) {
    if (!car?.group?.visible || car.sinking || (car.altitude || 0) > 0.32 ||
        car.spec?.category === "watercraft" || car.spec?.flight === "water" || car.spec?.flight === "amphibian") return;
    const ground = car.groundY - (car.baseGroundY || 0);
    const { x: pitch, z: roll } = car.group.rotation;
    this.add(car.group, ground, (car.halfW || 0.85) * 2.45, (car.halfD || 1.7) * 2.35,
      car.heading, THREE.MathUtils.clamp(pitch, -0.4, 0.4), THREE.MathUtils.clamp(roll, -0.4, 0.4));
  }

  update(target, player, vehicles, npcs) {
    this.target = target;
    this.mesh.count = 0;
    if (player.isInVehicle) this.addVehicle(player.vehicle);
    else if (!player.isSwimming && !player.isEnteringVehicle && !player.eject) {
      this.add(player.group, player.group.position.y - (player.jumpY || 0), 1.3, 1.3);
    }
    for (const car of vehicles) {
      if (car !== player.vehicle) this.addVehicle(car);
    }
    for (const npc of npcs.values()) {
      const group = npc.built?.group;
      if (group?.visible && !npc.seated && group.position.y > -0.75) {
        this.add(group, group.position.y - 0.04, 1.05, 1.05);
      }
    }
    this.mesh.visible = this.mesh.count !== 0;
    if (this.mesh.visible) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
