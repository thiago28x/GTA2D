import * as THREE from "three";
import { createPixelMaterial, shadeHex } from "../textures.js";

export const LIMOUSINE = Object.freeze({
  id: "limousine", name: "Stinkin' Lincoln Limo", label: "52. Stinkin' Lincoln Limo",
  length: 5.2, width: 1.6, height: 1.29, color: "#16181e",
});

// Keep the original wheelbase, track, ground contact, and vehicle footprint.
// Coordinates are in model space: +X is the nose, +Z is the right-hand side.
const frontX = 1.95, rearX = -1.85, wheelRadius = .27, wheelArch = .348;
const tireLine = .241;
const shellStations = [
  // x, rocker half-width, shoulder half-width, belt height, deck half-width
  [-2.60, .615, .668, .675, .648],
  [-2.49, .663, .746, .735, .719],
  [-2.32, .702, .786, .752, .750],
  [-1.44, .704, .790, .770, .749],
  [ .95, .704, .785, .772, .748],
  [1.47, .702, .785, .760, .748],
  [2.30, .691, .780, .733, .737],
  [2.51, .642, .731, .692, .687],
  [2.60, .607, .663, .651, .620],
];

const mix = THREE.MathUtils.lerp;
function sectionAt(x) {
  for (let i = 1; i < shellStations.length; i++) {
    const a = shellStations[i - 1], b = shellStations[i];
    if (x > b[0] && i < shellStations.length - 1) continue;
    const u = THREE.MathUtils.clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
    return a.slice(1).map((v, j) => mix(v, b[j + 1], u));
  }
}

function sideZ(x, y) {
  const [rocker, shoulder, belt, deck] = sectionAt(x);
  const swage = belt - .113;
  return y > swage ? mix(shoulder, deck, (y - swage) / .113)
    : mix(rocker, shoulder, (y - tireLine) / (swage - tireLine));
}

export function buildLimousine(body, ctx, carWheels) {
  const paint = ctx.color ?? LIMOUSINE.color;
  const apron = shadeHex(paint, -.027), bevel = shadeHex(paint, .065);
  const roof = "#34343d", rubber = "#181c23", liner = "#20232a";
  const chrome = "#aeb5c0", bright = "#d6d7cf", darkMetal = "#525b66";
  const glass = "#303e50", glassShine = "#546678", shadeGlass = "#263341";
  const ivory = "#e8e6cb", amber = "#c98745", tail = "#a93e47", tailGlint = "#d86560";
  const parts = new Map();

  // Batch only stationary panels; wheels remain separate on their usual pivots.
  const add = (color, ...verts) => {
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color).push(...verts.flat());
  };
  function quad(color, a, b, c, d, outward) {
    for (const [p,q,r] of [[a,b,c],[a,c,d]]) {
      const origin = new THREE.Vector3(...p);
      const normal = new THREE.Vector3(...q).sub(origin).cross(new THREE.Vector3(...r).sub(origin));
      if (normal.lengthSq() < 1e-14) continue;
      if (normal.dot(new THREE.Vector3(...outward)) < 0) add(color,p,r,q);
      else add(color,p,q,r);
    }
  }
  function box(color, w, h, d, x, y, z) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    const positions = g.attributes.position, vertices = [];
    for (const i of g.index.array) vertices.push([positions.getX(i), positions.getY(i), positions.getZ(i)]);
    add(color, ...vertices);
    g.dispose();
  }

  const archStations = [rearX, frontX].map(axle => Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI * i / 10;
    return [axle - wheelArch * Math.cos(a), tireLine + wheelArch * Math.sin(a)];
  }));
  const lower = shellStations.filter(([x]) => ![rearX, frontX].some(axle => Math.abs(x - axle) < wheelArch))
    .map(([x]) => [x, tireLine]).concat(...archStations).sort(([a], [b]) => a - b);
  const stern = -2.60, nose = 2.60;
  const cowl = 1.30, rearCowl = -1.79;
  const deckAt = x => {
    const [, , y, w] = sectionAt(x);
    return { y, w };
  };
  const deckPoint = (x, v, dy = 0) => {
    const { y, w } = deckAt(x);
    return [x, y + (.042 * (1 - Math.abs(v))) + dy, w * v];
  };
  const up = [0, 1, 0];

  for (const s of [-1, 1]) {
    const face = [0, 0, s];
    const side = (x, y, offset = 0) => [x, y, s * (sideZ(x, y) + offset)];
    for (let i = 1; i < lower.length; i++) {
      const [x, low] = lower[i - 1], [X, LOW] = lower[i];
      const [, , belt] = sectionAt(x), [, , BELT] = sectionAt(X);
      const mid = belt - .113, MID = BELT - .113;
      quad(paint, side(x, low), side(X, LOW), side(X, MID), side(x, mid), face);
      quad(bevel, side(x, mid), side(X, MID), side(X, BELT), side(x, belt), face);
    }

    for (const ring of archStations) for (let i = 1; i < ring.length; i++) {
      const [x, y] = ring[i - 1], [X, Y] = ring[i];
      // The dark opening rolls back into a wheel well, not a painted circle.
      const inward = [0, -1, 0];
      quad(liner, side(x, y), side(X, Y), [X, Y, s * .422], [x, y, s * .422], inward);
      // A slim, paint-colored flare follows the opening, without touching tire.
      quad(paint, side(x, y, .004), side(X, Y, .004), side(X, Y + .023, .008), side(x, y + .023, .008), face);
    }

    for (const [a, b] of [[-2.46, -2.21], [-1.486, 1.582], [2.31, 2.44]]) {
      quad(apron, side(a, .256, .004), side(b, .256, .004), side(b, .337, .008), side(a, .337, .008), face);
    }

    // Very thin door cuts and handles set at the belt instead of floating.
    for (const x of [-1.45, -.57, .43, 1.21]) {
      const cutLo = x === -1.45 ? .375 : .335;
      const cutHi = sectionAt(x)[2] - .111;
      const mid = cutHi - .002;
      quad(apron, side(x - .008, cutLo, .008), side(x + .008, cutLo, .008),
        side(x + .008, cutHi, .009), side(x - .008, cutHi, .009), face);
      if (x === 1.21) continue;
      const a = x + .058, b = x + .178, y = mid - .078;
      quad(rubber, side(a-.017, y-.012, .013), side(b+.016, y-.012, .013),
        side(b+.016, y+.023, .014), side(a-.017, y+.023, .014), face);
      quad(chrome, side(a, y, .017), side(b, y, .017), side(b, y+.015, .018), side(a, y+.015, .018), face);
    }
    const trimSections = [-2.40, -2.32, -1.44, .95, 1.47, 2.30, 2.39];
    for (let i=1; i<trimSections.length; i++) {
      const a=trimSections[i-1], b=trimSections[i];
      const lo = x => sectionAt(x)[2] - .120, hi = x => sectionAt(x)[2] - .104;
      quad(chrome, side(a, lo(a), .008), side(b, lo(b), .008), side(b, hi(b), .009), side(a, hi(a), .009), face);
    }
    for (const [a,b,color] of [[2.27,2.39,amber],[-2.48,-2.37,tail]]) {
      quad(color, side(a, .554, .008), side(b, .554, .008), side(b, .579, .009), side(a, .579, .009), face);
    }
  }

  // Closed tapered hood and short trunk; the center ridge is part of the panel.
  const deckSections = [stern, -2.49, -2.32, rearCowl, cowl, 1.47, 2.30, 2.51, nose];
  for (let i = 1; i < deckSections.length; i++) {
    const a = deckSections[i - 1], b = deckSections[i];
    if (a === rearCowl && b === cowl) continue;
    for (const [u, v] of [[-1, -.60], [-.60, 0], [0, .60], [.60, 1]]) {
      const material = Math.max(Math.abs(u), Math.abs(v)) === 1 ? bevel : paint;
      quad(material, deckPoint(a, u), deckPoint(b, u), deckPoint(b, v), deckPoint(a, v), up);
    }
  }

  // The roof is one continuous loft. The rear vinyl quarter is a material
  // break in the same roof skin, not the raised box used by the old model.
  const rearRoof = -1.40, frontRoof = .82, vinylEnd = -.98;
  const roofRings = [
    [rearRoof, 1.239, .550], [vinylEnd, 1.267, .584],
    [.35, 1.273, .584], [frontRoof, 1.249, .559],
  ];
  const roofPt = ([x, y, w], v) => [x, y + (.020 * (1 - Math.abs(v))), v * w];
  for (let i = 1; i < roofRings.length; i++) {
    const a = roofRings[i - 1], b = roofRings[i];
    for (const [u, v] of [[-1, -.87], [-.87, 0], [0, .87], [.87, 1]]) {
      quad(i === 1 ? roof : paint, roofPt(a, u), roofPt(b, u), roofPt(b, v), roofPt(a, v), up);
    }
  }

  const endPane = (x, ring, rear) => {
    const normal = [rear ? -1 : 1, 1, 0];
    function p(u, v, lift = 0) {
      const a = deckPoint(x, v), b = roofPt(ring, v);
      return [mix(a[0], b[0], u) + normal[0] * lift, mix(a[1], b[1], u) + lift, mix(a[2], b[2], u)];
    }
    function span(color, a, b, w, lift = 0) {
      for (const [lo, hi] of [[-w, 0], [0, w]])
        quad(color, p(a, lo, lift), p(b, lo, lift), p(b, hi, lift), p(a, hi, lift), normal);
    }
    // Split along the crown to keep the glass flush with the sculpted panel.
    span(rear ? roof : paint, 0, 1, 1);
    span(rubber, .075, .94, rear ? .76 : .94, .006);
    span(glass, .11, .90, rear ? .72 : .89, .010);
    span(glassShine, .68, .87, rear ? .70 : .87, .012);
    span(shadeGlass, .12, .25, rear ? .70 : .87, .012);
  };
  endPane(cowl, roofRings.at(-1), false);
  endPane(rearCowl, roofRings[0], true);

  const endpoint = x => {
    const {y,w} = deckAt(x);
    return [x,y,w];
  };
  const sideRings = [endpoint(rearCowl), ...roofRings, endpoint(cowl)];
  for (const s of [-1, 1]) {
    const face = [0, 0, s], faces = [];
    const cross2 = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    for (let i=1; i<sideRings.length; i++) {
      const a=sideRings[i-1], b=sideRings[i];
      const lowerA=deckPoint(a[0],s), lowerB=deckPoint(b[0],s);
      const topA=i===1?lowerA:roofPt(a,s), topB=i===sideRings.length-1?lowerB:roofPt(b,s);
      quad(i<=2?roof:paint, lowerA, lowerB, topB, topA, face);
      for(const tri of [[lowerA,lowerB,topB],[lowerA,topB,topA]]) {
        const area = cross2(...tri);
        if(Math.abs(area)>1e-9) faces.push({tri, area});
      }
    }

    // Clip trim, gasket, and each pane against the actual cabin triangles.
    // A planar overlay per triangle avoids flickering across pillars/creases.
    function insetGlass(color, polygon, lift) {
      for(const {tri:[a,b,c],area} of faces) {
        let points=polygon;
        const sign=Math.sign(area);
        for (const [p,q] of [[a,b],[b,c],[c,a]]) {
          const clipped=[];
          for(let i=0;i<points.length;i++){
            const v=points[i],w=points[(i+1)%points.length];
            const l=cross2(p,q,v)*sign, r=cross2(p,q,w)*sign;
            if(l>=0)clipped.push(v);
            if((l>=0)!==(r>=0))clipped.push([mix(v[0],w[0],l/(l-r)),mix(v[1],w[1],l/(l-r))]);
          }
          points=clipped;
        }
        const verts=points.map(p=>{
          const A=cross2(b,c,p)/area,B=cross2(c,a,p)/area;
          return [...p, A*a[2]+B*b[2]+(1-A-B)*c[2]+s*lift];
        });
        for (let i=2;i<verts.length;i++) {
          const [p,q,r] = [verts[0],verts[i-1],verts[i]];
          const edge=cross2(p,q,r);
          if (Math.abs(edge)<1e-9) continue;
          if (edge*s>0) add(color,p,q,r);
          else add(color,p,r,q);
        }
      }
    }
    const pane = (a,b,c,d, low=.843, high=1.184) => {
      const p=(u,v)=>[mix(mix(a,b,u),mix(c,d,u),v),mix(low,high,v)];
      const rect=(color,u,v,U,V,lift)=>insetGlass(color,[p(u,v),p(U,v),p(U,V),p(u,V)],lift);
      const inset = Math.min(.10,.015/(b-a));
      rect(darkMetal,0,0,1,1,.005);
      rect(rubber,inset,.022,1-inset,.978,.008);
      rect(glass,inset*1.85,.069,1-inset*1.85,.94,.011);
      rect(glassShine,inset*2.25,.74,1-inset*2.25,.922,.014);
    };
    pane(-1.327,-1.070,-1.287,-1.072,.915,1.146); // compact opera window
    pane(-.958,-.292,-.918,-.298);                // rear passengers
    pane(-.237,.365,-.229,.354);                  // center stretch
    pane(.425,1.154,.410,.795);                   // front door windshield return
    // Small mirrors located at the lower windshield corner.
    box(rubber, .129, .036, .074, 1.074, .796, s * .742);
    box(paint, .152, .068, .099, 1.053, .833, s * .802);
    box(glassShine, .011, .043, .066, .973, .833, s * .805);
  }

  // Wrap the bumpers around the tapered ends instead of adding transverse bars.
  for (const [x, s] of [[nose, 1], [stern, -1]]) {
    const cap = sectionAt(x), normal = [s, 0, 0];
    const rear = s < 0;
    const yTop = cap[2], yMid = yTop - .113;
    const end = (y, z, adjust = 0) => [x + adjust * s, y, z];
    quad(paint, end(tireLine, -cap[0]), end(tireLine, cap[0]), end(yMid, cap[1]), end(yMid, -cap[1]), normal);
    for (const f of [-1,1])
      quad(paint, end(yMid,0), end(yMid,f*cap[1]), end(yTop,f*cap[3]), end(yTop+.042,0), normal);
    const ends = [[s*2.285,.747], [s*2.49,.749], [s*2.599,.689], [s*2.643,.577]];
    for (const f of [-1,1]) {
      const rim=[...ends,[s*2.653,0]];
      for (let i=1;i<rim.length;i++) {
        const [a, aw]=rim[i-1], [b,bw]=rim[i];
        const y = rear ? .326 : .336, n=[s,0,f];
        const pa=(dy,offset=0)=>[a + s*offset, y+dy, f*(aw+offset)];
        const pb=(dy,offset=0)=>[b + s*offset, y+dy, f*(bw+offset)];
        quad(chrome, pa(-.049),pb(-.049),pb(.033),pa(.033),n);
        quad(darkMetal,pa(-.047,.002),pb(-.047,.002),pb(-.026,.002),pa(-.026,.002),n);
        quad(bright,pa(.033),pb(.033),pb(.052,-.021),pa(.052,-.021),up);
      }
    }
  }

  // Recessed waterfall grille and paired rectangular lenses.
  box(chrome,.033,.226,.590,2.608,.530,0);
  box(rubber,.040,.188,.550,2.614,.531,0);
  for(let i=-6;i<=6;i++) box(chrome,.015,.167,.010,2.640,.533,i*.0395);
  box(darkMetal,.022,.070,.80,2.616,.414,0);
  box(chrome,.032,.038,.270,2.630,.378,0);
  for(const s of [-1,1]) {
    box(rubber,.034,.133,.347,2.594,.554,s*.493);
    box(ivory,.045,.088,.108,2.611,.563,s*.405);
    box(ivory,.036,.088,.102,2.603,.563,s*.522);
    box(amber,.034,.084,.060,2.586,.559,s*.609);
    box(bright,.014,.013,.217,2.636,.584,s*.464);
    box(rubber,.033,.174,.151,-2.596,.569,s*.589);
    box(tail,.040,.149,.116,-2.609,.574,s*.591);
    box(tailGlint,.045,.013,.113,-2.616,.610,s*.591);
    box(ivory,.044,.032,.082,-2.611,.521,s*.590);
  }
  // Flush rear badging, license pocket, and exhaust tucked under the bumper.
  box(rubber,.032,.114,.354,-2.600,.516,0);
  box("#b5b3a0",.031,.071,.246,-2.619,.517,0);
  for (const z of [-.063,-.032,0,.032,.063]) box(darkMetal,.011,.017,.010,-2.634,.516,z);
  box(bright,.028,.018,.244,-2.612,.629,0);
  box(darkMetal,.159,.040,.103,-2.527,.251,.493);
  box(chrome,.029,.030,.077,-2.601,.251,.493);
  box(liner,4.40,.046,.800,.025,.262,0);

  for (const [color, vertices] of parts) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    const panel = new THREE.Mesh(geometry, createPixelMaterial(color));
    panel.name = color === paint ? "Limousine coachwork" : "Limousine finish";
    panel.castShadow = true;
    panel.receiveShadow = true;
    body.add(panel);
  }

  carWheels(body, ctx.wheels, ctx.textures, {
    frontX, rearX, z: .68, r: wheelRadius, width: .2, rim: "#b6b6bb", stampedSteel: true,
  });
}
