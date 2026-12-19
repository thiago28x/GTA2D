import * as THREE from "three";
import { SUNBURN_DEPOT } from "../../shared/sunburn-depot.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

/** Florida roadside souvenir trap with a genuinely clear shark-mouth approach. */
export function buildSunburnDepot(recipe, textures) {
  const { lotW, lotD, building } = SUNBURN_DEPOT;
  const front = building.z + building.d/2;
  const root = new THREE.Group();
  root.userData.supportSize = [building.w, building.d, building.x, building.z];
  root.userData.fitFoundation = true;
  const paint = createPixelMaterial;
  const terracotta = paint("#d45e51"), orange = paint("#f78a59"), ivory = paint("#fff0d2");
  const teal = paint("#278b88"), ink = paint("#173b50"), glass = paint("#41878d");
  const pink = paint("#ed7f8c"), gums = paint("#a73f59"), mouth = paint("#602c44");
  const shark = paint("#5598ae"), nose = paint("#79bbbc"), belly = paint("#ccd8cd");
  const darkTeal = paint("#376d88"), black = paint("#172d3c"), yellow = paint("#ffca66");
  const mapped = (c, i) => {
    const t = createConcreteTexture(c, (recipe.seed || 7140)+i);
    textures.push(t);
    return paint(t);
  };
  const stucco = mapped("#fac692", 1), concrete = mapped("#b7ad98", 2), sand = mapped("#e1c995", 3);
  function box(w,h,d,x,y,z,material,name) {
    const node = createWorldBox(w,h,d,material);
    node.position.set(x,y,z);
    node.name = name ?? "";
    root.add(node);
    return node;
  }
  function lowPoly(material,name,positions) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(positions.flat(),3));
    geo.computeVertexNormals();
    const node = new THREE.Mesh(geo,material);
    node.name = name;
    node.castShadow = node.receiveShadow = true;
    root.add(node);
    return node;
  }
  function oval(x,y,z,sx,sy,sz,material,name) {
    const node = new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),material);
    node.name = name;
    node.position.set(x,y,z);
    node.scale.set(sx,sy,sz);
    node.castShadow = node.receiveShadow = true;
    root.add(node);
    return node;
  }
  function sign(copy,w,h,x,y,z,bg,fg) {
    const node = createSignPanel(copy,w,h,{bgColor:bg,textColor:fg,depth:.09});
    node.position.set(x,y,z);
    root.add(node);
  }

  const pad = createGroundPad(lotW,.046,lotD,sand,2.9);
  pad.position.y = -.016;
  pad.userData.keepPad = true;
  pad.name = "Open souvenir forecourt";
  root.add(pad);
  box(4.04,.028,6.46,0,.026,4.4,concrete,"Flush path inside shark mouth");
  for (const x of [-4.6,4.6]) box(3.8,.027,1.16,x,.026,3.0,concrete);
  box(12,3.38,building.d,0,1.69,building.z,stucco,"Sunburn Depot shop");
  box(12.36,.17,7.67,0,3.4,building.z,terracotta,"Terracotta roof cap");
  box(12.45,.15,7.71,0,3.24,building.z,ivory);
  box(12.05,.55,.12,0,2.83,front+.04,teal);
  box(12.05,.12,.14,0,2.54,front+.065,terracotta);
  box(12.05,.29,.14,0,.25,front+.035,terracotta);
  box(5.1,.63,.63,0,3.78,-.34,terracotta,"Raised marquee pedestal");
  box(10.29,1.20,.31,0,4.23,.17,ivory,"Roadside marquee frame");
  sign("SUNBURN DEPOT",10.02,1.01,0,4.24,.36,"#164650","#fff0c5");
  box(9.76,.074,.08,0,3.78,.44,pink);
  box(1.54,.28,.93,-4.3,3.64,-4.33,teal,"Roof vent");

  // Both display windows use quiet blue glass so the wall racks stay visible.
  for (const cx of [-4.39,4.39]) {
    box(3.0,1.76,.14,cx,1.55,front+.042,ink);
    box(2.78,1.54,.038,cx,1.55,front+.132,glass);
    for (const dx of [-.84,.84]) box(.071,1.6,.07,cx+dx,1.56,front+.158,ivory);
    box(3.13,.13,.19,cx,.71,front+.14,teal,"Display sill");
    box(3.18,.054,.20,cx,2.42,front+.11,ivory);
    for (let i=0;i<11;i++) box(.279,.085,.65,cx+(i-5)*.286,2.43,front+.43,i%2?ivory:orange).rotation.x=.15;
  }
  box(2.28,2.53,.09,0,1.30,front+.01,mouth,"Dark rear of mouth");
  box(1.64,2.29,.09,0,1.16,front+.075,ink,"Recessed glazed souvenir door");
  box(1.39,1.99,.035,0,1.20,front+.14,glass);
  box(.063,2.10,.07,0,1.17,front+.17,ivory);
  box(.27,.059,.093,.35,1.08,front+.19,yellow);

  // Three nested low-poly rings: sculpted snout, fleshy lip, and the
  // recessed throat rim. None caps the centre, including the lower edge.
  const rings = [
    [[-3.35,.18,1.69],[-3.43,1.62,1.93],[-2.89,3.06,2.10],[-1.72,3.72,2.24],[0,3.91,2.33],
     [1.72,3.72,2.24],[2.89,3.06,2.10],[3.43,1.62,1.93],[3.35,.18,1.69],[1.66,.11,1.68],[0,.09,1.66],[-1.66,.11,1.68]],
    [[-2.74,.23,3.61],[-2.91,1.51,3.88],[-2.45,2.86,4.01],[-1.40,3.55,4.42],[0,3.69,4.55],
     [1.40,3.55,4.42],[2.45,2.86,4.01],[2.91,1.51,3.88],[2.74,.23,3.61],[1.43,.10,3.88],[0,.056,4.11],[-1.43,.10,3.88]],
    [[-2.08,.24,3.54],[-2.17,1.31,3.83],[-1.82,2.47,3.86],[-1.10,2.91,4.07],[0,3.01,4.19],
     [1.10,2.91,4.07],[1.82,2.47,3.86],[2.17,1.31,3.83],[2.08,.24,3.54],[1.10,.07,3.71],[0,.044,3.91],[-1.10,.07,3.71]],
    [[-1.48,.23,1.68],[-1.49,1.31,1.68],[-1.43,2.43,1.68],[-.76,2.63,1.68],[0,2.65,1.68],
     [.76,2.63,1.68],[1.43,2.43,1.68],[1.49,1.31,1.68],[1.48,.23,1.68],[.76,.035,1.68],[0,.033,1.68],[-.76,.035,1.68]],
  ];
  const band = (r1,r2,material,name,indices) => {
    const v = [];
    for (const i of indices) {
      const j=(i+1)%r1.length;
      v.push(r1[i],r1[j],r2[j],r1[i],r2[j],r2[i]);
    }
    const m = material.clone();
    m.side = THREE.DoubleSide;
    lowPoly(m,name,v);
  };
  const upper = [1,2,3,4,5,6];
  const lower = [0,7,8,9,10,11];
  band(rings[0],rings[1],shark,"Shark upper skin",upper);
  band(rings[0],rings[1],belly,"Shark white lower jaw",lower);
  band(rings[1],rings[2],gums,"Open shark mouth / front lips",[...upper,...lower]);
  band(rings[2],rings[3],mouth,"Open shark mouth / interior cheeks",[...upper,...lower]);
  // Triangular teeth only over the lintel and off the central sidewalk.
  function tooth(x,y,z,w,h,up) {
    const a=[x-w/2,y,z],b=[x+w/2,y,z],c=[x*.95,y+(up?h:-h),z+.065],d=[x,y,z-.135];
    lowPoly(ivory,"Shark tooth",[a,c,b,a,d,c,b,c,d,a,b,d]);
  }
  for (const [x,y,z,w,h] of [[-1.82,2.5,3.90,.42,.32],[-1.36,2.8,4.02,.47,.32],[-.9,2.94,4.13,.49,.29],[-.31,3.02,4.19,.42,.27],[.31,3.02,4.19,.43,.28],[.89,2.96,4.14,.51,.33],[1.43,2.75,3.99,.43,.36],[1.86,2.45,3.87,.37,.33]]) tooth(x,y,z,w,h,false);
  for (const s of [-1,1]) {
    tooth(s*2.07,.27,3.65,.36,.48,true);
    tooth(s*1.69,.18,3.76,.28,.34,true);
    oval(s*2.47,2.99,3.51,.48,.44,.27,darkTeal,"Brow");
    oval(s*2.48,2.99,3.70,.29,.29,.105,yellow,"Shark eye / iris");
    oval(s*2.44,2.97,3.77,.16,.155,.071,black,"Shark eye / pupil");
    oval(s*2.38,3.05,3.82,.055,.058,.041,ivory,"Eye shine");
    oval(s*.49,3.51,4.38,.095,.04,.073,black,"Nostril");
    for (let i=0;i<3;i++) {
      box(.038,.32+i*.044,.033,s*(2.99+i*.03),1.82+i*.16,3.57-i*.13,ink,"Gill line").rotation.z=s*-.41;
    }
  }
  // Slanting roof fin can be caught from overhead and from the side.
  const finMat=nose.clone();
  finMat.side=THREE.DoubleSide;
  lowPoly(finMat,"Swept shark roof fin",[
    [-.12,3.47,-3.05],[-.12,4.96,-3.10],[-.12,3.47,-.91],
    [.19,3.47,-3.05],[.19,3.47,-.91],[.13,4.91,-3.10],
    [-.12,4.96,-3.10],[.13,4.91,-3.10],[-.12,3.47,-.91],
    [.13,4.91,-3.10],[.19,3.47,-.91],[-.12,3.47,-.91],
  ]);
  // Three kinds of tacky merchandise sit tight to the facade.
  for (const x of [-5.54,5.53]) {
    box(.88,1.48,.21,x,1.14,front+.25,ink,"Souvenir display rack");
    box(.94,.08,.41,x,.44,front+.32,teal);
  }
  for(let i=0;i<5;i++) {
    const color=[yellow,pink,teal,orange,ivory][i];
    const x=-5.54,z=front+.388,y=.61+i*.267;
    box(.53,.142,.032,x,y,z,ivory,"Novelty license plate");
    box(.40,.031,.036,x,y+.012,z+.018,color);
    for(let j=-1;j<=1;j++) box(.043,.052,.025,x+j*.107,y-.011,z+.029,ink);
  }
  for (let i=0;i<4;i++) {
    const y=.60+i*.276, z=front+.39;
    box(.45,.049,.05,5.53,y,z,[orange,yellow,pink,ivory][i],"Sunglasses frame");
    for (const side of [-1,1]) box(.147,.097,.058,5.53+side*.126,y-.02,z+.015,black);
  }
  for (const [i,dx] of [-.2,.2].entries()){
    const slipper = oval(4.43+dx,1.35,front+.24,.124,.29,.08,i?teal:pink,"Flip-flop sole");
    slipper.rotation.z=i?-.23:.21;
    box(.16,.045,.036,4.43+dx,1.41,front+.318,ivory,"Flip-flop strap").rotation.z=i?-.30:.30;
  }
  sign("TOURIST GEAR",2.6,.33,-4.35,2.8,front+.133,"#173b50","#fff0d2");
  sign("NO REFUNDS",2.6,.33,4.35,2.8,front+.133,"#173b50","#fff0d2");
  return root;
}
