import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import {
  createBbqGrill, createPropaneTank, createFlamingoOrnament,
  createInflatableFlamingo, createTrashBags, createWheelieBins,
} from "../street-props.js";

// Trailer-park homes: parked rigs on small lived-in lots.
// Variants: singleWide, doubleWide, gulfstream, airstream, classC,
// container, teardrop. Every lot gets the props that make it a home:
// pad, steps/porch, awning, chairs, cooler, grill, propane, dish, junk.

function M(color) {
  return createPixelMaterial(color);
}
function box(parent, w, h, d, mat, x, y, z, ry = 0) {
  const m = createWorldBox(w, h, d, mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function cyl(parent, r1, r2, h, mat, x, y, z, seg = 14, rx = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  m.rotation.z = rz;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function ball(parent, r, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function beam(parent, a, b, r, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Horizontal siding / corrugated metal canvas texture.
function sidingTexture(base, line, vertical = false) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = line;
  for (let i = 0; i < 256; i += 16) {
    if (vertical) ctx.fillRect(i, 0, 3, 256);
    else ctx.fillRect(0, i, 256, 3);
  }
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.06)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function sidingMat(base, line, rx = 3, ry = 1, vertical = false) {
  const t = sidingTexture(base, line, vertical);
  t.repeat.set(rx, ry);
  return new THREE.MeshLambertMaterial({ map: t });
}

// ---- shared lot props -----------------------------------------------------
function lot(g, w, d, padW, padD) {
  // No grass pad: the map's own grass shows through around the gravel pad.
  const pad = createGroundPad(padW, 0.14, padD, M("#b8b0a0"));
  pad.position.y = 0.07;
  g.add(pad); // gravel/concrete pad
  g.userData.supportSize = [padW - 1.5, padD - 1.5];
  const drive = createGroundPad(w * 0.34, 0.12, 1.6, M("#9a9284"));
  drive.position.set(-w * 0.28, 0.06, d / 2 - 0.8);
  g.add(drive);
}
function steps(g, x, z, topY, ry = 0) {
  const s = new THREE.Group();
  s.position.set(x, 0, z); s.rotation.y = ry; g.add(s);
  const n = Math.max(2, Math.round(topY / 0.24));
  for (let i = 0; i < n; i++) {
    const ty = topY - i * (topY / n) - 0.05;
    box(s, 0.95, 0.09, 0.34, M("#9a7a54"), 0, ty, i * 0.3);
    box(s, 0.95, topY / n, 0.06, M("#7d6242"), 0, ty - topY / n / 2, i * 0.3 + 0.14);
  }
  for (const sx of [-0.44, 0.44]) {
    beam(s, V(sx, topY - 0.12, -0.18), V(sx, 0.02, (n - 1) * 0.3 + 0.22), 0.055, M("#6e5136"));
    cyl(s, 0.035, 0.035, 0.85, M("#6e5136"), sx, 0.42, (n - 1) * 0.3 + 0.18, 6);
  }
  for (const sx of [-0.48, 0.48]) {
    beam(s, V(sx, topY + 0.75, -0.15), V(sx, 0.75, (n - 1) * 0.3 + 0.15), 0.03, M("#6e5136"));
  }
  return s;
}
function lawnChair(g, x, z, ry, color = "#e8e4da") {
  const c = new THREE.Group();
  c.position.set(x, 0.1, z); c.rotation.y = ry; g.add(c);
  box(c, 0.55, 0.07, 0.5, M(color), 0, 0.34, 0);
  const back = box(c, 0.55, 0.62, 0.07, M(color), 0, 0.66, -0.27);
  back.rotation.x = -0.22;
  for (const [lx, lz] of [[-0.24, 0.2], [0.24, 0.2], [-0.24, -0.2], [0.24, -0.2]]) {
    cyl(c, 0.025, 0.025, 0.36, M("#c8cdd2"), lx, 0.17, lz, 6);
  }
}
function cooler(g, x, z, ry = 0, color = "#2c6ea8") {
  const c = new THREE.Group();
  c.position.set(x, 0.1, z); c.rotation.y = ry; g.add(c);
  box(c, 0.62, 0.42, 0.4, M(color), 0, 0.21, 0);
  box(c, 0.66, 0.1, 0.44, M("#f2f2ee"), 0, 0.46, 0);
}
function awning(g, x, y, z, w, color = "#2e8a94", depth = 1.5) {
  const a = box(g, w, 0.07, depth, M(color), x, y, z + depth / 2);
  a.rotation.x = 0.24;
  for (const sx of [-w / 2 + 0.15, w / 2 - 0.15]) {
    cyl(g, 0.035, 0.035, y - 0.25, M("#c8cdd2"), x + sx, (y - 0.25) / 2 + 0.1, z + depth - 0.12, 6);
  }
  return a;
}
function stringLights(g, a, b, sag = 0.35) {
  const cols = ["#ffd76a", "#ff8ab0", "#6ad8ff", "#9ae86a"];
  let prev = null;
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const p = V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag, a.z + (b.z - a.z) * t);
    if (prev) beam(g, prev, p, 0.015, M("#2c2c30"));
    if (i > 0 && i < 10) ball(g, 0.055, M(cols[i % 4]), p.x, p.y - 0.07, p.z);
    prev = p;
  }
}
function dish(g, x, y, z) {
  cyl(g, 0.04, 0.04, 0.7, M("#8a929c"), x, y + 0.35, z, 6);
  const d = cyl(g, 0.42, 0.1, 0.18, M("#d8dde2"), x, y + 0.78, z, 16);
  d.rotation.x = 0.9;
}
function acUnit(g, x, y, z) {
  box(g, 0.85, 0.55, 0.7, M("#c8cdd2"), x, y + 0.28, z);
  cyl(g, 0.24, 0.24, 0.06, M("#5a626e"), x, y + 0.58, z, 14);
}
function tireStack(g, x, z, n = 3) {
  for (let i = 0; i < n; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.13, 8, 16), M("#23252b"));
    t.position.set(x, 0.24 + i * 0.25, z);
    t.rotation.x = Math.PI / 2;
    t.castShadow = true;
    g.add(t);
  }
}
function dogHouse(g, x, z, ry = 0) {
  const d = new THREE.Group();
  d.position.set(x, 0.1, z); d.rotation.y = ry; g.add(d);
  box(d, 0.95, 0.7, 0.85, M("#a87043"), 0, 0.35, 0);
  const roof = box(d, 1.1, 0.09, 0.62, M("#7a4a28"), 0, 0.82, -0.2);
  roof.rotation.x = 0.5;
  const roof2 = box(d, 1.1, 0.09, 0.62, M("#7a4a28"), 0, 0.82, 0.2);
  roof2.rotation.x = -0.5;
  box(d, 0.42, 0.48, 0.06, M("#2c2118"), 0, 0.28, 0.44);
  cyl(d, 0.16, 0.12, 0.09, M("#c22a3a"), 0.55, 0.05, 0.55, 12);
}
function clothesline(g, x, z, len = 2.6, ry = 0) {
  const c = new THREE.Group();
  c.position.set(x, 0.1, z); c.rotation.y = ry; g.add(c);
  for (const sx of [-len / 2, len / 2]) {
    cyl(c, 0.04, 0.04, 1.7, M("#8a929c"), sx, 0.85, 0, 6);
    box(c, 0.7, 0.05, 0.05, M("#8a929c"), sx, 1.66, 0);
  }
  const cols = ["#f2f2ee", "#e88aa8", "#6ab8d8", "#f2e39a", "#9ae86a"];
  for (let i = 0; i < 5; i++) {
    const cx = -len / 2 + 0.35 + i * ((len - 0.7) / 4);
    box(c, 0.42, 0.62, 0.04, M(cols[i]), cx, 1.32, 0);
  }
  beam(c, V(-len / 2, 1.66, 0), V(len / 2, 1.66, 0), 0.012, M("#e8e4da"));
}
function shed(g, x, z, ry = 0, color = "#8a929c") {
  const s = new THREE.Group();
  s.position.set(x, 0.1, z); s.rotation.y = ry; g.add(s);
  box(s, 1.5, 1.6, 1.1, sidingMat(color, "#6e767e", 2, 1, true), 0, 0.8, 0);
  const r = box(s, 1.65, 0.09, 1.3, M("#5a626e"), 0, 1.68, 0);
  r.rotation.z = 0.08;
  box(s, 0.62, 1.3, 0.06, M("#6e767e"), -0.2, 0.68, 0.56);
}
function mailbox(g, x, z) {
  cyl(g, 0.05, 0.05, 0.95, M("#6e5136"), x, 0.55, z, 6);
  box(g, 0.55, 0.32, 0.34, M("#2c3a44"), x, 1.12, z);
  box(g, 0.06, 0.3, 0.04, M("#c22a3a"), x + 0.3, 1.3, z + 0.16);
}
function wheel(g, x, z, r = 0.34) {
  const w = cyl(g, r, r, 0.22, M("#23252b"), x, r, z, 16, Math.PI / 2);
  cyl(g, r * 0.45, r * 0.45, 0.24, M("#c8cdd2"), x, r, z, 12, Math.PI / 2);
  return w;
}
function windowUnit(g, x, y, z, w = 0.8, h = 0.7, ry = 0) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z); grp.rotation.y = ry; g.add(grp);
  box(grp, w + 0.12, h + 0.12, 0.07, M("#f2f2ee"), 0, 0, 0);
  box(grp, w, h, 0.09, M("#33566e"), 0, 0, 0.01);
  box(grp, 0.05, h, 0.1, M("#f2f2ee"), 0, 0, 0.02);
  box(grp, w * 0.4, h * 0.5, 0.1, M("#9ad4e8"), -w * 0.2, h * 0.15, 0.02);
}
function doorUnit(g, x, y, z, color = "#c22a3a", ry = 0) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z); grp.rotation.y = ry; g.add(grp);
  box(grp, 0.86, 1.95, 0.08, M("#f2f2ee"), 0, 0, 0);
  box(grp, 0.74, 1.84, 0.1, M(color), 0, 0, 0.01);
  box(grp, 0.5, 0.55, 0.11, M("#33566e"), 0, 0.5, 0.02);
  ball(grp, 0.05, M("#e8c85a"), 0.28, -0.05, 0.09);
}
function place(g, obj, x, z, ry = 0, y = 0.1) {
  obj.position.set(x, y, z);
  obj.rotation.y = ry;
  g.add(obj);
  return obj;
}

// ---- variants -------------------------------------------------------------
function singleWide(g) {
  lot(g, 13, 9, 11.5, 5.2);
  const body = box(g, 9.6, 2.3, 3.1, sidingMat("#e8e0cc", "#c9bda0", 6, 1), 0, 1.75, -0.6);
  box(g, 9.9, 0.22, 3.4, M("#8a929c"), 0, 3.0, -0.6); // flat metal roof
  box(g, 9.6, 0.62, 3.14, sidingMat("#b8ac92", "#9a8e72", 8, 1, true), 0, 0.42, -0.6); // skirt
  box(g, 9.62, 0.34, 3.12, M("#7a9e6a"), 0, 1.05, -0.6); // faded green stripe
  doorUnit(g, -2.6, 1.72, 0.98, "#7a9e6a");
  for (const wx of [-4.0, -0.9, 1.3, 3.6]) windowUnit(g, wx, 2.05, 0.98);
  for (const wx of [-3.4, 0.4, 3.2]) windowUnit(g, wx, 2.05, -2.18, 0.8, 0.7, Math.PI);
  // small front deck + steps
  box(g, 2.4, 0.16, 1.5, M("#9a7a54"), -2.6, 0.72, 1.85);
  for (const [lx, lz] of [[-3.7, 2.5], [-1.5, 2.5]]) cyl(g, 0.06, 0.06, 0.72, M("#6e5136"), lx, 0.36, lz, 6);
  steps(g, -2.6, 2.75, 0.72);
  awning(g, 1.6, 2.85, 0.95, 5.6, "#7a9e6a");
  lawnChair(g, 0.6, 2.6, 0.3); lawnChair(g, 1.7, 2.7, -0.2, "#e88aa8");
  cooler(g, 2.6, 2.5, 0.4);
  place(g, createBbqGrill(), 4.1, 2.3, -0.4);
  place(g, createPropaneTank(), 5.15, 0.6);
  place(g, createFlamingoOrnament(), -4.6, 3.1, 0.6);
  place(g, createFlamingoOrnament(), -4.05, 3.45, -0.4);
  dish(g, 3.9, 3.1, -0.9);
  acUnit(g, -3.6, 3.1, -0.6);
  clothesline(g, 3.4, 3.9, 2.8, 0.15);
  tireStack(g, -5.3, -0.4, 3);
  dogHouse(g, 5.2, 3.6, -0.5);
  mailbox(g, -5.6, 4.1);
  place(g, createTrashBags(), 5.6, -1.9);
  stringLights(g, V(-3.8, 2.7, 2.55), V(4.2, 2.55, 2.4));
}

function doubleWide(g) {
  lot(g, 14, 10, 12, 6.4);
  box(g, 10.4, 2.5, 4.6, sidingMat("#d8e4e8", "#b4c4cc", 6, 1), 0, 1.85, -0.8);
  // shingle gable roof (two slabs)
  for (const s of [-1, 1]) {
    const r = box(g, 10.9, 0.14, 2.9, M("#5a4a3c"), 0, 3.55, -0.8 + s * 1.22);
    r.rotation.x = s * 0.42;
  }
  box(g, 10.4, 0.66, 4.64, sidingMat("#a8b4ba", "#8a969c", 8, 1, true), 0, 0.44, -0.8);
  doorUnit(g, 0.4, 1.85, 1.53, "#2c6ea8");
  for (const wx of [-4.2, -2.6, 2.6, 4.2]) windowUnit(g, wx, 2.2, 1.53, 1.0, 0.85);
  windowUnit(g, -5.22, 2.2, -0.8, 0.9, 0.8, -Math.PI / 2);
  // covered front porch
  box(g, 5.6, 0.18, 1.9, M("#9a7a54"), 0.4, 0.78, 2.55);
  const pr = box(g, 5.9, 0.12, 2.2, M("#5a4a3c"), 0.4, 3.0, 2.6);
  pr.rotation.x = 0.16;
  for (const px of [-2.2, 0.4, 3.0]) cyl(g, 0.07, 0.07, 2.15, M("#f2f2ee"), px, 1.9, 3.4, 8);
  steps(g, 0.4, 3.65, 0.78);
  lawnChair(g, -1.5, 2.7, 0.2); lawnChair(g, 2.3, 2.7, -0.3, "#6ab8d8");
  cooler(g, 1.35, 2.85, 0.2, "#c22a3a");
  // kiddie pool with inflatable flamingo
  cyl(g, 1.05, 1.05, 0.32, M("#2c9ed8"), -4.4, 0.26, 3.2, 20);
  cyl(g, 0.92, 0.92, 0.06, M("#9adcf2"), -4.4, 0.4, 3.2, 20);
  place(g, createInflatableFlamingo(), -4.4, 3.2, 0.7, 0.42);
  place(g, createBbqGrill(), 4.6, 2.9, 0.3);
  shed(g, 5.6, -2.2, -0.2);
  place(g, createPropaneTank(), -5.7, -1.6);
  dish(g, -3.4, 3.35, -0.8);
  acUnit(g, 4.9, 0.1, 0.9);
  mailbox(g, -6.1, 4.4);
  place(g, createWheelieBins(), 6.0, 1.8, 0.3);
  dogHouse(g, -5.9, 0.6, 0.9);
  stringLights(g, V(-2.2, 2.85, 3.45), V(3.0, 2.85, 3.45), 0.28);
}

function gulfstream(g) {
  lot(g, 12, 8.5, 10, 4.6);
  // travel trailer: white rounded box, tandem wheels, hitch
  box(g, 7.6, 2.15, 2.6, sidingMat("#f4f2ec", "#d8d4c8", 5, 1), -0.4, 1.72, -0.7);
  const roof = cyl(g, 1.32, 1.32, 7.6, M("#f4f2ec"), -0.4, 2.72, -0.7, 18, 0, Math.PI / 2);
  roof.scale.set(1, 1, 0.32);
  box(g, 7.62, 0.4, 2.62, M("#2c6ea8"), -0.4, 1.32, -0.7); // swoosh band
  box(g, 7.62, 0.16, 2.62, M("#e07a2e"), -0.4, 1.62, -0.7);
  doorUnit(g, 1.9, 1.62, 0.63, "#2c6ea8");
  for (const wx of [-3.2, -1.4, 0.3]) windowUnit(g, wx, 2.1, 0.63, 0.95, 0.65);
  windowUnit(g, 3.42, 2.0, -0.7, 0.8, 0.65, Math.PI / 2);
  for (const wx of [-1.5, -0.55]) { wheel(g, wx, 0.68, 0.36); wheel(g, wx, -2.08, 0.36); }
  // hitch + jack + propane bottles
  beam(g, V(3.4, 0.72, -1.5), V(4.9, 0.55, -0.7), 0.06, M("#3a3e46"));
  beam(g, V(3.4, 0.72, 0.1), V(4.9, 0.55, -0.7), 0.06, M("#3a3e46"));
  cyl(g, 0.05, 0.05, 0.6, M("#8a929c"), 4.75, 0.3, -0.7, 6);
  cyl(g, 0.17, 0.17, 0.62, M("#e8e4da"), 4.15, 0.95, -1.0, 12);
  cyl(g, 0.17, 0.17, 0.62, M("#e8e4da"), 4.15, 0.95, -0.42, 12);
  for (const bx of [-3.9, 2.9]) cyl(g, 0.09, 0.13, 0.65, M("#8a929c"), bx, 0.42, 0.35, 8); // stabilizers
  steps(g, 1.9, 0.95, 0.68);
  awning(g, -0.9, 2.78, 0.6, 6.4, "#2c6ea8", 1.9);
  box(g, 4.6, 0.06, 2.2, M("#c25a7e"), -0.9, 0.16, 1.9); // outdoor rug
  lawnChair(g, -2.2, 2.0, 0.5, "#e07a2e"); lawnChair(g, -1.1, 2.15, 0.1);
  cooler(g, 0.15, 1.9, -0.3);
  place(g, createBbqGrill(), 1.2, 2.2, 0.2);
  place(g, createFlamingoOrnament(), -4.4, 2.6, 0.4);
  acUnit(g, -1.6, 3.02, -0.7);
  dish(g, 2.6, 2.95, -0.9);
  tireStack(g, -4.9, -1.8, 2);
  mailbox(g, -5.4, 3.7);
  stringLights(g, V(-3.9, 2.45, 2.35), V(2.1, 2.45, 2.35));
}

function airstream(g) {
  lot(g, 11.5, 8.5, 9.5, 4.4);
  // polished aluminum capsule
  const body = cyl(g, 1.28, 1.28, 6.4, M("#d8dde2"), -0.3, 1.78, -0.7, 22, 0, Math.PI / 2);
  ball(g, 1.28, M("#d8dde2"), 2.9, 1.78, -0.7, 0.72, 1, 1);
  ball(g, 1.28, M("#c8cdd2"), -3.5, 1.78, -0.7, 0.72, 1, 1);
  for (let i = 0; i < 7; i++) { // rivet ribs
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.025, 6, 28), M("#a8b0b8"));
    rib.position.set(-3.0 + i * 0.95, 1.78, -0.7);
    rib.rotation.y = Math.PI / 2;
    g.add(rib);
  }
  box(g, 6.6, 0.3, 2.2, M("#3a3e46"), -0.3, 0.62, -0.7); // chassis shadow band
  // panoramic front windows wrapping the nose cap
  const pano = new THREE.Mesh(
    new THREE.SphereGeometry(1.3, 20, 10, Math.PI - 0.95, 1.9, 0.95, 0.78),
    M("#1c2733")
  );
  pano.position.set(2.9, 1.78, -0.7);
  pano.scale.set(0.72, 1, 1);
  g.add(pano);
  // AIRSTREAM badge above the front windows
  const badgeCanvas = document.createElement("canvas");
  badgeCanvas.width = 512;
  badgeCanvas.height = 72;
  const bctx = badgeCanvas.getContext("2d");
  bctx.fillStyle = "#d8dde2";
  bctx.fillRect(0, 0, 512, 72);
  bctx.fillStyle = "#2c3138";
  bctx.font = "bold 52px Arial, sans-serif";
  bctx.textAlign = "center";
  bctx.textBaseline = "middle";
  bctx.fillText("A I R S T R E A M", 256, 40);
  const badgeTex = new THREE.CanvasTexture(badgeCanvas);
  badgeTex.colorSpace = THREE.SRGBColorSpace;
  const badge = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 0.22),
    new THREE.MeshLambertMaterial({ map: badgeTex })
  );
  badge.position.set(3.63, 2.62, -0.7);
  badge.rotation.y = Math.PI / 2;
  badge.rotation.x = 0;
  g.add(badge);
  // horizontal rub rail + lower panel seam along the side
  box(g, 6.2, 0.07, 0.05, M("#9aa5b0"), -0.3, 1.42, 0.6);
  box(g, 6.2, 0.05, 0.05, M("#b8c0c8"), -0.3, 2.42, 0.52);
  doorUnit(g, 1.6, 1.66, 0.52, "#8a929c");
  for (const wx of [-2.6, -1.2, 0.1]) windowUnit(g, wx, 2.05, 0.55, 0.95, 0.68);
  for (const wx of [-1.5, -0.6]) { wheel(g, wx, 0.62, 0.36); wheel(g, wx, -2.02, 0.36); }
  beam(g, V(3.6, 0.7, -1.4), V(5.0, 0.52, -0.7), 0.06, M("#3a3e46"));
  beam(g, V(3.6, 0.7, 0.0), V(5.0, 0.52, -0.7), 0.06, M("#3a3e46"));
  box(g, 0.55, 0.85, 0.95, M("#c8cdd2"), 4.35, 1.0, -0.7);
  steps(g, 1.6, 0.85, 0.7);
  awning(g, -1.0, 2.8, 0.5, 5.8, "#e88aa8", 1.9);
  box(g, 4.2, 0.06, 2.1, M("#2e8a94"), -1.0, 0.16, 1.85);
  lawnChair(g, -2.0, 2.0, 0.4, "#f2e39a"); lawnChair(g, -0.9, 2.1, 0.0, "#e88aa8");
  cooler(g, 0.3, 1.85, 0.3, "#e88aa8");
  place(g, createFlamingoOrnament(), -4.2, 2.5, -0.5);
  place(g, createFlamingoOrnament(), 3.6, 2.3, 0.8);
  acUnit(g, -0.8, 3.06, -0.7);
  mailbox(g, -5.1, 3.6);
  stringLights(g, V(-3.7, 2.5, 2.25), V(1.7, 2.5, 2.25));
}

function classC(g) {
  lot(g, 12.5, 8.5, 10.5, 4.8);
  // camper box + overcab bunk + truck cab
  box(g, 6.6, 2.5, 2.7, sidingMat("#f4f2ec", "#d8d4c8", 5, 1), -1.1, 1.95, -0.7);
  box(g, 6.62, 0.42, 2.72, M("#7a4a9e"), -1.1, 1.5, -0.7); // purple stripe
  box(g, 6.62, 0.15, 2.72, M("#e88aa8"), -1.1, 1.82, -0.7);
  box(g, 1.9, 1.05, 2.7, M("#f4f2ec"), 3.05, 2.72, -0.7); // overcab bunk
  windowUnit(g, 3.55, 2.72, 0.68, 0.7, 0.55);
  // cab
  box(g, 1.7, 1.15, 2.3, M("#e8e4da"), 3.15, 1.12, -0.7);
  const shield = box(g, 0.12, 0.85, 2.05, M("#33566e"), 3.95, 1.72, -0.7);
  shield.rotation.z = -0.28;
  box(g, 0.5, 0.62, 2.34, M("#d8d4c8"), 4.05, 0.78, -0.7); // hood
  box(g, 0.18, 0.34, 2.4, M("#3a3e46"), 4.36, 0.5, -0.7); // bumper
  for (const sz of [-1.62, 0.22]) ball(g, 0.14, M("#f4eed2"), 4.32, 0.85, sz, 0.5, 1, 1);
  doorUnit(g, 0.9, 1.78, 0.68, "#7a4a9e");
  for (const wx of [-3.5, -2.0, -0.4]) windowUnit(g, wx, 2.35, 0.68, 1.0, 0.7);
  wheel(g, 3.3, 0.55, 0.42); wheel(g, 3.3, -1.95, 0.42);
  wheel(g, -2.9, 0.55, 0.42); wheel(g, -2.9, -1.95, 0.42);
  // rear ladder + spare
  for (const lx of [-4.52]) {
    for (const lz of [-1.35, -0.85]) cyl(g, 0.03, 0.03, 2.4, M("#c8cdd2"), lx, 1.9, lz, 6);
    for (let i = 0; i < 6; i++) cyl(g, 0.025, 0.025, 0.5, M("#c8cdd2"), lx, 0.95 + i * 0.38, -1.1, 6, Math.PI / 2);
  }
  const spare = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.14, 8, 18), M("#23252b"));
  spare.position.set(-4.55, 1.15, 0.05); spare.rotation.y = Math.PI / 2; spare.castShadow = true; g.add(spare);
  steps(g, 0.9, 1.0, 0.72);
  awning(g, -1.5, 3.05, 0.65, 6.2, "#7a4a9e", 2.0);
  box(g, 4.4, 0.06, 2.2, M("#5a626e"), -1.5, 0.16, 2.0);
  lawnChair(g, -2.6, 2.1, 0.4); lawnChair(g, -1.5, 2.25, 0.0, "#7a4a9e");
  cooler(g, -0.3, 2.0, 0.2);
  place(g, createBbqGrill(), 0.7, 2.3, -0.3);
  place(g, createPropaneTank(), -5.1, 0.9);
  acUnit(g, -1.8, 3.22, -0.7);
  dish(g, 0.6, 3.22, -0.9);
  mailbox(g, -5.6, 3.7);
  stringLights(g, V(-4.4, 2.72, 2.5), V(1.4, 2.72, 2.5));
}

function containerHome(g) {
  lot(g, 12, 9, 10, 5.4);
  // corrugated shipping container on blocks, cut openings, deck
  const cont = box(g, 8.2, 2.6, 2.9, sidingMat("#1f7a6e", "#155e54", 10, 1, true), -0.5, 1.85, -0.9);
  box(g, 8.3, 0.18, 3.0, M("#155e54"), -0.5, 3.22, -0.9);
  for (const bx of [-4.2, -1.5, 1.2, 3.2]) box(g, 0.55, 0.55, 0.55, M("#9a9284"), bx, 0.28, 0.25);
  for (const bx of [-4.2, 3.2]) box(g, 0.55, 0.55, 0.55, M("#9a9284"), bx, 0.28, -2.05);
  doorUnit(g, 2.2, 1.85, 0.58, "#e07a2e");
  // big cut window wall
  box(g, 3.4, 1.7, 0.1, M("#2c2118"), -1.9, 2.0, 0.57);
  box(g, 3.2, 1.5, 0.12, M("#33566e"), -1.9, 2.0, 0.58);
  for (const mx of [-2.95, -1.9, -0.85]) box(g, 0.08, 1.5, 0.13, M("#155e54"), mx, 2.0, 0.59);
  box(g, 1.1, 0.9, 0.12, M("#9ad4e8"), -2.6, 2.25, 0.6);
  windowUnit(g, -4.62, 2.1, -0.9, 0.85, 0.75, -Math.PI / 2);
  // end doors (container originals)
  box(g, 0.1, 2.3, 1.3, sidingMat("#1a6a5e", "#124e44", 3, 1, true), 3.62, 1.8, -1.6);
  box(g, 0.1, 2.3, 1.3, sidingMat("#1a6a5e", "#124e44", 3, 1, true), 3.62, 1.8, -0.25);
  // deck + pergola
  box(g, 7.6, 0.18, 2.2, M("#b08a5e"), -0.5, 0.62, 1.75);
  for (const px of [-4.1, -0.5, 3.1]) cyl(g, 0.07, 0.07, 2.5, M("#6e5136"), px, 1.95, 2.75, 8);
  for (let i = 0; i < 7; i++) box(g, 0.14, 0.09, 2.5, M("#8a6a44"), -4.1 + i * 1.2, 3.24, 1.7);
  steps(g, 2.2, 3.0, 0.62);
  lawnChair(g, -2.4, 1.9, 0.3, "#e07a2e"); lawnChair(g, -1.3, 2.0, -0.1);
  cooler(g, -0.2, 1.85, 0.4, "#1f7a6e");
  place(g, createBbqGrill(), 1.0, 2.1, 0.2);
  // planter boxes with green blobs
  for (const px of [-3.8, 3.3]) {
    box(g, 1.1, 0.42, 0.5, M("#a85a3a"), px, 0.32, 3.3);
    ball(g, 0.34, M("#4a8a3c"), px - 0.28, 0.72, 3.3);
    ball(g, 0.4, M("#5a9e46"), px + 0.25, 0.78, 3.3);
  }
  place(g, createPropaneTank(), 4.3, 0.6);
  acUnit(g, -3.4, 3.32, -0.9);
  dish(g, 2.9, 3.32, -1.1);
  mailbox(g, -5.3, 4.0);
  stringLights(g, V(-4.1, 3.05, 2.75), V(3.1, 3.05, 2.75), 0.4);
}

function teardropCamp(g) {
  lot(g, 10.5, 8.5, 6.5, 4.2);
  // teardrop trailer
  const body = cyl(g, 1.05, 1.05, 1.9, M("#e8e0cc"), -1.6, 1.28, -0.9, 20, Math.PI / 2);
  body.scale.set(1.55, 1, 1);
  box(g, 3.1, 0.85, 1.9, M("#c25a3a"), -1.6, 0.78, -0.9); // two-tone lower
  windowUnit(g, -1.15, 1.55, 0.08, 0.62, 0.55);
  doorUnit(g, -2.15, 1.28, 0.08, "#c25a3a");
  wheel(g, -1.9, 0.18, 0.34); wheel(g, -1.9, -1.98, 0.34);
  beam(g, V(0.1, 0.62, -1.5), V(1.5, 0.45, -0.9), 0.05, M("#3a3e46"));
  beam(g, V(0.1, 0.62, -0.3), V(1.5, 0.45, -0.9), 0.05, M("#3a3e46"));
  cyl(g, 0.04, 0.04, 0.5, M("#8a929c"), 1.35, 0.25, -0.9, 6);
  // rear galley hatch open, hinged at the top rear edge with struts
  const hatch = box(g, 0.85, 0.07, 1.55, M("#e8e0cc"), -3.62, 2.02, -0.9);
  hatch.rotation.z = 0.55;
  box(g, 0.5, 0.75, 1.6, M("#8a6a44"), -3.25, 0.95, -0.9);
  for (const hz of [-1.55, -0.25]) {
    beam(g, V(-3.35, 1.35, hz), V(-3.95, 1.95, hz), 0.025, M("#5a626e"));
  }
  // dome tent
  const tent = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    M("#e07a2e")
  );
  tent.position.set(2.9, 0.12, 1.6);
  tent.scale.set(1, 0.78, 1);
  tent.castShadow = true;
  g.add(tent);
  box(g, 0.75, 0.95, 0.08, M("#7a3a14"), 2.9, 0.58, 2.86);
  cyl(g, 0.03, 0.03, 2.15, M("#5a626e"), 2.9, 1.02, 1.6, 6, 0, Math.PI / 2);
  // campfire
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ball(g, 0.17, M("#8a8a8a"), 0.4 + Math.cos(a) * 0.55, 0.2, 2.3 + Math.sin(a) * 0.55, 1, 0.75, 1);
  }
  for (let i = 0; i < 3; i++) {
    const log = cyl(g, 0.07, 0.07, 0.8, M("#6e4526"), 0.4, 0.24, 2.3, 7, Math.PI / 2, i * 1.05);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.85, 10), M("#f08a1c"));
  flame.position.set(0.4, 0.68, 2.3); flame.castShadow = true; g.add(flame);
  const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.55, 10), M("#ffd76a"));
  flame2.position.set(0.4, 0.72, 2.3); g.add(flame2);
  lawnChair(g, -0.75, 2.5, 1.1, "#c25a3a"); lawnChair(g, 1.55, 2.9, -2.2, "#2e8a94");
  cooler(g, -0.5, 1.55, 0.5, "#c22a3a");
  place(g, createFlamingoOrnament(), -3.9, 1.7, 0.5);
  clothesline(g, -3.4, -3.3, 2.2, 0.15);
  tireStack(g, 4.3, -1.9, 2);
  mailbox(g, -4.7, 3.7);
  stringLights(g, V(-2.85, 2.0, 0.09), V(-0.15, 1.95, 0.09), 0.13);
}

const VARIANTS = { singleWide, doubleWide, gulfstream, airstream, classC, container: containerHome, teardrop: teardropCamp };

export function buildTrailerHome(recipe) {
  const group = new THREE.Group();
  const variant = recipe.trailer?.variant || "singleWide";
  (VARIANTS[variant] || singleWide)(group);
  return group;
}
