import * as THREE from "three";
import { createGroundPad } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import { createGlowMaterial } from "../props.js";
import { createSignPanel } from "../world-sign.js";

/**
 * Ocean View: a little municipal tide observatory turned into a very assured
 * seaside bath hotel. A tide dial occupies the old lantern tower; down in the
 * pool court the management guarantees high tide. Front of the hotel is +Z.
 */
export function buildOceanPolish(recipe, _textures) {
  const root = new THREE.Group();
  root.userData.supportSize = [8.6, 4.8];

  // A low chroma stone field, dark recesses, a readable oxidised-copper
  // silhouette, and restrained vermilion. The two facade paints still inherit
  // a little of the map's placement palette without recolouring the badges.
  const tone = (base, picked, weight) => new THREE.Color(base).lerp(new THREE.Color(picked || base), weight);
  const ivory = "#f9e9ca", limestone = tone("#e6c9a8", recipe.palette?.wall, .12);
  const salmon = tone("#d77f65", recipe.palette?.roofTrim, .10);
  const clay = "#995b4f", sea = "#478b86", mint = "#9ecdc0";
  const dark = "#253e4b", forest = "#34585c", glass = "#648c99";
  const brass = "#d7a666", brick = "#b56f56", chalk = "#fdf2d9";
  const deck = "#ceb9a4", roof = "#888777";
  const painted = createPixelMaterial("#ffffff", { vertexColors: true });
  const lamp = createGlowMaterial("#ffe4a0", { emissive: "#ffb750", intensity: .80 });
  const litPane = createGlowMaterial(glass, { emissive: "#ffcc8d", intensity: .68 });
  const darkPane = createPixelMaterial(glass);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylinders = new Map();
  const buckets = new Map();
  const transform = new THREE.Matrix4(), rotation = new THREE.Quaternion();
  const normalMatrix = new THREE.Matrix3(), out = new THREE.Vector3();
  const p = new THREE.Vector3(), size = new THREE.Vector3(), eul = new THREE.Euler();
  const paintCache = new Map();

  // Like a model kit: stamp painted faces directly into a small number of
  // buffers. Hundreds of mullions do not become hundreds of draw calls. The
  // pad, lettering and dusk-responsive glass keep their own rendering state.
  function stamp(geo, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0, material = painted) {
    let b = buckets.get(material);
    if (!b) {
      b = { pos: [], normal: [], color: [], index: [] };
      buckets.set(material, b);
    }
    let ink = paintCache.get(color);
    if (!ink) { ink = new THREE.Color(color); paintCache.set(color, ink); }
    transform.compose(p.set(x,y,z), rotation.setFromEuler(eul.set(rx,ry,rz)), size.set(sx,sy,sz));
    normalMatrix.getNormalMatrix(transform);
    const verts = geo.attributes.position, norms = geo.attributes.normal, base = b.pos.length / 3;
    for (let i = 0; i < verts.count; i++) {
      out.fromBufferAttribute(verts,i).applyMatrix4(transform);
      b.pos.push(out.x,out.y,out.z);
      out.fromBufferAttribute(norms,i).applyNormalMatrix(normalMatrix);
      b.normal.push(out.x,out.y,out.z);
      if (material === painted) b.color.push(ink.r,ink.g,ink.b);
    }
    const indices = geo.index;
    for (let i = 0; i < (indices ? indices.count : verts.count); i++)
      b.index.push(base + (indices ? indices.getX(i) : i));
  }
  function box(x,y,z,w,h,d,color,rx=0,ry=0,rz=0,material=painted) {
    stamp(boxGeo,x,y,z,w,h,d,color,rx,ry,rz,material);
  }
  function cyl(x,y,z,top,bottom,h,color,sides=12,rx=0,ry=0,rz=0,material=painted) {
    const key = [top,bottom,h,sides].join("/");
    let g = cylinders.get(key);
    if (!g) { g = new THREE.CylinderGeometry(top,bottom,h,sides); cylinders.set(key,g); }
    stamp(g,x,y,z,1,1,1,color,rx,ry,rz,material);
  }
  function sign(text,w,h,x,y,z,bg,ink,ry=0) {
    const mesh = createSignPanel(text,w,h,{bgColor:bg,textColor:ink,depth:.052});
    mesh.name = text;
    mesh.position.set(x,y,z); mesh.rotation.y = ry;
    root.add(mesh);
  }

  // A solid chamfered horizontal plate, used for the wrap-around porches,
  // clock setbacks and pool. Not a stack of intersecting coplanar boxes.
  function plate(x,y,z,w,d,h,chamfer,color) {
    const a = w/2, b = d/2, k = Math.min(a*.8,b*.8,chamfer);
    const ring = [[-a+k,-b],[a-k,-b],[a,-b+k],[a,b-k],[a-k,b],[-a+k,b],[-a,b-k],[-a,-b+k]];
    const shape = new THREE.Shape(ring.map(([px,pz]) => new THREE.Vector2(px,-pz)));
    const g = new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,steps:1,curveSegments:1});
    stamp(g,x,y-h/2,z,1,1,1,color,-Math.PI/2);
    g.dispose();
  }

  // Rectangle local to a wall. u is horizontal on the facade and "out" is
  // the distance from it: a single window design works on all four fronts.
  function wallBox(cx,cz,angle,u,y,out,w,h,d,color,mat=painted) {
    const s=Math.sin(angle), c=Math.cos(angle);
    box(cx+c*u+s*out,y,cz-s*u+c*out,w,h,d,color,0,angle,0,mat);
  }
  function window(cx,cz,angle,u,y,w,h,n) {
    const B=(du,dy,out,bw,bh,bd,col,mat)=>wallBox(cx,cz,angle,u+du,y+dy,out,bw,bh,bd,col,mat);
    B(0,0,.023,w+.13,h+.13,.050,dark);
    B(0,0,.058,w,h,.034,glass,n%4===0?litPane:darkPane);
    B(-w*.22,.08,.084,w*.22,h*.73,.019,n%3===0?"#c59b83":"#88a0a3");
    B(.035,0,.090,.062,h,.032,ivory);
    B(0,-h/2-.080,.090,w+.26,.10,.24,ivory);
    B(0,h/2+.085,.075,w+.19,.085,.20,clay);
  }

  const pad = createGroundPad(14.6,.12,9.9,createPixelMaterial("#c6ad96"));
  pad.position.set(0,-.06,1.75); root.add(pad);

  // Low, cool base; stepping the real wall back leaves a shaded lobby under
  // the marquee. The pool never blocks the dry route to the front door.
  plate(0,.12,0,8.6,4.8,.24,.28,forest);
  box(0,1.01,-.39,8.5,1.60,3.99,salmon);
  for (const side of [-1,1]) {
    box(side*2.91,1.02,1.77,2.57,1.62,1.08,salmon);
    wallBox(0,2.31,0,side*2.9,1.03,.038,2.09,1.22,.07,dark);
    wallBox(0,2.31,0,side*2.9,1.03,.084,1.9,1.00,.035,glass,litPane);
    for(const off of [-.34,.35]) wallBox(0,2.31,0,side*2.9+off,1.03,.109,.055,1.03,.035,ivory);
  }
  box(0,.99,1.67,2.34,1.52,.12,dark);
  for(const side of [-1,1]) {
    box(side*.505,1.00,1.748,.89,1.30,.055,glass,0,0,0,litPane);
    box(side*.12,.85,1.80,.052,.27,.062,brass);
    box(side*1.38,1.10,2.19,.16,1.68,.22,forest);
    cyl(side*1.39,1.51,2.39,.09,.09,.23,ivory,8,0,0,0,lamp);
  }
  plate(0,1.82,.00,8.76,4.96,.18,.34,ivory);
  plate(0,1.94,-.01,8.71,4.91,.068,.32,sea);
  plate(0,1.77,2.54,3.33,1.78,.16,.37,dark);
  plate(0,1.89,2.54,3.48,1.85,.12,.39,ivory);
  box(0,2.19,3.26,3.39,.52,.155,forest);
  sign("OCEAN VIEW",3.21,.425,0,2.20,3.368,"#273e4b","#fff0bd");
  box(0,2.49,3.30,3.46,.057,.16,brass);
  for(const s of [-1,1]) cyl(s*1.35,.88,3.12,.082,.093,1.7,forest,8);
  plate(0,.036,3.18,2.08,2.79,.071,.19,deck);
  for (const x of [-.90,.90]) box(x,.082,3.18,.055,.014,2.50,brick);

  // Two different wings rather than a single six-window block. The bathing
  // galleries on the east have through-cut arches, shadowed loggias and an
  // exposed terrace; the west wing carries the quieter, paired guest rooms.
  box(-2.45,4.11,-.20,3.52,4.34,4.02,limestone);
  plate(-2.45,6.31,-.20,3.66,4.17,.20,.15,ivory);
  plate(-2.45,6.44,-.20,3.60,4.11,.08,.14,sea);
  for(const [row,y] of [2.70,4.10,5.49].entries()) {
    for (const [col,x] of [-3.25,-1.66].entries()) {
      window(0,1.81,0,x,y,.92,.92,row+col);
      window(0,-2.21,Math.PI,-x,y,.92,.80,row+col+1);
    }
    for (const [col,z] of [-1.18,.72].entries()) window(-4.21,0,-Math.PI/2,z,y,.88,.84,row+col);
    box(-2.45,y+.59,1.85,3.52,.065,.15,sea);
  }

  box(2.49,3.40,-.61,3.45,2.86,3.21,limestone);
  for(const [i,y] of [2.64,4.02].entries()) {
    box(2.49,y,1.024,3.30,1.11,.078,forest);
    for (const x of [1.49,2.58,3.55]) {
      box(x,y+.02,1.082,.71,.96,.045,glass,0,0,0,(i+(x>2?1:0))%2?darkPane:litPane);
      box(x,y+.02,1.112,.043,.96,.038,mint);
    }
    plate(2.48,y-.64,-.14,3.58,4.25,.15,.15,ivory);
    // Carve two round arcade apertures out of one spandrel.
    const width=3.41,h=1.31,r=.68,centers=[-.82,.82], spring=.48;
    const sh=new THREE.Shape();
    sh.moveTo(-width/2,0);
    for (const cx of centers) {
      sh.lineTo(cx-r,0); sh.lineTo(cx-r,spring);
      sh.absarc(cx,spring,r,Math.PI,0,true);
      sh.lineTo(cx+r,0);
    }
    sh.lineTo(width/2,0); sh.lineTo(width/2,h); sh.lineTo(-width/2,h); sh.closePath();
    const g=new THREE.ExtrudeGeometry(sh,{depth:.165,bevelEnabled:false,curveSegments:5});
    stamp(g,2.48,y-.57,1.86,1,1,1,i?limestone:salmon);
    g.dispose();
    box(2.48,y-.28,1.95,3.43,.115,.18,sea);
    for(const z of [-1.43,.10]) window(4.215,0,Math.PI/2,-z,y,.71,.69,i);
    window(0,-2.215,Math.PI,-2.47,y,1.36,.79,i+1);
  }
  plate(2.48,4.82,-.13,3.58,4.27,.18,.14,ivory);
  // Roof-top solarium, set back so the airy gallery reads from the road.
  box(2.50,5.07,-1.81,3.13,.39,.13,sea);
  box(4.07,5.11,-.22,.13,.42,3.18,sea);
  for(const x of [1.03,2.34,3.98]) box(x,5.12,1.68,.085,.48,.08,forest);
  box(2.50,5.36,1.68,3.04,.07,.08,ivory);
  for(const xx of [1.77,3.14]) {
    box(xx,4.99,.14,.55,.14,.88,brick);
    box(xx,5.22,-.24,.55,.43,.11,salmon,-.27);
  }

  // The former observatory is the anchor of the whole silhouette. Its clock is
  // a material-and-geometry dial (not text on an atlas), readable in motion.
  plate(-.11,3.04,.00,1.82,4.56,6.08,.20,sea);
  for (const side of [-1,1]) {
    box(-.11+side*.79,4.13,2.23,.17,4.39,.15,ivory);
    box(-.11+side*.52,4.58,2.31,.08,3.72,.10,mint);
  }
  box(-.11,4.38,2.31,.41,3.89,.12,forest);
  for (const y of [3.09,4.19,5.28]) box(-.11,y,2.389,.33,.69,.042,glass,0,0,0,litPane);
  plate(-.11,6.12,-.03,2.16,3.90,.19,.21,ivory);
  plate(-.11,6.32,-.03,1.98,3.60,.25,.20,salmon);
  plate(-.11,7.15,.05,1.81,2.13,1.49,.20,limestone);
  cyl(-.11,7.21,1.168,.66,.66,.14,forest,20,Math.PI/2);
  cyl(-.11,7.21,1.262,.553,.553,.064,brass,20,Math.PI/2);
  cyl(-.11,7.21,1.307,.468,.468,.045,ivory,20,Math.PI/2);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    box(-.11+Math.sin(a)*.377,7.21+Math.cos(a)*.377,1.343,.047,i%3===0?.135:.078,.021,forest,0,0,-a);
  }
  // One short terracotta needle and a long seawater-blue one; permanent high tide.
  box(-.166,7.303,1.365,.07,.235,.03,brick,0,0,.54);
  box(-.017,7.342,1.380,.047,.34,.028,forest,0,0,-.61);
  cyl(-.11,7.21,1.406,.065,.065,.037,brass,8,Math.PI/2);
  plate(-.11,7.97,.04,2.19,2.31,.19,.23,sea);
  plate(-.11,8.12,.04,2.08,2.21,.105,.22,ivory);
  cyl(-.11,8.22,.04,.76,.80,.13,forest,8,0,Math.PI/8);
  cyl(-.11,8.70,.04,.73,.72,.12,forest,8,0,Math.PI/8);
  cyl(-.11,8.47,.04,.673,.702,.44,ivory,8,0,Math.PI/8,0,lamp);
  for (let i=0;i<8;i++) {
    const a=Math.PI/8+i*Math.PI/4;
    box(-.11+Math.sin(a)*.708,8.46,.04+Math.cos(a)*.708,.075,.55,.075,forest);
  }
  cyl(-.11,8.83,.04,.86,.86,.12,sea,8,0,Math.PI/8);
  cyl(-.11,9.05,.04,.18,.89,.40,sea,8,0,Math.PI/8);
  cyl(-.11,9.39,.04,.051,.073,.34,brass,8);
  // A copper pennant at the top is also legible from the back of the hotel.
  box(.035,9.48,.04,.27,.13,.044,brick);

  // Old octagonal tidal pool and striped changing cabanas. The big dark tile
  // rim and ivory coping survive the pixel pass; don't blanket the court in
  // lounge chairs, chrome railings, or palms that hide the architecture.
  plate(-3.10,.10,4.78,5.01,2.67,.17,.53,deck);
  plate(-3.10,.205,4.78,4.79,2.45,.16,.50,sea);
  plate(-3.10,.296,4.78,4.65,2.31,.082,.48,ivory);
  plate(-3.10,.346,4.78,4.34,2.01,.030,.44,"#448f9b");
  for (const [x,z,w] of [[-4.30,4.4,.67],[-3.50,4.66,.37],[-2.37,5.28,.76]]) box(x,.369,z,w,.013,.034,mint);
  for (const x of [-5.07,-4.77]) {
    box(x,.50,4.04,.044,.34,.047,brass);
    box(x,.65,3.94,.044,.053,.20,brass);
    box(x,.46,3.86,.044,.40,.047,brass);
  }
  for(let i=0;i<2;i++) {
    const cx=2.82+i*1.44;
    box(cx,.53,4.86,1.16,.91,.87,ivory);
    box(cx,.55,5.31,.71,.78,.045,forest);
    box(cx-.10,.56,5.344,.39,.73,.024,i?sea:salmon);
    for(let j=0;j<5;j++) {
      box(cx-.52+j*.26,1.064,4.83,.255,.082,1.20,j%2?ivory:(i?sea:salmon),-.14);
    }
    box(cx,.116,5.40,1.19,.11,.35,deck);
  }
  sign("HIGH TIDE GUARANTEED",2.23,.32,3.53,1.46,4.83,"#294d54","#ffdda6");
  for(const x of [2.56,4.50]) box(x,1.18,4.83,.064,.31,.075,forest);

  for(const [material,b] of buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(b.pos,3));
    geo.setAttribute("normal",new THREE.Float32BufferAttribute(b.normal,3));
    if(material===painted) geo.setAttribute("color",new THREE.Float32BufferAttribute(b.color,3));
    geo.setIndex(b.index);
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo,material);
    mesh.name = material===painted ? "Ocean View painted architecture" : "Ocean View light and glass";
    mesh.castShadow = material===painted;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  boxGeo.dispose();
  for (const geo of cylinders.values()) geo.dispose();
  return root;
}
