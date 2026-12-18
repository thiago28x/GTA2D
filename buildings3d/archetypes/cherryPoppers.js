import * as THREE from "three";
import { CHERRY_POPPERS, factoryShell } from "../../shared/cherry-poppers.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createCorrugatedTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

function addScoop(root, x, y, z, size, phase) {
  const positions = [], colors = [];
  const cream = ["#fff5d6","#eee5c1","#fff1c9","#ddd1aa"].map(hex => new THREE.Color(hex));
  const rings = [[0,.99],[.23,1],[.42,.88],[.65,.64],[.80,.38],[.89,.14],[.92,0]];
  const sides = 13;
  const point = (row, i) => {
    const [h,r] = rings[row];
    const a = i/sides * Math.PI*2 + phase + (row%2 ? .06 : -.04);
    const rr = r * (1 + .035*Math.sin(3*a + row*.4));
    return [Math.sin(a)*rr, h + .024*r*Math.cos(5*a), Math.cos(a)*rr*.91];
  };
  const face = (a,b,c,color) => {
    positions.push(...a,...b,...c);
    for (let i=0;i<3;i++) colors.push(color.r,color.g,color.b);
  };
  for (let j=0;j<rings.length-1;j++) for (let i=0;i<sides;i++) {
    const a=point(j,i), b=point(j,i+1), c=point(j+1,i+1), d=point(j+1,i);
    face(a,b,c,cream[(j+i*3)%4]);
    if (j<rings.length-2) face(a,c,d,cream[(j*2+i+1)%4]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const scoop = new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true}));
  scoop.name = "Faceted vanilla scoop";
  scoop.position.set(x,y,z);
  scoop.scale.setScalar(size);
  scoop.castShadow = scoop.receiveShadow = true;
  root.add(scoop);

  const cherry = new THREE.Mesh(new THREE.IcosahedronGeometry(size*.203,1),
    new THREE.MeshLambertMaterial({color:"#e92844",flatShading:true}));
  cherry.name = "Roof cherry";
  cherry.position.set(x,y+size*.96,z);
  cherry.scale.y = .91;
  cherry.castShadow = true;
  root.add(cherry);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.06,.083,size*.233,5),
    new THREE.MeshLambertMaterial({color:"#594733"}));
  stem.position.set(x + size*.05, y+size*1.19, z+.02);
  stem.rotation.z = -.39;
  stem.castShadow = true;
  root.add(stem);
}

/** Low-rise ice cream factory, with a recessed dispatch bay and a paved forecourt. */
export function buildCherryPoppers(recipe, textures) {
  const root = new THREE.Group();
  const cfg = CHERRY_POPPERS;
  const { main, wing, dispatch } = cfg;
  const front = main.z + main.d/2;
  const wallHeight = 5.7, wingHeight = 2.83;
  root.userData.supportSize = [main.w, main.d, main.x, main.z];
  root.userData.fitFoundation = true;

  const pallet = recipe.seed || 913;
  const wallTex = createConcreteTexture("#525758", pallet+11);
  const apronTex = createConcreteTexture("#827f71", pallet+13);
  const doorTex = createCorrugatedTexture("#666b6b", pallet+15);
  textures.push(wallTex,apronTex,doorTex);
  const wall = createPixelMaterial(wallTex);
  const apron = createPixelMaterial(apronTex);
  const shutter = createPixelMaterial(doorTex);
  const dark = createPixelMaterial("#282d2e");
  const fascia = createPixelMaterial("#394144");
  const cap = createPixelMaterial("#5b6160");
  const frame = createPixelMaterial("#8e9693");
  const accents = createPixelMaterial("#a62a40");
  const curb = createPixelMaterial("#5d6260");
  const glass = createPixelMaterial("#3e4844");
  const opaqueLamp = new THREE.MeshBasicMaterial({ color:"#fff7d6", toneMapped:false });

  function box(w,h,d,x,y,z,mat,name) {
    const mesh = createWorldBox(w,h,d,mat);
    mesh.position.set(x,y,z);
    if(name) mesh.name=name;
    root.add(mesh);
    return mesh;
  }

  const yard = createGroundPad(cfg.lotW,.08,cfg.lotD,apron,3.4);
  yard.name = "Factory forecourt";
  yard.position.y = -.012;
  yard.userData.keepPad = true;
  root.add(yard);

  for (const part of factoryShell()) {
    const height = part.utility ? wingHeight : wallHeight;
    box(part.w,height,part.d,part.x,height/2,part.z,wall);
  }

  // Bridge the recessed bay only above vehicle height; the loading court is open.
  const recessBack = front-dispatch.recess;
  box(dispatch.w,wallHeight-dispatch.h,dispatch.recess,dispatch.x,
    (wallHeight+dispatch.h)/2,(recessBack+front)/2,dark,"Dispatch bay ceiling");
  box(dispatch.w-.1,dispatch.h-.06,.08,dispatch.x,dispatch.h/2,recessBack+.045,dark);
  box(.16,dispatch.h,.19,dispatch.x-dispatch.w/2+.065,dispatch.h/2,front+.015,frame);
  box(.16,dispatch.h,.19,dispatch.x+dispatch.w/2-.065,dispatch.h/2,front+.015,frame);
  box(dispatch.w+.26,.11,.59,dispatch.x,dispatch.h+.08,front+.22,frame);
  box(dispatch.w-.44,.05,.14,dispatch.x,dispatch.h+.017,front+.38,opaqueLamp);
  for (const x of [dispatch.x-dispatch.w/2+.18,dispatch.x+dispatch.w/2-.18]) {
    box(.17,1.05,.17,x,.525,front+.15,curb);
    box(.174,.18,.174,x,.83,front+.15,accents);
  }

  function rollup(x,z,w,h) {
    box(w+.24,h+.16,.17,x,h/2+.06,z,dark);
    box(w,h,.055,x,h/2+.035,z+.101,shutter);
    for(let y=.26;y<h-.12;y+=.34) box(w,.022,.015,x,y,z+.136,fascia);
    box(w+.27,.12,.23,x,h+.06,z+.06,frame);
  }
  rollup(4.16,front+.01,5.34,3.18);
  rollup(wing.x+.20,wing.z+wing.d/2,2.93,1.77);

  // A little three-section factory office window, and a vestigial service door.
  const windowX=9.18, windowY=2.01, windowW=3.22;
  box(windowW,1.03,.087,windowX,windowY,front+.054,dark);
  for (let i=-1;i<=1;i++) {
    box(.89,.74,.03,windowX+i*.98,windowY+.015,front+.109,glass);
    box(.89,.035,.012,windowX+i*.98,windowY+.07,front+.132,frame);
  }
  box(windowW+.18,.11,.17,windowX,windowY-.53,front+.075,curb);
  box(.76,2.0,.09,-7.83,1.0,front+.05,fascia);
  box(.125,.069,.025,-7.61,1.03,front+.106,frame);

  box(main.w+.25,.98,main.d+.27,main.x,wallHeight-.33,main.z,fascia);
  box(main.w+.36,.22,main.d+.38,main.x,wallHeight+.18,main.z,cap);
  box(main.w+.28,.14,.19,main.x,wallHeight-.91,front+.10,curb);
  box(wing.w+.16,.18,wing.d+.19,wing.x,wingHeight+.06,wing.z,cap);
  box(1.8,.58,1.4,-7.96,wallHeight+.55,-6.8,frame,"Rooftop extractor");
  box(1.92,.13,1.52,-7.96,wallHeight+.9,-6.8,fascia);

  const sign = createSignPanel("CHERRY POPPERS", 15.1, 1.64, {
    bgColor:"#ad203a",textColor:"#fff5d5",depth:.20,
  });
  sign.name = "Cherry Poppers main sign";
  sign.position.set(main.x,wallHeight-.56,front+.246);
  root.add(sign);
  box(15.24,.078,.11,main.x,wallHeight+.299,front+.282,frame);
  box(15.24,.090,.11,main.x,wallHeight-1.42,front+.282,frame);

  addScoop(root,-3.35,wallHeight+.285,-3.63,3.84,.19);
  addScoop(root,5.22,wallHeight+.285,-4.15,4.38,.42);
  return root;
}
