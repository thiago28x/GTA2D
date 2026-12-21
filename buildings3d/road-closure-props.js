import * as THREE from "three";
import { ROAD_CLOSURE_PROPS, JERSEY_WIDTH, JERSEY_DEPTH } from "../shared/road-closure-props.js";
import { createPixelMaterial } from "./textures.js";

const orange = "#fb6b1b", white = "#f0ead9", rubber = "#282c31", feet = "#494f56";
const materials = new Map();
function mat(color, glow = false) {
  const key = color + glow;
  if (!materials.has(key)) {
    const m = createPixelMaterial(color);
    if (glow) { m.emissive.set(color); m.emissiveIntensity = .42; }
    materials.set(key, m);
  }
  return materials.get(key);
}
function mesh(g, geo, material, x=0,y=0,z=0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x,y,z);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}
const box = (g,w,h,d,c,x,y,z) => mesh(g,new THREE.BoxGeometry(w,h,d),mat(c),x,y,z);
const cyl = (g,top,bottom,h,c,y,n=10) => mesh(g,new THREE.CylinderGeometry(top,bottom,h,n),mat(c),0,y,0);
const faces = new Map();
function boardTexture(kind) {
  if (faces.has(kind)) return faces.get(kind);
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = kind === "stripes" ? 46 : 110;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = white;
  ctx.fillRect(0,0,canvas.width,canvas.height);
  if (kind === "stripes") {
    ctx.fillStyle = orange;
    for (let i=-1; i<6; i++) {
      ctx.beginPath();
      ctx.moveTo(i*60,0); ctx.lineTo(i*60+30,0); ctx.lineTo(i*60+70,46); ctx.lineTo(i*60+40,46);
      ctx.closePath();ctx.fill();
    }
  } else {
    ctx.fillStyle = "#1c2022"; ctx.fillRect(4,4,248,102);
    ctx.fillStyle = "#f7efdd"; ctx.fillRect(8,8,240,94);
    ctx.fillStyle = "#191e23";ctx.textAlign = "center";ctx.textBaseline = "middle";
    ctx.font = "900 40px Arial";ctx.fillText("ROAD",128,34);ctx.fillText("CLOSED",128,76);
    ctx.fillStyle = "#bcbbb1";
    for (const x of [18,238]) for (const y of [16,94]) ctx.fillRect(x-2,y-2,4,4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return faces.set(kind,createPixelMaterial(tex)).get(kind);
}
function board(g,w,h,y,z,kind) {
  const cut = mat("#aaa99f"), face = boardTexture(kind);
  return mesh(g,new THREE.BoxGeometry(w,h,.06),[cut,cut,cut,cut,face,face],0,y,z);
}
export function createClosureCone() {
  const g = new THREE.Group();
  box(g,.43,.048,.43,rubber,0,.024,0);
  box(g,.355,.037,.355,orange,0,.058,0);
  const bands = [[.078,.22,orange],[.22,.295,white],[.295,.365,orange],[.365,.426,white],[.426,.617,orange]];
  const radius = y => .15 - (y-.078)*.219;
  for (const [lo,hi,col] of bands) cyl(g,radius(hi),radius(lo),hi-lo,col,(lo+hi)/2);
  return g;
}
function stands(g,lift,sides) {
  for (const x of sides) {
    for (const sign of [-1,1]) {
      // Build upward from the spread shoes to the hinge behind the boards.
      const foot = new THREE.Vector3(x,.057,sign*.33);
      const hinge = new THREE.Vector3(x,lift,sign*.026);
      const delta = hinge.clone().sub(foot);
      const leg = box(g,.072,delta.length(),.067,feet,x,(foot.y+hinge.y)/2,(foot.z+hinge.z)/2);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
      box(g,.132,.056,.19,rubber,x,.028,sign*.33);
    }
  }
}
export function createClosureBarricade() {
  const g = new THREE.Group();
  stands(g,.96,[-.80,.80]);
  board(g,1.98,.25,.88,0,"stripes");
  board(g,1.98,.18,.53,0,"stripes");
  for (const x of [-.8,.8]) {
    box(g,.104,.075,.107,rubber,x,1.045,0);
    mesh(g,new THREE.BoxGeometry(.13,.099,.10),mat("#ffb638",true),x,1.119,0);
  }
  return g;
}
export function createRoadClosedSign() {
  const g = new THREE.Group();
  // Keep both printed faces clear. The A-frame meets a rail under the panel.
  stands(g,.69,[-.54,.54]);
  box(g,1.18,.086,.093,feet,0,.709,0);
  board(g,1.53,.66,1.078,0,"sign");
  return g;
}
export function createClosureJersey() {
  const g = new THREE.Group();
  const h = JERSEY_DEPTH/2;
  const outline = [[-h,0],[h,0],[h,.13],[.202,.40],[.126,.87],[-.126,.87],[-.202,.40],[-h,.13]];
  const profile = new THREE.Shape();
  outline.forEach(([z,y],i) => i===0?profile.moveTo(z,y):profile.lineTo(z,y));
  profile.closePath();
  const block = new THREE.ExtrudeGeometry(profile,{depth:JERSEY_WIDTH,bevelEnabled:false});
  block.translate(0,0,-JERSEY_WIDTH/2);
  block.rotateY(Math.PI/2);
  mesh(g,block,[mat("#979491"),mat("#aaa69e")]);
  for (const sign of [-1,1]) {
    for (const x of [-.89,.89]) {
      box(g,.223,.125,.045,"#525352",x,.59,sign*.177).rotation.x = -sign*.156;
      box(g,.167,.096,.027,orange,x,.59,sign*.203).rotation.x = -sign*.156;
    }
    for (const x of [-.55,.55])
      box(g,.28,.055,.027,"#777775",x,.072,sign*(h+.004));
  }
  box(g,JERSEY_WIDTH-.12,.008,.245,"#c2beb3",0,.871,0);
  return g;
}
export function createCompleteRoadClosure() {
  const g = new THREE.Group();
  for (const x of [-JERSEY_WIDTH,0,JERSEY_WIDTH]) {
    const block = createClosureJersey();
    block.position.x = x;
    g.add(block);
  }
  const sign = createRoadClosedSign();
  sign.position.z = .62;
  g.add(sign);
  for (const x of [-2.52,2.52]) {
    const rail = createClosureBarricade();
    rail.position.set(x,0,.80);
    g.add(rail);
  }
  for (const x of [-3.34,-1.24,1.24,3.34]) {
    const cone = createClosureCone();
    cone.position.set(x,0,1.52);
    g.add(cone);
  }
  return g;
}
const builders = [createClosureCone, createClosureBarricade, createClosureJersey, createRoadClosedSign, createCompleteRoadClosure];
export const ROAD_CLOSURE_MESHES = ROAD_CLOSURE_PROPS.map((prop,i)=>({ ...prop, make: builders[i] }));
