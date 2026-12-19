import * as THREE from "three";
import { createWorldBox } from "./geometry.js";
import { createPixelMaterial } from "./textures.js";
import { createSignLettering, createSignPanel } from "./world-sign.js";

const art = {
  slab: "#cbb794", edge: "#a89170", grout: "#ac9a79",
  mud: "#6e5337", wet: "#584b3b", water: "#61594a", glint: "#a4a88a",
  galvanized: "#9dac9f", darkIron: "#4b6965", rust: "#a95131",
  salt: "#b78755", clean: "#cbd3b6", bronze: "#5b7773",
  teal: "#184b4a", burnt: "#965435", rubber: "#253e3e", coral: "#dc6445",
};

/** Crooked public rinse station. The footwash walk-up faces +Z. */
export function createBeachShower() {
  const g = new THREE.Group();
  g.name = "Beach Shower from Hell";
  const mats = Object.fromEntries(Object.entries(art).map(([id, color]) =>
    [id, createPixelMaterial(color, { flatShading: true })]));
  const shadow = (name, geometry, material) => {
    const m = new THREE.Mesh(geometry, mats[material]);
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const box = (name, dims, pos, material, yaw = 0) => {
    const m = createWorldBox(...dims, mats[material]);
    m.name = name;
    m.position.set(...pos); m.rotation.y = yaw;
    g.add(m); return m;
  };
  const pipe = (name, a, b, radius, material, taper = radius) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const m = shadow(name, new THREE.CylinderGeometry(taper, radius, delta.length(), 9), material);
    m.position.copy(start).addScaledVector(delta, .5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return m;
  };
  const pool = (name, corners, y, material) => {
    const p = new THREE.Shape();
    corners.forEach(([x, z], i) => i ? p.lineTo(x, -z) : p.moveTo(x, -z));
    p.closePath();
    const m = shadow(name, new THREE.ShapeGeometry(p), material);
    m.position.y = y; m.rotation.x = -Math.PI / 2; m.castShadow = false;
    return m;
  };
  const ring = (name, x, z, inner, outer, y, material, span = Math.PI * 2, offset = 0) => {
    const m = shadow(name, new THREE.RingGeometry(inner, outer, 16, 1, offset, span), material);
    m.position.set(x, y, z); m.rotation.x = -Math.PI / 2; m.castShadow = false;
  };

  // A thinning apron leaves the actual walk-up open, including through the puddle.
  pool("Flush broken concrete apron", [
    [-1.97,-1.40],[1.6,-1.51],[1.86,-1.28],[1.91,.88],[1.63,1.53],
    [.44,1.69],[-.82,1.52],[-1.79,1.70],[-2.00,1.32],
  ], .016, "slab");
  pool("Eroded edge", [[-1.98,-1.27],[-1.78,-1.35],[-1.72,.40],[-1.74,1.49],
    [-1.94,1.52],[-1.99,1.29]], .020, "edge");
  for (let i = 0; i < 3; i++)
    box("Worn concrete tool joint", [3.54,.004,.022], [-.046,.020,-.96 + i * .99], "grout",
      .012 * (i - 1));
  box("Worn concrete tool joint", [.021,.004,2.8], [1.29,.02,-.02], "grout", .029);
  pool("Mud tracked across apron", [
    [-1.48,-.77],[-.79,-1.08],[.10,-1.02],[.74,-.65],[1.39,-.20],[1.54,.29],
    [1.43,.84],[.79,1.12],[.60,1.38],[.13,1.62],[-.34,1.40],[-.57,1.57],
    [-1.14,1.25],[-1.02,.99],[-1.71,.67],[-1.55,.35],[-1.77,-.13],
  ], .029, "mud");
  pool("Standing dirty water", [
    [-1.20,-.47],[-.48,-.83],[.04,-.79],[.68,-.59],[1.12,-.17],[1.28,.20],
    [1.15,.56],[.78,.63],[.62,1.02],[.02,1.16],[-.51,1.08],[-.69,.81],
    [-1.23,.83],[-1.44,.47],[-1.31,.18],[-1.46,-.09],
  ], .033, "wet");
  pool("Dull brown reflection", [
    [-.89,-.32],[-.62,-.58],[-.09,-.65],[.51,-.51],[.85,-.28],[.87,.15],
    [.59,.34],[.51,.63],[.03,.87],[-.45,.68],[-.69,.67],[-1.08,.39],[-1.12,.02],
  ], .037, "water");
  for (const [x, z, r, a] of [[-.2,.18,.32,.4],[.42,-.49,.44,-.6],[-.69,.48,.23,.15]]) {
    ring("Broken pale puddle reflection",x,z,r,r+.017,.040,"glint",1.93,a);
    ring("Broken pale puddle reflection",x,z,r*1.36,r*1.36+.014,.040,"glint",1.33,a+2.3);
  }
  for (const [x,z,scale] of [[-1.03,1.23,1],[.79,1.35,1],[1.45,1.04,.72],[-1.66,-.63,.65]]) {
    pool("Clump of wet sand", [[x-.19*scale,z],[x-.10*scale,z-.10*scale],[x+.13*scale,z-.085*scale],
      [x+.19*scale,z+.03*scale],[x+.02*scale,z+.11*scale]], .045, "burnt");
  }
  const drainX = .67, drainZ = .51;
  pipe("Round footwash drain", [drainX,.033,drainZ],[drainX,.054,drainZ],.24,"darkIron");
  for (const offset of [-.154,-.103,-.052,0,.052,.103,.154]) {
    const length = 2 * Math.sqrt(.206 ** 2 - offset ** 2);
    box("Drain grate slot", [length,.005,.019], [drainX,.057,drainZ+offset], "rubber");
  }
  ring("Drain lip",drainX,drainZ,.208,.241,.06,"galvanized");

  const foot=[-.91,.11,-.47], knee=[-.91,1.08,-.47], kink=[-.65,1.50,-.28],
    arch=[-.78,2.43,-.41], elbow=[-.66,2.62,-.31], nose=[-.26,2.61,.14],
    spout=[-.20,2.43,.29];
  pipe("Cast iron pipe boot",[-.91,.018,-.47],foot,.21,"darkIron",.14);
  pipe("Salt-corroded main riser",foot,knee,.063,"galvanized");
  pipe("Bent riser offset",knee,kink,.061,"rust");
  pipe("Leaning upper riser",kink,arch,.059,"galvanized");
  pipe("Pressed elbow",arch,elbow,.070,"darkIron",.063);
  pipe("Crooked shower arm",elbow,nose,.052,"galvanized");
  pipe("Drooping short outlet",nose,spout,.053,"rust");
  pipe("Dented shower head",spout,[-.155,2.30,.35],.081,"darkIron",.16);
  pipe("Shower perforation plate",[-.155,2.302,.35],[-.141,2.276,.369],.151,"clean");
  pipe("Salty repair coupling",[-.901,.62,-.47],[-.901,.72,-.47],.080,"rust");
  pipe("Rust ring at knee",[-.89,1.128,-.445],[-.845,1.201,-.412],.082,"burnt");
  pipe("Below-sign foot rinse tap",[-.905,.67,-.46],[-.57,.67,-.15],.044,"darkIron");
  pipe("Foot tap bent outlet",[-.57,.67,-.15],[-.54,.51,-.10],.043,"galvanized");
  pipe("Stubborn valve stem",[-.76,.69,-.32],[-.76,.84,-.32],.027,"bronze");
  box("Coral valve handle", [.26,.038,.044], [-.76,.852,-.32],"coral",.26);
  box("Coral valve handle", [.043,.038,.226], [-.76,.852,-.32],"coral",.26);
  // Only two tiny suspended droplets: a vignette, not live particle simulation.
  pipe("Stubborn shower drip",[-.15,2.205,.373],[-.15,2.16,.373],.022,"clean",.009);
  pipe("Stubborn shower drip",[-.145,2.05,.37],[-.145,2.018,.37],.014,"clean",.005);

  // The sign is high contrast, not close to the bent shower arm in the front view.
  pipe("Left corroded notice support",[.30,.01,-.99],[.30,2.10,-.99],.037,"darkIron");
  pipe("Right leaning notice support",[1.24,.01,-.99],[1.22,2.09,-.99],.037,"darkIron");
  const sign = box("Rinse your feet notice", [1.49,.70,.073], [.77,2.025,-.94], "teal");
  for (const [line, width, offset] of [["RINSE YOUR",1.34,.125],["FEET",.95,-.124]]) {
    const letters = createSignLettering(line,width,.25,{color:"#fff0cd",depth:.100});
    letters.position.copy(sign.position); letters.position.y += offset;
    g.add(letters);
  }
  const warning = createSignPanel("PLEASE", .7, .19, {
    bgColor:"#7f3e26", textColor:"#fff0cd", depth:.049,
  });
  warning.position.set(.77,1.56,-.88);
  g.add(warning);
  for (const dx of [-.655,.655])
    box("Rust-brown notice rivet", [.043,.043,.02], [.77+dx,2.29,-.892],"salt");

  // One lost beach sandal is left at the puddle edge rather than on the clear path.
  const sole=shadow("Abandoned beach sandal", new THREE.CylinderGeometry(.10,.10,.033,9), "rubber");
  sole.position.set(1.54,.038,.87); sole.scale.z=1.56; sole.rotation.y=.36;
  pipe("Broken sandal strap", [1.51,.061,.945],[1.52,.101,.852],.014,"coral");
  pipe("Broken sandal strap", [1.52,.101,.852],[1.60,.062,.92],.014,"coral");
  return g;
}
