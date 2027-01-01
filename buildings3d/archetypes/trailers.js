import * as THREE from "three";
import { createCampfireFX } from "./campfire.js";
import { CAMPFIRE } from "../../shared/vice-key-landmark-lights.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
// Outdoor parking is added from the shared placed-trailer geometry.
import { createPixelMaterial } from "../textures.js";
import {
  createTrailerDetail, paintedTrailerMetal, trailerDoor, trailerGable, trailerShell, trailerWindow,
} from "./trailerDetails.js";
import {
  createBbqGrill, createPropaneTank, createFlamingoOrnament,
  createInflatableFlamingo, createTrashBags, createWheelieBins,
} from "../street-props.js";
import { getTrailerVariation } from "../variations.js";
import { addViceKeyWallDetail } from "../vice-key-building-looks.js";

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
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), mat);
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

// ---- shared lot props -----------------------------------------------------
function lot(g, detail, v, { padW, padD, rigW = padW - 1.2, rigD = padD - 1.2, rigZ = -0.7, doorX = 0, doorZ = 2.6, driveX = -padW * 0.28, frontZ = padD * 0.5 + 1.8 } = {}) {
  // Keep support footprint stable for coastline/slope checks.
  g.userData.supportSize = [padW - 1.5, padD - 1.5];

  // Most trailers sit directly on the map's grass; some get a tight under-rig gravel pad.
  if (v.lotStyle === "compactPad") {
    const pad = createGroundPad(rigW + 0.9, 0.06, rigD + 0.9, M(v.padColor));
    pad.position.set(0, 0.03, rigZ);
    pad.castShadow = false;
    g.add(pad);
  }

  // Varied front access: stepping stones, narrow gravel walking path, narrow driveway, or pure grass.
  if (v.pathStyle === "steppingStones") {
    const len = Math.max(1.2, frontZ - doorZ);
    const count = Math.max(3, Math.round(len / 0.72));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const sx = doorX + (i % 2 === 0 ? -0.1 : 0.1);
      const sz = doorZ + len * t;
      const stone = createGroundPad(0.68 + (i % 2) * 0.12, 0.05, 0.46, M(v.stoneColor));
      stone.position.set(sx, 0.025, sz);
      stone.rotation.y = (i % 2 === 0 ? 0.08 : -0.07);
      stone.castShadow = false;
      detail.add(stone);
    }
  } else if (v.pathStyle === "gravelPath") {
    const len = Math.max(1.2, frontZ - doorZ + 0.2);
    const path = createGroundPad(1.15, 0.04, len, M(v.driveColor));
    path.position.set(doorX, 0.02, doorZ + len * 0.5 - 0.1);
    path.castShadow = false;
    path.userData.isDriveway = true;
    g.add(path);
  }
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
function lawnChair(g, x, z, ry, color = "#e8e4da", floorY = 0.1) {
  const c = new THREE.Group();
  c.position.set(x, floorY, z); c.rotation.y = ry; g.add(c);
  box(c, 0.55, 0.07, 0.5, M(color), 0, 0.34, 0);
  const back = box(c, 0.55, 0.62, 0.07, M(color), 0, 0.66, -0.27);
  back.rotation.x = -0.22;
  for (const [lx, lz] of [[-0.24, 0.2], [0.24, 0.2], [-0.24, -0.2], [0.24, -0.2]]) {
    cyl(c, 0.025, 0.025, 0.36, M("#c8cdd2"), lx, 0.17, lz, 6);
  }
}
function cooler(g, x, z, ry = 0, color = "#2c6ea8", floorY = 0.1) {
  const c = new THREE.Group();
  c.position.set(x, floorY, z); c.rotation.y = ry; g.add(c);
  box(c, 0.62, 0.42, 0.4, M(color), 0, 0.21, 0);
  box(c, 0.66, 0.1, 0.44, M("#f2f2ee"), 0, 0.46, 0);
}
function awning(g, detail, x, y, z, w, color = "#2e8a94", depth = 1.5) {
  const a = box(g, w, 0.07, depth, M(color), x, y, z + depth / 2);
  a.rotation.x = 0.24;
  for (const sx of [-w / 2 + 0.15, w / 2 - 0.15]) {
    cyl(g, 0.035, 0.035, y - 0.25, M("#c8cdd2"), x + sx, (y - 0.25) / 2 + 0.1, z + depth - 0.12, 6);
  }
  const lip=y-(depth*.5)*Math.sin(a.rotation.x);
  box(g,w,.115,.065,M(color),x,lip-.045,z+depth-.025);
  const weave=M(new THREE.Color(color).lerp(new THREE.Color("#b4ae91"),.24));
  for (let u=-w/2+.25;u<w/2;u+=.34) {
    const seam=box(detail,.023,.018,depth*.95,weave,x+u,y+.043,z+depth*.5);
    seam.rotation.x=a.rotation.x;
  }
  return a;
}
function stringLights(g, a, b, sag = 0.35, lit = false) {
  const cols = ["#ffd76a", "#ff8ab0", "#6ad8ff", "#9ae86a"];
  const bulbs = cols.map(color => lit ? campGlow(color, 2) : M(color));
  const wire = M("#2c2c30");
  let prev = null;
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const p = V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag, a.z + (b.z - a.z) * t);
    if (prev) beam(g, prev, p, 0.015, wire);
    if (i > 0 && i < 10) ball(g, 0.055, bulbs[i % 4], p.x, p.y - (lit ? .05 : .07), p.z);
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
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.13, 5, 12), M("#23252b"));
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
  box(s, 1.5, 1.6, 1.1, M(color), 0, 0.8, 0);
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
  const w = cyl(g, r, r, 0.22, M("#23252b"), x, r + .07, z, 12, Math.PI / 2);
  cyl(g, r * 0.45, r * 0.45, 0.24, M("#c8cdd2"), x, r + .07, z, 8, Math.PI / 2);
  return w;
}
function roofHatch(g, x, y, z) {
  box(g,.68,.065,.52,M("#63655a"),x,y,z);
  box(g,.53,.11,.4,M("#acaaa0"),x,y+.068,z);
  box(g,.38,.027,.29,M("#7f8983"),x,y+.139,z);
}
function reflectors(g,x,y,z,side=1) {
  for (const f of [-1,1]) {
    box(g,.045,.115,.24,M("#3d3c34"),x,y,z+f*.86);
    box(g,.057,.07,.17,M(side===1?"#bd8b42":"#a35c46"),x+side*.012,y,z+f*.86);
  }
}
function wallVent(g,x,y,z,w=.62,h=.35) {
  box(g,w+.075,h+.065,.04,M("#a49c86"),x,y,z);
  box(g,w,h,.027,M("#5f6259"),x,y,z+.029);
  for (let i=-1;i<=1;i++) box(g,w*.92,.024,.04,M("#8f9280"),x,y+i*h*.22,z+.042);
}
function rib(g, x, w, z, y) {
  box(g,w,.081,.033,M("#72796e"),x,y,z);
  box(g,w,.035,.038,M("#b6b6a8"),x,y+.039,z+.005);
}
function roofPatch(g,x,y,z,rotation=0) {
  const m=box(g,.59,.027,.38,M("#8b9184"),x,y,z,rotation);
  m.castShadow=false;
  box(g,.045,.03,.053,M("#615d4f"),x-.21,y+.016,z+.13);
}
function place(g, obj, x, z, ry = 0, y = 0.1) {
  obj.position.set(x, y, z);
  obj.rotation.y = ry;
  g.add(obj);
  return obj;
}

// ---- variants -------------------------------------------------------------
function singleWide(g, detail, metal, prop, v) {
  lot(g, detail, v, { padW: 11.5, padD: 5.2, rigW: 9.8, rigD: 3.2, rigZ: -0.6, doorX: -2.6, doorZ: 3.3, driveX: -3.4, frontZ: 4.4 });
  const siding = metal(v.siding[0], v.siding[1], { repeat: 2, rough: true });
  const cap = metal(v.roof[0], v.roof[1], { repeat: 4, vertical: true });
  box(g, 9.6, 2.3, 3.1, siding, 0, 1.75, -0.6);
  trailerShell(g, [[-4.94, 2.82, 3.14, 1.66], [4.94, 2.82, 3.14, 1.66]], -0.6, cap);
  box(g, 9.6, 0.62, 3.14, metal(v.skirt[0], v.skirt[1], { repeat: 6, vertical: true }), 0, 0.42, -0.6);
  box(g, 9.62, 0.28, 3.126, M(v.stripe), 0, 1.08, -0.6);
  box(g, 9.65, 0.055, 3.16, M(v.trim), 0, 1.28, -0.6);
  box(g, 9.67, 0.073, 3.18, M(v.roof[1]), 0, 2.88, -0.6);
  roofHatch(detail, 0.35, 3.126, -0.52);
  roofPatch(detail, 2.6, 3.133, -1.35, 0.12);
  wallVent(detail, 3.8, 0.44, 0.982, 0.68, 0.32);
  wallVent(detail, -0.9, 0.45, 0.982, 0.49, 0.27);
  trailerDoor(g, detail, -2.6, 1.72, 0.98, v.door);
  for (const wx of [-4.0, -0.9, 1.3, 3.6]) trailerWindow(g, detail, wx, 2.05, 0.98);
  for (const wx of [-3.4, 0.4, 3.2]) trailerWindow(g, detail, wx, 2.05, -2.18, 0.8, 0.7, Math.PI);
  trailerWindow(g, detail, 4.825, 2.06, -0.6, 1.27, 0.69, Math.PI / 2, v.trim);
  // A short sloping rain hood over the exposed landing.
  const hood = box(g, 1.74, .075, .86, M(v.stripe), -2.6, 2.71, 1.35);
  hood.rotation.x = .22;
  box(detail, 1.76, .1, .055, M(v.trim), -2.6, 2.59, 1.77);
  // small front deck + steps
  box(g, 2.4, 0.16, 1.5, M(v.wood[0]), -2.6, 0.72, 1.85);
  for (const [lx, lz] of [[-3.7, 2.5], [-1.5, 2.5]]) cyl(g, 0.06, 0.06, 0.72, M(v.wood[1]), lx, 0.36, lz, 6);
  steps(g, -2.6, 2.75, 0.72);
  prop("awning", () => awning(g, detail, 1.6, 2.85, 0.95, 5.6, v.awning));
  prop("lawnChair", () => lawnChair(g, 0.6, 2.6, 0.3, v.chair1));
  prop("lawnChair", () => lawnChair(g, 1.7, 2.7, -0.2, v.chair2));
  prop("cooler", () => cooler(detail, 2.6, 2.5, 0.4, v.cooler));
  prop("bbqGrill", () => place(detail, createBbqGrill(), 4.1, 2.3, -0.4));
  prop("propaneTank", () => place(g, createPropaneTank(), 5.15, 0.6));
  prop("flamingoOrnament", () => place(detail, createFlamingoOrnament(), -4.6, 3.1, 0.6));
  prop("flamingoOrnament", () => place(detail, createFlamingoOrnament(), -4.05, 3.45, -0.4));
  prop("dish", () => dish(detail, 3.9, 3.1, -0.9));
  prop("acUnit", () => acUnit(g, -3.6, 3.1, -0.6));
  prop("clothesline", () => clothesline(g, 3.4, 3.9, 2.8, 0.15));
  prop("tireStack", () => tireStack(detail, -5.3, -0.4, 3));
  prop("dogHouse", () => dogHouse(detail, 5.2, 3.6, -0.5));
  prop("mailbox", () => mailbox(detail, -5.6, 4.1));
  prop("trashBags", () => place(detail, createTrashBags(), 5.6, -1.9));
  prop("stringLights", () => stringLights(detail, V(-3.8, 2.7, 2.55), V(4.2, 2.55, 2.4)));
}

function doubleWide(g, detail, metal, prop, v) {
  lot(g, detail, v, { padW: 12, padD: 6.4, rigW: 10.6, rigD: 4.8, rigZ: -0.8, doorX: 0.4, doorZ: 4.2, driveX: -3.6, frontZ: 5.2 });
  const walls = metal(v.siding[0], v.siding[1], { repeat: 3 });
  const roofMat = metal(v.roof[0], v.roof[1], { repeat: 5, vertical: true, rough: true });
  const trim = M("#5d5c50");
  box(g, 10.4, 2.5, 4.6, walls, 0, 1.85, -0.8);
  trailerGable(g, {
    w: 10.4, d: 4.6, rise: 0.82, y: 3.10, z: -0.8, overX: 0.25, overZ: 0.29,
    wall: walls, roof: roofMat, trim,
  });
  box(g, 10.4, 0.66, 4.64, metal(v.skirt[0], v.skirt[1], { repeat: 6, vertical: true }), 0, 0.44, -0.8);
  box(g, 10.42, 0.24, 4.62, M(v.stripe), 0, 1.24, -0.8);
  box(g, 10.45, 0.055, 4.67, M(v.trim), 0, 1.45, -0.8);
  wallVent(detail, -3.95, 0.4, 1.534);
  wallVent(detail, 3.9, 0.4, 1.534);
  trailerDoor(g, detail, 0.4, 1.85, 1.53, v.door);
  for (const wx of [-4.2, -2.6, 2.6, 4.2]) trailerWindow(g, detail, wx, 2.2, 1.53, 1.0, 0.85);
  addViceKeyWallDetail(g, v.frontage, -2.6, 1.57, 1.53, .77);
  trailerWindow(g, detail, -5.22, 2.2, -0.8, 0.9, 0.8, -Math.PI / 2);
  for (const wx of [-3.45, 0, 3.45]) trailerWindow(g, detail, wx, 2.15, -3.12, 1.13, 0.75, Math.PI);
  for (const px of [-2.15, 2.95]) {
    box(g, 0.77, 0.065, 0.086, M("#a4a38e"), px, 1.46, 3.44);
    for (const dx of [-0.24, 0, 0.24]) box(detail, 0.062, 0.57, 0.063, M("#a4a38e"), px + dx, 1.16, 3.44);
  }
  // covered front porch
  box(g, 5.6, 0.18, 1.9, M(v.wood[0]), 0.4, 0.78, 2.55);
  const pr = box(g, 5.9, 0.12, 2.2, roofMat, 0.4, 3.0, 2.6);
  pr.rotation.x = 0.16;
  box(g, 5.94, .16, .11, M(v.trim), .4, 2.77, 3.62);
  // Leave a clear path from the stairs to the door.
  for (const px of [-2.2, 3.0]) box(g, .14, 2.78, .14, M(v.wood[1]), px, 1.45, 3.44);
  steps(g, 0.4, 3.65, 0.78);
  const deckY = .78 + .09;
  prop("lawnChair", () => lawnChair(g, -1.5, 2.7, 0.2, v.chair1, deckY));
  prop("lawnChair", () => lawnChair(g, 2.3, 2.7, -0.3, v.chair2, deckY));
  prop("cooler", () => cooler(detail, 1.35, 2.85, 0.2, v.cooler, deckY));
  // kiddie pool with inflatable flamingo
  prop("pool", () => {
    cyl(g, 1.05, 1.05, 0.32, M("#2c9ed8"), -4.4, 0.26, 3.2, 20);
    cyl(g, 0.92, 0.92, 0.06, M("#9adcf2"), -4.4, 0.4, 3.2, 20);
    place(g, createInflatableFlamingo(), -4.4, 3.2, 0.7, 0.42);
  });
  prop("bbqGrill", () => place(detail, createBbqGrill(), 4.6, 2.9, 0.3));
  prop("shed", () => shed(g, 5.6, -2.2, -0.2, v.shed));
  prop("propaneTank", () => place(g, createPropaneTank(), -5.7, -1.6));
  prop("dish", () => dish(detail, -3.4, 3.89, -0.79));
  prop("acUnit", () => acUnit(g, 4.8, 0.1, 1.93));
  prop("mailbox", () => mailbox(detail, -6.1, 4.4));
  prop("wheelieBins", () => place(detail, createWheelieBins(), 6.0, 1.8, 0.3));
  prop("dogHouse", () => dogHouse(detail, -5.9, 0.6, 0.9));
  prop("stringLights", () => stringLights(detail, V(-2.2, 2.85, 3.45), V(3.0, 2.85, 3.45), 0.28));
}

function gulfstream(g, detail, metal, prop, v) {
  lot(g, detail, v, { padW: 10, padD: 4.6, rigW: 8.2, rigD: 2.8, rigZ: -0.7, doorX: 1.9, doorZ: 1.6, driveX: -2.9, frontZ: 4.0 });
  // The placed trailer adds its own full-sized parking pad.
  // Long low travel trailer with chamfered nose and varied two-tone stripe.
  const siding = metal(v.siding[0], v.siding[1], { repeat: 2, rough: true });
  const top = metal(v.roof[0], v.roof[1], { repeat: 2 });
  trailerShell(g, [[-4.2, 0.82, 2.75, 1.13], [-3.9, 0.64, 3.02, 1.29], [3.02, 0.64, 3.02, 1.30], [3.4, 0.72, 2.8, 1.18]], -0.7, siding, top);
  // Keep paint proud of the widest siding and step it back before the bevels.
  box(g, 6.91, 0.28, 2.622, M(v.stripe), -0.44, 1.30, -0.7);
  box(g, 6.63, 0.115, 2.622, M(v.stripe2 || v.rug), -0.52, 1.53, -0.7);
  box(g, 6.35, 0.065, 2.622, M(v.trim), -0.34, 1.11, -0.7);
  for (const side of [-1, 1]) {
    box(g, 2.04, 0.115, 0.085, M("#81877a"), -1.05, 0.80, -0.7 + side * 1.33);
    for (const off of [-0.98, 0.98]) {
      const flap = box(detail, 0.09, 0.23, 0.075, M("#898f81"), -1.05 + off, 0.68, -0.7 + side * 1.33);
      flap.rotation.z = off * 0.28;
    }
  }
  roofHatch(detail, 0.8, 2.907, -0.66);
  roofPatch(detail, 2.2, 2.905, -1.25, -0.23);
  wallVent(detail, -2.45, 1.45, 0.624);
  reflectors(g, -4.2, 1.15, -0.7, -1);
  reflectors(g, 3.42, 1.16, -0.7);
  trailerDoor(g, detail, 1.9, 1.62, 0.63, v.door);
  for (const wx of [-3.2, -1.4, 0.3]) trailerWindow(g, detail, wx, 2.1, 0.63, 0.95, 0.65);
  trailerWindow(g, detail, 3.42, 2.0, -0.7, 1.38, 0.62, Math.PI / 2);
  for (const wx of [-2.95, -0.82, 1.97]) trailerWindow(g, detail, wx, 2.08, -2.02, 0.97, 0.65, Math.PI);
  for (const wx of [-1.5, -0.55]) { wheel(g, wx, 0.68, 0.36); wheel(g, wx, -2.08, 0.36); }
  // hitch + jack + propane bottles
  beam(g, V(3.4, 0.72, -1.5), V(4.9, 0.55, -0.7), 0.06, M("#3a3e46"));
  beam(g, V(3.4, 0.72, 0.1), V(4.9, 0.55, -0.7), 0.06, M("#3a3e46"));
  cyl(g, 0.05, 0.05, 0.6, M("#8a929c"), 4.75, 0.3, -0.7, 6);
  box(g, 0.41, 0.06, 1.04, M("#3a3e46"), 4.15, 0.65, -0.7);
  for (const z of [-1.0, -0.42]) {
    cyl(g, 0.17, 0.17, 0.49, M("#e8e4da"), 4.15, 0.925, z, 12);
    cyl(detail, 0.09, 0.17, 0.09, M("#c8cdd2"), 4.15, 1.215, z, 12);
    cyl(detail, 0.085, 0.085, 0.08, M("#81877a"), 4.15, 1.30, z, 8);
  }
  for (const bx of [-3.9, 2.9]) cyl(g, 0.09, 0.13, 0.65, M("#8a929c"), bx, 0.42, 0.35, 8); // stabilizers
  steps(g, 1.9, 0.95, 0.68);
  prop("awning", () => awning(g, detail, -0.9, 2.78, 0.6, 6.4, v.awning, 1.9));
  box(g, 4.6, 0.06, 2.2, M(v.rug), -0.9, 0.16, 1.9); // outdoor rug
  prop("lawnChair", () => lawnChair(g, -2.2, 2.0, 0.5, v.chair1));
  prop("lawnChair", () => lawnChair(g, -1.1, 2.15, 0.1, v.chair2));
  prop("cooler", () => cooler(detail, 0.15, 1.9, -0.3, v.cooler));
  prop("bbqGrill", () => place(detail, createBbqGrill(), 1.2, 2.2, 0.2));
  prop("flamingoOrnament", () => place(detail, createFlamingoOrnament(), -4.4, 2.6, 0.4));
  prop("acUnit", () => acUnit(g, -1.6, 2.896, -0.7));
  prop("dish", () => dish(detail, 2.6, 2.90, -0.9));
  prop("tireStack", () => tireStack(detail, -4.9, -1.8, 2));
  prop("mailbox", () => mailbox(detail, -5.4, 3.7));
  prop("stringLights", () => stringLights(detail, V(-3.9, 2.45, 2.35), V(2.1, 2.45, 2.35)));
}

function airstream(g, detail, metal, prop, v) {
  lot(g, detail, v, { padW: 9.5, padD: 4.4, rigW: 8.4, rigD: 2.8, rigZ: -0.7, doorX: 1.6, doorZ: 1.5, driveX: -2.8, frontZ: 3.9 });
  // Riveted aluminum: keeps the iconic polished shell while varying stripe, awning, rug, and props.
  const aluminum = metal(v.siding[0], v.siding[1], { repeat: 2, aluminum: true });
  const crown = metal(v.roof[0], v.roof[1], { repeat: 1, aluminum: true });
  trailerShell(g, [[-4.37, 0.97, 2.60, 0.87], [-4.05, 0.65, 2.91, 1.20], [-3.48, 0.57, 3.13, 1.27],
    [2.88, 0.57, 3.13, 1.27], [3.45, 0.65, 2.91, 1.19], [3.81, 0.97, 2.55, 0.87]], -0.7, aluminum, crown);
  box(g, 6.65, 0.29, 2.10, M(v.skirt[0]), -0.31, 0.61, -0.7);
  for (const side of [-1, 1]) {
    box(g, 6.36, 0.073, 0.063, M(v.stripe), -0.3, 1.33, -0.7 + side * 1.285);
    box(g, 6.36, 0.039, 0.076, M(v.stripe2 || "#aab8b1"), -0.3, 1.39, -0.7 + side * 1.285);
    box(g, 6.36, 0.045, 0.061, M("#81928e"), -0.3, 2.46, -0.7 + side * 1.285);
    for (const wx of [-3.33, 2.57]) for (let i = 0; i < 7; i++)
      box(detail, 0.028, 0.029, 0.031, M("#7c8b8a"), wx, 1.47 + i * 0.139, -0.7 + side * 1.282);
  }
  // A long tinted center pane and two inset quarter-windows follow the nose.
  const wrap = M("#2f474d"), trim = M("#8a9b96");
  box(g, 0.048, 0.54, 1.48, trim, 3.814, 1.96, -0.7);
  box(g, 0.054, 0.475, 1.37, wrap, 3.837, 1.96, -0.7);
  for (const side of [-1, 1]) {
    const sash = box(g, 0.40, 0.49, 0.047, trim, 3.62, 1.96, -0.7 + side * 0.978, side * 0.65);
    box(g, 0.348, 0.424, 0.049, wrap, 3.64, 1.96, sash.position.z + side * 0.023, side * 0.65);
  }
  box(detail, 0.056, 0.413, 0.034, M("#a5b0a7"), 3.873, 1.96, -0.7);
  box(detail, 0.053, 0.057, 0.63, M("#587b7d"), 3.870, 2.095, -0.96);
  roofHatch(detail, 0.95, 3.004, -0.73);
  roofPatch(detail, -2.1, 3.006, -1.26, 0.08);
  trailerDoor(g, detail, 1.6, 1.66, 0.590, v.door);
  for (const wx of [-2.65, -1.2, 0.10]) {
    trailerWindow(g, detail, wx, 2.05, 0.588, 0.97, 0.66);
    trailerWindow(g, detail, wx + 0.38, 2.05, -1.99, 0.91, 0.64, Math.PI);
  }
  // Rear picture window with a half-drawn sun blind and a faded spare cover.
  box(g, .055, .63, 1.48, trim, -4.38, 1.98, -.7);
  box(g, .042, .52, 1.36, wrap, -4.416, 1.98, -.7);
  box(detail, .035, .18, 1.33, M("#bda986"), -4.447, 2.14, -.7);
  box(detail, .04, .03, 1.36, trim, -4.452, 2.05, -.7);
  cyl(g, .385, .385, .23, M("#383b39"), -4.46, 1.22, -.7, 16, 0, Math.PI/2);
  cyl(g, .35, .35, .06, M("#c0b69e"), -4.57, 1.22, -.7, 16, 0, Math.PI/2);
  box(detail, .027, .065, .61, M(v.stripe), -4.61, 1.22, -.7);
  reflectors(g, -4.39, 1.19, -0.7, -1);
  for (const wx of [-1.5, -0.6]) { wheel(g, wx, 0.62, 0.36); wheel(g, wx, -2.02, 0.36); }
  beam(g, V(3.6, 0.7, -1.4), V(5.0, 0.52, -0.7), 0.06, M("#3a3e46"));
  beam(g, V(3.6, 0.7, 0.0), V(5.0, 0.52, -0.7), 0.06, M("#3a3e46"));
  box(g, 0.55, 0.85, 0.95, M("#c8cdd2"), 4.35, 1.0, -0.7);
  steps(g, 1.6, 0.85, 0.7);
  prop("awning", () => awning(g, detail, -1.0, 2.8, 0.5, 5.8, v.awning, 1.9));
  box(g, 4.2, 0.06, 2.1, M(v.rug), -1.0, 0.16, 1.85);
  prop("lawnChair", () => lawnChair(g, -2.0, 2.0, 0.4, v.chair1));
  prop("lawnChair", () => lawnChair(g, -0.9, 2.1, 0.0, v.chair2));
  prop("cooler", () => cooler(detail, 0.3, 1.85, 0.3, v.cooler));
  prop("flamingoOrnament", () => place(detail, createFlamingoOrnament(), -4.2, 2.5, -0.5));
  prop("flamingoOrnament", () => place(detail, createFlamingoOrnament(), 3.6, 2.3, 0.8));
  prop("acUnit", () => acUnit(g, -0.8, 3.06, -0.7));
  prop("mailbox", () => mailbox(detail, -5.1, 3.6));
  prop("stringLights", () => stringLights(detail, V(-3.7, 2.5, 2.25), V(1.7, 2.5, 2.25)));
}

function classC(g, detail, metal, prop, v) {
  lot(g, detail, v, { padW: 10.5, padD: 4.8, rigW: 8.8, rigD: 2.9, rigZ: -0.7, doorX: 0.9, doorZ: 1.7, driveX: -3.2, frontZ: 4.1 });
  const shell = metal(v.siding[0], v.siding[1], { repeat: 2, rough: true });
  const roof = metal(v.roof[0], v.roof[1], { repeat: 2 });
  trailerShell(g, [[-4.39, 0.79, 3.13, 1.24], [-4.12, 0.70, 3.24, 1.35], [2.24, 0.70, 3.24, 1.35]], -0.7, shell, roof);
  trailerShell(g, [[2.20, 2.19, 3.24, 1.35], [3.64, 2.2, 3.24, 1.34], [3.99, 2.28, 3.00, 1.24]], -0.7, shell, roof);
  box(g, 6.3, 0.34, 2.72, M(v.stripe), -0.96, 1.48, -0.7);
  box(g, 6.3, 0.112, 2.72, M(v.stripe2 || v.rug), -0.96, 1.78, -0.7);
  for (const side of [-1, 1]) {
    const z = -0.7 + side * 1.36;
    const kick = box(g, 0.13, 0.78, 0.025, M(v.stripe), 1.83, 1.97, z);
    kick.rotation.z = -0.62;
    box(detail, 0.15, 0.064, 0.03, M("#b77b42"), 2.08, 2.31, z);
  }
  trailerWindow(g, detail, 3.33, 2.74, 0.645, 0.59, 0.48);
  trailerWindow(g, detail, 3.99, 2.67, -0.7, 1.43, 0.49, Math.PI / 2);
  // Cab and hood are separated, with sloping windshield, quarter glass and grille.
  const cab = M(v.siding[0]), window = M("#30494e");
  trailerShell(g, [[2.18, 0.51, 2.41, 1.146], [3.31, 0.51, 2.41, 1.146], [3.94, 0.54, 1.52, 1.16], [4.31, 0.53, 1.24, 1.144]], -0.7, cab);
  const shield = box(g, 0.058, 1.01, 1.92, window, 3.638, 1.998, -0.7);
  shield.rotation.z = 0.628;
  for (const side of [-1, 1]) {
    box(g, 0.65, 0.34, 0.062, window, 2.8, 1.91, -0.7 + side * 1.148);
    box(g, 0.47, 0.022, 0.064, M("#8b8775"), 2.8, 1.56, -0.7 + side * 1.156);
    box(detail, 0.19, 0.13, 0.24, M("#4b4d44"), 3.23, 1.79, -0.7 + side * 1.23);
  }
  box(g, 0.115, 0.29, 2.38, M("#545b57"), 4.35, 0.61, -0.7);
  box(g, 0.056, 0.28, 1.96, M("#323c37"), 4.32, 0.93, -0.7);
  for (const sz of [-1.57, 0.17]) {
    box(g, 0.077, 0.19, 0.34, M("#ada58e"), 4.34, 0.94, sz);
    box(g, 0.092, 0.09, 0.161, M("#b77b42"), 4.35, 0.77, sz);
  }
  for (let i = 0; i < 3; i++) box(detail, 0.069, 0.027, 1.07, M("#8b8b79"), 4.355, 0.84 + i * 0.075, -0.7);
  roofHatch(detail, -0.2, 3.11, -0.6);
  wallVent(detail, -3.15, 1.55, 0.671);
  reflectors(g, -4.42, 1.1, -0.7, -1);
  trailerDoor(g, detail, 0.9, 1.78, 0.68, v.door);
  for (const wx of [-3.5, -2.0, -0.4]) {
    trailerWindow(g, detail, wx, 2.35, 0.681, 1, 0.70);
    trailerWindow(g, detail, wx + 0.32, 2.31, -2.069, 0.89, 0.64, Math.PI);
  }
  wheel(g, 3.3, 0.55, 0.42); wheel(g, 3.3, -1.95, 0.42);
  wheel(g, -2.9, 0.55, 0.42); wheel(g, -2.9, -1.95, 0.42);
  // rear ladder + spare
  for (const lx of [-4.47]) {
    for (const lz of [-1.35, -0.85]) cyl(detail, 0.03, 0.03, 2.4, M("#c8cdd2"), lx, 1.9, lz, 6);
    for (let i = 0; i < 6; i++) cyl(detail, 0.025, 0.025, 0.5, M("#c8cdd2"), lx, 0.95 + i * 0.38, -1.1, 6, Math.PI / 2);
  }
  const spare = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.14, 5, 12), M("#23252b"));
  spare.position.set(-4.55, 1.15, 0.05); spare.rotation.y = Math.PI / 2; spare.castShadow = true; g.add(spare);
  steps(g, 0.9, 1.0, 0.72);
  prop("awning", () => awning(g, detail, -1.5, 3.05, 0.65, 6.2, v.awning, 2.0));
  box(g, 4.4, 0.06, 2.2, M(v.rug), -1.5, 0.16, 2.0);
  prop("lawnChair", () => lawnChair(g, -2.6, 2.1, 0.4, v.chair1));
  prop("lawnChair", () => lawnChair(g, -1.5, 2.25, 0.0, v.chair2));
  prop("cooler", () => cooler(detail, -0.3, 2.0, 0.2, v.cooler));
  prop("bbqGrill", () => place(detail, createBbqGrill(), 0.7, 2.3, -0.3));
  prop("propaneTank", () => place(g, createPropaneTank(), -5.1, 0.9));
  prop("acUnit", () => acUnit(g, -1.8, 3.108, -0.7));
  prop("dish", () => dish(detail, 0.6, 3.112, -0.9));
  prop("mailbox", () => mailbox(detail, -5.6, 3.7));
  prop("stringLights", () => stringLights(detail, V(-4.4, 2.72, 2.5), V(1.4, 2.72, 2.5)));
}

function containerHome(g, detail, metal, prop, v) {
  lot(g, detail, v, { padW: 10, padD: 5.4, rigW: 8.6, rigD: 3.4, rigZ: -0.9, doorX: 2.2, doorZ: 3.55, driveX: -2.9, frontZ: 4.5 });
  // Corrugated shipping container on blocks, cut openings, deck.
  const sheet = metal(v.siding[0], v.siding[1], { repeat: 7, vertical: true, rough: true });
  const roofTint = v.siding[2] || v.roof[0];
  box(g, 8.2, 2.6, 2.9, sheet, -0.5, 1.85, -0.9);
  for (const bx of [-4.58, 3.57]) for (const bz of [-2.34, 0.54]) {
    box(g, 0.14, 2.7, 0.14, M(v.siding[1]), bx, 1.87, bz);
    for (const by of [0.64, 3.12]) box(detail, 0.19, 0.17, 0.19, M("#606655"), bx, by, bz);
  }
  wallVent(detail, 3.05, 2.43, 0.581, 0.55, 0.3);
  roofPatch(detail, 0.9, 3.325, -1.3, -0.10);
  box(g, 8.3, 0.18, 3.0, M(roofTint), -0.5, 3.22, -0.9);
  for (const bx of [-4.2, -1.5, 1.2, 3.2]) box(g, 0.55, 0.55, 0.55, M(v.skirt[0]), bx, 0.28, 0.25);
  for (const bx of [-4.2, 3.2]) box(g, 0.55, 0.55, 0.55, M(v.skirt[0]), bx, 0.28, -2.05);
  trailerDoor(g, detail, 2.2, 1.85, 0.58, v.door);
  // big cut window wall
  box(g, 3.4, 1.7, 0.1, M("#2c2118"), -1.9, 2.0, 0.57);
  box(g, 3.2, 1.5, 0.12, M("#33566e"), -1.9, 2.0, 0.58);
  for (const mx of [-2.95, -1.9, -0.85]) box(g, 0.08, 1.5, 0.13, M(roofTint), mx, 2.0, 0.59);
  // Faded blinds behind the outside panes, leaving both middle panes clear.
  box(detail, .49, .94, .035, M(v.trim), -3.22, 2.27, .635);
  box(detail, .49, .53, .035, M(v.trim), -.58, 2.475, .635);
  box(g, 3.52, .095, .23, M(v.wood[1]), -1.9, 1.18, .65);
  trailerWindow(g, detail, -4.62, 2.1, -0.9, 0.85, 0.75, -Math.PI / 2);
  // end doors (container originals)
  box(g, 0.1, 2.3, 1.3, sheet, 3.62, 1.8, -1.6);
  box(g, 0.1, 2.3, 1.3, sheet, 3.62, 1.8, -0.25);
  for (const z of [-1.87, -1.39, -0.45, 0.24]) {
    box(detail, 0.115, 2.34, 0.07, M("#7a8170"), 3.685, 1.8, z);
    for (const y of [0.87, 2.7]) box(detail, 0.149, 0.13, 0.138, M("#5c6557"), 3.685, y, z);
  }
  box(detail, 0.119, 0.089, 0.78, M("#9f9b76"), 3.704, 1.52, -0.89);
  // deck + pergola
  box(g, 7.6, 0.18, 2.2, M(v.wood[0]), -0.5, 0.62, 1.75);
  for (const px of [-4.1, -0.5, 3.1]) cyl(g, 0.07, 0.07, 2.5, M(v.wood[1]), px, 1.95, 2.75, 8);
  box(g, 7.56, .16, .15, M(v.wood[1]), -.5, 3.12, 2.75);
  for (let i = 0; i < 7; i++) box(g, 0.14, 0.09, 2.5, M(v.wood[0]), -4.1 + i * 1.2, 3.24, 1.7);
  steps(g, 2.2, 3.0, 0.62);
  const deckY = .62 + .09;
  prop("lawnChair", () => lawnChair(g, -2.4, 1.9, 0.3, v.chair1, deckY));
  prop("lawnChair", () => lawnChair(g, -1.3, 2.0, -0.1, v.chair2, deckY));
  prop("cooler", () => cooler(detail, -0.2, 1.85, 0.4, v.cooler, deckY));
  prop("bbqGrill", () => place(detail, createBbqGrill(), 1.0, 2.1, 0.2, deckY));
  // planter boxes with green blobs
  for (const px of [-3.8, 3.3]) {
    box(g, 1.1, 0.42, 0.5, M(v.planterColor), px, 0.32, 3.3);
    ball(g, 0.34, M("#4a8a3c"), px - 0.28, 0.72, 3.3);
    ball(g, 0.4, M("#5a9e46"), px + 0.25, 0.78, 3.3);
  }
  prop("propaneTank", () => place(g, createPropaneTank(), 4.3, 0.6));
  prop("acUnit", () => acUnit(g, -3.4, 3.32, -0.9));
  prop("dish", () => dish(detail, 2.9, 3.32, -1.1));
  prop("mailbox", () => mailbox(detail, -5.3, 4.0));
  prop("stringLights", () => stringLights(detail, V(-4.1, 3.05, 2.75), V(3.1, 3.05, 2.75), 0.4));
}

function campGlow(color, intensity) {
  const mat = createPixelMaterial(color, { emissive: color, emissiveIntensity: 0 });
  mat.userData.nightGlow = { intensity };
  return mat;
}

function domeTent(g, color) {
  // The doorway and fly are panels of the dome itself. Keep the poles on
  // the same meridians, including where the fabric curves over the crown.
  const tent = new THREE.Group();
  tent.position.set(2.9, 0, 1.6);
  tent.rotation.y = -0.38;
  g.add(tent);
  const rings = [[1.35, 0], [1.35, .14], [1.26, .48], [1.02, .81], [.61, 1.04], [0, 1.16]];
  const point = (i, j) => {
    const [r, y] = rings[j], a = i * Math.PI / 8;
    return V(r * Math.sin(a), y, r * Math.cos(a));
  };
  const positions = [], colors = [];
  const canvas = new THREE.Color(color), hem = canvas.clone().multiplyScalar(.43);
  const shade = new THREE.Color("#392e34"), flap = new THREE.Color("#f3d59a");
  function face(a, b, c, paint) {
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      colors.push(paint.r, paint.g, paint.b);
    }
  }
  for (let i = -8; i < 8; i++) {
    for (let j = 0; j < rings.length - 1; j++) {
      const a = point(i,j), b = point(i+1,j), c = point(i+1,j+1), d = point(i,j+1);
      const door = (i === -1 || i === 0) && j < 4;
      const paint = j === 0 || j === 4 ? hem : door ? shade : canvas;
      if (door && j === 3) {
        face(a, b, i === 0 ? d : c, shade);
        if (i === 0) face(b, c, d, flap);
        else face(a, c, d, flap);
      } else {
        face(a, b, c, paint);
        if (j < 4) face(a, c, d, paint);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, createPixelMaterial("#ffffff", { vertexColors: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  tent.add(mesh);
  const poles = M("#52483b"), piping = M("#ffe3aa");
  for (const i of [-6, -2, 2, 6]) {
    for (let j = 0; j < 5; j++) beam(tent, point(i,j), point(i,j+1), .022, poles);
  }
  for (const i of [-1, 1]) {
    beam(tent, point(i,1), point(i,2), .037, piping);
    beam(tent, point(i,2), point(i,3), .037, piping);
    beam(tent, point(i,3), point(0,4), .037, piping);
  }
}

function firePit(g) {
  const { x, z } = CAMPFIRE;
  const stone = M("#89807a"), bark = M("#523523"), cut = M("#be8a54");
  cyl(g, .49, .51, .1, M("#362e2e"), x, .07, z, 12);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    ball(g, .18, stone, x + Math.cos(a) * .55, .115, z + Math.sin(a) * .55, 1, .66 + (i % 3) * .09, 1);
  }
  for (const side of [-1, 1]) {
    beam(g, V(x-.39,.19,z+side*.18), V(x+.39,.19,z+side*.18), .086, bark);
    beam(g, V(x+side*.17,.33,z-.36), V(x+side*.17,.33,z+.36), .078, bark);
    for (const end of [-1, 1]) {
      cyl(g,.061,.061,.012,cut,x+end*.39,.19,z+side*.18,7,0,Math.PI/2);
      cyl(g,.055,.055,.012,cut,x+side*.17,.33,z+end*.36,7,Math.PI/2);
    }
  }
  const flames = createCampfireFX();
  flames.position.set(x, .29, z);
  g.add(flames);
}

function teardropCamp(g, detail, metal, prop, v) {
  lot(g, detail, v, { padW: 6.5, padD: 4.2, rigW: 4.2, rigD: 2.2, rigZ: -0.9, doorX: -1.6, doorZ: 0.9, driveX: -2.0, frontZ: 3.6 });
  // A visibly tapered galley end, with aluminum roof and varied two-tone paint.
  const cream = metal(v.siding[0], v.siding[1], { repeat: 1, aluminum: true });
  const chrome = metal(v.roof[0], v.roof[1], { repeat: 1, aluminum: true });
  trailerShell(g, [[-3.25, .74, 1.43, .83], [-2.88, .67, 1.99, .95], [-2.14, .59, 2.26, .95],
    [-1.15, .59, 2.27, .95], [-.58, .65, 2.04, .95], [-.1, .76, 1.56, .8]], -.9, cream, chrome);
  const frame = M("#393d43"), trim = M("#c7c6b7"), paint = M(v.stripe);
  box(g, 2.76, .14, 1.42, frame, -1.7, .59, -.9);
  cyl(g, .082, .082, 2.16, frame, -2.54, .36, -.9, 8, Math.PI / 2);
  for (const side of [-1, 1]) {
    const wall = -.9 + side * .95, tire = -.9 + side * 1.07;
    box(g, 2.29, .2, .025, paint, -1.73, .957, wall);
    box(g, 2.29, .033, .03, trim, -1.73, 1.08, wall);
    trailerWindow(g, detail, -1.03, 1.46, wall + side*.013, .56, .45, side === 1 ? 0 : Math.PI, "#aa8f69");
    cyl(g, .33, .33, .22, M("#23252b"), -2.54, .35, tire, 16, Math.PI/2);
    cyl(g, .19, .19, .235, trim, -2.54, .35, tire, 12, Math.PI/2);
    cyl(detail, .104, .104, .25, paint, -2.54, .35, tire, 10, Math.PI/2);
    const fender = new THREE.Mesh(new THREE.TorusGeometry(.37, .052, 5, 12, Math.PI), paint);
    fender.position.set(-2.54, .35, tire);
    fender.scale.z = 3.1;
    fender.castShadow = true;
    g.add(fender);
  }
  trailerDoor(g, detail, -1.81, 1.31, .072, v.door, 0, .57, 1.16);
  box(g, .62, .085, .46, frame, -1.81, .37, .24);
  box(g, .57, .04, .33, trim, -1.81, .43, .29);
  for (const x of [-2.03,-1.59]) beam(g, V(x,.38,.19), V(x,.57,-.25), .038, frame);
  roofHatch(detail, -1.64, 2.2, -.9);
  // The drawbar passes under the nose and lands on both chassis rails.
  for (const z of [-1.51, -.29]) beam(g, V(-.57,.575,z), V(1.5,.45,-.9), .065, frame);
  box(g, .34, .135, .16, trim, 1.55, .45, -.9);
  cyl(g, .048, .048, .54, trim, 1.31, .29, -.9, 8);
  cyl(g, .14, .14, .055, frame, 1.31, .035, -.9, 8);
  // A little enamel gas bottle strapped to the tongue.
  box(g, .43, .06, .94, frame, .31, .58, -.9);
  cyl(g,.19,.19,.4,trim,.31,.81,-.9,10);
  cyl(g,.11,.19,.09,trim,.31,1.055,-.9,10);
  cyl(g,.085,.085,.09,frame,.31,1.14,-.9,8);
  cyl(g,.194,.194,.071,paint,.31,.86,-.9,10);
  // Winged badge on the nose.
  box(detail,.032,.047,.64,paint,-.09,1.316,-.9);
  box(detail,.032,.026,.43,paint,-.09,1.251,-.9);
  cyl(detail,.092,.092,.045,trim,-.064,1.3,-.9,10,0,Math.PI/2);
  cyl(detail,.062,.062,.05,paint,-.056,1.3,-.9,10,0,Math.PI/2);
  // rear galley hatch open, hinged at the top rear edge with struts
  const hatch = box(g, 1.02, 0.07, 1.64, M("#b6b4a0"), -3.41, 1.93, -0.9);
  hatch.rotation.z = -0.14;
  box(g, 0.49, 0.65, 1.58, M("#876d51"), -3.15, 0.98, -0.9);
  // Keep the tail lamps clear of both galley doors on a steel kick rail.
  box(g, .14, .15, 1.66, frame, -3.39, .675, -.9);
  for (const side of [-1, 1])
    box(detail, .05, .095, .19, M("#bb4136"), -3.47, .675, -.9 + side*.61);
  box(g, 0.59, 0.09, 1.64, M("#aea28a"), -3.28, 1.31, -0.9);
  // Two chipped enamel cups by the stove.
  for (const [z, enamel] of [[-1.44,paint],[-1.23,trim]]) {
    cyl(detail,.075,.063,.135,enamel,-3.42,1.42,z,8);
    cyl(detail,.059,.059,.01,frame,-3.42,1.486,z,8);
  }
  box(detail, 0.26, 0.057, 0.37, M("#605b47"), -3.36, 1.38, -0.58);
  for (const hz of [-1.55, -0.25]) {
    beam(g, V(-3.25, 1.35, hz), V(-3.85, 1.97, hz), 0.025, M("#5a626e"));
  }
  for (const z of [-1.28, -.52]) {
    box(detail, .035, .43, .69, M("#aa8760"), -3.4, 1.01, z);
    box(detail, .055, .043, .21, trim, -3.42, 1.13, z);
  }
  domeTent(g, v.tent);
  firePit(g);
  // These shared props normally sit on a raised slab. Here the camp
  // furniture stands on the ground, even on lots with a pad under the rig.
  function onGround(key, parent, build) {
    prop(key, () => {
      const first = parent.children.length;
      build();
      for (let i = first; i < parent.children.length; i++) parent.children[i].position.y -= .09;
    });
  }
  onGround("lawnChair", g, () => lawnChair(g, -.81, 2.49, 1.68, v.chair1));
  onGround("lawnChair", g, () => lawnChair(g, 1.49, 2.83, -2.02, v.chair2));
  onGround("cooler", detail, () => cooler(detail, -0.5, 1.55, 0.5, v.cooler));
  onGround("flamingoOrnament", detail, () => place(detail, createFlamingoOrnament(), -3.9, 1.7, 0.5));
  onGround("clothesline", g, () => clothesline(g, -3.4, -3.3, 2.2, 0.15));
  onGround("tireStack", detail, () => tireStack(detail, 4.3, -1.9, 2));
  onGround("mailbox", detail, () => mailbox(detail, -4.7, 3.7));
  prop("stringLights", () => {
    const a = V(-2.72, 2.07, .18), b = V(-.67, 2.07, .18);
    for (const end of [a,b]) beam(detail, V(end.x,1.75,-.015), end, .023, frame);
    stringLights(detail, a, b, .067, true);
  });
}

const VARIANTS = { singleWide, doubleWide, gulfstream, airstream, classC, container: containerHome, teardrop: teardropCamp };

export function buildTrailerHome(recipe, textures) {
  const group = new THREE.Group();
  const detail = createTrailerDetail(group);
  let seed = recipe.seed || 1;
  const metal = (paint, seam, opts) => paintedTrailerMetal(paint, seam, textures, { seed: seed++, ...opts });
  const variant = recipe.trailer?.variant || "singleWide";
  const native = getTrailerVariation(recipe.seed || 1, variant);
  const look = recipe.exteriorLook;
  // Fresh trim/accessories, not a new generated lot: keep original paths, sizes,
  // and the on/off state of every drag-editable accessory.
  const variation = !look ? native : {
    ...native,
    ...(variant === "doubleWide" ? { siding: look.trailer.siding, roof: look.trailer.roof, frontage: look } : {}),
    stripe: look.accent,
    door: variant === "airstream" ? native.door : look.accent,
    awning: look.accent,
    chair2: look.detail === 0 ? "#ece2c8" : look.detail === 1 ? look.accent : "#b28a68",
    cooler: look.detail === 1 ? "#79504a" : look.accent,
    rug: look.detail === 2 ? "#526b68" : look.accent,
  };
  // Record even disabled props so the editor can offer them again.
  const props = group.userData.trailerProps = {};
  // Some props span both detail levels. All their pieces share one drag handle.
  const counts = new Map();
  function prop(key, build) {
    const hasOverride = recipe.props && Object.hasOwn(recipe.props, key);
    const enabled = hasOverride ? recipe.props[key] !== false : variation.shouldShowProp(key);
    props[key] = enabled;
    if (!enabled) return;
    const index = counts.get(key) ?? 0;
    counts.set(key, index + 1);
    const id = key + ":" + index;
    const start = group.children.length, detailStart = detail.children.length;
    build();
    for (const part of group.children.slice(start)) part.userData.buildingProp = id;
    for (const part of detail.children.slice(detailStart)) part.userData.buildingProp = id;
  }
  (VARIANTS[variant] || singleWide)(group, detail, metal, prop, variation);
  return group;
}
