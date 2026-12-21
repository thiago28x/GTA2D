import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createPixelMaterial, createConcreteTexture } from "../textures.js";
import { createGlowMaterial } from "../props.js";
import { createSignPanel } from "../world-sign.js";

/**
 * Boulevard Pastel: the old Boulevard picture palace, let by the night.
 * The projection stair rises behind a half-sun; the original ticket window
 * is the night desk. Native units: the existing three-storey 6.4 × 4.4 hotel.
 */
export function buildBoulevardPolish(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const w = recipe.hotel?.width || 6.4, d = recipe.hotel?.depth || 4.4;
  root.userData.supportSize = [w, d];

  const paint = createPixelMaterial;
  function mineral(tint, salt) {
    const tex = createConcreteTexture(tint, (recipe.seed || 702) + salt);
    textures.push(tex);
    return paint(tex);
  }
  const custard = mineral(pal.wall, 5), pink = mineral("#d99a81", 8);
  const linen = paint("#f7e6c2"), shade = paint("#344447"), coral = paint(pal.roofTrim);
  const ruby = paint("#793e4f"), jade = paint("#447c73"), copper = paint("#ca8a57");
  const tar = mineral("#98827b", 13), pavement = mineral("#ad9890", 17);
  const glass = paint("#3f626d"), paleGlass = paint("#739691");
  const lamplit = createGlowMaterial("#6e8378", { emissive:"#ffd98a", intensity: .85 });
  const tube = createGlowMaterial("#ffe0a3", {emissive:"#ffba70",intensity:1.15});

  function box(name, x, y, z, width, height, depth, mat, rot = 0) {
    const part = createWorldBox(width, height, depth, mat);
    part.name = name;
    part.position.set(x, y, z);
    part.rotation.y = rot;
    root.add(part);
    return part;
  }
  // XZ polygon extruded upward. The chamfer runs through every layer of
  // the upper suites and the marquee, rather than being a painted edge.
  function slab(name, outline, y, height, mat) {
    const shape = new THREE.Shape();
    outline.forEach(([x,z], i) => i ? shape.lineTo(x,-z) : shape.moveTo(x,-z));
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {depth:height,bevelEnabled:false,steps:1});
    geo.rotateX(-Math.PI/2);
    const m = new THREE.Mesh(geo,mat);
    m.name = name;
    m.position.y = y;
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
  function rim(outline, scale, dx=0, dz=0) {
    return outline.map(([x,z])=>[x*scale+dx,z*scale+dz]);
  }
  function blade(name, shapeXY, z, depth, mat) {
    const shape = new THREE.Shape(shapeXY.map(([x,y])=>new THREE.Vector2(x,y)));
    const geo = new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
    const m = new THREE.Mesh(geo,mat);
    m.position.z=z;
    m.name=name;
    m.castShadow=m.receiveShadow=true;
    root.add(m);
  }
  function lettering(text, x,y,z, width,height, bg, ink, angle=0) {
    const m = createSignPanel(text,width,height,{bgColor:bg,textColor:ink,depth:.042});
    m.name=text;
    m.position.set(x,y,z);
    m.rotation.y=angle;
    root.add(m);
  }
  // A small kit in wall-local coordinates: +z points out of each wall.
  function wallBox(name,cx,y,cz,ang,x,z,width,height,depth,mat) {
    return box(name,cx+x*Math.cos(ang)+z*Math.sin(ang),y,
      cz-x*Math.sin(ang)+z*Math.cos(ang),width,height,depth,mat,ang);
  }
  function window(cx,y,cz,ang,width,lit=false) {
    const add=(name,x,dy,z,bw,bh,bd,mat)=>wallBox(name,cx,y+dy,cz,ang,x,z,bw,bh,bd,mat);
    const h=.78;
    add("Enamel casement",0,0,.022,width,h,.060,shade);
    add("Sea glass casement",-width*.19,0,.064,width*.48,h-.13,.030,lit?lamplit:glass);
    add("Curtained opening",width*.267,0,.064,width*.32,h-.13,.030,paleGlass);
    add("Cream meeting stile",width*.078,0,.087,.056,h-.095,.026,linen);
    add("Terracotta sill",0,-h*.5-.022,.095,width+.10,.061,.205,coral);
  }
  const pad = createGroundPad(w+5.5,.12,d+4.65,pavement);
  pad.position.set(0,-.06,1.53);
  root.add(pad);
  const walk = createGroundPad(w+5.5,.16,1.10,paint("#e2c6ae"));
  walk.position.set(0,-.02,d/2+2.2);
  root.add(walk);

  // The old stalls are set behind the guest wing, leaving a genuine
  // sheltered arcade; the angled ticket booth sits inside that pocket.
  const podium = [[-3.2,-2.2],[3.2,-2.2],[3.2,.9],[2.61,1.58],[-3.2,1.58]];
  const suites = [[-3.15,-2.13],[3.15,-2.13],[3.15,.91],[2.29,2.10],[-3.15,2.10]];
  slab("Glazed cinema base",podium,.02,1.57,ruby);
  slab("Buff guest wing with chamfered bay",suites,1.59,2.71,custard);
  slab("Coral string course",rim(suites,1.009),2.96,.078,coral);
  slab("Overhanging cream cornice",rim(suites,1.028),4.27,.125,linen);
  slab("Oxide parapet stripe",rim(suites,1.015),4.395,.078,coral);
  slab("Set-in warm gray roof",rim(suites,.96),4.47,.035,tar);

  for (const [i,y] of [2.26,3.63].entries()) {
    for (const [n,x] of [-.84,.40,1.63].entries()) window(x,y,2.10,0,.90,(n+i)%4===1);
    const chamferAngle = Math.atan2(1.19,.86);
    window(2.72,y,1.505,chamferAngle,1.0,i===0);
    for (const [n,z] of [-1.37,.13].entries()) window(3.15,y,z,Math.PI/2,.91,n===i);
    for (const z of [-1.43,.23]) window(-3.15,y,z,-Math.PI/2,.76);
    for (const x of [-2.19,-.39,1.69]) window(x,y,-2.13,Math.PI,1.05);
  }

  // The projection stair claims the left end, rather than coating a flat
  // box in stripes. Three staggered fins and a sunrise medallion break sky.
  box("Coral projection stair",-2.38,2.68,1.54,1.42,5.36,1.41,pink);
  box("Lower stair cornice",-2.38,5.38,1.54,1.54,.13,1.48,linen);
  for (const [i,x] of [-2.86,-2.41,-1.96].entries()) {
    const top=[5.58,5.97,5.58][i];
    box("Crown fin",x,(top+4.14)/2,1.56,.29,top-4.14,1.02,i===1?coral:pink);
    box("Fin gold crest",x,top+.034,1.56,.32,.068,1.04,copper);
  }
  // Radiating stepped brass fan: one silhouette, not a mesh per ray.
  const cx=-2.38, cy=4.55;
  const fan=[[-.46,0],[-.46,.23],[-.30,.23],[-.30,.39],[-.13,.39],[-.13,.52],
    [.13,.52],[.13,.39],[.30,.39],[.30,.23],[.46,.23],[.46,0]];
  blade("Sunburst relief",fan.map(([x,y])=>[cx+x,cy+y]),2.26,.050,copper);
  box("Sunburst horizon",cx,cy-.03,2.30,1.03,.073,.07,jade);
  for(const dx of [-.34,0,.34]) {
    box("Fluted stair cheek",cx+dx,3.39,2.285,.081,2.08,.073,dx===0?linen:coral);
  }

  // A three-tier projecting marquee. Its outer corner mirrors the
  // chamfer above and exposes a little of the warm illuminated soffit.
  const marquee=[[-3.27,1.42],[2.76,1.42],[3.38,.88],[3.38,2.04],[2.73,2.81],[-3.27,2.81]];
  slab("Marquee shadow underside",marquee,1.43,.115,ruby);
  slab("Lit gilt marquee lip",rim(marquee,1.004),1.545,.048,tube);
  slab("Enamel title band",marquee,1.593,.351,jade);
  slab("Cast cream marquee cap",rim(marquee,1.012),1.944,.10,linen);
  lettering("BOULEVARD",-.29,1.773,2.844,3.92,.281,"#315952","#ffebbf");
  const A=Math.atan2(.77,.65);
  lettering("HOTEL",3.055,1.77,2.444,.83,.222,"#315952","#ffebbf",A);
  for(const x of [-2.88,-2.59,2.11,2.40])
    box("Marquee gold rib",x,1.76,2.83,.053,.31,.04,copper);
  box("Terrazzo aisle",.12,.060,2.65,1.50,.048,2.18,linen);
  for (const side of [-1,1]) box("Brass threshold inlay",.12+side*.67,.086,2.65,.038,.012,2.14,copper);
  // Flush columns leave a person-width clear pedestrian opening.
  for (const x of [-3.015,2.59]) {
    box("Arcade pier",x,.73,2.34,.23,1.45,.27,jade);
    box("Pier shoe",x,.125,2.34,.29,.25,.32,shade);
  }
  box("Lobby recessed surround",.12,.72,1.66,1.51,1.40,.12,shade);
  for (const x of [-.21,.45]) {
    box("Hotel lobby door",x,.70,1.745,.54,1.15,.063,glass);
    box("Brass horizontal pull",x,.68,1.79,.385,.045,.044,copper);
  }
  box("Entry eyebrow",.12,1.35,1.79,1.56,.083,.28,linen);

  // An actual small octagonal ticket kiosk, with an opening and a
  // transaction ledge. This is a lobby desk masquerading as a box office.
  const booth=[[-2.52,1.50],[-1.30,1.50],[-1.30,1.99],[-1.52,2.21],[-2.30,2.21],[-2.52,1.99]];
  slab("Box office base",booth,.07,.58,jade);
  slab("Brass ticket sill",rim(booth,1.055,.10,-.10),.65,.061,copper);
  slab("Ticket booth glass",rim(booth,.98,-.04,.04),.711,.44,paleGlass);
  slab("Box office cap",booth,1.151,.080,linen);
  lettering("NIGHT DESK",-1.91,.425,2.235,.84,.215,"#315952","#ffe6b3");
  box("Ticket window opening",-1.91,.854,2.225,.60,.22,.033,shade);
  box("Brass counter tray",-1.91,.744,2.247,.47,.035,.105,copper);
  // Old bills have been replaced by the management's only attraction.
  for (const [i,x] of [1.36,2.00].entries()) {
    box("Gilt poster case",x,.81,1.638,.51,.85,.084,copper);
    box("Poster stock",x,.81,1.69,.426,.74,.040,i===0?coral:linen);
    blade("Graphic on former film poster",[[x-.15,.66],[x,.99],[x+.15,.66]],1.717,.020,i===0?linen:jade);
  }

  // Roof and service alley get an intentional but subordinate composition.
  box("Projection room",-1.75,4.78,-.62,1.76,.54,1.46,pink);
  box("Projection room coping",-1.75,5.075,-.62,1.86,.08,1.56,linen);
  for(const x of [-2.09,-1.48]) box("Former projector port",x,4.78,.12,.31,.18,.048,shade);
  box("Service loading door",1.91,.75,-2.225,.99,1.45,.070,jade);
  box("Loading door transom",1.91,1.10,-2.273,.66,.29,.039,paleGlass);
  lettering("STAGE DOOR",1.91,1.48,-2.27,1.38,.18,"#67404a","#ffedc9",Math.PI);
  box("Stage door lamp",1.12,1.28,-2.26,.16,.19,.14,tube);
  return root;
}
