import * as THREE from "three";
import { PARTIAL_OCEAN_VIEW } from "../../shared/partial-ocean-view.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

/** A beachfront hotel whose brochure omits one very important word. */
export function buildPartialOceanView(recipe, textures) {
  const { lotW, lotD, lobby, wings } = PARTIAL_OCEAN_VIEW;
  const front = lobby.z + lobby.d / 2;
  const rear = lobby.z - lobby.d / 2;
  const root = new THREE.Group();
  root.userData.supportSize = [lobby.w, 9.50, 0, -2.62];
  root.userData.fitFoundation = true;

  const color = createPixelMaterial;
  const ivory = color("#fff3cb"), pearl = color("#fff9e6");
  const mint = color("#87ccbf"), jade = color("#417e7b"), dark = color("#234051");
  const pink = color("#df8598"), wine = color("#98546b"), copper = color("#d49d67");
  const glass = color("#55899d"), glint = color("#9dc5c7");
  const neon = new THREE.MeshBasicMaterial({ color:"#ffb6c2", toneMapped:false });
  const aqua = new THREE.MeshBasicMaterial({ color:"#9df4d0", toneMapped:false });
  function concrete(tint, salt) {
    const tex = createConcreteTexture(tint, (recipe.seed || 7172) + salt);
    textures.push(tex);
    return color(tex);
  }
  const blush = concrete("#f3b5b6", 1);
  const shell = concrete("#f5ddbb", 2);
  const pavement = concrete("#796d75", 3);
  const terrazzo = concrete("#c4a297", 4);
  const rooftop = concrete("#9fa7a2", 5);

  function box(w,h,d,x,y,z,mat,name) {
    const b = createWorldBox(w,h,d,mat);
    b.position.set(x,y,z);
    b.name = name || "";
    root.add(b);
    return b;
  }

  function sign(copy,w,h,x,y,z,back,ink,behind = false) {
    const board = createSignPanel(copy,w,h,{ bgColor:back,textColor:ink,depth:.09 });
    board.position.set(x,y,z);
    if (behind) board.rotation.y = Math.PI;
    root.add(board);
  }

  function cylinder(r1,r2,h,x,y,z,mat,name,sides=8) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,sides),mat);
    m.position.set(x,y,z);
    m.castShadow = m.receiveShadow = true;
    m.name = name;
    root.add(m);
    return m;
  }

  function window(x,y,z,w,h,side=1) {
    box(w+.14,h+.13,.09,x,y,z,dark,"Window frame");
    box(w,h,.034,x,y,z+side*.058,glass,"Blue window glass");
    box(.058,h,.048,x+.12,y,z+side*.076,pearl,"White divider");
    box(w+.23,.087,.23,x,y-h/2-.085,z+side*.079,ivory,"Window sill");
  }

  const pad = createGroundPad(lotW,.046,lotD,pavement,3.0);
  pad.position.y = -.013;
  pad.userData.keepPad = true;
  pad.name = "Open motor court";
  root.add(pad);
  box(14.0,.031,1.38,0,.025,front+.61,terrazzo,"Flush hotel sidewalk");
  box(2.52,.031,7.07,0,.028,6.67,terrazzo,"Clear central arrival aisle");
  for (const s of [-1,1]) {
    for (const x of [1.48,4.16,6.84,9.52]) box(.076,.018,4.25,s*x,.026,6.43,ivory,"Parking aisle line");
    for (const x of [2.82,5.5,8.18]) box(2.57,.019,.079,s*x,.027,4.34,ivory,"Parking stall stop marking");
  }
  for (const z of [4.05,5.02,5.99,6.96,7.93,8.9]) {
    box(.15,.018,.048,-1.1,.038,z,mint);
    box(.15,.018,.048,1.1,.038,z,mint);
  }

  box(lobby.w,2.91,lobby.d,0,1.455,lobby.z,blush,"Pale pink lobby");
  box(12.2,.17,7.47,0,2.88,lobby.z,ivory,"Streamline lobby cornice");
  box(10.65,6.69,6.83,0,6.24,lobby.z-.20,shell,"Recessed pastel guest tower");
  box(10.8,.17,6.98,0,9.60,lobby.z-.20,mint,"Mint main roof cap");
  box(10.86,.055,7.04,0,9.71,lobby.z-.20,pearl,"Roof cap highlight");
  box(9.73,.08,6.01,0,9.72,lobby.z-.20,rooftop,"Weathered flat roof");
  box(2.78,1.33,2.54,-.67,10.31,.13,blush,"Stepped Deco tower crown");
  box(2.92,.12,2.69,-.67,11.03,.13,ivory,"Crown cap");
  box(1.95,.37,1.7,-.67,11.20,.13,mint,"Crown upper setback");
  const guestFront = lobby.z - .20 + 6.83 / 2;
  const guestRear = lobby.z - .20 - 6.83 / 2;
  for (const [i,y] of [4.12,6.23,8.33].entries()) {
    for (const x of [-4.08,-2.37,2.24,3.95]) window(x,y,guestFront+.044,1.22,1.04);
    for (const s of [-1,1]) {
      const xx=s*5.37;
      for (const z of [-2.87,-.48]) {
        box(.085,1.10,1.68,xx,y,z,dark,"Side room casement");
        box(.044,.92,1.51,xx+s*.052,y,z,glass,"Side room glass");
        box(.055,.92,.071,xx+s*.079,y,z,pearl,"Side casement mullion");
      }
      box(3.48,.10,.26,s*3.17,y+.76,guestFront+.106,i%2 ? mint:pink,"Colored eyebrow cornice");
    }
  }
  for (const y of [3.06,5.12,7.22,9.42]) {
    box(10.76,.105,.143,0,y,guestFront+.090,ivory,"Horizontal Deco ribbon");
    for (const s of [-1,1]) box(.14,.10,6.47,s*5.357,y,-1.50,ivory,"Side wraparound speed line");
  }

  // The pale fin gives the tower its readable Deco silhouette.
  box(1.70,6.42,.53,-.69,6.56,guestFront+.20,blush,"Vertical sign tower");
  for (const [i,x] of [-1.36,-1.11,-.86,-.61,-.36,-.11].entries()) {
    const height = 6.00 + ((i===0||i===5) ? -.24 : .11);
    box(.077,height,.088,x,6.53,guestFront+.51,i%2?pink:ivory,"Stepped vertical flute");
  }
  box(1.16,1.22,.10,-.69,9.25,guestFront+.55,dark,"Sunrise emblem backing");
  cylinder(.44,.44,.072,-.69,9.38,guestFront+.651,copper,"Sunrise disc",12).rotation.x = Math.PI/2;
  for (const [k,w] of [1.12,.97,.72].entries()) box(w,.053,.048,-.69,9.26-k*.114,guestFront+.714,mint,"Sunset wave");
  for (const x of [-1.62,.24]) {
    box(.083,6.05,.087,x,6.49,guestFront+.429,neon,"Pink neon fin edge");
  }

  box(8.44,1.45,.22,0,2.92,front+.11,dark,"Double-line hotel marquee");
  box(8.52,.085,.25,0,3.68,front+.12,neon,"Marquee crown light");
  box(8.52,.075,.25,0,2.18,front+.12,aqua,"Marquee foot light");
  sign("THE PARTIAL",7.85,.54,0,3.26,front+.263,"#283c50","#fff6db");
  sign("OCEAN VIEW",7.85,.67,0,2.62,front+.266,"#283c50","#facdbc");
  box(8.34,.14,1.39,0,2.11,front+.61,ivory,"Flat entrance canopy");
  box(8.40,.069,1.46,0,2.012,front+.61,mint,"Rounded mint canopy trim");
  box(2.40,1.98,.10,0,1.018,front+.082,dark,"Lobby double door frame");
  for (const s of [-1,1]) {
    box(1.08,1.69,.055,s*.56,1.02,front+.153,glass,"Lobby double door glass");
    box(.83,.066,.075,s*.56,1.01,front+.201,pearl,"Transom stripe");
    box(.15,.058,.092,s*.25,.92,front+.235,copper,"Brass lobby pull");
    window(s*4.37,1.23,front+.092,2.08,1.19);
    const x=s*2.64;
    box(.34,.52,.33,x,1.44,front+.172,wine,"Lobby wall lamp mount");
    box(.20,.37,.24,x,1.44,front+.354,aqua,"Lobby lantern");
  }

  // Chunky blank hotel service wings obscure both lower gallery levels.
  for (const wing of wings) {
    const wingRear = wing.z-wing.d/2;
    box(wing.w,wing.h,wing.d,wing.x,wing.h/2,wing.z,blush,"View-blocking service wing");
    box(wing.w+.17,.13,wing.d+.14,wing.x,wing.h+.055,wing.z,ivory,"Service wing cap");
    for (const dy of [2.9,4.75,6.43]) {
      box(wing.w+.03,.093,.094,wing.x,dy,wingRear-.041,pink,"Blind wall course");
    }
    for (const dx of [-.99,-.64,.67,1.02])
      box(.087,wing.h-1.75,.087,wing.x+dx,1.02+(wing.h-1.75)/2,wingRear-.048,wine,"Blind exterior flute");
  }

  // Lower terraces are bookended by those walls and close onto opaque
  // advertising baffles. Only the high right terrace projects past the wing.
  for (const y of [3.38,5.53,7.61]) {
    window(0,y+.66,guestRear-.041,2.09,1.23,-1);
    box(4.36,.13,1.20,0,y,rear-.64,ivory,"Recessed gallery balcony");
    box(4.18,1.69,.12,0,y+.91,rear-1.22,jade,"Full-height opaque gallery view screen");
    for (const v of [.45,.83,1.23]) box(4.16,.059,.048,0,y+v,rear-1.30,mint,"Blind gallery louver");
    box(4.26,.086,.14,0,y+1.78,rear-1.23,pearl,"Gallery cap");
  }
  box(3.24,.22,2.83,4.01,8.46,-6.39,ivory,"Only ocean-view balcony deck");
  box(3.25,.088,2.77,4.01,8.60,-6.39,terrazzo,"Terrazzo ocean-view deck");
  box(2.10,1.32,.09,4.0,9.29,guestRear-.044,dark,"Ocean room glazed door frame");
  box(1.91,1.14,.041,4.0,9.29,guestRear-.110,glint,"Ocean room glazed door");
  box(.073,1.17,.071,4.0,9.29,guestRear-.150,pearl,"Ocean room mullion");
  for (const z of [-7.79,-6.98,-6.16]) for (const x of [2.43,5.59])
    box(.075,.70,.075,x,8.99,z,jade,"Open View rail stanchion");
  for (const y of [8.77,9.05,9.33]) {
    box(3.22,.061,.062,4.01,y,-7.79,jade,"Open rear view rail");
    for (const x of [2.43,5.59]) box(.063,.061,2.20,x,y,-6.71,jade,"Open side view rail");
  }
  box(.51,.089,.69,4.67,8.87,-7.21,ivory,"Ocean balcony deckchair");
  box(.51,.44,.087,4.67,9.04,-7.01,pink,"Ocean balcony chair cushion").rotation.x=.22;
  cylinder(.12,.10,.26,3.25,8.75,-7.26,pink,"Ocean balcony planter");
  sign("1 OCEAN VIEW",3.58,.44,4.01,8.39,-7.86,"#255a5a","#fff6d5",true);
  sign("WALL VIEW",3.49,.37,0,3.00,rear-1.25,"#7a4b67","#fff4de",true);

  for (const x of [-6.48,6.48]) {
    box(.80,.37,.81,x,.21,2.74,ivory,"Lobby planter");
    cylinder(.40,.53,.43,x,.57,2.74,jade,"Planter topiary",7);
  }
  return root;
}
