import * as THREE from "three";
import { addViceKeyWallDetail } from "../vice-key-building-looks.js";
import {
  suburbanClippedPolygons,
  suburbanDrive,
  suburbanGarageBays,
  suburbanHasFence,
  suburbanLayout,
  suburbanPartsOverlap,
  suburbanPointInPart,
} from "../../shared/florida-suburban.js";
import { suburbanYard } from "../../shared/florida-suburban.js";
import { createGableRoof, createGroundPad, createHipRoof, createLeanToRoof, createWorldBox, createWorldPolygonPrism } from "../geometry.js";
import { buildGarageShellAndInterior } from "../garage-interior.js";
import { createConcreteTexture, createDrivewayTexture, createGrassTexture, createShingleTexture, createPixelMaterial } from "../textures.js";
import { createFrontDoor, createMailbox, createPicketFence, createWindow } from "../props.js";
import { createHedge, createPalm } from "../shop-exterior.js";

import { detail as jacarandaRanch } from "./jacarandaRanch.js";
import { detail as cypressCourt } from "./cypressCourt.js";
import { detail as kingfisherSplit } from "./kingfisherSplit.js";
import { detail as buttonwoodBend } from "./buttonwoodBend.js";
import { detail as evergreenFamilyHouse } from "./evergreenFamilyHouse.js";

const NEW_HOMES = { jacarandaRanch, cypressCourt, kingfisherSplit, buttonwoodBend, evergreenFamilyHouse };

export function buildFloridaSuburban(recipe, textures) {
  const layout=suburbanLayout(recipe);
  const p={...layout.palette,...recipe.palette};
  const detail=NEW_HOMES[recipe.suburban];
  const seed=recipe.seed;
  const root=new THREE.Group();
  root.userData.fitFoundation=true;
  root.userData.hasOpenableGarageDoor=true;
  const main=layout.parts[0];
  root.userData.supportSize=[main.w,main.d,main.x,main.z];
  const [lotW,lotD]=layout.lot;
  const parcel=suburbanYard(layout);
  const slab=.14;

  const tex=(create,tone,n,options)=>{
    const t=create(tone,seed+n,options);
    textures.push(t);
    return createPixelMaterial(t);
  };
  const wallFinish=layout.seamlessWalls ? { joints: false } : undefined;
  const wall=tex(createConcreteTexture,p.wall,11,wallFinish);
  const wingWall=tex(createConcreteTexture,p.wing,12,wallFinish);
  const shingle=tex(createShingleTexture,p.roof,23,{ contrast: layout.shingleContrast });
  const slabMat=tex(createConcreteTexture,"#c0b5a2",32);
  const grass=tex(createGrassTexture,"#6caa49",35);
  const drive=tex(createDrivewayTexture,"#c8c1ad",36);
  const mat=createPixelMaterial;
  const trim=mat(p.trim);
  const roofEdge=p.roofEdge ? mat(p.roofEdge) : trim;
  const doorSlats=createPixelMaterial(p.garage);
  const garageRim=createPixelMaterial("#5a6261");
  const screen=createPixelMaterial("#2f5c60");
  const darkScreen=createPixelMaterial("#335153");
  const glass=createPixelMaterial("#657489");

  const box=(host,w,h,d,x,y,z,mat)=>{
    const m=createWorldBox(w,h,d,mat);
    m.position.set(x,y,z);
    host.add(m);
    return m;
  };
  const ground=(host,w,h,d,x,y,z,mat)=>{
    const m=createGroundPad(w,h,d,mat,2.2);
    m.position.set(x,y,z);
    host.add(m);
    return m;
  };
  const yard=new THREE.Group();
  root.add(yard);
  if (!detail || recipe.studioPreview || recipe.features?.yardBase) {
    const lawn=ground(yard,parcel.width,.065,parcel.depth,0,-.034,parcel.centerZ,grass);
    lawn.userData.lawn=true;
  }
  const aisle=suburbanDrive(layout);
  const driveway=ground(yard,aisle.halfW*2,.045,aisle.halfD*2,aisle.x,.01,aisle.z,drive);
  driveway.name="Garage driveway";
  driveway.rotation.y=aisle.heading;
  driveway.userData.isDriveway=true;
  driveway.userData.keepPad=true;

  const garages=layout.parts.filter(part=>part.role==="garage");
  const groups=[];
  for (const part of layout.parts) {
    const {x,z,w,d,h,ridge,role,heading=0}=part;
    const local=new THREE.Group();
    local.position.set(x,0,z);
    local.rotation.y=heading;
    local.name=role==="garage" ? (part.bays===2 ? "Attached two-bay garage" : "Attached enclosed single-car garage") : role;
    root.add(local);
    groups.push(local);
    const overlappingSlabGarages=role==="garage" ? [] : garages.filter(g=>suburbanPartsOverlap(part,g,.095,.09));
    if (!overlappingSlabGarages.length) {
      box(local,w+.095,slab,d+.09,0,slab/2,0,slabMat).userData.footing="slab";
    } else {
      for (const poly of suburbanClippedPolygons(part,overlappingSlabGarages,.095,.09)) {
        const m=createWorldPolygonPrism(poly,slab,slabMat,{uOrigin:[-(w+.095)/2,-(d+.09)/2]});
        m.userData.footing="slab";
        local.add(m);
      }
    }
    const side=role==="main"?wall:wingWall;
    if (role === "garage") {
      buildGarageShellAndInterior(local, { w, d, h, slab, wallMat: side, bays: suburbanGarageBays(part) });
    } else if (role !== "lanai") {
      const bodyMat=role==="screen"?darkScreen:side;
      const overlappingGarages=garages.filter(g=>suburbanPartsOverlap(part,g));
      if (!overlappingGarages.length) {
        box(local,w,h,d,0,slab+h/2,0,bodyMat);
      } else {
        // Clip the lower wall below the garage ceiling so the main/wing volume
        // never intrudes into the full garage bay, while keeping any upper
        // story or attic band sealed under the main roof.
        const clipH=Math.min(h,Math.min(...overlappingGarages.map(g=>g.h)));
        const uOrigin=[-w/2,-d/2];
        for (const poly of suburbanClippedPolygons(part,overlappingGarages)) {
          const m=createWorldPolygonPrism(poly,clipH,bodyMat,{uOrigin});
          m.position.y=slab;
          local.add(m);
        }
        if (h-clipH>.02) {
          const upper=createWorldPolygonPrism(
            [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]],
            h-clipH,bodyMat,{vOffset:clipH,uOrigin},
          );
          upper.position.y=slab+clipH;
          local.add(upper);
        }
      }
    }
    const options={width:w,depth:d,ridgeHeight:ridge,roofMaterial:shingle,trimMaterial:roofEdge,tileWorldSize:1.6};
    const shape=part.roof ?? (heading ? "gableZ" : "hip");
    const roof=shape==="shed"
      ? createLeanToRoof({...options,width:w+.46,depth:d+.46,slopeDrop:ridge,
        fillMaterial:role==="lanai"?null:side,fillWidth:w,thickness:.13})
      : shape==="gableX" || shape==="gableZ"
        ? createGableRoof({...options,overhangX:.24,overhangZ:.29,thickness:.13,
          gableWallMaterial:side,ridgeAxis:shape==="gableX"?"x":"z"})
        : createHipRoof({...options,overhang:.25,fasciaHeight:.135,rearExtension:part.roofRearExtension});
    roof.position.y=slab+h;
    local.add(roof);

    if(role==="garage") {
      const front=d/2;
      const darkInterior=mat("#202528");
      if (part.bays===2) {
        const casing=mat(p.trim);
        const recess=mat("#414948");
        const panelShade=mat("#7e8480");
        const lintelY=slab+2.26;
        box(local,w-.18,.16,.15,0,lintelY,front+.095,casing);
        for (const [i,bay] of suburbanGarageBays(part).entries()) {
          const {x,w:width,h:height}=bay;
          const topY=slab+height;
          // Top-pivoted sectional door leaf: rolls smoothly up into the lintel.
          const leaf=new THREE.Group();
          leaf.name=`Garage door leaf ${i+1}`;
          leaf.position.set(x,topY,front+.04);
          leaf.userData.openableGarageDoor={bayIndex:i+1,width,height,open:0};
          local.add(leaf);
          const door=box(leaf,width,height,.07,0,-height/2,0,doorSlats);
          door.name=`Garage door ${i+1}`;
          door.userData.garageBay=i+1;
          for (const dy of [.42,.84,1.26,1.69])
            box(leaf,width-.08,.027,.021,0,slab+dy-topY,.043,panelShade);
          for (const dx of [-.31,0,.31]) {
            box(leaf,width*.22,.25,.026,dx*width,slab+1.88-topY,.046,casing);
            box(leaf,width*.19,.179,.021,dx*width,slab+1.88-topY,.062,glass);
          }
          box(leaf,.14,.06,.05,0,slab+.34-topY,.063,recess);
        }
        for (const x of [-w/2+.17,0,w/2-.17]) {
          box(local,.14,.24,.15,x,slab+1.67,front+.102,recess);
          box(local,.092,.13,.09,x,slab+1.65,front+.168,mat("#f6d69e"));
        }
        continue;
      }
      const { w: doorW, h: doorH }=suburbanGarageBays(part)[0];
      const topY=slab+doorH;
      const leaf=new THREE.Group();
      leaf.name="Garage door leaf 1";
      leaf.position.set(0,topY,front+.04);
      leaf.userData.openableGarageDoor={bayIndex:1,width:doorW,height:doorH,open:0};
      local.add(leaf);
      const mainDoor=box(leaf,doorW,doorH,.075,0,-doorH/2,0,doorSlats);
      mainDoor.name="Closed sectional garage door";
      for(let y=.38;y<1.88;y+=.33) box(leaf,doorW-.06,.025,.024,0,slab+y-topY,.045,garageRim);
      const frontGlass=[-.92,-.46,0,.46,.92];
      if (!part.plainDoor) for(const wx of frontGlass){
        box(leaf,.35,.25,.024,wx,slab+1.74-topY,.045,trim);
        box(leaf,.29,.192,.018,wx,slab+1.74-topY,.059,glass);
      }
      box(leaf,.115,.045,.045,0,slab+.39-topY,.071,garageRim);
      if (!part.plainDoor) for(const sx of [-1,1]) {
        box(local,.13,.23,.126,sx*1.57,1.93,front+.067,garageRim);
        box(local,.091,.13,.128,sx*1.57,1.91,front+.092,trim);
      }
    } else if(role==="screen") {
      // Dark mesh panels in a light metal screen cage; distinct from a solid bedroom wing.
      for(const fx of [-.995,0,.995]) {
        box(local,.89,1.62,.042,fx,1.42,d/2+.019,screen);
        box(local,.89,.041,.051,fx,1.30,d/2+.049,trim);
      }
      for(const wx of [-1.5,-.5,.5,1.5]) box(local,.07,1.86,.086,wx,1.42,d/2+.05,trim);
      for(const edge of [-1,1]) box(local,3.06,.075,.09,0,1.42+edge*.91,d/2+.048,trim);
      for(const bz of [-1.37,0,1.37]) {
        box(local,.042,1.67,1.21,-w/2-.017,1.42,bz,screen);
        box(local,.081,1.76,.065,-w/2-.051,1.42,bz-.62,trim);
      }
      box(local,.095,.11,d,w/-2-.026,2.31,0,trim);
    }
  }

  const shutterMat=createPixelMaterial(p.door);
  for(const [i,x,y,w,h] of layout.windows){
    const room=layout.parts[i];
    const win=createWindow({width:w,height:h,frameColor:p.trim,glassColor:"#71a6b0",hasAC:false});
    win.position.set(x,y,room.d/2+.007);
    groups[i].add(win);
    // Accent shutters flank each front window, matching the front door.
    for(const side of [-1,1])
      box(groups[i],.26,h*.94,.05,x+side*(w/2+.17),y,room.d/2+.03,shutterMat);
  }
  const mainRear=main.z-main.d/2;
  for(const [x,y,w,h,glassColor] of layout.rearWindows??[]){
    const win=createWindow({width:w,height:h,frameColor:p.trim,glassColor});
    win.rotation.y=Math.PI;
    win.position.set(x-main.x,y,mainRear-main.z-.007);
    groups[0].add(win);
  }
  // Breezy windows on the side of the main living space.
  if (!detail) for(const side of [-1,1]){
    const wx=main.x+side*main.w/2, wz=main.z-main.d*.22;
    const wy=main.h>4?3.55:1.44;
    if (garages.some(g=>wy<slab+g.h && suburbanPointInPart(wx,wz,g,.05))) continue;
    const win=createWindow({width:1.08,height:1.0,frameColor:p.trim,glassColor:"#73a2ac",hasAC:false});
    win.rotation.y=side*Math.PI/2;
    win.position.set(side*(main.w/2+.011),wy,-main.d*.22);
    groups[0].add(win);
  }

  if (recipe.exteriorLook && layout.windows.length) {
    // Use the actual facade coordinates, not the separate garage or walkway.
    const [i, x, y, w, h] = layout.windows.find(window => window[2] < 2) ?? layout.windows[0];
    addViceKeyWallDetail(groups[i], recipe.exteriorLook, x, y - h * .5 - .29, layout.parts[i].d * .5, w * .78);
  }

  const [entryX]=layout.entry;
  if (!layout.customEntry) {
    const [,entryZ,canopyY,canopyD,canopyShape]=layout.entry;
    const door=createFrontDoor({width:1.04,height:1.99,doorColor:p.door,frameColor:p.trim,hasAwning:false});
    door.position.set(entryX,slab,entryZ+.018);
    root.add(door);
    const canopyW=2.04;
    if(canopyShape==="hip"){
      const porch=createHipRoof({width:canopyW,depth:canopyD,ridgeHeight:.31,
        overhang:.15,roofMaterial:shingle,trimMaterial:trim});
      porch.position.set(entryX,canopyY,entryZ+canopyD*.46);
      root.add(porch);
    } else {
      box(root,canopyW,.18,canopyD,entryX,canopyY,entryZ+canopyD*.47,trim);
      box(root,canopyW-.06,.09,canopyD,entryX,canopyY+.09,entryZ+canopyD*.49,shingle);
    }
    for(const side of [-1,1]) box(root,.105,canopyY-.22,.105,entryX+side*.87,(canopyY+.14)/2,entryZ+canopyD*.87,trim);

    // Entry paths do not meet or cross a garage lane; the U-plan retains its own court.
    const walkLen=Math.min(3.02,lotD/2-entryZ-1.07);
    if (walkLen > .1) ground(yard,1.07,.042,walkLen,entryX,.01,entryZ+walkLen/2+.26,slabMat).userData.keepPad=true;
  }
  if(recipe.suburban==="suncoast"){
    ground(yard,2.76,.045,2.95,-.06,.012,.93,slabMat).userData.keepPad=true;
    const breeze=createPixelMaterial("#dddbc3");
    // Three airy breeze-block panels at the edge of the sheltered courtyard.
    for(let i=0;i<4;i++) for(let j=0;j<3;j++){
      const bx=-1.59+i*.208, by=.143+j*.208, bz=2.18;
      box(root,.202,.04,.12,bx,by,bz,breeze);
      box(root,.039,.19,.12,bx-.081,by+.084,bz,breeze);
    }
  }

  for(const [x,z,scale] of layout.palms){
    const palm=createPalm(scale,x<0?.12:-.1);
    palm.position.set(x,0,z);
    yard.add(palm);
  }
  if (detail) {
    detail(root,{layout,recipe,p,groups,yard,box,ground,mat,wall,wingWall,shingle,trim,slabMat});
    return root;
  }
  const shadeGarden=createHedge(1.68);
  shadeGarden.scale.setScalar(.7);
  const gardenSide=layout.parts[2].x>0?-1:1;
  shadeGarden.position.set(gardenSide*(lotW/2-1.0),0,-.28);
  shadeGarden.rotation.y=Math.PI/2;
  yard.add(shadeGarden);
  const boxx=createMailbox("#567064");
  boxx.position.set(entryX+(layout.parts[2].x>0?-.76:.76),0,lotD/2-.53);
  yard.add(boxx);
  if(suburbanHasFence(seed)) {
    const fence=createPicketFence(3.26,"#efe2c9");
    fence.rotation.y=Math.PI/2;
    fence.position.set(gardenSide*(lotW/2-.49),0,1.0);
    yard.add(fence);
  }
  return root;
}
