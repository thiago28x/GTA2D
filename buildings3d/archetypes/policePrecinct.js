import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createWindow, createTVAntenna } from "../props.js";
import { createSignLettering } from "../world-sign.js";
import { buildImpoundYard } from "./impoundYard.js";
import { rearYardZ } from "../../shared/impound-yard.js";

export function addPrecinct(root, recipe, textures, roofY) {
  const { width: w = 9, depth: d = 6 } = recipe.civic || {};
  const front = d/2, lobby = -1.92, bay = 2.12;
  const navy = createPixelMaterial("#162e50"), blue = createPixelMaterial("#28588a");
  const gold = createPixelMaterial("#ffc043"), stone = createPixelMaterial("#eee9d9");
  const glass = createPixelMaterial("#285168"), metal = createPixelMaterial("#9daab4");
  function box(x,y,z,width,height,depth,mat) {
    const mesh = createWorldBox(width,height,depth,mat);
    mesh.position.set(x,y,z);
    root.add(mesh);
    return mesh;
  }

  // Continuous spandrels frame the office windows and wrap the corners.
  box(0,3.24,0,w+.16,1.04,d+.16,navy);
  box(0,3.8,0,w+.22,.09,d+.22,gold);
  box(0,4.78,0,w+.05,1.46,d+.05,navy);
  for (const side of [-1,1]) {
    for (const x of [-3.42,-1.71,0,1.71,3.42]) {
      if (side===1 && x===-1.71) continue;
      const win = createWindow({width:1.51,height:1.28,frameColor:"#162e50",glassColor:"#37627a"});
      win.rotation.y = side===1 ? 0 : Math.PI;
      win.position.set(x,4.78,side*(front+.03));
      root.add(win);
    }
    for (const z of [-1.88,0,1.88]) {
      const win = createWindow({width:1.65,height:1.28,frameColor:"#162e50",glassColor:"#37627a"});
      win.rotation.y = side*Math.PI/2;
      win.position.set(side*(w/2+.03),4.78,z);
      root.add(win);
    }
  }
  const letters = createSignLettering("POLICE",4.45,.85,{color:"#fff7e2"});
  letters.position.set(1.65,3.24,front+.09);
  root.add(letters);

  // A projecting blue pier carries the enamel badge over the public entrance.
  box(lobby,4.57,front+.13,2.18,3.7,.32,blue);
  function badge(points, scale, depth, mat) {
    const shape = new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x*scale,y*scale)));
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.09,bevelEnabled:false}),mat);
    mesh.position.set(lobby,4.67,front+depth);
    root.add(mesh);
  }
  const outline = [[0,1.19],[.49,.94],[.97,1],[.88,-.27],[.61,-.78],[0,-1.21],[-.61,-.78],[-.88,-.27],[-.97,1],[-.49,.94]];
  badge(outline,1,.3,gold);
  badge(outline,.84,.39,navy);
  badge(Array.from({length:10},(_,i)=>{
    const a = i*Math.PI/5, r = i%2 ? .31 : .73;
    return [Math.sin(a)*r,Math.cos(a)*r+.08];
  }),1,.48,gold);

  box(lobby,1.38,front+.04,2.75,2.44,.16,navy);
  for (const side of [-1,1]) {
    box(lobby+side*.52,1.36,front+.13,.97,2.03,.07,glass);
    box(lobby+side*.11,1.28,front+.21,.055,.59,.09,metal);
    box(lobby+side*1.35,1.42,front+.28,.31,2.55,.61,stone);
    box(lobby+side*1.42,.47,front+.72,.17,.84,.17,gold);
    box(lobby+side*1.42,.71,front+.72,.18,.13,.18,navy);
  }
  box(lobby,2.63,front+.68,3.54,.24,1.65,navy);
  box(lobby,2.76,front+.68,3.59,.07,1.7,stone);
  box(lobby,.11,front+.33,2.52,.16,.66,stone);
  box(lobby,.08,front+.79,2.52,.09,.32,metal);

  box(bay,1.42,front+.04,3.46,2.6,.16,navy);
  box(bay,1.42,front+.13,3.16,2.46,.08,blue);
  for (let i=1;i<6;i++) box(bay,.2+i*.4,front+.18,3.14,.045,.04,navy);
  for (const x of [-1,0,1]) {
    box(bay+x,1.8,front+.19,.89,.32,.06,navy);
    for (const dx of [-.14,.14]) box(bay+x+dx,1.8,front+.23,.035,.32,.04,metal);
  }
  const mast = createTVAntenna();
  mast.position.set(3.42,roofY,-2.2);
  mast.scale.setScalar(1.75);
  root.add(mast);
  box(lobby,roofY+.1,1.7,1.75,.2,.5,navy);
  for (const side of [-1,1]) {
    box(lobby+side*.43,roofY+.32,1.7,.77,.26,.44,
      new THREE.MeshBasicMaterial({color: side<0 ? "#207dff" : "#ff3232"}));
  }

  const concrete = createConcreteTexture("#bfbdb3",recipe.seed);
  textures.push(concrete);
  function pad(x,z,width,depth,y,mat) {
    const mesh = createGroundPad(width,.1,depth,mat);
    mesh.position.set(x,y,front+z+depth/2);
    mesh.userData.civicApron = depth;
    root.add(mesh);
  }
  pad(0,0,w,9,0,createPixelMaterial(concrete));
  // Reserve a patrol stall outside the lobby, clear of the garage lane.
  for (const x of [-3.26,-.58]) pad(x,1.24,.09,4.9,.012,gold);
  pad(lobby,1.24,2.68,.11,.013,gold);
  if (recipe.features?.impoundYard) {
    const yard = buildImpoundYard(recipe,textures);
    yard.position.z = rearYardZ;
    root.add(yard);
  }
}
