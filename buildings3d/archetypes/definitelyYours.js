import * as THREE from "three";
import { DEFINITELY_YOURS as D } from "../../shared/definitely-yours.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

const FINISHES = {
  brick:"#c68c67", header:"#efd5a8", mortar:"#aa715a", base:"#69695c",
  sea:"#17686b", seaLight:"#39898b", dark:"#193938", recess:"#253431",
  tile:"#316e62", steel:"#52655b", grilles:"#3a4b42", chrome:"#b9c4af",
  bone:"#ffe4a1", flare:"#e1667e", glass:"#416664", counter:"#897453",
  wood:"#9f452c", spruce:"#edac48", neck:"#553b2d", fret:"#e8c88c",
  hole:"#45302c", rubber:"#25322f", navy:"#3a5c71", red:"#c7644a",
  silver:"#a8ad9b", olive:"#788765", plum:"#765670",
  crt:"#48556c", crt2:"#4a615a", crt3:"#564e64", mount:"#666354",
};

export function buildDefinitelyYours(recipe, textures) {
  const root = new THREE.Group();
  root.userData.supportSize = [D.lotW, D.lotD];
  root.userData.fitFoundation = true;
  const m = Object.fromEntries(Object.entries(FINISHES).map(([name, color]) => [name, createPixelMaterial(color)]));
  m.window = new THREE.MeshBasicMaterial({ color:"#79a5a4", opacity:.075, transparent:true, depthWrite:false });
  m.shopLamp = new THREE.MeshBasicMaterial({ color:"#ffe7ab", toneMapped:false });
  const box = (parent, name, w, h, d, x, y, z, material) => {
    const mesh = createWorldBox(w, h, d, material);
    mesh.name = name; mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };
  const b = (...args) => box(root, ...args);
  const disc = (parent, name, radius, thickness, x, y, z, material, sides=14) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, sides), material);
    mesh.name = name; mesh.rotation.x = Math.PI / 2; mesh.position.set(x, y, z);
    parent.add(mesh); return mesh;
  };
  const shape = (parent, name, vertices, depth, x, y, z, material) => {
    const path = new THREE.Shape(vertices.map(([px, py]) => new THREE.Vector2(px, py)));
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(path, { depth, bevelEnabled:false }), material);
    mesh.name = name; mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };
  const sign = (text, w, h, x, y, z, bg="#173c3e", ink="#fff2c7") => {
    const p = createSignPanel(text, w, h, { bgColor:bg, textColor:ink, depth:.068 });
    p.position.set(x, y, z); root.add(p); return p;
  };

  const concrete = createConcreteTexture("#b9aa89", recipe.seed || 92039);
  textures.push(concrete);
  const pad = createGroundPad(D.lotW,.069,D.lotD,createPixelMaterial(concrete),3.2);
  pad.position.y=-.035; pad.userData.keepPad=true; root.add(pad);
  const front = D.bodyZ + D.bodyD / 2;
  const rear = D.bodyZ - D.bodyD / 2;

  for (const side of [-1, 1]) {
    b("Ochre side stucco",.19,3.48,D.bodyD,side*(D.bodyW/2-.095),1.74,D.bodyZ,m.brick);
    b("Concrete base course",.048,.38,D.bodyD,side*D.bodyW/2,.22,D.bodyZ,m.base);
    for(let j=0;j<4;j++) b("Shallow side mortar band",.018,.026,D.bodyD,side*(D.bodyW/2+.015),.48+j*.32,D.bodyZ,m.mortar);
  }
  b("Rear exterior wall",D.bodyW,3.48,.19,0,1.74,rear+.095,m.brick);
  b("Flat roof",D.bodyW+.23,.24,D.bodyD+.23,0,3.49,D.bodyZ,m.base);
  b("Raised pawn shop parapet",D.bodyW+.18,.85,.26,0,3.16,front-.027,m.sea);
  b("Parapet top cap",D.bodyW+.34,.15,.34,0,3.63,front-.037,m.dark);
  b("Warm front canopy",D.bodyW+.33,.135,.91,0,2.641,front+.44,m.header);
  b("Fascia underglow strip",D.bodyW+.13,.035,.046,0,2.556,front+.78,m.shopLamp);
  b("Teal skirting under the display",6.91,.62,.16,-1.44,.31,front-.024,m.tile);
  for(let i=0;i<28;i++) b("Display skirting grout",.022,.56,.016,-4.78+i*.245,.306,front+.066,m.dark);
  b("Display left jamb",.40,2.64,.18,-5.12,1.32,front-.02,m.header);
  b("Masonry pillar at door side",.35,2.64,.18,2.22,1.32,front-.02,m.header);
  b("Right painted wall return",.48,2.64,.18,5.08,1.32,front-.02,m.header);
  b("Right entrance plinth",2.97,.06,.29,3.71,.028,front+.116,m.header);
  b("Door glass",2.44,2.45,.066,3.61,1.25,front-.035,m.glass);
  for(const x of [2.38,3.60,4.84]) b("Door stile",.073,2.49,.13,x,1.25,front+.035,m.sea);
  for(const y of [.09,.67,2.47]) b("Door crossbar",2.49,.063,.14,3.61,y,front+.04,m.sea);
  for(const x of [3.43,3.79]) b("Brass entry pull",.032,.22,.051,x,1.15,front+.147,m.bone);
  sign("DEFINITELY YOURS",7.65,.70,-.70,3.174,front+.135);
  sign("PAWN & TRADE",2.32,.40,4.12,3.143,front+.136,"#713745");
  sign("NO RECEIPT?",1.63,.20,3.61,1.974,front+.103);
  sign("NO PROBLEM",1.55,.20,3.61,1.727,front+.103);
  for (const x of [-4.77, 5.05]) {
    b("Pink edge tube",.048,.66,.057,x,3.17,front+.172,m.flare);
    b("Brass edge tab",.14,.04,.06,x,2.87,front+.145,m.bone);
  }

  // This is an exterior display diorama behind a real window opening.
  // All pieces are attached to this building; none are inventory or actors.
  b("Deep shop-window backing",6.82,1.89,.12,-1.46,1.62,front-.91,m.recess);
  b("Display riser and shelf",6.73,.127,.85,-1.45,.695,front-.47,m.counter);
  b("Warm display light",6.39,.051,.14,-1.42,2.45,front-.47,m.shopLamp);
  for (const x of [-3.11,-.85]) b("Rear display divider",.075,1.66,.082,x,1.61,front-.849,m.seaLight);
  for(const x of [-4.82,1.98]) b("Vertical window frame",.103,1.95,.15,x,1.607,front+.04,m.sea);
  for(const y of [.632,2.577]) b("Horizontal window frame",6.85,.089,.17,-1.42,y,front+.04,m.sea);
  b("Window tint",6.65,1.82,.005,-1.42,1.61,front+.109,m.window);
  // Few rods, with the central spans clear so props read outside close-up.
  for(const x of [-4.54,-3.03,-.68,.06,1.71]) {
    b("Sparse vertical security grille",.042,1.835,.049,x,1.60,front+.137,m.grilles);
    for(const y of [.745,2.462]) b("Grille rivet",.079,.079,.16,x,y,front+.103,m.chrome);
  }
  for (const y of [.77,2.442]) b("Security rails above and below display",6.64,.031,.047,-1.42,y,front+.142,m.grilles);

  const guitar = new THREE.Group();
  guitar.name="Acoustic guitar in the pawn window";
  guitar.position.set(-3.87,.83,front-.43); guitar.rotation.z=-.16; root.add(guitar);
  const outline = [[0,0],[-.25,.055],[-.37,.20],[-.36,.36],[-.23,.47],[-.23,.52],[-.30,.62],
    [-.24,.735],[-.13,.77],[.13,.77],[.24,.735],[.30,.62],[.23,.52],[.23,.47],[.36,.36],[.37,.20],[.25,.055]];
  shape(guitar,"Guitar mahogany body",outline,.15,0,0,0,m.wood);
  shape(guitar,"Spruce face",outline.map(([x,y])=>[x*.90,.036+y*.91]),.010,0,0,.149,m.spruce);
  disc(guitar,"Sound hole rosette",.124,.012,0,.523,.164,m.bone);
  disc(guitar,"Acoustic sound hole",.096,.012,0,.523,.176,m.hole);
  box(guitar,"Dark bridge",.28,.052,.040,0,.265,.178,m.neck);
  box(guitar,"Fretboard",.13,.626,.104,0,.921,.103,m.neck);
  for(let f=0;f<8;f++) box(guitar,"Fret",.13,.012,.007,0,.651+.064*f,.159,m.fret);
  shape(guitar,"Peghead",[[.063,-.085],[-.063,-.085],[-.095,.007],[-.083,.151],[.082,.151],[.094,.008]],.083,0,1.284,.075,m.wood);
  for(const side of [-1,1]) for(const y of [1.272,1.333,1.394]) box(guitar,"Tuner",.059,.024,.038,side*.109,y,.151,m.chrome);
  for(const x of [-.036,-.013,.013,.036]) box(guitar,"Guitar string",.008,1.065,.009,x,.800,.170,m.bone);

  const motor = new THREE.Group();
  motor.name="Used outboard boat motor";
  motor.position.set(-1.82,.758,front-.47);root.add(motor);
  shape(motor,"Faceted outboard top cowling",[[-.45,1.0],[-.50,1.45],[-.39,1.58],[.26,1.58],[.43,1.47],[.45,1.08],[.35,1.0]],.26,0,0,0,m.navy);
  box(motor,"Red stripe on outboard",.89,.073,.016,-.009,1.183,.27,m.red);
  box(motor,"Light identity on outboard",.39,.058,.022,-.055,1.352,.275,m.bone);
  shape(motor,"Tapered outboard shaft",[[-.12,.20],[-.11,.48],[-.24,1.02],[.25,1.02],[.13,.53],[.16,.22]],.19,0,0,.032,m.silver);
  box(motor,"Outboard fin",.34,.050,.24,-.025,.654,.14,m.navy);
  box(motor,"Steel outboard sale rack",.74,.065,.36,0,.073,.03,m.steel);
  const propeller = new THREE.Group();propeller.position.set(.026,.34,.258);motor.add(propeller);
  disc(propeller,"Propeller hub",.055,.060,0,0,.006,m.chrome,10);
  for(let j=0;j<3;j++){
    const blade = shape(propeller,"Outboard propeller blade",[[.024,.011],[.07,.052],[.203,.063],[.226,.023],[.153,-.027],[.047,-.030]],.023,0,0,0,m.chrome);
    blade.rotation.z = j*Math.PI*2/3+.18;
  }

  const television = (name, x, y, w, h, casing, screen, antennas=false) => {
    const tv = new THREE.Group();
    tv.name = name; tv.position.set(x, y, front-.45);root.add(tv);
    box(tv,"CRT cabinet",w,h,.31,0,h/2,0,casing);
    box(tv,"Heavy dark CRT bezel",w*.91,h*.81,.047,-w*.01,h*.52,.164,m.rubber);
    const fw=w*.68, fh=h*.63;
    const bevel=[[-fw*.50,-fh*.33],[-fw*.38,-fh*.49],[fw*.37,-fh*.49],[fw*.50,-fh*.34],[fw*.51,fh*.33],[fw*.37,fh*.49],[-fw*.39,fh*.49],[-fw*.51,fh*.31]];
    shape(tv,"Faceted CRT glass",bevel,.041,-w*.075,h*.55,.172,screen);
    const glow=box(tv,"Glint on convex glass",.017,h*.30,.01,-w*.305,h*.67,.217,m.silver);glow.rotation.z=-.21;
    for (const yy of [h*.36,h*.59]) disc(tv,"Channel knob",h*.072,.044,w*.353,yy,.204,m.chrome,8);
    if(antennas) for (const side of [-1,1]) {
      const arm=box(tv,"Rabbit-ear antenna",.020,.31,.020,.07+side*.10,h+.14,-.04,m.chrome);
      arm.rotation.z=-side*.45;
    }
  };
  television("Olive woodgrain television",-.24,.771,.88,.51,m.olive,m.crt2);
  television("Steel-blue television",.847,.770,1.09,.62,m.navy,m.crt);
  television("Plum portable television",.84,1.408,.72,.47,m.plum,m.crt3,true);
  sign("AS IS",.59,.15,-3.60,.888,front+.008,"#713745");
  sign("RUNS*",.56,.15,-1.20,.880,front+.008);
  sign("3 TVS",.52,.15,1.53,.883,front+.008,"#713745");
  for(const x of [-4.3,-2.15,0,2.15,4.3]) b("Flat forecourt paving joint",.022,.008,3.06,x,.005,2.75,m.base);

  return root;
}
