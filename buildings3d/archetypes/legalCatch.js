import * as THREE from "three";
import { LEGAL_CATCH } from "../../shared/legal-catch.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

/** A seafood chain that is emphatically above board. */
export function buildLegalCatch(recipe, textures) {
  const { lotW, lotD, building } = LEGAL_CATCH;
  const front = building.z + building.d / 2;
  const root = new THREE.Group();
  root.userData.supportSize = [building.w, building.d, building.x, building.z];
  root.userData.fitFoundation = true;

  const color = createPixelMaterial;
  const cream = color("#fff0d1"), wine = color("#792a3e"), red = color("#d84244");
  const coral = color("#ed6352"), scarlet = color("#b32f42"), dark = color("#153245");
  const navy = color("#224a62"), glass = color("#609eaa"), mint = color("#94ddbd");
  const gold = color("#ffc46b"), post = color("#547580"), pearl = color("#fbf6df");
  const concrete = (c, off) => {
    const texture = createConcreteTexture(c, (recipe.seed || 7150) + off);
    textures.push(texture);
    return color(texture);
  };
  const stucco = concrete("#efd1ab", 1);
  const asphalt = concrete("#686d70", 2);
  const pavers = concrete("#a89b83", 3);

  function box(w,h,d,x,y,z,material,name) {
    const mesh = createWorldBox(w,h,d,material);
    mesh.position.set(x,y,z);
    mesh.name = name || "";
    root.add(mesh);
    return mesh;
  }
  function sign(copy,w,h,x,y,z,bg,fg) {
    const node = createSignPanel(copy,w,h,{ bgColor:bg,textColor:fg,depth:.08 });
    node.position.set(x,y,z);
    root.add(node);
    return node;
  }
  function ico(x,y,z,w,h,d,material,name,detail=0) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1,detail),material);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = name;
    root.add(mesh);
    return mesh;
  }
  function extrude(points, z, depth, mat, name) {
    const shape = new THREE.Shape();
    for (const [i,[x,y]] of points.entries()) {
      if (i === 0) shape.moveTo(x,y); else shape.lineTo(x,y);
    }
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{ depth,bevelEnabled:false }),mat);
    mesh.position.z = z;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = name;
    root.add(mesh);
    return mesh;
  }
  function bar(a,b,width,depth,material,name) {
    const [x,y,z] = a;
    const [x1,y1,z1] = b;
    const lean = Math.atan2(y1-y,x1-x);
    const mesh = box(Math.hypot(x1-x,y1-y),width,depth,(x1+x)/2,(y1+y)/2,(z1+z)/2,material,name);
    mesh.rotation.z = lean;
    return mesh;
  }

  const pad = createGroundPad(lotW,.044,lotD,asphalt,3.1);
  pad.position.y = -.013;
  pad.userData.keepPad = true;
  pad.name = "Legal Catch open parking apron";
  root.add(pad);
  box(14.1,.026,1.4,0,.026,front+.58,pavers,"Level sidewalk");
  box(2.78,.026,6.8,0,.027,5.72,pavers,"Central accessible walk-up");
  for (const side of [-1,1]) {
    for (const d of [1.65,4.18,6.71,9.24]) box(.075,.02,3.27,side*d,.03,6.75,cream,"Parking stall edge");
    for (const d of [2.94,5.47,8.0]) box(1.69,.015,.076,side*d,.03,5.14,cream,"Parking stall end");
    box(.07,.019,4.76,side*1.36,.044,6.5,gold,"Walk boundary line");
  }

  box(building.w,3.44,building.d,0,1.72,building.z,stucco,"Main seafood restaurant");
  box(14.03,.26,8.19,0,3.41,building.z,navy,"Deep blue fascia");
  box(14.16,.13,8.29,0,3.61,building.z,cream,"Continuous pale roof cap");
  box(8.86,.45,4.42,0,3.72,building.z+.66,navy,"Stepped central parapet");
  box(9.08,.12,4.53,0,4.0,building.z+.66,cream,"Central parapet cap");
  box(13.55,.22,.11,0,.34,front+.045,coral,"Coral front skirting");
  const frontSign = front+.21;
  box(9.88,1.01,.18,0,3.45,front+.10,cream,"Ivory marquee frame");
  sign("THE LEGAL CATCH",9.61,.89,0,3.46,frontSign,"#173950","#fff4da");
  for (const s of [-1,1]) {
    box(1.84,.105,.09,s*5.91,3.42,front+.185,coral,"Fascia stripe");
    box(1.88,.047,.085,s*5.91,3.57,front+.185,mint,"Fascia highlight");
  }
  box(2.33,2.46,.1,0,1.32,front+.055,dark,"Front doorway frame");
  for (const s of [-1,1]) {
    box(.96,2.25,.055,s*.514,1.27,front+.13,navy,"Double door painted frame");
    box(.76,1.38,.032,s*.514,1.52,front+.172,glass,"Double door glass");
    box(.65,.065,.032,s*.52,1.45,front+.197,cream);
    box(.19,.05,.064,s*.17,1.18,front+.21,gold,"Brass door pull");
    box(.19,2.44,.16,s*1.275,1.22,front+.121,coral,"Entry casing");
  }
  box(2.75,.115,1.1,0,2.62,front+.51,navy,"Overdoor shade");
  box(2.73,.072,1.12,0,2.56,front+.51,mint,"Overdoor stripe");

  // Dining windows flank the open approach; furnishings stay at the facade.
  for (const s of [-1,1]) {
    const x = s*4.25;
    box(4.76,1.64,.09,x,1.55,front+.065,navy,"Dining window casing");
    box(4.56,1.43,.033,x,1.55,front+.121,glass,"Dining window");
    for (const d of [-1.52,0,1.52]) box(.083,1.47,.049,x+d,1.55,front+.15,cream);
    box(4.62,.072,.052,x,1.29,front+.151,cream);
    box(4.82,.13,.22,x,.72,front+.17,coral,"Coral windowsill");
    for (let i=0;i<14;i++) {
      box(.344,.074,.84,x+(i-6.5)*.356,2.53,front+.38,i%2?navy:cream,"Striped window awning").rotation.x=.19;
    }
  }
  sign("ALL FISH ACCOUNTED FOR",4.71,.53,4.23,.84,front+.291,"#33454a","#fff1b1");
  sign("DAILY SPECIALS",3.55,.35,4.23,.40,front+.244,"#782a40","#fff4dc");
  sign("FRESH SEAFOOD",4.02,.51,-4.32,1.48,front+.219,"#8c3547","#fff1db");
  for (const x of [-6.57,6.57]) {
    box(.36,.50,.34,x,.26,front+.36,navy,"Sconces and doorway sign supports");
    box(.24,.058,.22,x,.526,front+.39,mint);
  }
  for (const side of [-1,1]) {
    const z = building.z+.98;
    box(.135,1.53,2.64,side*6.82,1.71,z,navy,"Side window trim");
    box(.102,1.32,2.44,side*6.90,1.71,z,glass,"Side window");
    for (const dz of [-.75,0,.75]) box(.12,1.4,.094,side*6.96,1.71,z+dz,cream);
  }
  box(2.7,.4,1.6,-4.12,3.79,-4.87,post,"Roof ventilation housing");
  for (let i=0;i<5;i++) box(2.36,.06,.072,-4.12,3.67+i*.072,-4.02,navy,"Roof vent slat");

  // Lobster perched above the fascia. The angular claws are open silhouette
  // shapes, the tux-shirt corners and tie are physical geometry, not decals.
  const lipZ = 1.72;
  const y = 5.23;
  box(3.95,.19,.68,0,4.0,lipZ-.55,navy,"Mascot pedestal");
  for (const s of [-1,1]) box(.21,1.28,.38,s*1.14,4.48,lipZ-.53,navy,"Mascot mounting bracket");
  ico(0,y,lipZ,1.06,1.07,.36,red,"Lobster carapace",1);
  ico(0,y+.09,lipZ+.156,.90,.94,.24,coral,"Front shell plate",1);
  for (let i=0;i<3;i++) ico(0,4.53-i*.186,lipZ-.075,.65-i*.10,.34,.24,scarlet,"Lobster tail segment");
  for (const s of [-1,1]) {
    const mirror = ps => ps.map(([x,v])=>[s*x,v]);
    extrude(mirror([[.0,4.02],[.44,4.1],[.79,4.0],[.78,3.90],[.45,3.86]]),lipZ-.12,.26,red,"Lobster fan tail");
    const elbow = [s*1.39,5.10,lipZ+.03], wrist = [s*1.88,5.62,lipZ+.045];
    bar([s*.70,4.90,lipZ+.03],elbow,.42,.31,scarlet,"Lobster arm");
    bar(elbow,wrist,.41,.35,red,"Lobster forearm");
    ico(s*1.57,5.30,lipZ+.095,.30,.29,.23,coral,"Lobster elbow",0);
    extrude(mirror([[1.67,5.46],[2.22,5.37],[2.67,5.59],[2.82,6.01],[2.70,6.56],[2.37,6.84],
       [2.40,6.38],[2.27,6.05],[2.09,6.01],[1.92,6.20],[1.80,6.61],[1.56,6.47],[1.50,6.07],[1.51,5.74]]),
      lipZ-.13,.47,scarlet,"Open pincer silhouette");
    extrude(mirror([[1.78,5.59],[2.16,5.54],[2.55,5.74],[2.68,6.09],[2.58,6.51],[2.46,6.59],
       [2.47,6.26],[2.31,5.98],[2.09,5.93],[1.86,6.11],[1.71,6.42],[1.62,6.26],[1.66,5.88]]),
      lipZ+.346,.05,red,"Pincer front shell");
    for (let i=0;i<3;i++) {
      const v = 4.82-i*.215;
      bar([s*.53,v,lipZ+.09],[s*(.97-i*.08),v-.18,lipZ+.09],.088,.15,scarlet,"Small lobster legs");
      bar([s*(.97-i*.08),v-.18,lipZ+.09],[s*(1.17-i*.08),v-.33,lipZ+.09],.06,.12,red,"Bent lobster leg tips");
    }
    const start=[s*.29,6.03,lipZ+.16], bend=[s*.48,6.51,lipZ+.16], end=[s*.97,6.90,lipZ+.16];
    bar(start,bend,.075,.13,scarlet,"Lobster antenna");
    bar(bend,end,.059,.085,scarlet,"Lobster antenna tip");
    ico(s*.43,5.72,lipZ+.373,.235,.282,.154,pearl,"Mascot eye",1);
    ico(s*.40,5.70,lipZ+.504,.103,.141,.052,dark,"Mascot eye pupil",0);
    ico(s*.37,5.754,lipZ+.552,.034,.045,.021,pearl,"Eye sparkle");
    box(.37,.079,.095,s*.44,5.99,lipZ+.462,wine,"Quizzical brow").rotation.z=s*.15;
    extrude(mirror([[.06,5.07],[.55,5.18],[.41,4.77]]),lipZ+.45,.066,cream,"White collar point");
  }
  extrude([[-.43,5.37],[-.20,5.22],[.21,5.22],[.43,5.37],[.16,5.32],[-.17,5.32]],lipZ+.461,.045,wine,"Lobster grin");
  extrude([[0,5.12],[.154,5.02],[0,4.87],[-.154,5.02]],lipZ+.533,.087,navy,"Necktie knot");
  extrude([[-.065,4.94],[.061,4.94],[.23,4.43],[.0,4.22],[-.22,4.43]],lipZ+.522,.084,navy,"Lobster necktie");
  for (const yy of [4.50,4.66,4.80]) box(.20,.044,.033,0,yy,lipZ+.618,mint,"Diagonal tie stripe").rotation.z=.52;
  return root;
}
