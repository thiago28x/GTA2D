import * as THREE from "three";
import { createGroundPad, createWorldBox, createWorldPolygonPrism } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import { createSignLettering } from "../world-sign.js";

const CREAM = "#f5dfbc";
const TEAL = "#244e59";
const CORAL = "#dc7767";

// Four individually radiused corners, in clockwise order from the back right.
function roundPlan(width, depth, z, radii) {
  const x = width / 2, b = z - depth / 2, f = z + depth / 2;
  const [br, fr, fl, bl] = radii;
  const corners = [[x-br,b+br,br,-90], [x-fr,f-fr,fr,0],
    [-x+fl,f-fl,fl,90], [-x+bl,b+bl,bl,180]];
  return corners.flatMap(([cx, cz, r, start]) =>
    Array.from({length: 9}, (_, i) => {
      const a = (start + i * 90/8) * Math.PI/180;
      return [cx + r * Math.cos(a), cz + r * Math.sin(a)];
    }));
}

/** Lucky Tide: a compact two-storey waterfront casino, front facing +Z. */
export function buildLuckyTideCasino(recipe) {
  const { width:w, depth:d, offsetZ:z, wallHeight:h, lotWidth, lotDepth, cornerRadii:round,
    canopyX:portX, pierX, pierFront, planterX } = recipe.casino;
  const g = new THREE.Group();
  g.userData.supportSize = [w,d,0,z];
  g.userData.fitFoundation = true;
  const front = z + d/2, back = z - d/2;
  const paint = (color, glow = 0) => createPixelMaterial(color, glow ? {
    emissive: color, emissiveIntensity: glow,
  } : {});
  const cream=paint(recipe.palette?.wall ?? CREAM), sandy=paint("#d0ac8e"),
    pearl=paint("#fff0d3"), turquoise=paint("#84b7ab"), teal=paint(TEAL),
    coral=paint(CORAL), asphalt=paint("#454d55"), stone=paint("#b6afa3"),
    tile=paint("#966e63"), brass=paint("#ccac77"), dark=paint("#172d43"),
    glass=paint("#426b7e",.12), mintGlass=paint("#74bdc1",.18),
    aqua=paint("#71f2d4",.85), pink=paint("#ff739c",.85),
    warm=paint("#ffdc99",.55), leaf=paint("#386b58"), leafLight=paint("#689673");
  const measure = (mesh, x, y, z, name = "") => {
    mesh.position.set(x,y,z);
    mesh.name = name;
    g.add(mesh);
    return mesh;
  };
  const box = (w,h,d,x,y,z,m,name) => measure(createWorldBox(w,h,d,m),x,y,z,name);
  const prism = (polygon,h,x,y,z,m,name) => measure(createWorldPolygonPrism(polygon,h,m),x,y,z,name);
  const rounded = (w,d,h,x,y,z,r,m,name) => prism(roundPlan(w,d,0,r),h,x,y,z,m,name);
  const sign = (text,w,h,x,y,z,color,rot=0) => {
    const letters = measure(createSignLettering(text,w,h,{color,depth:.035}),x,y,z,text);
    letters.rotation.y = rot;
    return letters;
  };
  const tube = (from,to,radius,material) => {
    const a=new THREE.Vector3(...from), b=new THREE.Vector3(...to);
    const dir=b.clone().sub(a);
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,dir.length(),6),material);
    mesh.position.copy(a).addScaledVector(dir,.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
    g.add(mesh);
    return mesh;
  };

  // The soft radii, stacked cream eyebrows and upper ribbon are the building's
  // silhouette; the entrance tower breaks the horizontals as a Deco marker.
  const expanded = n => round.map(r=>r+n/2);
  const wrap = (o,height,y,m,name) => rounded(w+o,d+o,height,0,y,z,expanded(o),m,name);
  const pad = createGroundPad(lotWidth,.075,lotDepth,stone);
  pad.position.y = .006; g.add(pad);
  wrap(.08,.24,.025,sandy,"Terrazzo foundation");
  wrap(0,h-.24,.24,cream,"Curved stucco casino");
  wrap(.14,.16,.27,teal);
  wrap(.44,.23,2.85,pearl,"Streamline eyebrow");
  wrap(.48,.055,2.93,aqua,"Continuous first-floor neon");
  wrap(.17,.23,3.40,turquoise);
  wrap(.31,.32,h-.36,pearl,"Roof cornice");
  wrap(.36,.065,h-.245,pink,"Continuous roof neon");
  wrap(.17,.21,h-.075,teal,"Sea-glass coping");
  rounded(13.7,7.0,1.36,1.0,h-.01,z-.54,[.85,1.85,1.85,.85],sandy,"Second-storey setback");
  rounded(13.94,7.22,.145,1.0,h+1.25,z-.54,[.95,1.95,1.95,.95],turquoise);
  rounded(14.02,7.3,.065,1.0,h+1.37,z-.54,[1.0,2,2,1.0],pearl);
  for(const x of [-3.8,-2.34,-.88,.58,2.04,3.50,4.96]) {
    box(1.13,.56,.052,x,h+.72,z+3.0,teal);
    box(.96,.36,.035,x,h+.72,z+3.043,glass);
  }

  // Glazing is segmented along the left curved corner, then continued as
  // long smoked-glass bays under a contrasting coral fascia on the right.
  const bay = (x,z,rot,w,y,high) => {
    const window = new THREE.Group(); g.add(window);
    window.position.set(x,y,z); window.rotation.y=rot;
    const add = (w,h,d,x,y,z,m) => {
      const item=createWorldBox(w,h,d,m);item.position.set(x,y,z);window.add(item);
    };
    add(w,high,.12,0,0,0,teal);
    add(w-.11,high-.15,.04,0,0,.078,glass);
    add(.055,high-.13,.034,0,0,.105,brass);
    add(w-.17,.039,.027,0,high*.29,.104,mintGlass);
    add(w+.12,.105,.205,0,-high/2-.025,.01,turquoise);
  };
  for (let i=0;i<5;i++) {
    const a=(99+i*16)*Math.PI/180, r=round[2]+.025;
    const x=-w/2+round[2]+r*Math.cos(a), zz=front-round[2]+r*Math.sin(a);
    bay(x,zz,Math.PI/2-a,.72,1.65,1.53);
    bay(x,zz,Math.PI/2-a,.72,4.09,.76);
  }
  for (const x of [-5.8,4.7,6.4,8.0]) {
    bay(x,front+.017,0,1.37,1.65,1.53);
    bay(x,front+.017,0,1.37,4.09,.76);
  }
  for (const side of [-1,1]) for (const dz of [-3.88,-1.98,-.08,1.82]) {
    bay(side*(w/2+.018),z+dz,side*Math.PI/2,1.48,1.65,1.53);
    bay(side*(w/2+.018),z+dz,side*Math.PI/2,1.48,4.09,.76);
  }

  // Valet pull-through under an aerodynamic canopy. The outer piers
  // leave the sides and the main vehicle bay open; doors sit on the raised walk.
  const canopyZ=front+2.27;
  box(lotWidth-.4,.031,3.10,0,.055,front+3.16,asphalt,"Valet drive");
  box(9.0,.12,1.34,portX,.11,front+.67,tile,"Terrazzo pedestrian apron");
  box(8.35,.045,.065,portX,.19,front+1.29,brass);
  for (const x of [-9,-7.7,-6.4,5.9,7.2,8.5,9.8])
    box(.52,.014,.075,x,.08,front+3.16,pearl);
  for (const side of [-1,1]) {
    const x=portX+side*pierX;
    rounded(.62,.85,.34,x,.045,front+pierFront,[.12,.12,.12,.12],teal);
    rounded(.45,.56,3.03,x,.37,front+pierFront,[.12,.12,.12,.12],pearl,"Canopy pier");
    box(.16,2.8,.048,x,1.79,front+pierFront+.295,turquoise);
    box(.075,1.92,.04,x,1.88,front+pierFront+.327,aqua);
    box(.30,2.92,.26,portX+side*1.92,1.53,front+.13,coral);
  }
  const r=[.45,1.15,1.15,.45];
  rounded(9.70,4.93,.30,portX,3.36,canopyZ,r,teal,"Porte-cochère");
  rounded(9.93,5.05,.155,portX,3.56,canopyZ,r,coral);
  rounded(10.05,5.18,.07,portX,3.60,canopyZ,r,pink);
  rounded(9.76,4.93,.16,portX,3.72,canopyZ,r,pearl);
  for (const x of [-2.52,-1.3,0,1.3,2.52]) for (const dz of [1.45,3.46])
    box(.28,.04,.30,portX+x,3.325,front+dz,warm);
  box(4.04,2.67,.31,portX,1.53,front+.095,teal,"Lobby doors");
  for (const dx of [-1.39,-.46,.46,1.39]) {
    box(.84,2.42,.054,portX+dx,1.52,front+.273,glass);
    box(.076,.31,.08,portX+dx+.26,1.34,front+.318,brass);
    box(.81,.042,.03,portX+dx,1.86,front+.312,mintGlass);
  }

  // Stacked Deco fins frame a bold enamel marque and its sun-over-tide emblem.
  const towerX=-2.85, towerZ=front+.12;
  rounded(5.6,1.72,3.53,towerX,3.37,towerZ-.47,[.18,.38,.38,.18],coral,"Marquee tower");
  for (const [dx,top] of [[-2.74,7.46],[-2.31,8.08],[-1.88,8.57]]) {
    rounded(.30,1.49,top-3.38,towerX+dx,3.38,towerZ-.12,[.09,.09,.09,.09],pearl);
    box(.063,top-4.15,.051,towerX+dx,(top+4.15)/2,towerZ+.65,aqua);
  }
  box(4.48,1.98,.15,towerX+.13,5.46,towerZ+.46,teal);
  box(4.64,.079,.215,towerX+.13,6.47,towerZ+.46,brass);
  box(4.64,.079,.215,towerX+.13,4.45,towerZ+.46,brass);
  sign(recipe.signText ?? "LUCKY TIDE",4.03,.58,towerX+.13,5.72,towerZ+.563,"#fff0c5");
  sign("CASINO",2.72,.34,towerX+.13,5.04,towerZ+.563,"#fb8eab");
  const sun=new THREE.Mesh(new THREE.CylinderGeometry(.37,.37,.062,16),warm);
  sun.rotation.x=Math.PI/2; measure(sun,towerX+.18,6.74,towerZ+.55,"Setting sun");
  for (const y of [6.58,6.72]) {
    const zz=towerZ+.605, xx=towerX+.18;
    tube([xx-.58,y,zz],[xx-.20,y+.08,zz],.024,aqua);
    tube([xx-.20,y+.08,zz],[xx+.20,y-.025,zz],.024,aqua);
    tube([xx+.20,y-.025,zz],[xx+.58,y+.04,zz],.024,aqua);
  }
  box(2.36,.62,.10,portX,3.88,front+4.88,teal);
  sign("VALET",1.85,.29,portX,3.87,front+4.948,"#fff1ce");

  // Two planted islands, a service door at the rear and a dressed flat roof.
  for (const x of planterX) {
    rounded(2.50,.96,.34,x,.043,front+.83,[.23,.23,.23,.23],teal);
    rounded(2.27,.75,.055,x,.35,front+.83,[.16,.16,.16,.16],dark);
    for (const side of [-1,1]) {
      const px=x+side*.62, pz=front+.82;
      tube([px,.38,pz],[px+side*.12,1.45,pz],.065,brass);
      for (let i=0;i<6;i++) {
        const a=i*Math.PI/3, fx=Math.cos(a)*.49, fz=Math.sin(a)*.49;
        const frond=new THREE.Mesh(new THREE.ConeGeometry(.135,.75,4),i%2?leaf:leafLight);
        const dir=new THREE.Vector3(fx,.06,fz);
        frond.position.set(px+side*.12+fx*.48,1.45,pz+fz*.48);
        frond.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
        g.add(frond);
      }
    }
  }
  box(1.48,2.21,.15,4.10,1.27,back-.03,dark,"Rear service entry");
  box(1.23,1.96,.043,4.10,1.27,back-.13,turquoise);
  box(.067,.22,.092,4.46,1.15,back-.15,brass);
  for(const x of [-5.9,-1.1,3.4]) {
    box(1.68,.20,1.12,x,h+1.46,z-1.95,teal);
    box(1.48,.37,.98,x,h+1.72,z-1.95,sandy);
    for(const dx of [-.42,-.21,0,.21,.42])
      box(.096,.17,.048,x+dx,h+1.74,z-2.45,dark);
  }
  return g;
}
