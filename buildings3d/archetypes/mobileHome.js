import * as THREE from "three";
import {
  createCorrugatedTexture,
  createWoodPlankTexture,
  createPixelMaterial,
} from "../textures.js";
import { createWorldBox, createRailing } from "../geometry.js";
import {
  createWindow,
  createFrontDoor,
  createRoofVent,
  createWaterTank,
  createMailbox,
} from "../props.js";
import {
  createTrailerDetail, paintedTrailerMetal, trailerBox, trailerDoor, trailerGable, trailerShell, trailerWindow,
} from "./trailerDetails.js";

/**
 * Archetype: Compact Coastal Mobile Home / Trailer
 * Adds realistic scale hierarchy alongside larger bungalows and commercial halls.
 */
export function buildMobileHome(recipe, textures) {
  const root = new THREE.Group();
  const detail = createTrailerDetail(root);
  const pal = recipe.palette;
  const cfg = recipe.mobile || {};

  const w = cfg.width || 6.6;
  const d = cfg.depth || 2.85;
  root.userData.fitFoundation = true;
  root.userData.supportSize = [w, d];
  const wallH = cfg.wallHeight || 2.02;
  const roofH = cfg.roofHeight || 0.56;
  const skirtH = 0.32;

  const roofTex = createCorrugatedTexture(pal.roof || "#d8dde0", recipe.seed + 22);
  const deckTex = createWoodPlankTexture(pal.porchWood || "#a5693c", recipe.seed + 33);
  textures.push(roofTex, deckTex);

  const wallMat = paintedTrailerMetal(pal.wall, "#777b68", textures, {seed:recipe.seed+11,repeat:2,rough:true});
  const roofMat = createPixelMaterial(roofTex);
  const trimMat = createPixelMaterial(pal.roofTrim || "#363b47");
  const skirtMat = paintedTrailerMetal(pal.foundation || "#8a8e94","#595f57",textures,{
    seed:recipe.seed+17,vertical:true,repeat:4,rough:true,
  });
  const stripeMat = createPixelMaterial(pal.awning || "#e06d26");
  const deckMat = createPixelMaterial(deckTex);

  // Under-trailer metal skirting
  const skirt = createWorldBox(w - 0.14, skirtH, d - 0.14, skirtMat);
  skirt.position.y = skirtH * 0.5;
  skirt.userData.footing = "slab";
  root.add(skirt);

  // Trailer body
  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.y = skirtH + wallH * 0.5;
  root.add(walls);

  // Classic coastal mobile-home accent stripe
  const stripe = createWorldBox(w + 0.04, 0.24, d + 0.04, stripeMat);
  stripe.position.y = skirtH + wallH * 0.78;
  root.add(stripe);
  const narrowFascia=createPixelMaterial(pal.trim || "#c3bfa8");
  trailerBox(root,w+.055,.045,d+.055,narrowFascia,0,stripe.position.y+.155,0);
  trailerBox(root,w+.058,.056,d+.058,narrowFascia,0,skirtH+wallH-.04,0);
  for(const x of [-w*.34,w*.28]){
    trailerBox(detail,.46,.17,.055,trimMat,x,skirtH*.5,d*.5-.044);
    for(const y of [-.047,0,.047]) trailerBox(detail,.39,.014,.06,narrowFascia,x,skirtH*.5+y,d*.5-.012);
  }

  // Low-pitched metal gable roof
  trailerGable(root,{w,d,rise:roofH,y:skirtH+wallH,overX:.18,overZ:.20,
    wall:wallMat,roof:roofMat,trim:trimMat});

  // Small wooden entry deck & steps on front (+Z) face
  const deckW = 2.0;
  const deckD = 1.05;
  const deckX = -w * 0.18;
  const deck = createWorldBox(deckW, 0.14, deckD, deckMat, 1.4);
  deck.position.set(deckX, skirtH, d * 0.5 + deckD * 0.5);
  root.add(deck);
  for (const x of [deckX - .85, deckX + .85]) {
    trailerBox(detail, .19, skirtH - .06, .24, skirtMat, x, (skirtH - .06) / 2, d * .5 + .87);
  }

  const rail = createRailing({
    length: deckW - 0.9,
    height: 0.62,
    material: createPixelMaterial(pal.railColor || "#eceae2"),
    slatted: true,
  });
  rail.position.set(deckX + 0.45, skirtH + 0.07, d * 0.5 + deckD - 0.08);
  root.add(rail);

  const steps = createWorldBox(0.95, skirtH * 0.65, 0.45, deckMat);
  steps.position.set(deckX - 0.48, skirtH * 0.325, d * 0.5 + deckD + 0.2);
  steps.userData.footing = "slab";
  root.add(steps);

  // Front door + compact trailer windows (one with AC)
  const door = createFrontDoor({
    width: 0.78,
    height: 1.62,
    doorColor: pal.door || "#d96b27",
    hasAwning: false,
  });
  door.position.set(deckX - 0.2, skirtH, d * 0.5);
  root.add(door);

  const win1 = createWindow({ width: 0.84, height: 0.72, hasAC: false });
  win1.position.set(w * 0.16, skirtH + 1.12, d * 0.5);
  root.add(win1);

  const win2 = createWindow({ width: 0.72, height: 0.68, hasAC: recipe.props?.acUnit !== false });
  win2.position.set(w * 0.38, skirtH + 1.12, d * 0.5);
  root.add(win2);

  const sideWin = createWindow({ width: 0.74, height: 0.68, hasAC: false });
  sideWin.position.set(w * 0.5, skirtH + 1.12, 0);
  sideWin.rotation.y = Math.PI / 2;
  root.add(sideWin);
  for (const x of [-w*.29,w*.24]) {
    trailerWindow(root,detail,x,skirtH+1.19,-d*.5-.027,.87,.64,Math.PI,pal.trim || "#b0a187");
  }
  // Shade the entry, but keep the entry deck and doorway in their original positions.
  const miniAwning=trailerBox(root,1.44,.062,.51,stripeMat,deckX-.2,skirtH+1.86,d*.5+.23);
  miniAwning.rotation.x=.18;
  for (const offset of [-.48, 0, .48]) {
    const stripe = trailerBox(detail,.18,.018,.5,narrowFascia,deckX-.2+offset,skirtH+1.895,d*.5+.236);
    stripe.rotation.x=miniAwning.rotation.x;
  }
  trailerBox(root,1.44,.088,.049,narrowFascia,deckX-.2,skirtH+1.789,d*.5+.47);
  for (const x of [deckX-.80,deckX+.4]) {
    const brace=trailerBox(detail,.041,.51,.045,trimMat,x,skirtH+1.65,d*.5+.18);
    brace.rotation.x=.83;
  }
  trailerBox(detail,.19,.22,.095,trimMat,deckX+.34,skirtH+1.5,d*.5+.048);
  trailerBox(detail,.145,.129,.099,createPixelMaterial("#c9ac76"),deckX+.34,skirtH+1.49,d*.5+.080);

  // Roof vents & propane tank
  const vent = createRoofVent();
  vent.position.set(-w * 0.22, skirtH + wallH + roofH * (1 - .4 / d), 0.2);
  vent.userData.buildingProp = "vent";
  if (recipe.props?.roofVent !== false) root.add(vent);
  const patch=trailerBox(detail,.43,.025,.29,narrowFascia,w*.29,skirtH+wallH+roofH*.5+.112,-d*.25);
  patch.rotation.x=-Math.atan2(roofH,d*.5);

  const tank = createWaterTank();
  tank.position.set(-w * 0.5 - 0.34, 0, -0.3);
  tank.userData.groundY = tank.position.y;
  tank.userData.buildingProp = "tank";
  if (recipe.props?.waterTank !== false) root.add(tank);

  const mailbox = createMailbox();
  mailbox.position.set(w * 0.45, 0, d * 0.5 + 1.25);
  mailbox.userData.groundY = mailbox.position.y;
  mailbox.userData.buildingProp = "mailbox";
  if (recipe.props?.mailbox !== false) root.add(mailbox);

  return root;
}

/**
 * Tinwater's local manufactured housing: weathered double-wide with a steel
 * skirt and a narrow metal porch. Preserve its seeded paint and nominal lot.
 */
export function buildTinwaterTrailer(spec, seed) {
  const {w,d}=spec, root=new THREE.Group(), detail=createTrailerDetail(root);
  const shades=["#9ca69a","#b69c80","#b8978e","#8ba5a9","#ab9a81","#9eac86"];
  const variant=Math.abs(seed)%shades.length;
  const paint=shades[variant], stripe=shades[(variant+2)%shades.length];
  // Harbor assets own their material maps through their own mesh lifecycle.
  const metal=(color,seam,opts)=>paintedTrailerMetal(color,seam,[],{seed,fasteners:false,...opts});
  const siding=metal(paint,"#6c7668",{repeat:4,rough:true});
  const roof=metal("#737f78","#505952",{repeat:5,vertical:true,rough:true});
  const dark=createPixelMaterial("#414c4c"), pale=createPixelMaterial("#b9b09a");
  const tape=createPixelMaterial(stripe), cement=createPixelMaterial("#88877c");
  const end=trailerBox;
  end(root,w*.92,.74,d*.90,dark,0,.37,0);
  end(root,w,3.05,d,siding,0,2.22,0);
  trailerShell(root,[[-w*.514,3.68,4.19,d*.533],[w*.514,3.68,4.19,d*.533]],0,roof);
  end(root,w+.06,.29,d+.05,tape,0,2.45,0);
  end(root,w+.08,.055,d+.06,pale,0,2.64,0);
  end(root,w+.08,.115,d+.06,dark,0,.83,0);
  for(const side of [-1,1]){
    const z=side*(d*.5+.03), ry=side===1?0:Math.PI;
    trailerDoor(root,detail,-w*.31,1.97,z,"#657c80",ry,.91,2.37);
    for(const dx of [-.13,.095,.31]) {
      trailerWindow(root,detail,w*dx,2.32,z,dx===.095?1.44:1.03,.90,ry,"#958873");
    }
  }
  // Existing yard/porch dimensions and no interior changes.
  end(root,2.75,.37,1.34,cement,-w*.19,.18,d*.5+.48);
  end(root,2.25,.17,1.12,cement,-w*.19,.39,d*.5+.34);
  for(const x of [-w*.39,-w*.06]) end(root,.12,2.69,.12,dark,x,1.705,d*.5+1.52);
  // Three owner-built porch profiles, all within the old canopy projection.
  const porch=-w*.228, face=d*.5, style=variant%3;
  const width=w*.37;
  if(style===0){
    // A shallow screened sunroom beside the door, with a rolled metal cap.
    const x=porch+.93;
    end(root,2.06,1.62,1.38,siding,x,1.03,face+.68);
    end(root,2.04,1.23,1.35,dark,x,2.45,face+.68);
    for(const dx of [-.99,-.33,.33,.99])end(root,.073,1.3,.10,pale,x+dx,2.46,face+1.38);
    end(root,2.13,.09,1.49,tape,x,1.86,face+.70);
    trailerShell(root,[[porch-width/2,3,3.39,1.02],[x-.9,3,3.43,1.02],
      [x-.66,3,3.86,1.02],[x+1.26,3,3.86,1.02]],face+.98,tape,roof);
  }else if(style===1){
    // Two pitched pieces meet above the entry like a small fishing shack.
    for(const side of [-1,1]){
      end(root,width*.54,.15,2.02,tape,porch+side*width*.25,3.39,face+.99).rotation.z=-side*.32;
      end(root,width*.54,.17,.12,pale,porch+side*width*.25,3.38,face+2).rotation.z=-side*.32;
    }
    end(root,width,.14,.13,dark,porch,3.02,face+1.53);
    end(root,.12,.73,.12,pale,porch,3.39,face+1.53);
  }else{
    end(root,width,.14,1.98,tape,porch,3.26,face+1.01).rotation.x=.095;
    end(root,width,.20,.10,pale,porch,3.09,face+1.96);
    for(let i=0;i<5;i++)end(detail,.44,.05,1.98,pale,porch+(i-2)*.91,3.35,face+1.01).rotation.x=.095;
    // Salvaged clerestory over the living room.
    end(root,5.6,.64,2.1,dark,-1.4,4.43,0);
    for(const x of [-4,-2.7,-1.4,-.1,1.2])end(root,.10,.65,2.19,pale,x,4.43,0);
    end(root,5.96,.14,2.45,roof,-1.4,4.81,0);
  }
  const ac=end(root,1.05,.38,.96,cement,w*.22,4.19,-d*.26);
  ac.rotation.y=.035;
  for(let i=0;i<5;i++) end(detail,.72,.035,.035,dark,w*.22,4.09+i*.047,-d*.26+.494);
  for(const dx of [-.19,.24,.37]){
    end(detail,.65,.22,.055,dark,w*dx,.45,d*.5*.905);
    for(const dy of [-.064,0,.064])end(detail,.57,.021,.06,pale,w*dx,.45+dy,d*.5*.908);
  }
  if(seed%3!==0){
    end(detail,.077,1.01,.079,dark,w*.31,4.64,-d*.31);
    end(detail,1.63,.063,.064,dark,w*.31,4.98,-d*.31);
    for (const dx of [-.61,-.26,.21,.63]) end(detail,.047,.053,.84-Math.abs(dx)*.5,dark,w*.31+dx,4.98,-d*.31);
  }
  return root;
}
