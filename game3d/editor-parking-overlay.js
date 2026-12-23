import { parkingSpotStyle } from "../shared/parking-spots.js";
import { disposeParkingSpotMesh, makeParkingSpotMesh } from "./parking-spot-gizmos.js";

// Owned only by the map editor. Keep exact raycast pads, arrows and material
// choices while moving geometry by transform rather than disposing it.
export class EditorParkingOverlay {
  constructor(group) {
    this.group = group;
    this.entries = new Map();
  }

  sync(rows) {
    const previous = this.entries;
    const next = this.entries = new Map();
    for (const { ownerId, slot, spot, pose, y, active, selected, style = parkingSpotStyle(spot) } of rows) {
      const key = ownerId + "\0" + spot.id + "\0" + slot;
      const found = previous.get(key);
      let marker;
      const current = found?.style;
      if (current && current.color === style.color && current.width === style.width && current.length === style.length &&
          found.active === active && found.selected === selected) {
        previous.delete(key);
        marker = found.marker;
        if (marker.position.x !== pose.x || marker.position.y !== y + .16 || marker.position.z !== pose.z ||
            marker.rotation.y !== pose.heading) {
          marker.position.set(pose.x, y + .16, pose.z);
          marker.rotation.y = pose.heading;
          marker.updateMatrixWorld(true);
        }
        Object.assign(marker.children[0].userData.parkingTarget, { x: pose.x, z: pose.z });
        next.set(key, found);
      } else {
        marker = makeParkingSpotMesh(pose, spot, active, selected, y, style);
        marker.children[0].userData.parkingTarget = { ownerId, spotId: spot.id, x: pose.x, z: pose.z };
        next.set(key, { marker, style, active, selected });
      }
    }
    for (const { marker } of previous.values()) disposeParkingSpotMesh(marker);
    const markers = [...next.values()].map(entry => entry.marker);
    if (markers.some((marker, i) => marker !== this.group.children[i])) {
      // Adding existing children only on structural/order changes preserves
      // drawing and exact first-hit ordering for overlapping authored spots.
      for (const marker of markers) {
        this.group.add(marker);
        marker.updateMatrixWorld(true);
      }
    }
  }

  clear() {
    for (const { marker } of this.entries.values()) disposeParkingSpotMesh(marker);
    this.entries.clear();
  }
}
