import * as THREE from "three";
import { WALK_IT_OFF as D } from "../../shared/walk-it-off.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

const FINISHES = {
  shell:"#edcba6", band:"#ff956b", tile:"#bf776a", shade:"#105e60",
  frame:"#2e6a65", shadow:"#264047", ceiling:"#f8cf9d",
  ivory:"#fff3d4", steel:"#546969", exteriorGlass:"#3c6963",
  doorstep:"#c3ad91", seats:"#3b7776", cushion:"#767e61",
  amber:"#ee964b", fluorescent:"#fff4c6", wheel:"#303739", board:"#80574d",
};

export function buildWalkItOff(recipe, textures) {
  const root = new THREE.Group();
  root.userData.supportSize = [D.lotW, D.lotD];
  root.userData.fitFoundation = true;
  const m = Object.fromEntries(Object.entries(FINISHES).map(([k,c])=>[k,createPixelMaterial(c)]));
  m.windowTint = new THREE.MeshBasicMaterial({color:"#8abbaf",transparent:true, opacity:.10,depthWrite:false});
  m.innerGlow = new THREE.MeshBasicMaterial({color:"#ffe8a5",toneMapped:false});
  const box = (name,w,h,d,x,y,z,material) => {
    const b=createWorldBox(w,h,d,material);
    b.name=name; b.position.set(x,y,z); root.add(b);
    return b;
  };
  const sign = (text,w,h,x,y,z,bg="#0b504b",ink="#fff3d4") => {
    const panel=createSignPanel(text,w,h,{bgColor:bg,textColor:ink,depth:.075});
    panel.position.set(x,y,z); root.add(panel);
    return panel;
  };
  const concrete = createConcreteTexture("#baab8c",recipe.seed || 92038);
  textures.push(concrete);
  const pad = createGroundPad(D.lotW,.06,D.lotD,createPixelMaterial(concrete),3.5);
  pad.userData.keepPad = true; pad.position.y=-.023; root.add(pad);
  const front = D.bodyZ + D.bodyD/2;
  const rear = D.bodyZ - D.bodyD/2;
  // Three shell sides, floor and sill; the window is a real aperture.
  for(const side of [-1,1]){
    box("Rendered side wall",.18,3.38,D.bodyD,side*(D.bodyW/2-.09),1.69,D.bodyZ,m.shell);
    box("Side foundation kick",.03,.46,D.bodyD,side*D.bodyW/2,.24,D.bodyZ,m.tile);
    box("Strip-mall roof edge",.14,.27,D.bodyD+.29,side*(D.bodyW/2+.08),3.41,D.bodyZ,m.frame);
    for(let j=0;j<3;j++)box("Rear wall conduit",.06,.05,1.18,side*(D.bodyW/2+.015),2.43+j*.099,rear+.73,m.steel);
  }
  box("Rear wall",D.bodyW,3.38,.18,0,1.69,rear+.09,m.shell);
  box("Waiting room backdrop",6.19,2.58,.10,-1.81,1.40,front-1.22,m.shadow);
  box("Waiting room dado",6.08,.81,.03,-1.82,.46,front-1.154,m.seats);
  box("Interior floor",D.bodyW,.10,D.bodyD,0,.05,D.bodyZ,m.doorstep);
  box("Flat shaded roof",D.bodyW+.31,.24,D.bodyD+.31,0,3.39,D.bodyZ,m.shadow);
  box("Low rooftop A/C enclosure",1.10,.43,.95,3.21,3.70,rear+.58,m.steel);
  box("A/C top cap",1.16,.078,1.0,3.21,3.95,rear+.58,m.ivory);
  for(let j=0;j<4;j++)box("A/C intake vent",.77,.024,.028,3.21,3.55+j*.089,rear+1.065,m.shadow);
  box("Coral strip-mall fascia",D.bodyW+.29,.87,.21,0,2.98,front+.033,m.band);
  box("Roof cap and sign shadowline",D.bodyW+.43,.105,.25,0,3.462,front+.091,m.frame);
  box("Seafoam canopy",D.bodyW+.44,.13,.50,0,2.60,front+.23,m.shade);
  box("Thin illuminated canopy strip",D.bodyW+.31,.041,.049,0,2.545,front+.48,m.innerGlow);
  box("Window bottom wall",6.3,.61,.16,-1.86,.305,front-.015,m.shell);
  box("Glazed brick plinth",6.34,.345,.08,-1.85,.204,front+.062,m.tile);
  for(let i=0;i<26;i++)box("Grout seam",.018,.337,.014,-4.99+i*.248,.204,front+.106,m.doorstep);
  box("Left front return",.22,2.56,.17,-5.075,1.28,front-.035,m.shell);
  box("Front column",.24,2.56,.17,1.36,1.28,front-.035,m.shell);
  box("Right end of strip mall facade",1.29,2.57,.16,4.50,1.285,front-.035,m.shell);

  // Waiting room bench and posed *static* low-poly patrons. Nothing here
  // instantiates the actor, health, interior, or spawn systems.
  box("Waiting room bench upholstery",4.98,.13,.34,-1.94,.49,front-.986,m.seats);
  box("Bench rail",5.0,.12,.13,-1.94,.36,front-1.05,m.steel);
  for(const bx of [-4.28,-2.61,-.94,.57])box("Bench support",.065,.34,.112,bx,.17,front-1.05,m.steel);
  box("Backlit waiting room ceiling panel",5.5,.062,.39,-1.9,2.37,front-.88,m.innerGlow);
  const people = [
    { x:-4.16,z:front-.48, top:"#fcb84c", pants:"#1c4d59", skin:"#b87552", hair:"#362930", head:1.46, detail:"knee" },
    { x:-2.80,z:front-.48, top:"#f16c56", pants:"#606c85", skin:"#edbb84", hair:"#623d2d", head:1.53, detail:"cast" },
    { x:-1.54,z:front-.48, top:"#b7cba6", pants:"#70567a", skin:"#8d513f", hair:"#292838", head:1.45, detail:"board" },
    { x:-.24,z:front-.42, top:"#ab97de", pants:"#385662", skin:"#e2a671", hair:"#4d3640", head:1.72, detail:"helmet" },
  ];
  for (const p of people){
    const material = Object.fromEntries(["top","pants","skin","hair"].map(k=>[k,createPixelMaterial(p[k])]));
    const standing = p.detail==="helmet";
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(.151,0),material.skin);
    head.name="Static skater waiting in the clinic"; head.position.set(p.x,p.head,p.z); root.add(head);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.16,8,4,0,2*Math.PI,0,Math.PI*.48),standing?m.amber:material.hair);
    cap.position.set(p.x,p.head+.008,p.z);root.add(cap);
    box("Sweatshirt",.31,standing?.49:.41,.24,p.x,p.head-.383,p.z,material.top);
    box("Jeans waist",.28,standing?.46:.31,.23,p.x,standing?.875:.765,p.z+.016,material.pants);
    for(const side of [-1,1]){
      box("Trouser leg",.12,standing?.52:.25,.13,p.x+side*.088,standing?.46:.26,p.z+.093,material.pants);
      box("Sneaker",.134,.07,.19,p.x+side*.088,.121,p.z+.132,m.ivory);
      if (!standing)box("Seated thigh",.13,.13,.278,p.x+side*.088,.615,p.z+.05,material.pants);
      const arm = box("Sleeve",.10,.273,.107,p.x+side*.182,p.head-.35,p.z+.04,material.top);
      arm.rotation.z=side*.21;
    }
    if(p.detail==="knee")box("White knee dressing",.14,.107,.052,p.x-.093,.66,p.z+.21,m.ivory);
    if(p.detail==="cast"){
      const cast=box("White wrist cast",.105,.26,.117,p.x+.17,1.08,p.z+.183,m.ivory);
      cast.rotation.x=-.68;cast.rotation.z=.5;
    }
    if(p.detail==="board"){
      const skateboard=box("Skateboard in the patient's hand",.12,.62,.046,p.x+.36,.61,p.z+.20,m.amber);
      skateboard.rotation.z=-.23;
      for(const yy of [.45,.70])box("Skateboard truck",.15,.048,.049,p.x+.36,yy,p.z+.238,m.steel);
    }
  }
  for(const x of [-4.88,-3.54,-2.18,-.88,.48,1.15])
    box("Slim waiting room window mullion",.055,1.86,.113,x,1.535,front+.059,m.frame);
  for(const y of [.61,2.47]) box("Window perimeter",6.33,.065,.143,-1.86,y,front+.062,m.frame);
  box("Transparent clinic glass",6.12,1.82,.005,-1.86,1.54,front+.109,m.windowTint);
  for(const x of [-4.75,-3.4,-2.05,-.73,.58]){
    const shine=box("Subtle rim of sky reflection",.018,.38,.008,x,2.19,front+.119,m.windowTint);
    shine.rotation.z=-.24;
  }
  box("Double entry glass",2.96,2.28,.078,2.90,1.14,front-.023,m.exteriorGlass);
  for(const x of [1.43,2.90,4.37])box("Entrance stile",.07,2.34,.14,x,1.17,front+.055,m.frame);
  for(const y of [.08,.55,2.305])box("Entrance crossbar",2.99,.063,.15,2.90,y,front+.055,m.frame);
  for(const x of [2.72,3.08])box("Door pull",.047,.21,.086,x,1.18,front+.147,m.ivory);
  box("Flush accessible threshold",3.05,.035,.24,2.90,.023,front+.095,m.doorstep);
  for(const x of [1.77,4.03])box("Kick plate",.38,.19,.026,x,.22,front+.059,m.steel);

  sign("WALK IT OFF",5.97,.67,-.94,2.996,front+.168);
  sign("URGENT CARE",2.02,.47,3.59,2.985,front+.171,"#673e44");
  box("Clinic cross horizontal",.63,.139,.073,-4.72,2.992,front+.167,m.ivory);
  box("Clinic cross vertical",.139,.63,.073,-4.72,2.992,front+.178,m.ivory);
  sign("WALK-INS ONLY",1.56,.24,2.9,1.78,front+.126);
  sign("SKATE PARK  >",1.53,.30,4.63,1.64,front+.116);
  sign("NEXT DOOR",1.29,.18,4.63,1.335,front+.116);
  // A short upright skateboard rack along the side, off the front doorway.
  for(const z of [.21,.77,1.36])box("Skate rack foot",.18,.22,.14,5.58,.15,z,m.steel);
  box("Skate rack handrail",.08,.069,1.38,5.58,.28,.79,m.steel);
  for(const [k,c] of ["#ff9f56","#83bdb0","#b093cf"].entries()){
    const deck=box("Skate deck in the queue rack",.14,.69,.037,5.58,.44,.33+.42*k,createPixelMaterial(c));
    deck.rotation.z=-.26;
    for(const y of [.26,.60])box("Wheel ends",.19,.051,.062,5.58,y,.365+.42*k,m.wheel);
  }
  // Paver joints deliberately stop at the building, not as an apron collider.
  for(const x of [-4.18,-2.05,.08,2.25,4.44])box("Walkway paver joint",.021,.008,2.69,x,.009,2.73,m.doorstep);
  return root;
}
