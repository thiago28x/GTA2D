import * as THREE from "three";

// Three walks invisible descendants for matrix updates even when no pass
// draws them. The exterior is an identity parent. Resume the ordinary walk
// before the first visible draw, including children added during a visit.
class ExteriorGroup extends THREE.Group {
  updateMatrixWorld(force) {
    if (this.visible) super.updateMatrixWorld(force);
  }
}

// Outdoor objects can keep updating while an interior is active. Hiding their
// shared parent prevents those updates from making exterior objects visible.
export class OutdoorScene {
  constructor(scene) {
    this.group = new ExteriorGroup();
    scene.add(this.group);
  }

  get visible() {
    return this.group.visible;
  }

  setVisible(visible) {
    this.group.visible = visible;
  }
}
