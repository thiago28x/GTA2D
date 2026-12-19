import * as THREE from "three";
import { createPixelMaterial, shadeHex } from "../textures.js";

export const ASTRO_NAH = Object.freeze({
  id: "astroNah", name: "Astro-Nah", label: "Astro-Nah",
  length: 4.54, width: 1.87, height: 2.03, color: "#8b677c",
});

const REAR = -1.31, FRONT = 1.38, TYRE = .316;

// +X is forward. Body details are batched by finish; the four stock car
// pivots stay independent for steering and rolling.
export function buildAstroNah(body, ctx, carWheels) {
  const paint = ctx.color ?? ASTRO_NAH.color;
  const faded = shadeHex(paint, .21);
  const rocker = shadeHex(paint, -.25);
  const cream = "#c8b9a4", cap = "#e2cfb4", clean = "#21938e", cleanTop = "#49b5a7";
  const glass = "#293a4b", glassLight = "#475c70", trim = "#262937", bumper = "#414453";
  const silver = "#a9aeb1", tan = "#c89483", shadowDrape = "#aa726a";
  const batches = new Map();

  function batch(color, source) {
    const g = source.index ? source.toNonIndexed() : source;
    let out = batches.get(color);
    if (!out) batches.set(color, out = {p:[], n:[]});
    out.p.push(...g.attributes.position.array);
    out.n.push(...g.attributes.normal.array);
    if (g !== source) g.dispose();
    source.dispose();
  }
  function block(color, w,h,d, x,y,z) {
    batch(color, new THREE.BoxGeometry(w,h,d).translate(x,y,z));
  }
  function face(color, ...pts) {
    const vertices = [];
    for (let i = 1; i + 1 < pts.length; i++) vertices.push(...pts[0],...pts[i],...pts[i+1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    batch(color, geo);
  }
  function profile(color, points, width) {
    const shape = new THREE.Shape();
    shape.moveTo(...points[0]);
    for (const p of points.slice(1)) shape.lineTo(...p);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {bevelEnabled:false, depth:width});
    batch(color, g.translate(0,0,-width / 2));
  }

  // Wheel arches are part of the shell edge, not dark decals over square panels.
  const lower = [[-2.15,.42]];
  for (const axle of [REAR, FRONT]) {
    for (const [dx,y] of [[-.425,.42],[-.35,.54],[-.255,.644],[-.13,.70],[0,.72],
      [.13,.70],[.255,.644],[.35,.54],[.425,.42]]) lower.push([axle + dx,y]);
  }
  profile(paint, [...lower,[2.13,.42],[2.19,1.04],[2.07,1.16],[1.81,1.224],
    [1.57,1.25],[-2.15,1.25],[-2.20,1.17]], 1.76);
  block(trim, 3.50,.17,1.10, .01,.377,0);
  block(rocker, 1.78,.085,1.80, -.00,.445,0);

  // Small hood nose below the slanted single-piece windshield.
  face(faded, [1.57,1.251,-.878],[1.57,1.251,.878],[2.08,1.164,.831],[2.08,1.164,-.831]);
  const lo = [[1.57,1.25,-.88],[1.57,1.25,.88],[-2.15,1.25,.88],[-2.15,1.25,-.88]];
  const hi = [[.97,1.86,-.77],[.97,1.86,.77],[-2.06,1.86,.77],[-2.06,1.86,-.77]];
  const mix = (a,b,t) => a.map((v,i)=>THREE.MathUtils.lerp(v,b[i],t));
  function shellPoint(side,u,v,offset=0) {
    const j = (side + 1) % 4;
    const p = mix(mix(lo[side],lo[j],u),mix(hi[side],hi[j],u),v);
    p[side % 2 ? 2 : 0] += (side < 2 ? 1 : -1) * offset;
    return p;
  }
  function panel(side, color, shape, offset=.008) {
    face(color, ...shape.map(([u,v])=>shellPoint(side,u,v,offset)));
  }
  const rect = (a,b,c,d) => [[a,c],[a,d],[b,d],[b,c]];
  for (let s=0;s<4;s++) panel(s,cream,rect(0,1,0,1),0);
  // A molded raised conversion roof, taller behind the cab than over the hood.
  profile(cap, [[-2.067,1.853],[.997,1.853],[.98,1.908],[.58,2.01],[-1.82,2.015],
    [-2.015,1.962]],1.55);
  profile(cream, [[-1.99,1.963],[-1.81,2.037],[.54,2.035],[.89,1.953]],1.30);

  panel(0,trim,[[.035,.09],[.08,.96],[.92,.96],[.965,.09]]);
  panel(0,glass,[[.062,.14],[.10,.925],[.90,.925],[.938,.14]],.014);
  panel(0,glassLight,[[.10,.81],[.10,.919],[.89,.919],[.67,.81]],.02);
  for (const u of [.35,.64]) panel(0,trim,[[u,.148],[u+.115,.186],[u+.112,.21],[u,.163]],.023);
  for (const s of [1,3]) {
    const side = s === 1 ? 1 : -1;
    const sideRect = (color,u0,u1,v0,v1,offset) =>
      panel(s,color,rect(...(s===1?[u0,u1]:[1-u1,1-u0]),v0,v1),offset);
    const sidePoly = (color,shape,offset) =>
      panel(s,color,s===1?shape:shape.map(([u,v])=>[1-u,v]).reverse(),offset);
    const door = s===1 ? clean : faded;
    sideRect(door,.115,.34,.012,.98,.006);
    sidePoly(trim,[[.04,.18],[.085,.91],[.325,.91],[.325,.18]],.014);
    sidePoly(glass,[[.06,.22],[.104,.87],[.313,.87],[.313,.22]],.022);
    sidePoly(glassLight,[[.104,.75],[.104,.867],[.309,.867],[.235,.755]],.027);
    // RV-size picture windows with tied-back dusty rose curtains and pale pelmets.
    for (const [u0,u1] of [[.395,.688],[.715,.93]]) {
      sideRect(trim,u0,u1,.15,.95,.012);
      sideRect(glass,u0+.009,u1-.009,.20,.90,.016);
      sideRect(glassLight,u0+.012,u1-.013,.80,.89,.021);
      for (const [u,dir] of [[u0+.013,1],[u1-.013,-1]]) {
        const dx=(u1-u0)*.26*dir;
        sidePoly(tan,[[u,.23],[u,.881],[u+dx,.881],[u+dx*.7,.60],[u+dx*.56,.528],[u+dx*.99,.23]],.024);
        sidePoly(shadowDrape,[[u+dx*.44,.26],[u+dx*.23,.56],[u+dx*.45,.868],[u+dx*.64,.868],[u+dx*.42,.56],[u+dx*.65,.26]],.027);
        sidePoly(cream,[[u,.525],[u+dx*.57,.527],[u+dx*.625,.58],[u,.575]],.029);
      }
    }

    // Century-old accent stripes run above the wheel openings; the newer door
    // interrupts the faded stripe and returns at the panel seam.
    const runs = side === 1 ? [[-2.08,.03],[1.04,2.11]] : [[-2.08,2.11]];
    for (const [a,b] of runs) {
      block(faded,b-a,.189,.019,(a+b)/2,1.095,side*.881);
      block("#5d807d",b-a,.067,.024,(a+b)/2,1.10,side*.892);
      block("#d8ad91",b-a,.022,.025,(a+b)/2,1.046,side*.893);
    }
    if (side === 1) {
      const z=.900;
      face(clean,[.045,.55,z],[1.047,.55,z],[1.072,.692,z],[1.08,1.24,z],[.045,1.24,z]);
      block(cleanTop,1.017,.041,.024,.559,1.216,.908);
      block(trim,.021,.69,.018,.033,.897,.898);
    }
    for (const x of [side === 1 ? .16 : .36,-.70]) block(trim,.145,.043,.035,x,1.177,side*.915);
    block(bumper,1.75,.076,.14,-.015,.468,side*.867);
    block(trim,.175,.081,.26,1.05,1.38,side*.936);
    block(bumper,.15,.15,.125,.983,1.412,side*1.081);
    block(glassLight,.017,.113,.099,.907,1.412,side*1.081);
    block("#dea05d",.119,.048,.022,1.94,.99,side*.886);
  }

  for (const [a,b] of [[.064,.465],[.535,.936]]) {
    panel(2,trim,rect(a,b,.16,.93));
    panel(2,glass,rect(a+.017,b-.014,.211,.88),.016);
    panel(2,glassLight,rect(a+.022,b-.020,.795,.87),.024);
    panel(2,tan,rect(a+.027,b-.024,.236,.39),.024);
  }
  block(rocker,.018,.60,.027,-2.204,.925,0);
  block(silver,.033,.145,.32,-2.207,.726,0);
  block(trim,.036,.035,.14,-2.213,1.051,0);

  block(bumper,.195,.16,1.82,2.189,.61,0);
  block(bumper,.184,.18,1.83,-2.209,.596,0);
  block(silver,.144,.038,1.79,2.23,.682,0);
  block(silver,.15,.04,1.80,-2.246,.672,0);
  block(trim,.059,.257,1.04,2.199,.928,0);
  for (const y of [.846,.906,.966,1.024]) block(silver,.027,.019,.95,2.233,y,0);
  block(faded,.018,.064,.107,2.247,.938,0);
  for (const side of [-1,1]) {
    block(trim,.076,.27,.366,2.173,.937,.693*side);
    block("#dce0d6",.044,.108,.289,2.216,.997,.687*side);
    block("#dfa061",.042,.068,.243,2.211,.875,.688*side);
    block("#903348",.071,.353,.143,-2.205,1.073,.779*side);
    block("#e36e65",.027,.104,.112,-2.251,1.158,.779*side);
    block("#dad2b6",.029,.077,.104,-2.252,.96,.779*side);
  }
  block(trim,.17,.065,.143,-2.22,.383,-.50);

  for (const [color,data] of batches) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(data.p,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(data.n,3));
    const m = new THREE.Mesh(g,createPixelMaterial(color,{side:THREE.DoubleSide}));
    m.castShadow = m.receiveShadow = true;
    body.add(m);
  }
  carWheels(body,ctx.wheels,ctx.textures,{frontX:FRONT,rearX:REAR,z:.739,r:TYRE,width:.217,rim:"#d3ccc1",stampedSteel:true});
}
