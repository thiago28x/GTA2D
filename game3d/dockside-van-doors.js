import * as THREE from "three";

// The road shell is solid. This temporary rear opening covers its face while
// the two hinged leaves move, without changing shared road-model buffers.
export class DocksideVanDoors {
  constructor() { this.vehicle = null; this.parts = null; this.open = 0; }

  setVehicle(vehicle) {
    if (this.vehicle === vehicle) return;
    this.clear();
    this.vehicle = vehicle?.carId === "cargoVan" ? vehicle : null;
  }

  build() {
    const body = this.vehicle?.bodyGroup;
    if (!body) return;
    const group = new THREE.Group();
    group.name = "DocksideCargoDoors";
    const dark = new THREE.MeshLambertMaterial({ color: 0x252a30 });
    const paint = new THREE.MeshLambertMaterial({ color: this.vehicle.colorHex ?? 0xe8e0cc });
    const trim = new THREE.MeshLambertMaterial({ color: 0x30343a });
    const openingGeometry = new THREE.BoxGeometry(0.025, 0.98, 1.31);
    const leafGeometry = new THREE.BoxGeometry(0.045, 0.98, 0.65);
    const handleGeometry = new THREE.BoxGeometry(0.025, 0.075, 0.13);
    const opening = new THREE.Mesh(openingGeometry, dark);
    opening.position.set(-1.985, 0.88, 0);
    group.add(opening);
    const leaves = [-1, 1].map(side => {
      const hinge = new THREE.Group();
      hinge.position.set(-2.015, 0.88, side * 0.655);
      const leaf = new THREE.Mesh(leafGeometry, paint);
      leaf.position.z = -side * 0.325;
      const handle = new THREE.Mesh(handleGeometry, trim);
      handle.position.set(-0.035, -0.05, -side * 0.53);
      hinge.add(leaf, handle);
      group.add(hinge);
      return { hinge, side };
    });
    body.add(group);
    this.parts = { group, leaves, geometries: [openingGeometry, leafGeometry, handleGeometry], materials: [dark, paint, trim] };
  }

  tick(dt, target) {
    if (!this.vehicle) return;
    const step = Math.max(0, dt) * 2.5;
    this.open += Math.max(-step, Math.min(step, target - this.open));
    if (this.open <= 0.001 && target <= 0) {
      this.open = 0;
      this.disposeParts();
      return;
    }
    if (!this.parts) this.build();
    if (!this.parts) return;
    const eased = this.open * this.open * (3 - 2 * this.open);
    for (const { hinge, side } of this.parts.leaves) hinge.rotation.y = side * eased * 1.4;
  }

  disposeParts() {
    if (!this.parts) return;
    this.parts.group.removeFromParent();
    for (const geometry of this.parts.geometries) geometry.dispose();
    for (const material of this.parts.materials) material.dispose();
    this.parts = null;
  }

  clear() { this.disposeParts(); this.vehicle = null; this.open = 0; }
}
