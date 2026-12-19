import * as THREE from "three";
import { WRONG_TRAILER_RAMP as C } from "../../shared/wrong-trailer-ramp.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignLettering, signInk } from "../world-sign.js";

export function buildWrongTrailerRamp(recipe, textures) {
  const root = new THREE.Group();
  root.userData.supportSize = [C.lotW, C.lotD];
  root.userData.fitFoundation = true;
  const make = color => createPixelMaterial(color);
  const t = createConcreteTexture("#7a8483", recipe.seed || 92032);
  textures.push(t);
  const cement = createPixelMaterial(t);
  const faded = make("#d6d2ae"), yellow = make("#e6b54f"), teal = make("#215b64");
  const galv = make("#9baaaa"), galvDark = make("#617477"), rubber = make("#252b32");
  const navy = make("#344a55"), glass = make("#243f52"), glassLight = make("#546f82");
  const aqua = make("#77aa9b"), aquaShade = make("#468877"), ivory = make("#fff1bd");
  const red = make("#d24d40"), skin = make("#c88b62"), skinShade = make("#9a5e47");
  const shirt = make("#cf8254"), cap = make("#51403b"), whites = make("#fff4d7");
  function box(parent,w,h,d,x,y,z,mat,name) {
    const m = createWorldBox(w,h,d,mat);
    m.position.set(x,y,z);
    if (name) m.name = name;
    parent.add(m);
    return m;
  }
  function beam(parent,a,b,width,depth,mat,name) {
    const u = new THREE.Vector3(...a), v = new THREE.Vector3(...b);
    const d = v.clone().sub(u);
    const m = box(parent,width,d.length(),depth,...u.addScaledVector(d,.5),mat,name);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
    return m;
  }
  function cyl(parent,r,d,x,y,z,mat,sides=10,axis="x") {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r,r,d,sides),mat);
    m.position.set(x,y,z);
    if (axis==="x") m.rotation.z = Math.PI/2;
    else if (axis==="z") m.rotation.x = Math.PI/2;
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function sign(text,w,h,x,y,z,bg,ink,depth=.09) {
    const panel = new THREE.Group();
    panel.position.set(x,y,z);
    const backing = new THREE.Mesh(new THREE.BoxGeometry(w,h,depth),
      new THREE.MeshBasicMaterial({ color:bg,toneMapped:false }));
    panel.add(backing,createSignLettering(text,w,h,{
      color:signInk(bg,ink),depth:depth/2+.032,
    }));
    root.add(panel);
  }

  const slab = createGroundPad(C.lotW,.08,C.lotD,cement,3.6);
  slab.position.y = -.015;
  slab.userData.keepPad = true;
  slab.name = "Public ramp staging apron";
  root.add(slab);
  // Wear marks and painted handoff to an adjacent ramp. This asset never changes terrain/water.
  const edge = make("#b0b0a0");
  box(root,5.2,.026,1.05,C.laneX,.009,-8.82,edge,"Ramp-side brushed-concrete threshold");
  for(let i=0;i<7;i++) box(root,4.72,.008,.024,C.laneX,.026,-8.42-i*.11,galvDark);
  for(const side of [-1,1]) {
    for(let i=0;i<8;i++) box(root,.062,.012,.70,C.laneX+side*2.35,.029,7.7-i*2.15,faded);
  }
  for(let i=0;i<7;i++) {
    const mark = box(root,.10,.01,1.02,-.72+i*.51,.029,-6.65,yellow);
    mark.rotation.y = -.46;
  }
  for(const z of [4.75,-1.30,-5.92]) {
    box(root,.105,.012,.96,C.laneX,.029,z,faded);
    for(const side of [-1,1]) {
      const a=box(root,.10,.012,.60,C.laneX+side*.19,.029,z-.40,faded);
      a.rotation.y = side*.65;
    }
  }
  for(const [x,z] of C.bollards) {
    box(root,.28,.074,.28,x,.045,z,galvDark);
    box(root,.17,.76,.17,x,.40,z,teal);
    box(root,.175,.10,.175,x,.64,z,yellow);
  }

  // The tiny running sedan is deliberately outmatched by its empty triple-axle trailer.
  const car = new THREE.Group();
  car.position.set(C.convoyX,.02,C.carZ);
  car.name = "Tiny seafoam sedan (static)";
  root.add(car);
  box(car,1.34,.39,3.09,0,.475,0,aqua,"Sedan shell");
  box(car,1.37,.12,3.0,0,.34,0,aquaShade);
  box(car,1.25,.13,.91,0,.674,1.01,aqua);
  box(car,1.28,.096,.68,0,.65,-1.17,aqua);
  box(car,1.15,.42,1.47,0,.854,-.13,glass);
  box(car,1.20,.085,1.20,0,1.09,-.14,aqua);
  for(const s of [-1,1]) {
    box(car,.05,.40,.07,s*.585,.85,-.32,aqua,"B pillar");
    box(car,.060,.040,.34,s*.598,.97,.25,glassLight);
    box(car,.14,.11,.14,s*.68,.816,.58,aquaShade);
    box(car,.015,.033,.16,s*.676,.665,-.11,galvDark);
    box(car,.305,.097,.031,s*.43,.545,1.553,ivory);
    box(car,.25,.106,.030,s*.45,.54,-1.553,red);
    for(const z of [-1.02,1.02]) {
      cyl(car,.229,.145,s*.655,.253,z,rubber);
      cyl(car,.119,.018,s*.735,.253,z,galv,8);
    }
  }
  box(car,.56,.09,.025,0,.525,1.566,navy);
  for(const z of [-1.563,1.56]) box(car,1.36,.076,.11,0,.388,z,galv);
  box(car,.29,.094,.024,0,.46,-1.623,ivory);
  box(car,.11,.12,.35,0,.25,-1.63,galvDark);
  cyl(car,.058,.071,0,.30,-1.78,galv,7,"y");

  // Empty roller cradle. The open skeleton and hitch make it plainly a boat trailer.
  const tr = new THREE.Group();
  tr.position.set(C.convoyX,.02,0);
  tr.name = "Oversized empty boat trailer";
  root.add(tr);
  for(const s of [-1,1]) {
    box(tr,.16,.18,7.86,s*1.24,.51,-2.15,galv);
    beam(tr,[s*1.24,.51,1.80],[s*.08,.29,4.68],.145,.127,galv,"Tow frame");
    beam(tr,[s*1.24,.54,-6.10],[s*.87,.63,-3.58],.065,.12,galvDark);
    for(const z of [-4.68,-3.76,-2.84]) {
      cyl(tr,.325,.20,s*1.53,.333,z,rubber);
      cyl(tr,.17,.025,s*1.643,.333,z,galv,9);
      cyl(tr,.064,.027,s*1.657,.333,z,galvDark,7);
    }
    box(tr,.29,.097,2.83,s*1.52,.701,-3.75,galv,"Triple-axle fender");
    box(tr,.16,.16,.09,s*1.23,.56,-6.125,red);
    box(tr,.102,.045,.16,s*1.30,.59,-.91,yellow);
    for(const z of [-5.75,-4.28,-2.21,-.60]) {
      const x=s*(z < -4 ? .70 : .52);
      box(tr,.12,.31,.13,x,.63,z,galvDark);
      cyl(tr,.127,.37,x,.80,z,rubber,9);
      cyl(tr,.059,.40,x,.80,z,galv,8);
    }
    box(tr,.10,1.60,.10,s*1.21,1.07,-5.89,galvDark);
    box(tr,.145,.24,.145,s*1.21,1.80,-5.89,ivory);
  }
  for(const z of [-6.01,-4.29,-2.19,-.62,1.74]) box(tr,2.46,.145,.155,0,.512,z,galvDark);
  box(tr,.116,.116,.60,0,.299,4.50,galv);
  const winch = beam(tr,[0,.40,2.69],[0,1.10,2.99],.155,.145,galvDark,"Winch stand");
  winch.name = "Empty trailer winch stand";
  cyl(tr,.162,.26,0,1.095,3.02,galv,8);
  cyl(tr,.085,.27,0,1.095,3.02,rubber,8);
  box(tr,.075,.06,.21,.18,1.12,3.08,yellow);

  const person = new THREE.Group();
  person.position.set(C.attendant.x,.03,C.attendant.z);
  person.rotation.y = -1.02;
  person.name = "Glowering static ramp attendant";
  root.add(person);
  for(const s of [-1,1]) {
    box(person,.195,.63,.213,s*.145,.414,s*.035,navy);
    box(person,.218,.15,.34,s*.145,.11,.075+s*.03,cap);
  }
  box(person,.56,.57,.30,0,.99,0,shirt);
  box(person,.055,.037,.012,-.13,1.16,.159,ivory);
  box(person,.13,.13,.14,0,1.325,0,skinShade);
  box(person,.317,.33,.267,0,1.535,.011,skin);
  box(person,.083,.086,.060,0,1.49,.155,skinShade);
  box(person,.122,.021,.012,0,1.405,.149,skinShade);
  box(person,.349,.104,.295,0,1.719,0,cap);
  box(person,.285,.034,.158,0,1.674,.187,cap);
  for(const s of [-1,1]) {
    box(person,.075,.036,.015,s*.083,1.56,.151,whites);
    box(person,.032,.039,.014,s*.075,1.557,.163,cap);
    const brow = box(person,.114,.045,.019,s*.088,1.606,.161,cap);
    brow.rotation.z = s*.27;
    const elbow = [s*.30,.87,.16];
    beam(person,[s*.280,1.184,.028],elbow,.16,.16,shirt);
    beam(person,elbow,[-s*.115,.995,.223 + s*.025],.118,.131,skin,"Crossed forearm");
  }

  box(root,2.08,.118,.52,C.sign.x,.06,C.sign.z,edge);
  for(const s of [-1,1]) box(root,.13,1.87,.15,C.sign.x+s*.83,.94,C.sign.z,teal);
  sign("BOAT RAMP",3.07,.70,C.sign.x,1.93,C.sign.z+.075,"#174850","#fff0b3");
  sign("PUBLIC",1.88,.29,C.sign.x,1.39,C.sign.z+.09,"#e5b24c","#253937");
  sign("KEEP CLEAR",2.16,.40,-.79,.80,-8.77,"#1d4c52","#fff0b3");
  box(root,.104,.82,.10,-.79,.408,-8.82,teal);
  return root;
}
