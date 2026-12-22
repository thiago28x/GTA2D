import * as THREE from "three";
import { luxuryEstateFootprint, luxuryEstateSpec, luxuryGarageParts } from "../../shared/luxury-estates.js";
import { createGableRoof, createGroundPad, createHipRoof, createLeanToRoof, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createDrivewayTexture, createGrassTexture, createPixelMaterial, createShingleTexture } from "../textures.js";
import { detail as maravilla } from "./estateMaravilla.js";
import { detail as magnolia } from "./estateMagnolia.js";
import { detail as azulejo } from "./estateAzulejo.js";
import { detail as tidelens } from "./estateTidelens.js";
import { detail as aurelia } from "./estateAurelia.js";

const DETAILS = { maravilla, magnolia, azulejo, tidelens, aurelia };

export function buildLuxuryEstate(recipe, textures) {
  const spec = luxuryEstateSpec(recipe);
  const p = { ...spec.palettes[0], ...recipe.palette };
  const root = new THREE.Group();
  const main = spec.parts[0];
  root.userData.fitFoundation = true;
  root.userData.supportSize = [main.w, main.d, main.x, main.z];
  const cache = new Map();
  const mat = c => {
    if (!cache.has(c)) cache.set(c, createPixelMaterial(c));
    return cache.get(c);
  };
  const tex = (create, c, offset) => {
    const t = create(c, recipe.seed + offset);
    textures.push(t);
    return createPixelMaterial(t);
  };
  const box = (host, w, h, d, x, y, z, material) => {
    const mesh = createWorldBox(w,h,d,material);
    mesh.position.set(x,y,z);
    host.add(mesh);
    return mesh;
  };
  const ground = (host,w,h,d,x,y,z,material) => {
    const mesh = createGroundPad(w,h,d,material,2.2);
    mesh.position.set(x,y,z);
    host.add(mesh);
    return mesh;
  };
  const wall = tex(createConcreteTexture,p.wall,11);
  const wingWall = tex(createConcreteTexture,p.wing,12);
  const modern = recipe.mansion.variant === "modern" || recipe.mansion.variant === "mega";
  const roofMat = modern ? mat(p.roof) : tex(createShingleTexture,p.roof,27);
  const trim = mat(p.trim), slabMat = mat("#c2b6a5");
  if (recipe.studioPreview || recipe.features?.yardBase) {
    const lawn = ground(root,spec.lot[0],.075,spec.lot[1],0,-.04,0,tex(createGrassTexture,"#729558",29));
    lawn.userData.lawn = true;
  }
  const { garageDrive: drive } = luxuryEstateFootprint(spec);
  const apron = ground(root,drive.halfW*2,.05,drive.halfD*2,drive.x,.012,drive.z,
    tex(createDrivewayTexture,modern ? "#aeb0ab" : "#c3b5a5",31));
  apron.name = "Two-bay garage driveway";
  apron.userData.isDriveway = apron.userData.keepPad = true;

  const groups = spec.parts.map(part => {
    const { role, x, z, w, d, h, baseY=0, ridge=.65, roof="hip", open=false } = part;
    const local = new THREE.Group();
    local.position.set(x,baseY,z);
    local.name = role === "garage" ? "Attached two-bay garage" : role;
    root.add(local);
    if (role === "porch") box(local,w,.15,d,0,.075,0,slabMat);
    else if (!open) box(local,w,h,d,0,h/2,0,role==="main" ? wall : wingWall);
    const sides = role === "main" ? wall : wingWall;
    const common = { width:w, depth:d, ridgeHeight:ridge, roofMaterial:roofMat, trimMaterial:trim,
      tileWorldSize:1.35 };
    if (roof === "flat") {
      box(local,w+.32,.16,d+.32,0,h+.08,0,trim);
      box(local,w+.20,.09,d+.20,0,h+.198,0,roofMat);
    } else if (roof !== "none") {
      const cover = roof==="hip" ? createHipRoof({...common,overhang:.33,fasciaHeight:.16})
        : roof==="shed" ? createLeanToRoof({...common,slopeDrop:ridge,fillMaterial:open ? null : sides})
        : createGableRoof({...common,ridgeAxis:roof==="gableZ" ? "z" : "x",gableWallMaterial:sides});
      cover.position.y=h;
      local.add(cover);
    }

    if (role === "garage") {
      const rim = mat(modern ? "#394548" : "#5b4d43"), face = mat(p.garage);
      const shadow = mat(modern ? "#5e6767" : "#746a5c");
      const glazing = mat("#526c73");
      const front = d/2;
      const bays = luxuryGarageParts(spec);
      for (const [i, bay] of bays.entries()) {
        const { x,w,h } = bay;
        box(local,w+.21,h+.11,.17,x,h/2+.04,front+.067,rim);
        const door = box(local,w,h,.105,x,h/2+.025,front+.145,face);
        door.name = `Garage door ${i+1}`;
        door.userData.garageBay = i+1;
        for (const y of [.50,.99,1.48]) box(local,w-.09,.035,.021,x,y,front+.204,shadow);
        if (modern) {
          box(local,w-.14,.42,.034,x,1.92,front+.208,glazing);
          for (const u of [-.24,0,.24]) box(local,.045,.42,.05,x+u*w,1.92,front+.220,face);
        } else {
          for (const u of [-.32,0,.32]) {
            box(local,w*.26,.31,.047,x+u*w,1.92,front+.208,trim);
            box(local,w*.215,.237,.03,x+u*w,1.92,front+.237,glazing);
          }
        }
        box(local,.18,.06,.06,x,.34,front+.21,rim);
      }
    }
    return local;
  });
  DETAILS[recipe.mansion.design](root,{spec,p,recipe,groups,box,ground,mat,wall,wingWall,roofMat,trim,slabMat});
  return root;
}
