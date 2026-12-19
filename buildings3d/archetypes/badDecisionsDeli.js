import * as THREE from "three";
import { BAD_DECISIONS_DELI } from "../../shared/bad-decisions-deli.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

/** A sandwich shop installed in a retired corner bank. */
export function buildBadDecisionsDeli(recipe, textures) {
  const { lotW, lotD, building: b, pickup } = BAD_DECISIONS_DELI;
  const front = b.z + b.d / 2, side = b.x + b.w / 2;
  const root = new THREE.Group();
  root.userData.fitFoundation = true;
  root.userData.supportSize = [b.w, b.d, b.x, b.z];
  const mat = createPixelMaterial;
  const stone = mat("#d9c6a7"), cream = mat("#fff0c9"), mortar = mat("#b3a58b");
  const teal = mat("#126c69"), dark = mat("#203a42"), bronze = mat("#927245"), gold = mat("#eac168");
  const glass = mat("#586f79"), windowLight = mat("#e9b477"), salmon = mat("#fa6276"), crust = mat("#c78133");
  const bun = mat("#f5b75a"), lettuce = mat("#63a754"), tomato = mat("#f35d53"), meat = mat("#a1463e");
  const mintNeon = new THREE.MeshLambertMaterial({color:"#80ffd6",emissive:"#37fcad",emissiveIntensity:.9});
  const salmonNeon = new THREE.MeshLambertMaterial({color:"#ff8bab",emissive:"#ff588f",emissiveIntensity:1});
  const bunNeon = new THREE.MeshLambertMaterial({color:"#ffcf7c",emissive:"#ce741e",emissiveIntensity:.46});

  function box(w,h,d,x,y,z,material,name) {
    const m = createWorldBox(w,h,d,material);
    m.position.set(x,y,z);
    m.name = name || "";
    root.add(m);
    return m;
  }
  function sign(copy,w,h,x,y,z,bg,fg,heading=0) {
    const node = createSignPanel(copy,w,h,{bgColor:bg,textColor:fg,depth:.065});
    node.position.set(x,y,z);
    node.rotation.y = heading;
    root.add(node);
    return node;
  }
  function silhouette(points,x,y,z,depth,material,name) {
    const s = new THREE.Shape();
    points.forEach(([u,v],i) => i ? s.lineTo(u,v) : s.moveTo(u,v));
    s.closePath();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false}),material);
    m.position.set(x,y,z);
    m.castShadow = m.receiveShadow = true;
    m.name=name;
    root.add(m);
    return m;
  }
  const driveArrow = new THREE.Shape();
  [[-.58,-.066],[.11,-.066],[.11,-.235],[.59,0],[.11,.235],[.11,.066],[-.58,.066]].forEach(([x,y], i) =>
    i ? driveArrow.lineTo(x,y) : driveArrow.moveTo(x,y));
  driveArrow.closePath();
  const arrowGeo = new THREE.ShapeGeometry(driveArrow);
  arrowGeo.rotateX(-Math.PI / 2);

  const asphaltTexture = createConcreteTexture("#676971", (recipe.seed || 7131) + 2);
  textures.push(asphaltTexture);
  const pad = createGroundPad(lotW,.046,lotD,mat(asphaltTexture),3.1);
  pad.position.y=-.014;
  pad.userData.keepPad = true;
  pad.name="Shared level forecourt and drive-up loop";
  root.add(pad);
  box(12.01,.028,1.2,b.x,.019,front+.56,mortar,"Level facade sidewalk");
  box(2.12,.023,5.94,b.x,.020,5.95,mortar,"Entrance walk");
  for (const lane of [[-7.88,-5.44,-3.00],[-.62,1.82,4.26]]) {
    for (const x of lane) box(.068,.012,3.48,x,.019,6.51,cream,"Marked parking stall");
    box(lane[2]-lane[0],.012,.075,(lane[2]+lane[0])/2,.020,4.78,cream,"Stall end marking");
  }
  for (const [x,z,a] of [[pickup.laneX,6.9,Math.PI/2],[pickup.laneX,-4,Math.PI/2],[1,-8.15,Math.PI],[-10.15,-3.1,-Math.PI/2],[-10.15,7,-Math.PI/2]]) {
    const arrow = new THREE.Mesh(arrowGeo,cream);
    arrow.position.set(x,.026,z);
    arrow.rotation.y = a;
    arrow.name = "Painted lane arrow";
    root.add(arrow);
  }

  box(b.w,3.55,b.d,b.x,1.775,b.z,stone,"Former bank body");
  box(b.w+.17,.58,b.d+.15,b.x,.315,b.z,mortar,"Bank's low stone plinth");
  box(b.w+.28,.23,b.d+.26,b.x,3.43,b.z,cream,"Neoclassical cornice");
  box(b.w+.42,.17,b.d+.40,b.x,3.61,b.z,mortar,"Deep cornice shadow band");
  box(b.w+.43,.12,b.d+.41,b.x,3.76,b.z,cream,"Pale coping");
  box(6.82,.61,2.12,b.x,3.82,front-.84,stone,"Raised stepped bank parapet");
  box(7.06,.13,2.23,b.x,4.17,front-.84,cream);
  box(1.42,.19,1.05,b.x-4.7,3.83,b.z-2.49,bronze,"Rooftop vent foot");
  box(1.27,.57,.91,b.x-4.7,4.16,b.z-2.49,dark,"Rooftop service vent");
  for (let k=0;k<4;k++) box(.86,.050,.04,b.x-4.7,3.93+k*.12,b.z-1.99,mortar,"Vent louver");

  for (const x of [-7.41,-4.67,1.07,3.81]) {
    box(.45,2.59,.33,x,1.63,front+.08,cream,"Bank stone pilaster");
    box(.66,.25,.42,x,.48,front+.12,mortar,"Pilaster base");
    box(.66,.23,.42,x,2.99,front+.12,cream,"Pilaster cap");
    box(.047,2.31,.345,x-.10,1.70,front+.084,stone,"Pilaster flute");
    box(.047,2.31,.345,x+.10,1.70,front+.084,stone,"Pilaster flute");
  }
  for (const x of [-6.03,2.43]) {
    box(1.94,1.88,.11,x,1.55,front+.06,bronze,"Retained brass teller-window frame");
    box(1.72,1.67,.075,x,1.55,front+.13,glass,"Tall storefront window");
    box(1.60,.49,.07,x,1.04,front+.17,windowLight,"Warm interior suggestion");
    for (const dx of [-.49,0,.49]) box(.065,1.70,.09,x+dx,1.55,front+.18,bronze);
    box(1.73,.064,.090,x,1.68,front+.18,bronze);
    box(.72,.08,.08,x+.22,1.18,front+.20,salmon,"Menu stripe");
  }
  const arch = [[-1.44,0],[1.44,0],[1.44,1.77],[1.27,2.24],[.80,2.56],[0,2.70],[-.80,2.56],[-1.27,2.24],[-1.44,1.77]];
  silhouette(arch,b.x,.16,front+.02,.12,bronze,"Arched bank entrance frame");
  silhouette(arch.map(([x,y])=>[x*.85,y*.93]),b.x,.18,front+.146,.027,dark,"Retained arched transom");
  box(2.13,1.66,.047,b.x,1.0,front+.199,teal,"Double deli entrance doors");
  for (const s of [-1,1]) {
    box(.82,1.1,.041,b.x+s*.51,1.20,front+.224,windowLight,"Door glass");
    box(.05,.33,.08,b.x+s*.13,.93,front+.265,gold,"Brass door pull");
  }
  box(.05,1.69,.054,b.x,1.,front+.223,bronze);
  sign("FORMERLY FIRST VICE SAVINGS",4.45,.28,b.x,2.89,front+.18,"#6c5c47","#f0d7a1");
  sign("BAD DECISIONS DELI",6.55,.73,b.x,3.66,front+.28,"#124441","#fff1bc");
  box(6.44,.06,.08,b.x,3.28,front+.293,salmonNeon,"Marquee neon slash");

  // Angular illuminated sandwich, held by its original rooftop sign stand.
  for (const s of [-1,1]) box(.10,.80,.26,b.x+s*1.63,4.28,front-.43,dark,"Sandwich sign support");
  const logoX=b.x, logoY=4.90, logoZ=front-.19;
  const sub=[[-2.68,-.26],[-2.78,.05],[-2.55,.39],[-1.99,.65],[-.77,.78],[.58,.78],[1.80,.61],[2.49,.38],[2.76,.03],[2.64,-.30],[2.12,-.48],[-1.92,-.48]];
  silhouette(sub.map(([x,y])=>[x*1.042,y*1.14]),logoX,logoY,logoZ-.05,.21,dark,"Sub sign outline");
  silhouette(sub,logoX,logoY,logoZ+.17,.08,bunNeon,"Glowing sub sign");
  silhouette([[-2.59,-.19],[-1.96,-.24],[-1.48,-.18],[-.95,-.26],[-.29,-.16],[.35,-.26],[.98,-.17],[1.5,-.24],[2.14,-.17],[2.64,-.10],[2.48,-.32],[2.09,-.41],[-2.04,-.41]],logoX,logoY,logoZ+.26,.035,crust,"Toasted lower bun edge");
  silhouette([[-2.61,-.025],[-1.96,-.074],[-1.50,.019],[-.97,-.065],[-.32,.035],[.18,-.062],[.67,.027],[1.21,-.06],[1.7,.04],[2.18,-.04],[2.63,.05],[2.64,-.12],[2.12,-.18],[1.74,-.10],[1.16,-.20],[.66,-.11],[.18,-.20],[-.32,-.11],[-1.03,-.21],[-1.47,-.12],[-1.95,-.20],[-2.59,-.16]],logoX,logoY,logoZ+.29,.04,lettuce,"Irregular lettuce layer");
  box(4.71,.073,.048,logoX,logoY+.078,logoZ+.32,meat,"Sandwich filling");
  for (const x of [-1.74,-.71,.40,1.55]) {
    box(.57,.10,.05,logoX+x,logoY+.13,logoZ+.35,tomato,"Tomato slice");
    box(.12,.22,.042,logoX+x,logoY+.47-Math.abs(x)*.056,logoZ+.27,bun).rotation.z=-.60;
  }
  const line = (a,b,w,material) => {
    const [x,y]=a,[u,v]=b;
    const tube=box(Math.hypot(u-x,v-y),w,.051,logoX+(x+u)/2,logoY+(y+v)/2,logoZ+.322,material);
    tube.rotation.z=Math.atan2(v-y,u-x);
  };
  for(let i=0;i<sub.length;i++) line(sub[i],sub[(i+1)%sub.length],.048,i<8?salmonNeon:mintNeon);

  // The seller kept the original teller drawer; the supports stay off the drive lane.
  box(.12,1.55,2.78,side+.08,1.64,pickup.z,bronze,"Original bank teller frame");
  box(.075,1.30,2.48,side+.166,1.64,pickup.z,glass,"Drive-up sandwich window");
  box(.096,.105,2.50,side+.20,1.48,pickup.z,bronze);
  for (const s of [-1,0,1]) box(.096,1.30,.075,side+.20,1.65,pickup.z+s*.63,bronze);
  box(.49,.082,.78,side+.253,1.05,pickup.z-.21,bronze,"Original bank teller drawer");
  box(.45,.026,.58,side+.266,1.101,pickup.z-.21,dark,"Drawer slot");
  box(.72,.109,3.22,side+.33,2.44,pickup.z,teal,"Drive-up window cantilever");
  box(.74,.032,3.24,side+.34,2.50,pickup.z,mortar);
  box(.061,.041,2.92,side+.685,2.423,pickup.z,mintNeon,"Drive-up canopy glow");
  sign("DRIVE UP",2.52,.46,side+.082,2.84,pickup.z,"#194b4f","#fff5cf",Math.PI/2);
  sign("OPEN LATE",1.56,.26,side+.223,1.98,pickup.z,"#373d45","#ff95ad",Math.PI/2);
  return root;
}
