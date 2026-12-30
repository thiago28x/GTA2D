import * as THREE from "three";

// Outdoor objects can keep updating while an interior is active. Hiding their
// shared parent prevents those updates from making exterior objects visible.
export class OutdoorScene {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  setVisible(visible) {
    this.group.visible = visible;
  }
}
