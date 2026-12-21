import * as THREE from "three";
import { ENCLOSED_GARAGE_DIMS } from "../../shared/vehicle-ownership.js";

function box(w, h, d, color, roughness = 0.85, metalness = 0.05) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addRollupDoor(group, x, y, z, w, h, doorColor = "#c8d0d8", frameColor = "#343a42") {
  const frameDepth = 0.22;
  const topFrame = box(w + 0.3, 0.22, frameDepth, frameColor, 0.5, 0.4);
  topFrame.position.set(x, y + h / 2 + 0.11, z);
  group.add(topFrame);

  const leftFrame = box(0.18, h, frameDepth, frameColor, 0.5, 0.4);
  leftFrame.position.set(x - w / 2 - 0.09, y, z);
  group.add(leftFrame);

  const rightFrame = box(0.18, h, frameDepth, frameColor, 0.5, 0.4);
  rightFrame.position.set(x + w / 2 + 0.09, y, z);
  group.add(rightFrame);

  const panel = box(w, h, 0.1, doorColor, 0.55, 0.35);
  panel.position.set(x, y, z - 0.05);
  group.add(panel);

  const slatCount = Math.max(4, Math.floor(h / 0.42));
  for (let i = 1; i < slatCount; i++) {
    const slat = box(w - 0.08, 0.04, 0.13, "#6d7682", 0.6, 0.35);
    slat.position.set(x, y - h / 2 + (h * i) / slatCount, z - 0.03);
    slat.userData.cityFineDetail = true;
    group.add(slat);
  }

  const handle = box(0.55, 0.06, 0.16, "#22262b", 0.4, 0.6);
  handle.position.set(x, y - h / 2 + 0.35, z + 0.02);
  handle.userData.cityFineDetail = true;
  group.add(handle);

  const lampHousing = box(0.5, 0.12, 0.22, "#2a3038", 0.4, 0.5);
  lampHousing.position.set(x, y + h / 2 + 0.34, z + 0.12);
  group.add(lampHousing);

  const lampGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.06, 0.14),
    new THREE.MeshStandardMaterial({
      color: "#fff3c4",
      emissive: "#ffcf70",
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );
  lampGlow.position.set(x, y + h / 2 + 0.27, z + 0.14);
  group.add(lampGlow);
}

// Dimensions sourced from shared/vehicle-ownership.js (pure JS, no Three.js dependency).

/**
 * Enclosed 3D Garage Building Archetype.
 * Supports variants: "single" | "multiBay" | "boatHangar" | "helipadGarage"
 */
export function buildEnclosedGarage(recipe = {}) {
  const group = new THREE.Group();
  const variant = recipe.variant || "single";
  const wallColor = recipe.wallColor || (variant === "boatHangar" ? "#7ea8b0" : "#e3dccf");
  const trimColor = recipe.trimColor || "#2c3540";
  const roofColor = recipe.roofColor || (variant === "boatHangar" ? "#3b6e68" : "#565e68");
  const accentColor = recipe.accentColor || "#e8762c";
  const doorColor = recipe.doorColor || "#cfd6de";

  const dims = ENCLOSED_GARAGE_DIMS[variant] || ENCLOSED_GARAGE_DIMS.single;
  group.userData.supportSize = [dims.w, dims.d];

  // Concrete foundation & driveway apron (groundPad so vehicles drive cleanly over apron)
  const foundation = box(dims.w + 0.6, 0.24, dims.d + 0.6, "#8c9196", 0.92, 0.02);
  foundation.position.set(0, 0.12, 0);
  group.add(foundation);

  const apron = box(dims.w + 0.4, 0.08, 3.6, "#696f76", 0.95, 0.02);
  apron.position.set(0, 0.04, dims.d / 2 + 1.8);
  apron.userData.groundPad = true;
  group.add(apron);

  // Main enclosed building shell
  const body = box(dims.w, dims.h, dims.d, wallColor, 0.88, 0.04);
  body.position.set(0, 0.24 + dims.h / 2, 0);
  group.add(body);

  // Accent stripe wrapping the upper facade
  const stripe = box(dims.w + 0.08, 0.34, dims.d + 0.08, accentColor, 0.65, 0.1);
  stripe.position.set(0, 0.24 + dims.h - 0.45, 0);
  group.add(stripe);

  // Roof & parapet trim
  const roof = box(dims.w + 0.4, 0.32, dims.d + 0.4, roofColor, 0.82, 0.12);
  roof.position.set(0, 0.24 + dims.h + 0.16, 0);
  group.add(roof);

  const parapetFront = box(dims.w + 0.44, 0.42, 0.26, trimColor, 0.7, 0.15);
  parapetFront.position.set(0, 0.24 + dims.h + 0.36, dims.d / 2 + 0.08);
  group.add(parapetFront);

  // Roll-up enclosed garage bay doors on +Z front face
  const frontZ = dims.d / 2 + 0.02;
  const totalBaySpan = dims.bays * dims.bayW + (dims.bays - 1) * 0.65;
  const startX = -totalBaySpan / 2 + dims.bayW / 2;
  for (let i = 0; i < dims.bays; i++) {
    const bx = startX + i * (dims.bayW + 0.65);
    addRollupDoor(group, bx, 0.24 + dims.bayH / 2, frontZ, dims.bayW, dims.bayH, doorColor, trimColor);
  }

  // Side pedestrian access door (+X wall)
  const sideDoor = box(0.12, 2.1, 1.0, trimColor, 0.7, 0.15);
  sideDoor.position.set(dims.w / 2 + 0.02, 0.24 + 1.05, 0);
  group.add(sideDoor);

  if (recipe.afterhours && typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 160;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#111221";
    ctx.fillRect(0,0,1024,160);
    ctx.fillStyle = "#ff799f";
    ctx.font = "italic 900 100px sans-serif";
    ctx.fillText("AFTERHOURS",32,112,670);
    ctx.font = "bold 56px monospace";
    ctx.fillStyle = "#d6ff6f";
    ctx.fillText("CUSTOMS",730,110);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8,1.25),new THREE.MeshBasicMaterial({map}));
    sign.position.set(0,dims.h+.86,frontZ+.28);
    group.add(sign);
  }
  if (variant === "helipadGarage") {
    const padY = 0.24 + dims.h + 0.34;
    const padCircle = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.2, 0.06, 24),
      new THREE.MeshStandardMaterial({ color: "#3b414a", roughness: 0.9 })
    );
    padCircle.position.set(0, padY, 0);
    group.add(padCircle);

    const hLeft = box(0.45, 0.08, 3.2, "#f5c84c", 0.5, 0.05);
    hLeft.position.set(-1.1, padY + 0.02, 0);
    group.add(hLeft);
    const hRight = box(0.45, 0.08, 3.2, "#f5c84c", 0.5, 0.05);
    hRight.position.set(1.1, padY + 0.02, 0);
    group.add(hRight);
    const hBar = box(2.2, 0.08, 0.45, "#f5c84c", 0.5, 0.05);
    hBar.position.set(0, padY + 0.02, 0);
    group.add(hBar);

    for (const [cx, cz] of [[-4.8, -4.4], [4.8, -4.4], [-4.8, 4.4], [4.8, 4.4]]) {
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 0.28, 8),
        new THREE.MeshStandardMaterial({ color: "#ff5a5a", emissive: "#ff2a2a", emissiveIntensity: 0.9 })
      );
      beacon.position.set(cx, padY + 0.14, cz);
      group.add(beacon);
    }
  } else if (variant === "boatHangar") {
    const ridge = box(dims.w + 0.2, 0.9, dims.d + 0.2, roofColor, 0.8, 0.12);
    ridge.position.set(0, 0.24 + dims.h + 0.72, 0);
    group.add(ridge);
  } else if (variant === "multiBay") {
    const signBox = box(5.4, 0.85, 0.35, "#1f2430", 0.5, 0.2);
    signBox.position.set(0, 0.24 + dims.h + 0.95, dims.d / 2 - 0.1);
    group.add(signBox);
    const neonBar = new THREE.Mesh(
      new THREE.BoxGeometry(5.0, 0.18, 0.4),
      new THREE.MeshStandardMaterial({ color: "#35f0d4", emissive: "#22e0c4", emissiveIntensity: 1.0 })
    );
    neonBar.position.set(0, 0.24 + dims.h + 0.95, dims.d / 2 - 0.05);
    group.add(neonBar);
  }

  return group;
}
