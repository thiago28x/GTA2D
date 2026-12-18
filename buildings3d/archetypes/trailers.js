import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import {
  createTrailerDetail, paintedTrailerMetal, trailerDoor, trailerGable, trailerShell, trailerWindow,
} from "./trailerDetails.js";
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
function singleWide(g, detail, metal, prop) {
  lot(g, 13, 9, 11.5, 5.2);
  const siding=metal("#e8dfc6","#9e9c82",{repeat:2,rough:true});
  const cap=metal("#aeb0a0","#747c73",{repeat:4,vertical:true});
  box(g,9.6,2.3,3.1,siding,0,1.75,-.6);
  trailerShell(g,[[-4.94,2.82,3.14,1.66],[4.94,2.82,3.14,1.66]],-.6,cap);
  box(g,9.6,.62,3.14,metal("#aba68a","#696e60",{repeat:6,vertical:true}),0,.42,-.6);
  box(g,9.62,.28,3.126,M("#7e9566"),0,1.08,-.6);
  box(g,9.65,.055,3.16,M("#d6c9a5"),0,1.28,-.6);
  box(g,9.67,.073,3.18,M("#798273"),0,2.88,-.6);
  roofHatch(detail,.35,3.126,-.52);
  roofPatch(detail,2.6,3.133,-1.35,.12);
  wallVent(detail,3.8,.44,.982,.68,.32);
  wallVent(detail,-.9,.45,.982,.49,.27);
  trailerDoor(g, detail, -2.6, 1.72, 0.98, "#7a9e6a");
  for (const wx of [-4.0, -0.9, 1.3, 3.6]) trailerWindow(g, detail, wx, 2.05, 0.98);
  for (const wx of [-3.4, 0.4, 3.2]) trailerWindow(g, detail, wx, 2.05, -2.18, 0.8, 0.7, Math.PI);
  // small front deck + steps
  box(g, 2.4, 0.16, 1.5, M("#9a7a54"), -2.6, 0.72, 1.85);
  for (const [lx, lz] of [[-3.7, 2.5], [-1.5, 2.5]]) cyl(g, 0.06, 0.06, 0.72, M("#6e5136"), lx, 0.36, lz, 6);
  steps(g, -2.6, 2.75, 0.72);
  prop("awning", () => awning(g, detail, 1.6, 2.85, 0.95, 5.6, "#7a9e6a"));
  prop("lawnChair", () => lawnChair(g, 0.6, 2.6, 0.3));
  prop("lawnChair", () => lawnChair(g, 1.7, 2.7, -0.2, "#e88aa8"));
  prop("cooler", () => cooler(detail, 2.6, 2.5, 0.4));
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

function doubleWide(g, detail, metal, prop) {
  lot(g, 14, 10, 12, 6.4);
  const walls=metal("#ccd6d1","#8e9b91",{repeat:3});
  const roofMat=metal("#686c62","#463f35",{repeat:5,vertical:true,rough:true});
  const trim=M("#5d5c50");
  box(g,10.4,2.5,4.6,walls,0,1.85,-.8);
  trailerGable(g,{w:10.4,d:4.6,rise:.82,y:3.10,z:-.8,overX:.25,overZ:.29,
    wall:walls,roof:roofMat,trim});
  box(g,10.4,.66,4.64,metal("#989e91","#627167",{repeat:6,vertical:true}),0,.44,-.8);
  box(g,10.42,.24,4.62,M("#799496"),0,1.24,-.8);
  box(g,10.45,.055,4.67,M("#c6c5a8"),0,1.45,-.8);
  wallVent(detail,-3.95,.4,1.534);
  wallVent(detail,3.9,.4,1.534);
  trailerDoor(g, detail, 0.4, 1.85, 1.53, "#2c6ea8");
  for (const wx of [-4.2, -2.6, 2.6, 4.2]) trailerWindow(g, detail, wx, 2.2, 1.53, 1.0, 0.85);
  trailerWindow(g, detail, -5.22, 2.2, -0.8, 0.9, 0.8, -Math.PI / 2);
  for (const wx of [-3.45,0,3.45]) trailerWindow(g,detail,wx,2.15,-3.12,1.13,.75,Math.PI);
  for (const px of [-2.15,2.95]) {
    box(g,.77,.065,.086,M("#a4a38e"),px,1.46,3.44);
    for (const dx of [-.24,0,.24]) box(detail,.062,.57,.063,M("#a4a38e"),px+dx,1.16,3.44);
  }
  // covered front porch
  box(g, 5.6, 0.18, 1.9, M("#9a7a54"), 0.4, 0.78, 2.55);
  const pr = box(g, 5.9, 0.12, 2.2, M("#5a4a3c"), 0.4, 3.0, 2.6);
  pr.rotation.x = 0.16;
  for (const px of [-2.2, 0.4, 3.0]) cyl(g, 0.07, 0.07, 2.15, M("#f2f2ee"), px, 1.9, 3.4, 8);
  steps(g, 0.4, 3.65, 0.78);
  prop("lawnChair", () => lawnChair(g, -1.5, 2.7, 0.2));
  prop("lawnChair", () => lawnChair(g, 2.3, 2.7, -0.3, "#6ab8d8"));
  prop("cooler", () => cooler(detail, 1.35, 2.85, 0.2, "#c22a3a"));
  // kiddie pool with inflatable flamingo
  prop("pool", () => {
    cyl(g, 1.05, 1.05, 0.32, M("#2c9ed8"), -4.4, 0.26, 3.2, 20);
    cyl(g, 0.92, 0.92, 0.06, M("#9adcf2"), -4.4, 0.4, 3.2, 20);
    place(g, createInflatableFlamingo(), -4.4, 3.2, 0.7, 0.42);
  });
  prop("bbqGrill", () => place(detail, createBbqGrill(), 4.6, 2.9, 0.3));
  prop("shed", () => shed(g, 5.6, -2.2, -0.2));
  prop("propaneTank", () => place(g, createPropaneTank(), -5.7, -1.6));
  prop("dish", () => dish(detail,-3.4,3.89,-.79));
  prop("acUnit", () => acUnit(g, 4.9, 0.1, 0.9));
  prop("mailbox", () => mailbox(detail, -6.1, 4.4));
  prop("wheelieBins", () => place(detail, createWheelieBins(), 6.0, 1.8, 0.3));
  prop("dogHouse", () => dogHouse(detail, -5.9, 0.6, 0.9));
  prop("stringLights", () => stringLights(detail, V(-2.2, 2.85, 3.45), V(3.0, 2.85, 3.45), 0.28));
}

function gulfstream(g, detail, metal, prop) {
  lot(g, 12, 8.5, 10, 4.6);
  // Long low travel trailer with chamfered nose and a distinct blue/orange two-tone.
  const siding=metal("#e1ddcc","#a4a591",{repeat:2,rough:true});
  const top=metal("#d2d2c1","#a0a18c",{repeat:2});
  trailerShell(g,[[-4.2,.82,2.75,1.13],[-3.9,.64,3.02,1.29],[3.02,.64,3.02,1.30],[3.4,.72,2.8,1.18]],-.7,siding,top);
  box(g,7.26,.28,2.57,M("#416c83"),-.40,1.30,-.7);
  box(g,7.15,.115,2.60,M("#b77845"),-.42,1.53,-.7);
  box(g,6.95,.065,2.62,M("#666c60"),-.40,1.11,-.7);
  for (const side of [-1,1]) {
    box(g,2.04,.115,.085,M("#81877a"),-1.05,.80,-.7+side*1.33);
    for(const off of [-.98,.98]){
      const flap=box(detail,.09,.23,.075,M("#898f81"),-1.05+off,.68,-.7+side*1.33);
      flap.rotation.z=off*.28;
    }
  }
  roofHatch(detail,.8,2.907,-.66);
  roofPatch(detail,2.2,2.905,-1.25,-.23);
  wallVent(detail,-2.45,1.45,.624);
  reflectors(g,-4.2,1.15,-.7,-1);
  reflectors(g,3.42,1.16,-.7);
  trailerDoor(g, detail, 1.9, 1.62, 0.63, "#2c6ea8");
  for (const wx of [-3.2, -1.4, 0.3]) trailerWindow(g, detail, wx, 2.1, 0.63, 0.95, 0.65);
  trailerWindow(g, detail, 3.42, 2.0, -0.7, 1.38, 0.62, Math.PI / 2);
  for(const wx of [-2.95,-.82,1.97]) trailerWindow(g,detail,wx,2.08,-2.02,.97,.65,Math.PI);
  for (const wx of [-1.5, -0.55]) { wheel(g, wx, 0.68, 0.36); wheel(g, wx, -2.08, 0.36); }
  // hitch + jack + propane bottles
  beam(g, V(3.4, 0.72, -1.5), V(4.9, 0.55, -0.7), 0.06, M("#3a3e46"));
  beam(g, V(3.4, 0.72, 0.1), V(4.9, 0.55, -0.7), 0.06, M("#3a3e46"));
  cyl(g, 0.05, 0.05, 0.6, M("#8a929c"), 4.75, 0.3, -0.7, 6);
  cyl(g, 0.17, 0.17, 0.62, M("#e8e4da"), 4.15, 0.95, -1.0, 12);
  cyl(g, 0.17, 0.17, 0.62, M("#e8e4da"), 4.15, 0.95, -0.42, 12);
  for (const bx of [-3.9, 2.9]) cyl(g, 0.09, 0.13, 0.65, M("#8a929c"), bx, 0.42, 0.35, 8); // stabilizers
  steps(g, 1.9, 0.95, 0.68);
  prop("awning", () => awning(g, detail, -0.9, 2.78, 0.6, 6.4, "#2c6ea8", 1.9));
  box(g, 4.6, 0.06, 2.2, M("#c25a7e"), -0.9, 0.16, 1.9); // outdoor rug
  prop("lawnChair", () => lawnChair(g, -2.2, 2.0, 0.5, "#e07a2e"));
  prop("lawnChair", () => lawnChair(g, -1.1, 2.15, 0.1));
  prop("cooler", () => cooler(detail, 0.15, 1.9, -0.3));
  prop("bbqGrill", () => place(detail, createBbqGrill(), 1.2, 2.2, 0.2));
  prop("flamingoOrnament", () => place(detail, createFlamingoOrnament(), -4.4, 2.6, 0.4));
  prop("acUnit", () => acUnit(g, -1.6, 3.02, -0.7));
  prop("dish", () => dish(detail, 2.6, 2.95, -0.9));
  prop("tireStack", () => tireStack(detail, -4.9, -1.8, 2));
  prop("mailbox", () => mailbox(detail, -5.4, 3.7));
  prop("stringLights", () => stringLights(detail, V(-3.9, 2.45, 2.35), V(2.1, 2.45, 2.35)));
}

function airstream(g, detail, metal, prop) {
  lot(g, 11.5, 8.5, 9.5, 4.4);
  // Riveted aluminum: one smooth travel silhouette with four tapered end rings,
  // not a grid of protruding circumferential toruses.
  const aluminum=metal("#b8c2bf","#7d8c8b",{repeat:2,aluminum:true});
  const crown=metal("#c9d0c8","#a3aeaa",{repeat:1,aluminum:true});
  trailerShell(g,[[-4.37,.97,2.60,.87],[-4.05,.65,2.91,1.20],[-3.48,.57,3.13,1.27],
    [2.88,.57,3.13,1.27],[3.45,.65,2.91,1.19],[3.81,.97,2.55,.87]],-.7,aluminum,crown);
  box(g,6.65,.29,2.10,M("#4b5653"),-.31,.61,-.7);
  for (const side of [-1,1]) {
    box(g,6.36,.073,.063,M("#5c7272"),-.3,1.33,-.7+side*1.285);
    box(g,6.36,.039,.076,M("#aab8b1"),-.3,1.39,-.7+side*1.285);
    box(g,6.36,.045,.061,M("#81928e"),-.3,2.46,-.7+side*1.285);
    for (const wx of [-3.33,2.57]) for(let i=0;i<7;i++)
      box(detail,.028,.029,.031,M("#7c8b8a"),wx,1.47+i*.139,-.7+side*1.282);
  }
  // A long tinted center pane and two inset quarter-windows follow the nose.
  const wrap=M("#2f474d"), trim=M("#8a9b96");
  box(g,.048,.54,1.48,trim,3.814,1.96,-.7);
  box(g,.054,.475,1.37,wrap,3.837,1.96,-.7);
  for (const side of [-1,1]) {
    const sash=box(g,.40,.49,.047,trim,3.62,1.96,-.7+side*.978,side*.65);
    box(g,.348,.424,.049,wrap,3.64,1.96,sash.position.z+side*.023,side*.65);
  }
  box(detail,.056,.413,.034,M("#a5b0a7"),3.873,1.96,-.7);
  box(detail,.053,.057,.63,M("#587b7d"),3.870,2.095,-.96);
  roofHatch(detail,.95,3.004,-.73);
  roofPatch(detail,-2.1,3.006,-1.26,.08);
  trailerDoor(g,detail,1.6,1.66,.590,"#87928a");
  for (const wx of [-2.65,-1.2,.10]) {
    trailerWindow(g,detail,wx,2.05,.588,.97,.66);
    trailerWindow(g,detail,wx+.38,2.05,-1.99,.91,.64,Math.PI);
  }
  reflectors(g,-4.39,1.19,-.7,-1);
  for (const wx of [-1.5, -0.6]) { wheel(g, wx, 0.62, 0.36); wheel(g, wx, -2.02, 0.36); }
  beam(g, V(3.6, 0.7, -1.4), V(5.0, 0.52, -0.7), 0.06, M("#3a3e46"));
  beam(g, V(3.6, 0.7, 0.0), V(5.0, 0.52, -0.7), 0.06, M("#3a3e46"));
  box(g, 0.55, 0.85, 0.95, M("#c8cdd2"), 4.35, 1.0, -0.7);
  steps(g, 1.6, 0.85, 0.7);
  prop("awning", () => awning(g, detail, -1.0, 2.8, 0.5, 5.8, "#e88aa8", 1.9));
  box(g, 4.2, 0.06, 2.1, M("#2e8a94"), -1.0, 0.16, 1.85);
  prop("lawnChair", () => lawnChair(g, -2.0, 2.0, 0.4, "#f2e39a"));
  prop("lawnChair", () => lawnChair(g, -0.9, 2.1, 0.0, "#e88aa8"));
  prop("cooler", () => cooler(detail, 0.3, 1.85, 0.3, "#e88aa8"));
  prop("flamingoOrnament", () => place(detail, createFlamingoOrnament(), -4.2, 2.5, -0.5));
  prop("flamingoOrnament", () => place(detail, createFlamingoOrnament(), 3.6, 2.3, 0.8));
  prop("acUnit", () => acUnit(g, -0.8, 3.06, -0.7));
  prop("mailbox", () => mailbox(detail, -5.1, 3.6));
  prop("stringLights", () => stringLights(detail, V(-3.7, 2.5, 2.25), V(1.7, 2.5, 2.25)));
}

function classC(g, detail, metal, prop) {
  lot(g, 12.5, 8.5, 10.5, 4.8);
  const shell=metal("#dfd9cc","#aeaa98",{repeat:2,rough:true});
  const roof=metal("#d1cab7","#9b9b87",{repeat:2});
  trailerShell(g,[[-4.39,.79,3.13,1.24],[-4.12,.70,3.24,1.35],[2.24,.70,3.24,1.35]],-.7,shell,roof);
  trailerShell(g,[[2.20,2.19,3.24,1.35],[3.64,2.2,3.24,1.34],[3.99,2.28,3.00,1.24]],-.7,shell,roof);
  box(g,6.55,.34,2.70,M("#6e587a"),-1.08,1.48,-.7);
  box(g,6.47,.112,2.72,M("#a97482"),-1.08,1.78,-.7);
  trailerWindow(g,detail,3.33,2.74,.645,.59,.48);
  trailerWindow(g,detail,3.99,2.67,-.7,1.43,.49,Math.PI/2);
  // Cab and hood are separated, with sloping windshield, quarter glass and grille.
  const cab=M("#d0cdbb"), window=M("#30494e");
  trailerShell(g,[[2.18,.51,2.41,1.146],[3.31,.51,2.41,1.146],[3.94,.54,1.52,1.16],[4.31,.53,1.24,1.144]],-.7,cab);
  const shield=box(g,.058,1.01,1.92,window,3.638,1.998,-.7);
  shield.rotation.z=.628;
  for(const side of [-1,1]) {
    box(g,.65,.34,.062,window,2.8,1.91,-.7+side*1.148);
    box(g,.47,.022,.064,M("#8b8775"),2.8,1.56,-.7+side*1.156);
    box(detail,.19,.13,.24,M("#4b4d44"),3.23,1.79,-.7+side*1.23);
  }
  box(g,.115,.29,2.38,M("#545b57"),4.35,.61,-.7);
  box(g,.056,.28,1.96,M("#323c37"),4.32,.93,-.7);
  for (const sz of [-1.57,.17]) {
    box(g,.077,.19,.34,M("#ada58e"),4.34,.94,sz);
    box(g,.092,.09,.161,M("#b77b42"),4.35,.77,sz);
  }
  for (let i=0;i<3;i++) box(detail,.069,.027,1.07,M("#8b8b79"),4.355,.84+i*.075,-.7);
  roofHatch(detail,-.2,3.11,-.6);
  wallVent(detail,-3.15,1.55,.671);
  reflectors(g,-4.42,1.1,-.7,-1);
  trailerDoor(g, detail, 0.9, 1.78, 0.68, "#7a4a9e");
  for (const wx of [-3.5, -2.0, -0.4]) {
    trailerWindow(g,detail,wx,2.35,.681,1,.70);
    trailerWindow(g,detail,wx+.32,2.31,-2.069,.89,.64,Math.PI);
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
  prop("awning", () => awning(g, detail, -1.5, 3.05, 0.65, 6.2, "#7a4a9e", 2.0));
  box(g, 4.4, 0.06, 2.2, M("#5a626e"), -1.5, 0.16, 2.0);
  prop("lawnChair", () => lawnChair(g, -2.6, 2.1, 0.4));
  prop("lawnChair", () => lawnChair(g, -1.5, 2.25, 0.0, "#7a4a9e"));
  prop("cooler", () => cooler(detail, -0.3, 2.0, 0.2));
  prop("bbqGrill", () => place(detail, createBbqGrill(), 0.7, 2.3, -0.3));
  prop("propaneTank", () => place(g, createPropaneTank(), -5.1, 0.9));
  prop("acUnit", () => acUnit(g, -1.8, 3.22, -0.7));
  prop("dish", () => dish(detail, 0.6, 3.22, -0.9));
  prop("mailbox", () => mailbox(detail, -5.6, 3.7));
  prop("stringLights", () => stringLights(detail, V(-4.4, 2.72, 2.5), V(1.4, 2.72, 2.5)));
}

function containerHome(g, detail, metal, prop) {
  lot(g, 12, 9, 10, 5.4);
  // corrugated shipping container on blocks, cut openings, deck
  const sheet=metal("#4b8073","#395e57",{repeat:7,vertical:true,rough:true});
  box(g,8.2,2.6,2.9,sheet,-.5,1.85,-.9);
  for(const bx of [-4.58,3.57]) for(const bz of [-2.34,.54]) {
    box(g,.14,2.7,.14,M("#395e57"),bx,1.87,bz);
    for(const by of [.64,3.12]) box(detail,.19,.17,.19,M("#606655"),bx,by,bz);
  }
  wallVent(detail,3.05,2.43,.581,.55,.3);
  roofPatch(detail,.9,3.325,-1.3,-.10);
  box(g, 8.3, 0.18, 3.0, M("#155e54"), -0.5, 3.22, -0.9);
  for (const bx of [-4.2, -1.5, 1.2, 3.2]) box(g, 0.55, 0.55, 0.55, M("#9a9284"), bx, 0.28, 0.25);
  for (const bx of [-4.2, 3.2]) box(g, 0.55, 0.55, 0.55, M("#9a9284"), bx, 0.28, -2.05);
  trailerDoor(g, detail, 2.2, 1.85, 0.58, "#e07a2e");
  // big cut window wall
  box(g, 3.4, 1.7, 0.1, M("#2c2118"), -1.9, 2.0, 0.57);
  box(g, 3.2, 1.5, 0.12, M("#33566e"), -1.9, 2.0, 0.58);
  for (const mx of [-2.95, -1.9, -0.85]) box(g, 0.08, 1.5, 0.13, M("#155e54"), mx, 2.0, 0.59);
  box(g, 1.1, 0.9, 0.12, M("#9ad4e8"), -2.6, 2.25, 0.6);
  trailerWindow(g, detail, -4.62, 2.1, -0.9, 0.85, 0.75, -Math.PI / 2);
  // end doors (container originals)
  box(g, 0.1, 2.3, 1.3, sheet, 3.62, 1.8, -1.6);
  box(g, 0.1, 2.3, 1.3, sheet, 3.62, 1.8, -0.25);
  for (const z of [-1.87,-1.39,-.45,.24]) {
    box(detail,.115,2.34,.07,M("#7a8170"),3.685,1.8,z);
    for (const y of [.87,2.7]) box(detail,.149,.13,.138,M("#5c6557"),3.685,y,z);
  }
  box(detail,.119,.089,.78,M("#9f9b76"),3.704,1.52,-.89);
  // deck + pergola
  box(g, 7.6, 0.18, 2.2, M("#b08a5e"), -0.5, 0.62, 1.75);
  for (const px of [-4.1, -0.5, 3.1]) cyl(g, 0.07, 0.07, 2.5, M("#6e5136"), px, 1.95, 2.75, 8);
  for (let i = 0; i < 7; i++) box(g, 0.14, 0.09, 2.5, M("#8a6a44"), -4.1 + i * 1.2, 3.24, 1.7);
  steps(g, 2.2, 3.0, 0.62);
  prop("lawnChair", () => lawnChair(g, -2.4, 1.9, 0.3, "#e07a2e"));
  prop("lawnChair", () => lawnChair(g, -1.3, 2.0, -0.1));
  prop("cooler", () => cooler(detail, -0.2, 1.85, 0.4, "#1f7a6e"));
  prop("bbqGrill", () => place(detail, createBbqGrill(), 1.0, 2.1, 0.2));
  // planter boxes with green blobs
  for (const px of [-3.8, 3.3]) {
    box(g, 1.1, 0.42, 0.5, M("#a85a3a"), px, 0.32, 3.3);
    ball(g, 0.34, M("#4a8a3c"), px - 0.28, 0.72, 3.3);
    ball(g, 0.4, M("#5a9e46"), px + 0.25, 0.78, 3.3);
  }
  prop("propaneTank", () => place(g, createPropaneTank(), 4.3, 0.6));
  prop("acUnit", () => acUnit(g, -3.4, 3.32, -0.9));
  prop("dish", () => dish(detail, 2.9, 3.32, -1.1));
  prop("mailbox", () => mailbox(detail, -5.3, 4.0));
  prop("stringLights", () => stringLights(detail, V(-4.1, 3.05, 2.75), V(3.1, 3.05, 2.75), 0.4));
}

function teardropCamp(g, detail, metal, prop) {
  lot(g, 10.5, 8.5, 6.5, 4.2);
  // A visibly tapered galley end, with aluminum roof and warm two-tone paint.
  const cream=metal("#d6caba","#aa9f86",{repeat:1,aluminum:true});
  const chrome=metal("#bcc3b5","#8b9688",{repeat:1,aluminum:true});
  trailerShell(g,[[-3.25,.74,1.43,.83],[-2.88,.67,1.99,.91],[-2.14,.59,2.26,.95],
    [-1.15,.59,2.27,.95],[-.53,.65,2.04,.92],[-.10,.76,1.56,.80]],-.9,cream,chrome);
  box(g,2.74,.24,1.84,M("#a86145"),-1.69,.86,-.9);
  for (const side of [-1,1]) {
    rib(g,-1.65,2.75,-.9+side*.924,1.016);
    trailerWindow(g,detail,-1.04,1.52,-.9+side*.965,.56,.45,side===1?0:Math.PI,"#aa8f69");
  }
  trailerDoor(g,detail,-2.02,1.31,.067,"#a36146",0,.61,1.23);
  roofHatch(detail,-1.3,2.128,-.9);
  wheel(g, -1.9, 0.18, 0.34); wheel(g, -1.9, -1.98, 0.34);
  beam(g, V(0.1, 0.62, -1.5), V(1.5, 0.45, -0.9), 0.05, M("#3a3e46"));
  beam(g, V(0.1, 0.62, -0.3), V(1.5, 0.45, -0.9), 0.05, M("#3a3e46"));
  cyl(g, 0.04, 0.04, 0.5, M("#8a929c"), 1.35, 0.25, -0.9, 6);
  // rear galley hatch open, hinged at the top rear edge with struts
  const hatch = box(g,1.02,.07,1.64,M("#b6b4a0"),-3.41,1.93,-.9);
  hatch.rotation.z = -.14;
  box(g,.49,.65,1.58,M("#876d51"),-3.15,.98,-.9);
  box(g,.59,.09,1.64,M("#aea28a"),-3.28,1.31,-.9);
  box(detail,.20,.16,.3,M("#867555"),-3.42,1.415,-1.42);
  box(detail,.26,.057,.37,M("#605b47"),-3.36,1.393,-.58);
  for (const hz of [-1.55, -0.25]) {
    beam(g, V(-3.25, 1.35, hz), V(-3.85, 1.97, hz), 0.025, M("#5a626e"));
  }
  // dome tent
  const tent = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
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
  prop("lawnChair", () => lawnChair(g, -0.75, 2.5, 1.1, "#c25a3a"));
  prop("lawnChair", () => lawnChair(g, 1.55, 2.9, -2.2, "#2e8a94"));
  prop("cooler", () => cooler(detail, -0.5, 1.55, 0.5, "#c22a3a"));
  prop("flamingoOrnament", () => place(detail, createFlamingoOrnament(), -3.9, 1.7, 0.5));
  prop("clothesline", () => clothesline(g, -3.4, -3.3, 2.2, 0.15));
  prop("tireStack", () => tireStack(detail, 4.3, -1.9, 2));
  prop("mailbox", () => mailbox(detail, -4.7, 3.7));
  prop("stringLights", () => stringLights(detail, V(-2.85, 2.0, 0.09), V(-0.15, 1.95, 0.09), 0.13));
}

const VARIANTS = { singleWide, doubleWide, gulfstream, airstream, classC, container: containerHome, teardrop: teardropCamp };

export function buildTrailerHome(recipe, textures) {
  const group = new THREE.Group();
  const detail = createTrailerDetail(group);
  let seed = recipe.seed || 1;
  const metal = (paint, seam, opts) => paintedTrailerMetal(paint,seam,textures,{seed:seed++,...opts});
  const variant = recipe.trailer?.variant || "singleWide";
  // Record even disabled props so the editor can offer them again.
  const props = group.userData.trailerProps = {};
  // Some props span both detail levels. All their pieces share one drag handle.
  const counts = new Map();
  function prop(key, build) {
    props[key] = recipe.props?.[key] !== false;
    if (!props[key]) return;
    const index = counts.get(key) ?? 0;
    counts.set(key, index + 1);
    const id = key + ":" + index;
    const start = group.children.length, detailStart = detail.children.length;
    build();
    for (const part of group.children.slice(start)) part.userData.buildingProp = id;
    for (const part of detail.children.slice(detailStart)) part.userData.buildingProp = id;
  }
  (VARIANTS[variant] || singleWide)(group, detail, metal, prop);
  return group;
}
