import { addWaterContacts } from "./water-contact.js";
import * as THREE from "three";
import { UMBRELLA_TOWEL, UMBRELLA_DRESSING } from "../shared/ambient-furniture-data.js";
import { createBeachShower } from "./beach-shower.js";
import { createWorldBox } from "./geometry.js";
import { createManateeMailbox } from "./manatee-mailbox.js";
import { ROAD_CLOSURE_MESHES } from "./road-closure-props.js";
import { POOL_PROP_MESHES } from "./pool-props.js";
import { BEEHIVE_PROP_MESH } from "./beehive-prop.js";
import { FISHING_CAMP_MESHES } from "./fishing-camp-props.js";
import { createFenderBenderBillboard } from "./fender-bender-billboard.js";
import {
  createConcreteTexture,
  createHedgeTexture,
  createPixelMaterial,
  createSignTexture,
  createWoodPlankTexture,
} from "./textures.js";
import { createCanalGolfCart } from "./archetypes/canalGolfCart.js";
import { createVariationRng } from "./variations.js";

/**
 * Road, sidewalk and coastal street props.
 * Chunky pixel style matching buildings3d/props.js and the car catalog:
 * every prop sits on y=0, is centered on the origin and faces +Z.
 * Deliberately no tiny ground details (manhole covers, drain grates,
 * road reflectors) -- they do not read at this game's scale.
 */

// ---------------------------------------------------------------- helpers
function box(parent, w, h, d, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = createWorldBox(w, h, d, createPixelMaterial(color));
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

function cyl(parent, rTop, rBot, h, color, x = 0, y = 0, z = 0, seg = 10, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, h, seg),
    createPixelMaterial(color)
  );
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function cone(parent, r, h, color, x = 0, y = 0, z = 0, seg = 10, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), createPixelMaterial(color));
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function ball(parent, r, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), createPixelMaterial(color));
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Canvas face texture for a sign (drawn in a 256x256 box, transparent bg). */
function signFace(draw) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  draw(canvas.getContext("2d"));
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function facePlane(parent, w, h, tex, x, y, z, ry = 0) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshLambertMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
  );
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  parent.add(mesh);
  return mesh;
}

/** Pole + sign board with a drawn face on both sides. */
function poleSign(draw, w, h, poleH = 2.1, backing = "#d8dde2") {
  const group = new THREE.Group();
  cyl(group, 0.045, 0.045, poleH, "#8a929c", 0, poleH / 2, 0, 7);
  box(group, 0.3, 0.08, 0.3, "#6d757f", 0, 0.04, 0);
  const cy = poleH + h / 2 - 0.08;
  if (backing) box(group, w, h, 0.05, backing, 0, cy, 0);
  const tex = signFace(draw);
  facePlane(group, w, h, tex, 0, cy, 0.032);
  facePlane(group, w, h, tex, 0, cy, -0.032, Math.PI);
  return group;
}

function signText(ctx, text, x, y, size, color, weight = 900) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

// ---------------------------------------------------------- road & traffic
export function createSpeedBump() {
  const group = new THREE.Group();
  const hump = cyl(group, 0.3, 0.3, 3.2, "#2b2e35", 0, 0.02, 0, 12, 0, 0, Math.PI / 2);
  hump.scale.y = 1;
  hump.scale.x = 0.55;
  for (let i = 0; i < 8; i++) {
    if (i % 2 === 0) {
      box(group, 0.38, 0.07, 0.44, "#f2c230", -1.4 + i * 0.4, 0.16, 0);
    }
  }
  box(group, 3.3, 0.05, 0.66, "#1e2126", 0, 0.025, 0);
  return group;
}

export function createTrafficLight() {
  const group = new THREE.Group();
  cyl(group, 0.09, 0.11, 3.5, "#2e4a42", -1.15, 1.75, 0, 8);
  box(group, 0.42, 0.18, 0.42, "#243b34", -1.15, 0.09, 0);
  box(group, 2.3, 0.11, 0.11, "#2e4a42", 0, 3.45, 0);
  cyl(group, 0.03, 0.03, 0.34, "#243b34", 0.75, 3.24, 0, 6);
  box(group, 0.38, 1.02, 0.34, "#f2b71c", 0.75, 2.58, 0);
  const lamps = [
    ["#7a1a12", 2.92],
    ["#6b4a12", 2.58],
    ["#2ee66b", 2.24],
  ];
  for (const [color, y] of lamps) {
    cyl(group, 0.115, 0.115, 0.06, color, 0.75, y, 0.19, 12, Math.PI / 2);
    cyl(group, 0.115, 0.115, 0.06, color, 0.75, y, -0.19, 12, Math.PI / 2);
    box(group, 0.3, 0.05, 0.16, "#c9930f", 0.75, y + 0.14, 0.22, 0.35);
  }
  return group;
}

export function createStopSign() {
  return poleSign((ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = 128 + Math.cos(a) * 122;
      const py = 128 + Math.sin(a) * 122;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#c81e1e";
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = 128 + Math.cos(a) * 110;
      const py = 128 + Math.sin(a) * 110;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    signText(ctx, "STOP", 128, 132, 64, "#ffffff");
  }, 0.98, 0.98, 2.05, null);
}

export function createYieldSign() {
  return poleSign((ctx) => {
    ctx.fillStyle = "#c81e1e";
    ctx.beginPath();
    ctx.moveTo(14, 52);
    ctx.lineTo(242, 52);
    ctx.lineTo(128, 232);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(62, 78);
    ctx.lineTo(194, 78);
    ctx.lineTo(128, 182);
    ctx.closePath();
    ctx.fill();
  }, 0.98, 0.9, 2.05, null);
}

export function createStreetNameSign() {
  const group = new THREE.Group();
  cyl(group, 0.05, 0.05, 2.7, "#5d6a72", 0, 1.35, 0, 7);
  const blade = (text, y, ry) => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#1e7a4a";
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 86);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 58px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 52);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    const holder = new THREE.Group();
    box(holder, 1.7, 0.3, 0.05, "#17613b", 0, 0, 0);
    facePlane(holder, 1.7, 0.3, tex, 0, 0, 0.032);
    facePlane(holder, 1.7, 0.3, tex, 0, 0, -0.032, Math.PI);
    holder.position.y = y;
    holder.rotation.y = ry;
    group.add(holder);
  };
  blade("PALM AVE", 2.62, 0);
  blade("BEACH RD", 2.28, Math.PI / 2);
  return group;
}

export function createSpeedLimitSign() {
  return poleSign((ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(48, 18, 160, 220);
    ctx.strokeStyle = "#16181c";
    ctx.lineWidth = 9;
    ctx.strokeRect(54, 24, 148, 208);
    signText(ctx, "SPEED", 128, 66, 40, "#16181c");
    signText(ctx, "LIMIT", 128, 108, 40, "#16181c");
    signText(ctx, "25", 128, 182, 84, "#16181c");
  }, 0.72, 0.92, 2.0, "#e8ebee");
}

export function createOneWaySign() {
  return poleSign((ctx) => {
    ctx.fillStyle = "#16181c";
    ctx.fillRect(0, 24, 256, 208);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 9;
    ctx.strokeRect(10, 34, 236, 188);
    signText(ctx, "ONE", 92, 92, 58, "#ffffff");
    signText(ctx, "WAY", 92, 162, 58, "#ffffff");
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(178, 84);
    ctx.lineTo(238, 128);
    ctx.lineTo(178, 172);
    ctx.closePath();
    ctx.fill();
  }, 1.25, 0.55, 2.05, "#16181c");
}

export function createNoParkingSign() {
  return poleSign((ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(48, 28, 160, 200);
    ctx.strokeStyle = "#16181c";
    ctx.lineWidth = 8;
    ctx.strokeRect(54, 34, 148, 188);
    signText(ctx, "P", 128, 132, 140, "#16181c");
    ctx.strokeStyle = "#c81e1e";
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(128, 128, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(76, 180);
    ctx.lineTo(180, 76);
    ctx.stroke();
  }, 0.72, 0.86, 2.0, "#e8ebee");
}

export function createSchoolCrossingSign() {
  return poleSign((ctx) => {
    ctx.fillStyle = "#f2c230";
    ctx.beginPath();
    ctx.moveTo(128, 16);
    ctx.lineTo(238, 96);
    ctx.lineTo(196, 238);
    ctx.lineTo(60, 238);
    ctx.lineTo(18, 96);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#16181c";
    ctx.lineWidth = 8;
    ctx.stroke();
    // Two walking figures
    ctx.strokeStyle = "#16181c";
    ctx.fillStyle = "#16181c";
    ctx.lineWidth = 13;
    ctx.lineCap = "round";
    for (const [ox, s] of [[92, 1], [158, 0.78]]) {
      ctx.beginPath();
      ctx.arc(ox, 128 - 34 * s, 13 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ox, 128 - 20 * s);
      ctx.lineTo(ox - 6 * s, 128 + 22 * s);
      ctx.moveTo(ox - 6 * s, 128 + 22 * s);
      ctx.lineTo(ox - 26 * s, 128 + 62 * s);
      ctx.moveTo(ox - 6 * s, 128 + 22 * s);
      ctx.lineTo(ox + 20 * s, 128 + 58 * s);
      ctx.moveTo(ox - 2 * s, 128 - 8 * s);
      ctx.lineTo(ox - 28 * s, 128 + 16 * s);
      ctx.moveTo(ox - 2 * s, 128 - 8 * s);
      ctx.lineTo(ox + 24 * s, 128 + 10 * s);
      ctx.stroke();
    }
  }, 0.95, 0.95, 2.0, null);
}

export function createTrafficCones() {
  const group = new THREE.Group();
  const oneCone = (x, z, ry) => {
    const c = new THREE.Group();
    box(c, 0.44, 0.06, 0.44, "#d94f16", 0, 0.03, 0);
    cone(c, 0.24, 0.72, "#f06414", 0, 0.42, 0, 12);
    cyl(c, 0.092, 0.162, 0.24, "#f4f6f8", 0, 0.44, 0, 12);
    c.position.set(x, 0, z);
    c.rotation.y = ry;
    group.add(c);
  };
  oneCone(-0.62, 0.18, 0.2);
  oneCone(0, -0.22, -0.15);
  oneCone(0.62, 0.18, 0.45);
  return group;
}

export function createRoadWorkBarricade() {
  const group = new THREE.Group();
  const stripeTex = signFace((ctx) => {
    ctx.fillStyle = "#f4f6f8";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#f06414";
    for (let i = -2; i < 6; i++) {
      ctx.save();
      ctx.translate(i * 64, 0);
      ctx.rotate(0.6);
      ctx.fillRect(0, -60, 32, 380);
      ctx.restore();
    }
  });
  const face = createPixelMaterial(stripeTex);
  const edge = createPixelMaterial("#d8dde2");
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.42, 0.07), [
    edge, edge, edge, edge, face, face,
  ]);
  board.position.y = 0.92;
  board.castShadow = true;
  group.add(board);
  box(group, 2.0, 0.3, 0.06, "#f4f6f8", 0, 0.42, 0);
  for (const sx of [-0.82, 0.82]) {
    box(group, 0.09, 1.0, 0.09, "#8a929c", sx, 0.48, 0.18, -0.38);
    box(group, 0.09, 1.0, 0.09, "#8a929c", sx, 0.48, -0.18, 0.38);
    box(group, 0.09, 0.07, 0.78, "#8a929c", sx, 0.05, 0);
  }
  box(group, 0.2, 0.16, 0.14, "#f59e0b", 0, 1.24, 0);
  box(group, 0.1, 0.12, 0.1, "#2b2e35", 0, 1.12, 0);
  return group;
}

export function createBollards() {
  const group = new THREE.Group();
  for (const x of [-0.85, 0, 0.85]) {
    cyl(group, 0.13, 0.15, 0.78, "#f2c230", x, 0.39, 0, 10);
    cyl(group, 0.135, 0.135, 0.14, "#1e2126", x, 0.62, 0, 10);
    ball(group, 0.13, "#f2c230", x, 0.78, 0, 1, 0.55, 1);
    cyl(group, 0.19, 0.21, 0.07, "#3a3f47", x, 0.035, 0, 10);
  }
  return group;
}

export function createGuardrail() {
  const group = new THREE.Group();
  for (const x of [-1.5, -0.5, 0.5, 1.5]) {
    box(group, 0.16, 0.72, 0.16, "#7a5c3e", x, 0.36, -0.1);
  }
  box(group, 3.4, 0.34, 0.07, "#c3ccd4", 0, 0.62, 0);
  box(group, 3.4, 0.09, 0.1, "#e2e8ee", 0, 0.72, 0.01);
  box(group, 3.4, 0.09, 0.1, "#9aa5b0", 0, 0.52, 0.01);
  for (const x of [-1.5, 0, 1.5]) {
    box(group, 0.12, 0.12, 0.04, "#e03428", x, 0.62, 0.06);
  }
  return group;
}

export function createJerseyBarrier() {
  const group = new THREE.Group();
  box(group, 2.4, 0.34, 0.72, "#b9c0c7", 0, 0.17, 0);
  box(group, 2.4, 0.42, 0.4, "#c9d0d7", 0, 0.52, 0);
  box(group, 2.4, 0.22, 0.24, "#d5dbe1", 0, 0.82, 0);
  for (const x of [-0.8, 0, 0.8]) {
    box(group, 0.34, 0.2, 0.04, "#f06414", x, 0.55, 0.22);
    box(group, 0.34, 0.2, 0.04, "#f06414", x, 0.55, -0.22);
  }
  return group;
}

export function createParkingMeter() {
  const group = new THREE.Group();
  cyl(group, 0.045, 0.045, 1.05, "#7d8794", 0, 0.52, 0, 7);
  box(group, 0.34, 0.52, 0.2, "#9aa5b0", 0, 1.32, 0);
  ball(group, 0.17, "#b6c0ca", 0, 1.58, 0, 1, 0.7, 0.62);
  box(group, 0.22, 0.2, 0.04, "#173f4a", 0, 1.42, 0.11);
  box(group, 0.16, 0.06, 0.04, "#2ee6c8", 0, 1.44, 0.12);
  box(group, 0.2, 0.12, 0.04, "#e03428", 0, 1.2, 0.11);
  cyl(group, 0.05, 0.05, 0.05, "#3a3f47", 0.1, 1.08, 0.1, 8, Math.PI / 2);
  return group;
}

// --------------------------------------------------------------- sidewalk
const benchWoodMatCache = new Map();
function getBenchWoodMat(woodColor) {
  let mat = benchWoodMatCache.get(woodColor);
  if (!mat) {
    mat = createPixelMaterial(createWoodPlankTexture(woodColor, 412));
    benchWoodMatCache.set(woodColor, mat);
  }
  return mat;
}

const planterFoliageMatCache = new Map();
function getPlanterFoliageMat(color, seed) {
  const key = `${color}:${seed}`;
  let mat = planterFoliageMatCache.get(key);
  if (!mat) {
    mat = createPixelMaterial(createHedgeTexture(color, seed));
    planterFoliageMatCache.set(key, mat);
  }
  return mat;
}

let planterBodyMat = null;
let planterRimMat = null;
function getPlanterConcreteMats() {
  if (!planterBodyMat) {
    planterBodyMat = createPixelMaterial(createConcreteTexture("#b9c0c7", 621, { joints: false }));
    planterRimMat = createPixelMaterial(createConcreteTexture("#cdd4db", 622, { joints: false }));
  }
  return [planterBodyMat, planterRimMat];
}

export function createParkBench(woodColor = "#9a6538") {
  const group = new THREE.Group();
  const woodMat = getBenchWoodMat(woodColor);
  const woodBox = (w, h, d, x, y, z, rx = 0) => {
    const mesh = createWorldBox(w, h, d, woodMat);
    mesh.position.set(x, y, z);
    if (rx) mesh.rotation.x = rx;
    group.add(mesh);
    return mesh;
  };
  for (const dz of [-0.16, 0.02, 0.2]) {
    woodBox(1.9, 0.07, 0.15, 0, 0.48, dz);
  }
  const tilt = -0.18;
  const uY = Math.cos(tilt);
  const uZ = Math.sin(tilt);
  const nY = -Math.sin(tilt);
  const nZ = Math.cos(tilt);
  for (const offset of [0.07, 0.25]) {
    // Keep both backrest slats on the same tilted plane, cleanly in front of the posts.
    const sy = 0.72 + offset * uY + 0.078 * nY;
    const sz = -0.28 + offset * uZ + 0.078 * nZ;
    woodBox(1.9, 0.16, 0.06, 0, sy, sz, tilt);
  }
  for (const sx of [-0.82, 0.82]) {
    box(group, 0.09, 0.48, 0.52, "#2e4a42", sx, 0.24, 0.02);
    box(group, 0.09, 0.62, 0.09, "#2e4a42", sx, 0.72, -0.28, tilt);
    box(group, 0.09, 0.07, 0.56, "#2e4a42", sx, 0.7, 0.02);
  }
  return group;
}

export function createFireHydrant() {
  const group = new THREE.Group();
  const red = "#d92b20";
  cyl(group, 0.3, 0.34, 0.12, "#a31d14", 0, 0.06, 0, 10);
  cyl(group, 0.21, 0.24, 0.62, red, 0, 0.42, 0, 10);
  ball(group, 0.21, red, 0, 0.74, 0, 1, 0.75, 1);
  cyl(group, 0.07, 0.07, 0.14, "#f2c230", 0, 0.92, 0, 6);
  for (const side of [-1, 1]) {
    cyl(group, 0.1, 0.1, 0.18, red, side * 0.26, 0.55, 0, 8, 0, 0, Math.PI / 2);
    cyl(group, 0.12, 0.12, 0.07, "#d8dde2", side * 0.36, 0.55, 0, 8, 0, 0, Math.PI / 2);
  }
  cyl(group, 0.12, 0.12, 0.16, red, 0, 0.5, 0.26, 8, Math.PI / 2);
  cyl(group, 0.14, 0.14, 0.07, "#d8dde2", 0, 0.5, 0.36, 8, Math.PI / 2);
  return group;
}

export function createBusStopSign() {
  return poleSign((ctx) => {
    ctx.fillStyle = "#1450a0";
    ctx.fillRect(28, 28, 200, 200);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 8;
    ctx.strokeRect(36, 36, 184, 184);
    signText(ctx, "BUS", 128, 92, 62, "#ffffff");
    signText(ctx, "STOP", 128, 156, 62, "#ffffff");
    ctx.fillStyle = "#f2c230";
    ctx.fillRect(58, 192, 140, 14);
  }, 0.78, 0.78, 2.2, "#1450a0");
}

export function createBusShelter() {
  const group = new THREE.Group();
  const frame = "#2e4a42";
  for (const sx of [-1.35, 1.35]) {
    cyl(group, 0.06, 0.06, 2.2, frame, sx, 1.1, -0.45, 7);
    cyl(group, 0.06, 0.06, 2.2, frame, sx, 1.1, 0.45, 7);
  }
  box(group, 3.1, 0.12, 1.35, "#1e7a6e", 0, 2.28, 0, 0.06);
  box(group, 3.1, 0.16, 0.08, "#f2c230", 0, 2.16, 0.62);
  const glassMat = new THREE.MeshLambertMaterial({
    color: "#9fd8e8", transparent: true, opacity: 0.42,
  });
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.7, 0.04), glassMat);
  back.position.set(0, 1.15, -0.45);
  group.add(back);
  for (const sx of [-1.35, 1.35]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.7, 0.9), glassMat);
    side.position.set(sx, 1.15, 0);
    group.add(side);
  }
  box(group, 2.4, 0.09, 0.42, "#9a6538", 0, 0.55, -0.18);
  for (const sx of [-1.0, 1.0]) {
    box(group, 0.09, 0.55, 0.36, frame, sx, 0.27, -0.18);
  }
  // Ad panel on the right end
  const adTex = signFace((ctx) => {
    ctx.fillStyle = "#f064a8";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.save();
    ctx.translate(128, 128);
    ctx.scale(1, 0.55);
    ctx.font = "bold 60px Arial, sans-serif";
    ctx.fillText("BEACH", 0, -52);
    ctx.font = "bold 44px Arial, sans-serif";
    ctx.fillText("BUS", 0, 62);
    ctx.restore();
  });
  const adFace = createPixelMaterial(adTex);
  const adEdge = createPixelMaterial("#2e4a42");
  const ad = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.85), [
    adFace, adFace, adEdge, adEdge, adEdge, adEdge,
  ]);
  ad.position.set(1.52, 1.05, 0);
  ad.castShadow = true;
  group.add(ad);
  return group;
}

export function createUspsBox() {
  const group = new THREE.Group();
  const blue = "#1c4f9c";
  for (const sx of [-0.34, 0.34]) {
    box(group, 0.1, 0.42, 0.5, "#173f7d", sx, 0.21, 0);
  }
  box(group, 0.95, 0.78, 0.62, blue, 0, 0.81, 0);
  const top = cyl(group, 0.31, 0.31, 0.95, blue, 0, 1.2, 0, 12, 0, 0, Math.PI / 2);
  top.scale.x = 0.62;
  box(group, 0.66, 0.09, 0.05, "#0f2c57", 0, 1.08, 0.32);
  box(group, 0.72, 0.3, 0.04, "#ffffff", 0, 0.72, 0.32);
  const tex = createSignTexture("MAIL", {
    bgColor: "#ffffff", textColor: "#1c4f9c", borderColor: "#c81e1e",
  });
  facePlane(group, 0.72, 0.3, tex, 0, 0.72, 0.345);
  box(group, 0.95, 0.1, 0.62, "#c81e1e", 0, 0.47, 0);
  return group;
}

export function createPayphoneBooth() {
  const group = new THREE.Group();
  const frame = "#2456a8";
  for (const sx of [-0.48, 0.48]) {
    for (const sz of [-0.48, 0.48]) {
      box(group, 0.1, 2.3, 0.1, frame, sx, 1.15, sz);
    }
  }
  box(group, 1.16, 0.14, 1.16, frame, 0, 2.38, 0);
  const tex = createSignTexture("PHONE", {
    bgColor: "#ffffff", textColor: "#2456a8", borderColor: "#2456a8",
  });
  facePlane(group, 1.05, 0.3, tex, 0, 2.18, 0.54);
  facePlane(group, 1.05, 0.3, tex, 0, 2.18, -0.54, Math.PI);
  const glassMat = new THREE.MeshLambertMaterial({
    color: "#a8dcec", transparent: true, opacity: 0.38,
  });
  for (const sx of [-0.48, 0.48]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.9, 0.86), glassMat);
    side.position.set(sx, 1.15, 0);
    group.add(side);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.9, 0.04), glassMat);
  back.position.set(0, 1.15, -0.48);
  group.add(back);
  box(group, 1.06, 0.1, 1.06, "#3a3f47", 0, 0.05, 0);
  // Phone unit on the back wall
  box(group, 0.4, 0.72, 0.16, "#1e2126", 0, 1.42, -0.36);
  box(group, 0.26, 0.2, 0.04, "#c8d2da", 0, 1.62, -0.27);
  box(group, 0.09, 0.42, 0.09, "#0f1114", -0.28, 1.4, -0.3);
  box(group, 0.7, 0.07, 0.4, "#7d8794", 0, 0.92, -0.28);
  return group;
}

export function createVendingMachine() {
  const group = new THREE.Group();
  box(group, 1.05, 1.95, 0.72, "#c81e3a", 0, 0.98, 0);
  box(group, 1.05, 0.24, 0.74, "#8f1228", 0, 1.86, 0);
  const tex = createSignTexture("COLA", {
    bgColor: "#c81e3a", textColor: "#ffffff", borderColor: "#ffffff",
  });
  facePlane(group, 0.9, 0.22, tex, 0, 1.86, 0.38);
  box(group, 0.62, 1.15, 0.05, "#173f4a", -0.14, 1.08, 0.37);
  const canColors = ["#f2c230", "#2ee6c8", "#f064a8", "#5ea8f0", "#f06414", "#7ee65a"];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      box(group, 0.1, 0.17, 0.04, canColors[(row * 4 + col) % canColors.length],
        -0.35 + col * 0.14, 0.68 + row * 0.27, 0.4);
    }
  }
  box(group, 0.2, 0.42, 0.05, "#2b2e35", 0.36, 1.22, 0.37);
  box(group, 0.12, 0.12, 0.04, "#2ee6c8", 0.36, 1.34, 0.4);
  box(group, 0.78, 0.3, 0.06, "#1e2126", -0.05, 0.28, 0.37);
  return group;
}

export function createBikeRack(frameColor = "#e0345a") {
  const group = new THREE.Group();
  const steel = "#9aa5b0";
  for (const x of [-0.85, 0, 0.85]) {
    cyl(group, 0.045, 0.045, 0.78, steel, x, 0.39, -0.32, 7);
    cyl(group, 0.045, 0.045, 0.78, steel, x, 0.39, 0.32, 7);
    cyl(group, 0.045, 0.045, 0.68, steel, x, 0.78, 0, 7, Math.PI / 2);
  }
  // One chunky bike locked to the middle hoop
  const bike = new THREE.Group();
  const tire = "#1e2126";
  for (const wx of [-0.52, 0.52]) {
    const wheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.045, 7, 16),
      createPixelMaterial(tire)
    );
    wheel.position.set(wx, 0.36, 0);
    wheel.castShadow = true;
    bike.add(wheel);
    cyl(bike, 0.05, 0.05, 0.07, "#d8dde2", wx, 0.36, 0, 8, Math.PI / 2);
  }
  const frameC = frameColor;
  cyl(bike, 0.035, 0.035, 0.78, frameC, 0.02, 0.66, 0, 6, 0, 0, Math.PI / 2 - 0.12);
  cyl(bike, 0.035, 0.035, 0.62, frameC, -0.3, 0.58, 0, 6, 0, 0, 0.7);
  cyl(bike, 0.035, 0.035, 0.66, frameC, 0.34, 0.58, 0, 6, 0, 0, -0.55);
  cyl(bike, 0.028, 0.028, 0.3, "#3a3f47", -0.36, 0.78, 0, 6, 0, 0, 0.25);
  box(bike, 0.3, 0.07, 0.16, "#3a2a1e", -0.4, 0.93, 0);
  cyl(bike, 0.028, 0.028, 0.34, "#3a3f47", 0.47, 0.8, 0, 6, 0, 0, -0.4);
  cyl(bike, 0.03, 0.03, 0.5, "#3a3f47", 0.54, 0.95, 0, 6, Math.PI / 2);
  bike.position.set(0.1, 0, 0.52);
  bike.rotation.y = 0.06;
  group.add(bike);
  return group;
}

export function createDumpster() {
  const group = new THREE.Group();
  const green = "#2e6b4a";
  box(group, 2.2, 1.05, 1.1, green, 0, 0.68, 0);
  box(group, 2.24, 0.12, 1.14, "#24573c", 0, 1.24, 0);
  for (const sx of [-0.56, 0.56]) {
    box(group, 1.04, 0.09, 1.06, "#357a54", sx, 1.34, 0, 0.05);
    box(group, 0.5, 0.06, 0.08, "#1c4230", sx, 1.4, 0.42);
  }
  for (const sx of [-0.9, 0.9]) {
    for (const sz of [-0.42, 0.42]) {
      cyl(group, 0.13, 0.13, 0.09, "#1e2126", sx, 0.13, sz, 9, Math.PI / 2);
    }
    box(group, 0.1, 0.5, 0.7, "#24573c", sx * 1.16, 0.62, 0);
  }
  box(group, 1.3, 0.34, 0.04, "#e8ebee", 0, 0.78, 0.56);
  const tex = createSignTexture("TRASH", {
    bgColor: "#e8ebee", textColor: "#2e6b4a", borderColor: "#2e6b4a",
  });
  facePlane(group, 1.3, 0.34, tex, 0, 0.78, 0.585);
  return group;
}

export function createTrashBags() {
  const group = new THREE.Group();
  const bag = (x, z, s, color) => {
    ball(group, 0.34, color, x, 0.3 * s, z, s, s * 0.92, s);
    cone(group, 0.12, 0.24, color, x, 0.62 * s, z, 7, 0, 0, 0.25);
  };
  bag(-0.42, 0.1, 1.05, "#22262c");
  bag(0.28, -0.18, 0.92, "#2c3138");
  bag(0.42, 0.38, 0.78, "#1b1f24");
  box(group, 0.62, 0.48, 0.62, "#b07c48", -0.62, 0.24, -0.42, 0, 0.3);
  box(group, 0.58, 0.06, 0.58, "#96683a", -0.62, 0.51, -0.42, 0, 0.3);
  return group;
}

export function createShoppingCart() {
  const group = new THREE.Group();
  const wire = "#aeb8c2";
  // Basket: slanted wire walls made of horizontal rails
  for (let i = 0; i < 4; i++) {
    const y = 0.62 + i * 0.15;
    const w = 0.92 + i * 0.07;
    const d = 0.56 + i * 0.05;
    box(group, w, 0.035, 0.035, wire, 0, y, d / 2);
    box(group, w, 0.035, 0.035, wire, 0, y, -d / 2);
    box(group, 0.035, 0.035, d, wire, w / 2, y, 0);
    box(group, 0.035, 0.035, d, wire, -w / 2, y, 0);
  }
  for (const sx of [-0.42, -0.14, 0.14, 0.42]) {
    box(group, 0.03, 0.52, 0.03, wire, sx, 0.86, 0.33, 0.14);
    box(group, 0.03, 0.52, 0.03, wire, sx, 0.86, -0.33, -0.14);
  }
  box(group, 0.86, 0.05, 0.5, wire, 0, 0.58, 0);
  box(group, 0.06, 0.3, 0.62, "#e03428", -0.58, 1.02, 0);
  cyl(group, 0.035, 0.035, 0.66, "#e03428", -0.62, 1.18, 0, 7, Math.PI / 2);
  for (const sx of [-0.42, 0.42]) {
    for (const sz of [-0.26, 0.26]) {
      cyl(group, 0.025, 0.025, 0.5, wire, sx, 0.34, sz, 6);
      cyl(group, 0.09, 0.09, 0.06, "#2b2e35", sx, 0.09, sz, 9, Math.PI / 2);
    }
  }
  // Groceries
  box(group, 0.4, 0.34, 0.36, "#c98d54", 0.14, 0.82, 0.02, 0, 0.2);
  ball(group, 0.16, "#7ee65a", -0.26, 0.86, -0.08);
  return group;
}

export function createAFrameSign() {
  const group = new THREE.Group();
  const tex = signFace((ctx) => {
    ctx.fillStyle = "#243b34";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "#f6e8c8";
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, 228, 228);
    ctx.fillStyle = "#f6e8c8";
    ctx.font = "bold 74px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("OPEN", 128, 112);
    ctx.font = "bold 30px Arial, sans-serif";
    ctx.fillText("COME IN", 128, 178);
  });
  for (const side of [-1, 1]) {
    const board = new THREE.Group();
    box(board, 0.74, 0.98, 0.06, "#9a6538", 0, 0, 0);
    facePlane(board, 0.64, 0.86, tex, 0, 0, 0.04);
    board.position.set(0, 0.46, side * 0.155);
    board.rotation.x = -side * 0.32;
    if (side < 0) board.rotation.y = Math.PI;
    group.add(board);
  }
  cyl(group, 0.035, 0.035, 0.78, "#6d452c", 0, 0.94, 0, 7, 0, 0, Math.PI / 2);
  return group;
}

export function createCafeTableUmbrella() {
  const group = new THREE.Group();
  cyl(group, 0.42, 0.46, 0.07, "#e8ebee", 0, 0.74, 0, 14);
  cyl(group, 0.04, 0.04, 0.72, "#3a3f47", 0, 0.37, 0, 7);
  cyl(group, 0.3, 0.34, 0.06, "#3a3f47", 0, 0.03, 0, 12);
  cyl(group, 0.035, 0.035, 1.7, "#8a6a48", 0, 1.55, 0, 7);
  // Striped umbrella: alternating cone wedges
  for (let i = 0; i < 8; i++) {
    const wedge = new THREE.Mesh(
      new THREE.ConeGeometry(1.25, 0.42, 3, 1, false, (i / 8) * Math.PI * 2, Math.PI / 4),
      createPixelMaterial(i % 2 === 0 ? "#e0345a" : "#f6eef2")
    );
    wedge.position.y = 2.28;
    wedge.castShadow = true;
    group.add(wedge);
  }
  ball(group, 0.06, "#f2c230", 0, 2.54, 0);
  for (const [x, z, ry] of [[-0.85, 0.25, Math.PI / 2], [0.85, -0.25, -Math.PI / 2]]) {
    const chair = new THREE.Group();
    box(chair, 0.46, 0.06, 0.44, "#2e7a8a", 0, 0.46, 0);
    box(chair, 0.46, 0.5, 0.06, "#2e7a8a", 0, 0.74, -0.22, -0.12);
    for (const sx of [-0.19, 0.19]) {
      for (const sz of [-0.18, 0.18]) {
        cyl(chair, 0.025, 0.025, 0.46, "#3a3f47", sx, 0.23, sz, 6);
      }
    }
    chair.position.set(x, 0, z);
    chair.rotation.y = ry;
    group.add(chair);
  }
  cyl(group, 0.07, 0.055, 0.12, "#ffffff", 0.18, 0.84, 0.1, 9);
  return group;
}

export function createPlanterBox() {
  const group = new THREE.Group();
  const [bodyMat, rimMat] = getPlanterConcreteMats();
  const body = createWorldBox(1.7, 0.52, 0.72, bodyMat);
  body.position.set(0, 0.26, 0);
  group.add(body);
  const rim = createWorldBox(1.78, 0.1, 0.8, rimMat);
  rim.position.set(0, 0.54, 0);
  group.add(rim);
  box(group, 1.56, 0.08, 0.58, "#4a3421", 0, 0.58, 0);
  const greens = ["#4ca338", "#5cb84a", "#3e8f2e"];
  const bushGeo = new THREE.DodecahedronGeometry(0.21, 0);
  for (let i = 0; i < 5; i++) {
    const x = -0.62 + i * 0.31;
    const bush = new THREE.Mesh(bushGeo, getPlanterFoliageMat(greens[i % 3], 710 + (i % 3)));
    bush.position.set(x, 0.78, i % 2 === 0 ? -0.1 : 0.12);
    bush.scale.set(1, 0.82, 1);
    bush.rotation.y = i * 0.7;
    bush.castShadow = true;
    bush.receiveShadow = true;
    group.add(bush);
  }
  const flowers = ["#f064a8", "#f2c230", "#f0705b", "#ffffff"];
  for (let i = 0; i < 9; i++) {
    ball(group, 0.055, flowers[i % 4], -0.68 + i * 0.17, 0.92, (i % 3 - 1) * 0.16);
  }
  return group;
}

export function createFlagpole() {
  const group = new THREE.Group();
  cyl(group, 0.34, 0.42, 0.24, "#b9c0c7", 0, 0.12, 0, 12);
  cyl(group, 0.045, 0.065, 4.3, "#d8dde2", 0, 2.3, 0, 8);
  ball(group, 0.09, "#f2c230", 0, 4.52, 0);
  const flagTex = signFace((ctx) => {
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#c81e3a" : "#ffffff";
      ctx.fillRect(0, i * 37, 256, 37);
    }
    ctx.fillStyle = "#243b8f";
    ctx.fillRect(0, 0, 110, 130);
    ctx.fillStyle = "#ffffff";
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        ctx.beginPath();
        ctx.arc(14 + c * 22, 18 + r * 30, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  // Waving flag: three segments at slight angles
  let fx = 0.05;
  for (let i = 0; i < 3; i++) {
    const segTex = flagTex.clone();
    segTex.repeat.x = 1 / 3;
    segTex.offset.x = i / 3;
    segTex.needsUpdate = true;
    const seg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.82),
      new THREE.MeshLambertMaterial({ map: segTex, side: THREE.DoubleSide })
    );
    seg.position.set(fx + 0.26, 4.02 + Math.sin(i * 1.2) * 0.05, Math.sin(i * 1.4) * 0.09);
    seg.rotation.y = Math.sin(i * 1.4) * 0.38;
    seg.castShadow = true;
    group.add(seg);
    fx += 0.48;
  }
  return group;
}

export function createElectricalCabinet() {
  const group = new THREE.Group();
  box(group, 1.25, 1.5, 0.62, "#7d9a8a", 0, 0.82, 0);
  box(group, 1.35, 0.1, 0.72, "#6b8778", 0, 1.62, 0);
  box(group, 1.3, 0.14, 0.68, "#5d7769", 0, 0.07, 0);
  box(group, 0.04, 1.3, 0.04, "#4c6357", 0, 0.85, 0.32);
  for (const sx of [-0.12, 0.12]) {
    box(group, 0.05, 0.24, 0.06, "#2b2e35", sx, 0.9, 0.33);
  }
  for (let i = 0; i < 4; i++) {
    box(group, 0.42, 0.05, 0.04, "#4c6357", -0.32, 0.34 + i * 0.11, 0.32);
    box(group, 0.42, 0.05, 0.04, "#4c6357", 0.32, 0.34 + i * 0.11, 0.32);
  }
  const warnTex = signFace((ctx) => {
    ctx.fillStyle = "#f2c230";
    ctx.beginPath();
    ctx.moveTo(128, 30);
    ctx.lineTo(226, 208);
    ctx.lineTo(30, 208);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#16181c";
    ctx.lineWidth = 12;
    ctx.stroke();
    signText(ctx, "!", 128, 162, 110, "#16181c");
  });
  facePlane(group, 0.44, 0.44, warnTex, 0.32, 1.28, 0.325);
  return group;
}

export function createWheelieBins() {
  const group = new THREE.Group();
  const bin = (x, color, lidColor) => {
    const b = new THREE.Group();
    box(b, 0.58, 0.95, 0.62, color, 0, 0.56, 0);
    box(b, 0.64, 0.1, 0.68, lidColor, 0, 1.08, 0.02, 0.05);
    box(b, 0.44, 0.07, 0.08, lidColor, 0, 1.0, -0.36);
    for (const sx of [-0.2, 0.2]) {
      cyl(b, 0.13, 0.13, 0.08, "#1e2126", sx, 0.13, -0.3, 10, 0, 0, Math.PI / 2);
    }
    box(b, 0.4, 0.3, 0.04, "#ffffff", 0, 0.72, 0.32);
    b.position.x = x;
    group.add(b);
  };
  bin(-0.42, "#2e7a4a", "#256b3f");
  bin(0.42, "#2456a8", "#1d478c");
  return group;
}

// -------------------------------------------------------- coastal / keys
export function createLifeguardStand() {
  const group = new THREE.Group();
  const white = "#f2f0e8";
  for (const sx of [-0.62, 0.62]) {
    box(group, 0.11, 1.9, 0.11, white, sx, 0.95, 0.42, 0.16);
    box(group, 0.11, 1.9, 0.11, white, sx, 0.95, -0.42, -0.16);
    box(group, 0.08, 1.3, 0.08, "#d8d2c2", sx, 0.7, 0, 0, 0, sx > 0 ? 0.5 : -0.5);
  }
  box(group, 1.55, 0.1, 1.15, white, 0, 1.88, 0);
  box(group, 1.2, 0.12, 0.5, "#e03428", 0, 2.14, -0.18);
  box(group, 1.2, 0.62, 0.1, white, 0, 2.42, -0.42, -0.12);
  for (const sx of [-0.62, 0.62]) {
    box(group, 0.08, 1.0, 0.08, white, sx, 2.42, 0.42);
    box(group, 0.08, 1.0, 0.08, white, sx, 2.42, -0.42);
  }
  box(group, 1.55, 0.08, 0.95, "#e03428", 0, 2.92, -0.05, 0.14);
  // Ladder steps up the front
  for (let i = 0; i < 5; i++) {
    box(group, 0.72, 0.07, 0.22, "#d8d2c2", 0, 0.36 + i * 0.36, 0.78 - i * 0.1);
  }
  // Rescue ring hanging on the side
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.27, 0.09, 8, 16),
    createPixelMaterial("#f6f2ea")
  );
  ring.position.set(0.82, 1.55, 0.1);
  ring.rotation.y = Math.PI / 2;
  ring.castShadow = true;
  group.add(ring);
  for (const a of [0.6, 2.2, 3.8, 5.4]) {
    box(group, 0.1, 0.2, 0.2, "#e03428",
      0.82, 1.55 + Math.sin(a) * 0.27, 0.1 + Math.cos(a) * 0.27);
  }
  const crossTex = signFace((ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(28, 28, 200, 200);
    ctx.fillStyle = "#e03428";
    ctx.fillRect(103, 58, 50, 140);
    ctx.fillRect(58, 103, 140, 50);
  });
  facePlane(group, 0.55, 0.55, crossTex, 0, 1.45, 0.6);
  return group;
}

// Canopy color, canopy trim, paired towel stripes, cooler, ball and ball stripe.
const BEACH_UMBRELLA_PALETTES = [
  ["#2ec8c0", "#ffffff", "#2ec8c0", "#f2c230", "#e03428", "#f2c230", "#e0345a"],
  ["#ef665a", "#fff1d5", "#f46b8e", "#eb8b41", "#34a6ac", "#f4c34b", "#ed6659"],
  ["#3c82c9", "#f4faff", "#61cce9", "#afd85c", "#e0a438", "#61cce9", "#3769b2"],
  ["#f2ba42", "#fff7df", "#4ba88d", "#ed8458", "#db7261", "#f0b63d", "#4ba88d"],
  ["#aa60b2", "#ffe9df", "#a790d8", "#f2759b", "#5279bc", "#f2a8ac", "#aa60b2"],
  ["#349477", "#f2f4d8", "#69c6ad", "#769aeb", "#e78d4e", "#a9d565", "#428aab"],
];
const beachTowelTextures = new Map();

function coastalPalette(palettes, seed, salt) {
  if (seed == null) return palettes[0];
  return palettes[Math.floor(createVariationRng(seed ^ salt)() * palettes.length)];
}

export function createBeachUmbrellaSet(seed) {
  const group = new THREE.Group();
  const palette = coastalPalette(BEACH_UMBRELLA_PALETTES, seed, 0x5218524d);
  const [canopy, trim, stripeA, stripeB, cooler, ballMain, ballStripe] = palette;
  // All placements of each colorway share one striped texture.
  let towelTex = beachTowelTextures.get(palette);
  if (!towelTex) {
    towelTex = signFace((ctx) => {
      const cols = [stripeA, trim, stripeB, trim];
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = cols[i % 4];
        ctx.fillRect(i * 32, 0, 32, 256);
      }
    });
    beachTowelTextures.set(palette, towelTex);
  }
  const pad=UMBRELLA_TOWEL;
  const towel = new THREE.Mesh(
    new THREE.BoxGeometry(pad.width, pad.thickness, pad.length),
    createPixelMaterial(towelTex)
  );
  towel.position.set(pad.x,pad.y,pad.z);
  towel.rotation.y = pad.angle;
  towel.receiveShadow = true;
  group.add(towel);
  // Tilted umbrella
  const umb = new THREE.Group();
  cyl(umb, 0.03, 0.03, 2.0, "#e8ebee", 0, 1.0, 0, 7);
  for (let i = 0; i < 8; i++) {
    const wedge = new THREE.Mesh(
      new THREE.ConeGeometry(1.15, 0.4, 3, 1, false, (i / 8) * Math.PI * 2, Math.PI / 4),
      createPixelMaterial(i % 2 === 0 ? canopy : trim)
    );
    wedge.position.y = 2.02;
    wedge.castShadow = true;
    umb.add(wedge);
  }
  const dressing=UMBRELLA_DRESSING, ice=dressing.cooler, toy=dressing.beachBall;
  umb.position.set(dressing.pole.x,0,dressing.pole.z);
  umb.rotation.z = 0.22;
  group.add(umb);
  // Cooler + beach ball
  box(group, 0.62, 0.44, 0.42, cooler, ice.x, 0.22, ice.z, 0, -0.2);
  box(group, 0.66, 0.1, 0.46, trim, ice.x, 0.48, ice.z, 0, -0.2);
  ball(group, 0.24, ballMain, toy.x, 0.24, toy.z);
  ball(group, 0.245, ballStripe, toy.x, 0.24, toy.z, 0.45, 1, 1);
  return group;
}

export function createSurfboardRack() {
  const group = new THREE.Group();
  for (const sx of [-1.0, 1.0]) {
    box(group, 0.1, 1.15, 0.1, "#6d452c", sx, 0.57, -0.28, 0.18);
    box(group, 0.1, 0.5, 0.1, "#6d452c", sx, 0.25, 0.3);
  }
  box(group, 2.2, 0.09, 0.09, "#8a5a34", 0, 1.02, -0.38);
  box(group, 2.2, 0.09, 0.09, "#8a5a34", 0, 0.32, 0.28);
  const boards = [
    ["#2ec8c0", "#ffffff"],
    ["#f2c230", "#e03428"],
    ["#f064a8", "#ffffff"],
  ];
  boards.forEach(([main, stripe], i) => {
    const board = new THREE.Group();
    const body = ball(board, 0.5, main, 0, 0, 0, 0.52, 1.85, 0.13);
    body.castShadow = true;
    box(board, 0.13, 1.55, 0.04, stripe, 0, 0, 0.07);
    board.position.set(-0.68 + i * 0.68, 1.02, -0.05 + i * 0.05);
    board.rotation.x = -0.2;
    group.add(board);
  });
  return group;
}

export function createSundialSurfRental() {
  const group = new THREE.Group();
  const timber = "#865941", teal = "#237e83", cream = "#f7e8bb", coral = "#eb725a";
  // A shaded, open-sided counter facing the beach path.
  for (const x of [-1.03, 1.03]) for (const z of [-0.55, 0.55]) {
    box(group, .10, 2.25, .10, timber, x, 1.125, z);
  }
  box(group, 2.08, .78, .55, teal, 0, .39, .26);
  box(group, 2.22, .11, .68, "#d7b289", 0, .825, .26);
  box(group, 1.85, .055, .04, cream, 0, .25, .545);
  box(group, 1.85, .055, .04, cream, 0, .56, .545);
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * .35;
    const color = i % 2 ? cream : coral;
    box(group, .35, .085, 1.55, color, x, 2.22, -.05);
    box(group, .35, .19, .055, color, x, 2.13, .72);
  }
  // Front and back so the rental station is readable from either approach.
  const sign = createSignTexture("SURF RENTAL", {
    bgColor: cream, textColor: "#164953", borderColor: teal,
  });
  for (const side of [-1, 1]) {
    box(group, 1.85, .38, .045, teal, 0, 2.42, side * .63);
    facePlane(group, 1.80, .34, sign, 0, 2.42, side * .657, side === 1 ? 0 : Math.PI);
  }
  return group;
}

export function createSeagrapeBaitCrates() {
  const group = new THREE.Group();
  for (const [x,z,ry] of [[-.32,.08,-.12],[.29,-.10,.2]]) {
    const crate = new THREE.Group();
    box(crate,.53,.29,.43,"#896145",0,.145,0);
    for(const y of [.07,.19])box(crate,.55,.045,.45,"#ba9461",0,y,0);
    box(crate,.56,.05,.46,"#5c4937",0,.295,0);
    crate.position.set(x,0,z);
    crate.rotation.y=ry;
    group.add(crate);
  }
  box(group,.39,.25,.32,"#789e98",-.28,.465,.09);
  box(group,.42,.055,.35,"#d3d8bf",-.28,.598,.09);
  return group;
}

export function createTikiTorches() {
  const group = new THREE.Group();
  const torch = (x, z, h) => {
    const t = new THREE.Group();
    cyl(t, 0.045, 0.055, h, "#8a6a48", 0, h / 2, 0, 7);
    for (let i = 1; i < 4; i++) {
      cyl(t, 0.06, 0.06, 0.05, "#6d5236", 0, (h / 4) * i, 0, 7);
    }
    cyl(t, 0.13, 0.09, 0.3, "#5d4226", 0, h + 0.13, 0, 8);
    cone(t, 0.11, 0.42, "#f06414", 0, h + 0.46, 0, 8, 0, 0, 0.12);
    cone(t, 0.06, 0.3, "#f8c832", 0.02, h + 0.44, 0, 8, 0, 0, 0.12);
    t.position.set(x, 0, z);
    group.add(t);
  };
  torch(-0.55, 0.15, 1.45);
  torch(0.55, -0.15, 1.65);
  return group;
}

export function createFlamingoOrnament() {
  const group = new THREE.Group();
  const pink = "#f06ba8";
  cyl(group, 0.025, 0.025, 0.62, "#d84f92", 0, 0.31, 0, 6);
  box(group, 0.2, 0.04, 0.08, "#d84f92", 0.06, 0.02, 0);
  ball(group, 0.34, pink, 0, 0.82, 0, 1.25, 0.85, 0.8);
  ball(group, 0.26, "#e0559a", -0.05, 0.86, 0.16, 1.2, 0.7, 0.45);
  cone(group, 0.13, 0.4, "#e0559a", -0.46, 0.9, 0, 8, 0, 0, 1.9);
  // S-neck: one smooth curved tube from chest up to the head
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.3, 0.78, 0),
    new THREE.Vector3(0.48, 0.98, 0),
    new THREE.Vector3(0.52, 1.22, 0),
    new THREE.Vector3(0.46, 1.45, 0),
    new THREE.Vector3(0.5, 1.6, 0),
  ]);
  const neck = new THREE.Mesh(
    new THREE.TubeGeometry(neckCurve, 20, 0.058, 8),
    createPixelMaterial(pink)
  );
  neck.castShadow = true;
  group.add(neck);
  ball(group, 0.13, pink, 0.5, 1.62, 0, 1.15, 0.9, 0.85);
  cone(group, 0.07, 0.3, "#f6e8c8", 0.72, 1.54, 0, 7, 0, 0, -1.85);
  cone(group, 0.045, 0.14, "#1e2126", 0.86, 1.47, 0, 7, 0, 0, -1.85);
  ball(group, 0.035, "#1e2126", 0.55, 1.66, 0.1);
  return group;
}

export function createInflatableFlamingo() {
  const group = new THREE.Group();
  const pink = "#f22e9e"; // hot inflatable pink, like the real pool float
  const deep = "#d81b84";
  // Giant ring float, open center (you sit in the hole)
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.3, 12, 26),
    createPixelMaterial(pink)
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.32;
  ring.castShadow = true;
  ring.receiveShadow = true;
  group.add(ring);
  // Molded wings hugging both sides of the ring
  for (const sz of [-0.72, 0.72]) {
    ball(group, 0.42, deep, -0.28, 0.52, sz, 1.35, 0.55, 0.38);
  }
  // Tail feathers kicked up at the back
  const tail = ball(group, 0.34, deep, -1.0, 0.66, 0, 1.15, 0.72, 0.55);
  tail.rotation.z = 0.55;
  const tailL = ball(group, 0.26, pink, -0.95, 0.58, 0.26, 1.1, 0.65, 0.45);
  tailL.rotation.z = 0.5;
  const tailR = ball(group, 0.26, pink, -0.95, 0.58, -0.26, 1.1, 0.65, 0.45);
  tailR.rotation.z = 0.5;
  // Tall S-neck rising from the front of the ring, head bent down
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.72, 0.42, 0),
    new THREE.Vector3(0.88, 0.95, 0),
    new THREE.Vector3(0.86, 1.5, 0),
    new THREE.Vector3(0.68, 1.92, 0),
    new THREE.Vector3(0.78, 2.14, 0),
  ]);
  const neck = new THREE.Mesh(
    new THREE.TubeGeometry(neckCurve, 24, 0.17, 10),
    createPixelMaterial(pink)
  );
  neck.castShadow = true;
  group.add(neck);
  ball(group, 0.24, pink, 0.82, 2.18, 0, 1.15, 0.95, 0.85);
  // Bent beak: orange base pointing down, black tip
  cone(group, 0.13, 0.42, "#f59a1c", 1.04, 1.98, 0, 9, 0, 0, -2.75);
  cone(group, 0.085, 0.3, "#1e2126", 1.13, 1.76, 0, 9, 0, 0, -2.95);
  // Big cartoon eyes with white ring
  for (const sz of [-0.17, 0.17]) {
    ball(group, 0.08, "#ffffff", 0.86, 2.28, sz * 0.92);
    ball(group, 0.048, "#1e2126", 0.91, 2.28, sz);
  }
  // Little valve cap on the ring
  cyl(group, 0.05, 0.05, 0.09, "#ffffff", 0.35, 0.6, 0.72, 8, 0.5, 0, -0.5);
  // Built oversized (2.2m ring, 2.4m head); scale to a normal pool float
  // (~1.2m ring, ~1.3m head) so it fits kiddie pools and reads right
  // next to characters. Applies everywhere: trailer pool, beach props.
  group.scale.setScalar(0.55);
  return group;
}

export function createBbqGrill() {
  const group = new THREE.Group();
  ball(group, 0.42, "#22262c", 0, 0.78, 0, 1, 0.72, 1);
  ball(group, 0.43, "#2c3138", 0, 0.92, 0, 1, 0.62, 1);
  cyl(group, 0.04, 0.04, 0.34, "#8a6a48", 0, 1.22, 0, 7, Math.PI / 2);
  cyl(group, 0.07, 0.09, 0.1, "#9aa5b0", 0.24, 1.12, 0.18, 8);
  for (const a of [0.4, 2.5, 4.6]) {
    cyl(group, 0.03, 0.03, 0.72, "#7d8794",
      Math.cos(a) * 0.26, 0.34, Math.sin(a) * 0.26, 6,
      Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32);
  }
  cyl(group, 0.11, 0.11, 0.06, "#1e2126", 0.34, 0.11, 0.3, 10, Math.PI / 2);
  box(group, 0.55, 0.05, 0.4, "#8a5a34", 0.68, 0.72, 0);
  box(group, 0.3, 0.16, 0.22, "#c98d54", 0.68, 0.83, 0);
  return group;
}

export function createHammock() {
  const group = new THREE.Group();
  for (const sx of [-1.55, 1.55]) {
    cyl(group, 0.06, 0.09, 1.5, "#6d452c", sx, 0.75, 0, 8, 0, 0, sx > 0 ? -0.14 : 0.14);
    ball(group, 0.1, "#8a5a34", sx * 1.04, 1.54, 0);
  }
  const stripeTex = signFace((ctx) => {
    const cols = ["#e0345a", "#ffffff", "#2ec8c0", "#ffffff", "#f2c230"];
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(0, i * 26, 256, 26);
    }
  });
  // Sagging fabric: one bent sheet, gathered narrow at the posts
  const fabricGeo = new THREE.PlaneGeometry(2.5, 1.15, 16, 6);
  const pos = fabricGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = (x + 1.25) / 2.5;
    const gather = 0.25 + 0.75 * Math.sin(t * Math.PI);
    pos.setY(i, pos.getY(i) * gather);
    pos.setZ(i, 1.05 - Math.sin(t * Math.PI) * 0.45);
  }
  fabricGeo.computeVertexNormals();
  const fabric = new THREE.Mesh(
    fabricGeo,
    new THREE.MeshLambertMaterial({ map: stripeTex, side: THREE.DoubleSide })
  );
  fabric.rotation.x = -Math.PI / 2;
  fabric.castShadow = true;
  group.add(fabric);
  for (const sx of [-1, 1]) {
    const a = new THREE.Vector3(sx * 1.22, 1.04, 0);
    const b = new THREE.Vector3(sx * 1.52, 1.3, 0);
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, a.distanceTo(b), 5),
      createPixelMaterial("#e8e0cc")
    );
    rope.position.copy(a).add(b).multiplyScalar(0.5);
    rope.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      b.clone().sub(a).normalize()
    );
    group.add(rope);
  }
  box(group, 0.42, 0.13, 0.5, "#ffffff", -0.82, 0.86, 0, 0, 0, 0.38);
  return group;
}

export function createPropaneTank() {
  const group = new THREE.Group();
  const body = cyl(group, 0.42, 0.42, 1.5, "#eef1f3", 0, 0.62, 0, 14, 0, 0, Math.PI / 2);
  body.castShadow = true;
  ball(group, 0.42, "#eef1f3", -0.75, 0.62, 0, 0.55, 1, 1);
  ball(group, 0.42, "#eef1f3", 0.75, 0.62, 0, 0.55, 1, 1);
  for (const sx of [-0.55, 0.55]) {
    box(group, 0.16, 0.3, 0.62, "#b9c0c7", sx, 0.15, 0);
  }
  cyl(group, 0.09, 0.11, 0.2, "#9aa5b0", 0.45, 1.08, 0, 8);
  cyl(group, 0.14, 0.14, 0.06, "#e03428", 0.45, 1.2, 0, 10);
  box(group, 0.5, 0.26, 0.04, "#f2c230", 0, 0.68, 0.42);
  return group;
}

const DOCK_BUOY_PALETTES = [
  ["#e03428", "#ffffff", "#f2c230", "#c9a86a", "#b8945a"],
  ["#e77b32", "#fff1cc", "#f4c54a", "#d1b188", "#ac875d"],
  ["#2f95a5", "#fff7dd", "#e89241", "#bdab89", "#9e8b68"],
  ["#efba3a", "#ffeecc", "#d6533e", "#cda66f", "#a9824f"],
];

export function createDockBuoyRope(seed) {
  const group = new THREE.Group();
  const [paint, band, cap, ropeLight, ropeDark] = coastalPalette(DOCK_BUOY_PALETTES, seed, 0x1fab0953);
  // Extend the weathered piling below the water without moving its cap.
  cyl(group, 0.17, 0.19, 3.245, "#7a5c3e", -0.62, -0.3775, -0.2, 9);
  addWaterContacts(group, [{ x: -.62, z: -.2, width: .38, depth: .38, top: 1.245, bottom: -2 }]);
  cyl(group, 0.19, 0.19, 0.1, "#8a6a48", -0.62, 1.28, -0.2, 9);
  cyl(group, 0.2, 0.2, 0.14, "#c9a86a", -0.62, 1.08, -0.2, 9);
  cyl(group, 0.185, 0.185, 0.16, "#4c6b5a", -0.62, 0.22, -0.2, 9);
  // Buoy leaning against it
  const buoy = new THREE.Group();
  cyl(buoy, 0.2, 0.26, 0.72, paint, 0, 0.36, 0, 12);
  cyl(buoy, 0.235, 0.25, 0.2, band, 0, 0.42, 0, 12);
  cone(buoy, 0.2, 0.34, paint, 0, 0.89, 0, 12);
  ball(buoy, 0.07, cap, 0, 1.1, 0);
  buoy.position.set(0.18, 0, 0.22);
  buoy.rotation.z = 0.1;
  group.add(buoy);
  // Rope coil
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.3 - i * 0.045, 0.055, 7, 18),
      createPixelMaterial(i % 2 === 0 ? ropeLight : ropeDark)
    );
    coil.position.set(0.72, 0.07 + i * 0.1, -0.32);
    coil.rotation.x = Math.PI / 2;
    coil.castShadow = true;
    group.add(coil);
  }
  return group;
}

const FISH_TABLE_PALETTES = [
  ["#e8ebee", "#9aa5b0", "#2456a8", "#1d478c"],
  ["#eae0cb", "#ac7d55", "#cf6a48", "#9c4637"],
  ["#d9e9df", "#6fa496", "#438783", "#2f6866"],
  ["#e3e9ec", "#849ebd", "#dbac54", "#a88237"],
];

export function createFishCleaningTable(seed) {
  const group = new THREE.Group();
  const [worktop, board, bucket, rim] = coastalPalette(FISH_TABLE_PALETTES, seed, 0x3fe2731d);
  box(group, 1.7, 0.09, 0.78, worktop, 0, 0.92, 0);
  box(group, 0.62, 0.06, 0.5, board, 0.42, 0.94, 0);
  for (const sx of [-0.76, 0.76]) {
    for (const sz of [-0.3, 0.3]) {
      box(group, 0.09, 0.9, 0.09, "#6d757f", sx, 0.45, sz);
    }
  }
  box(group, 1.55, 0.07, 0.62, "#c3ccd4", 0, 0.32, 0);
  // Faucet
  cyl(group, 0.035, 0.035, 0.42, "#9aa5b0", 0.68, 1.16, -0.3, 7);
  cyl(group, 0.035, 0.035, 0.36, "#9aa5b0", 0.68, 1.36, -0.13, 7, Math.PI / 2);
  cyl(group, 0.045, 0.045, 0.14, "#7d8794", 0.68, 1.28, 0.04, 7);
  // Fish on the board
  ball(group, 0.3, "#8fc8d8", -0.42, 1.02, 0.05, 1.5, 0.42, 0.55);
  cone(group, 0.16, 0.3, "#5ea8bc", -0.92, 1.02, 0.05, 8, 0, 0, 1.85);
  ball(group, 0.04, "#1e2126", -0.12, 1.08, 0.16);
  // Bucket underneath
  cyl(group, 0.24, 0.19, 0.42, bucket, 0.45, 0.21, 0.42, 11);
  cyl(group, 0.25, 0.25, 0.06, rim, 0.45, 0.44, 0.42, 11);
  return group;
}

// ---------------------------------------------------------------- roster
export const STREET_PROP_ROSTER = [
  {
    category: "Road & Traffic",
    items: [
      { id: "speedBump", label: "Speed bump", make: createSpeedBump },
      { id: "trafficLight", label: "Traffic light", make: createTrafficLight },
      { id: "stopSign", label: "Stop sign", make: createStopSign },
      { id: "yieldSign", label: "Yield sign", make: createYieldSign },
      { id: "fenderBenderBillboard", label: "Fender & Bender billboard", make: createFenderBenderBillboard },
      { id: "streetNameSign", label: "Street name sign", make: createStreetNameSign },
      { id: "speedLimitSign", label: "Speed limit sign", make: createSpeedLimitSign },
      { id: "oneWaySign", label: "One-way sign", make: createOneWaySign },
      { id: "noParkingSign", label: "No-parking sign", make: createNoParkingSign },
      { id: "schoolCrossingSign", label: "School crossing sign", make: createSchoolCrossingSign },
      ...ROAD_CLOSURE_MESHES,
      { id: "trafficCones", label: "Traffic cones", make: createTrafficCones },
      { id: "roadWorkBarricade", label: "Road-work barricade", make: createRoadWorkBarricade },
      { id: "bollards", label: "Bollards", make: createBollards },
      { id: "guardrail", label: "Guardrail", make: createGuardrail },
      { id: "jerseyBarrier", label: "Jersey barrier", make: createJerseyBarrier },
      { id: "parkingMeter", label: "Parking meter", make: createParkingMeter },
    ],
  },
  {
    category: "Sidewalk",
    items: [
      { id: "parkBench", label: "Park bench", make: createParkBench },
      { id: "fireHydrant", label: "Fire hydrant", make: createFireHydrant },
      { id: "busStopSign", label: "Bus stop sign", make: createBusStopSign },
      { id: "busShelter", label: "Bus shelter", make: createBusShelter },
      { id: "uspsBox", label: "USPS collection box", make: createUspsBox },
      { id: "payphoneBooth", label: "Payphone booth", make: createPayphoneBooth },
      { id: "vendingMachine", label: "Vending machine", make: createVendingMachine },
      { id: "bikeRack", label: "Bike rack + bike", make: createBikeRack },
      { id: "dumpster", label: "Dumpster", make: createDumpster },
      { id: "trashBags", label: "Trash bags + box", make: createTrashBags },
      { id: "shoppingCart", label: "Shopping cart", make: createShoppingCart },
      { id: "aFrameSign", label: "A-frame sign", make: createAFrameSign },
      { id: "cafeTableUmbrella", label: "Café table + umbrella", make: createCafeTableUmbrella },
      { id: "planterBox", label: "Planter box", make: createPlanterBox },
      { id: "flagpole", label: "Flagpole", make: createFlagpole },
      { id: "electricalCabinet", label: "Electrical cabinet", make: createElectricalCabinet },
      { id: "wheelieBins", label: "Wheelie bins", make: createWheelieBins },
    ],
  },
  {
    category: "Coastal / Keys",
    items: [
      { id: "lifeguardStand", label: "Lifeguard stand", make: createLifeguardStand },
      { id: "beachUmbrellaSet", label: "Beach umbrella set", make: createBeachUmbrellaSet },
      { id: "beachShower", label: "Beach Shower from Hell", make: createBeachShower },
      { id: "surfboardRack", label: "Surfboard rack", make: createSurfboardRack },
      { id: "sundialSurfRental", label: "Sundial surf rental", make: createSundialSurfRental },
      { id: "seagrapeBaitCrates", label: "Seagrape bait crates", make: createSeagrapeBaitCrates },
      { id: "tikiTorches", label: "Tiki torches", make: createTikiTorches },
      { id: "flamingoOrnament", label: "Flamingo ornament", make: createFlamingoOrnament },
      { id: "manateeMailbox", label: "Driveway manatee mailbox", make: createManateeMailbox },
      { id: "inflatableFlamingo", label: "Inflatable flamingo", make: createInflatableFlamingo },
      { id: "bbqGrill", label: "BBQ grill", make: createBbqGrill },
      { id: "hammock", label: "Hammock", make: createHammock },
      BEEHIVE_PROP_MESH,
      { id: "propaneTank", label: "Propane tank", make: createPropaneTank },
      { id: "dockBuoyRope", label: "Dock buoy + rope coil", make: createDockBuoyRope },
      { id: "canalGolfCart", label: "Half-submerged Golf Cart", surface: "water", make: createCanalGolfCart },
      { id: "fishCleaningTable", label: "Fish-cleaning table", make: createFishCleaningTable },
    ],
  },
  { category: "Pools", items: POOL_PROP_MESHES },
  { category: "Fishing Camp", items: FISHING_CAMP_MESHES },
];

export const streetPropById = new Map(
  STREET_PROP_ROSTER.flatMap((section) =>
    section.items.map((item) => [item.id, { ...item, category: section.category }])
  )
);
