import * as THREE from "three";
import { parkingSpotStyle } from "../shared/parking-spots.js";

// Editor-only directional marker, with +Z at the head. Unlike a parking
// footprint, it is never raycast, serialized, or added to the game scene.
export function makePierDirectionArrow() {
  const shape = new THREE.Shape()
    .moveTo(-.16, -.85).lineTo(.16, -.85).lineTo(.16, .16).lineTo(.47, .16)
    .lineTo(0, .94).lineTo(-.47, .16).lineTo(-.16, .16).closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(Math.PI / 2);
  const arrow = new THREE.Group();
  const make = color => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
  }));
  const outline = make(0x193337);
  outline.scale.set(1.27, 1, 1.16);
  outline.renderOrder = 993;
  const fill = make(0x8dffe1);
  fill.renderOrder = 994;
  arrow.add(outline, fill);
  arrow.visible = false;
  return arrow;
}

export function makeParkingSpotMesh(worldPose, spot, isActive, isSelectedBuilding, groundY = 0, style = parkingSpotStyle(spot)) {
  const { color, width, length } = style;
  const group = new THREE.Group();
  group.position.set(worldPose.x, groundY + 0.16, worldPose.z);
  group.rotation.y = worldPose.heading;

  const baseColor = new THREE.Color(color);
  const fillOpacity = isActive ? 0.38 : isSelectedBuilding ? 0.22 : 0.11;
  const lineColor = isActive ? 0xffd15d : baseColor;

  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshBasicMaterial({
      color: baseColor,
      transparent: true,
      opacity: fillOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.renderOrder = 950;
  group.add(pad);

  const hw = width * 0.5, hl = length * 0.5;
  const borderPts = [
    new THREE.Vector3(-hw, 0.02, -hl),
    new THREE.Vector3(hw, 0.02, -hl),
    new THREE.Vector3(hw, 0.02, hl),
    new THREE.Vector3(-hw, 0.02, hl),
  ];
  const border = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(borderPts),
    new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: isActive ? 1 : isSelectedBuilding ? 0.9 : 0.45, depthTest: !isActive })
  );
  border.renderOrder = 951;
  group.add(border);

  // Heading arrow pointing along local +Z (matches spawn heading convention)
  const arrowY = isActive ? 0.12 : 0.06;
  const arrowColor = isActive ? 0xffd15d : 0xff453a;
  const arrowMat = new THREE.MeshBasicMaterial({ color: arrowColor, transparent: true, opacity: isSelectedBuilding ? 0.95 : 0.45, depthTest: !isActive });
  const shaftLen = Math.max(1.2, length * 0.52);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(isActive ? 0.18 : 0.12, 0.05, shaftLen), arrowMat);
  shaft.position.set(0, arrowY, -length * 0.08);
  shaft.renderOrder = 952;
  group.add(shaft);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(isActive ? 0.42 : 0.3, isActive ? 0.85 : 0.65, 4), arrowMat);
  cone.rotation.x = Math.PI / 2;
  cone.rotation.y = Math.PI / 4;
  cone.position.set(0, arrowY, shaftLen * 0.5 - length * 0.08 + 0.3);
  cone.renderOrder = 952;
  group.add(cone);

  return group;
}

export function disposeParkingSpotMesh(marker) {
  marker.removeFromParent();
  const geometries = new Set(), materials = new Set();
  marker.traverse(node => {
    if (node.geometry) geometries.add(node.geometry);
    if (node.material) materials.add(node.material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}

export function clearParkingSpotMeshes(parkingOverlayGroup) {
  while (parkingOverlayGroup.children.length) disposeParkingSpotMesh(parkingOverlayGroup.children.at(-1));
}
