import * as THREE from "three";

const PICKUP = 0xffd166;
const DESTINATION = 0x5bf4ed;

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
  }

  update(run) {
    const objective = run?.objective;
    this.objective = objective;
    this.group.visible = Boolean(objective);
    if (!objective) return;
    this.color = run.stepIndex === 0 ? PICKUP : DESTINATION;
    this.group.position.set(objective.x, 0.2, objective.z);
    this.ring.scale.set(objective.radius, objective.radius, 1);
    this.ring.material.color.setHex(this.color);
    this.beacon.material.color.setHex(this.color);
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
