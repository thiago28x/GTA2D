import * as THREE from "three";
import { createPixelMaterial, shadeHex } from "../textures.js";

export const VIRTUE_SIGNAL = Object.freeze({
  id: "virtueSignal", name: "Virtue Signal", label: "Virtue Signal",
  length: 4.28, width: 1.88, height: 1.45, color: "#d8e3c7",
});

const front = 1.32, rear = -1.30, radius = .303;
const green = "#659e32", leafLight = "#a5d950", leafDark = "#395f23";
const glass = "#2c4152", glassMid = "#456175", rubber = "#252d34", chrome = "#a6b0b4";

// Long monobox, with the peak aft of the cabin center. The narrowing rear
// glass ends at a high, blunt split hatch rather than another low nose.
// Local +X points forward: [x, crown y, roof half-width, shoulder y, half-width].
const PROFILE = [
  [-2.083, .981, .595, .805, .773],
  [-1.933,1.011, .650, .888, .803],
  [-1.704,1.121, .648, .929, .821],
  [-1.347,1.252, .635, .922, .821],
  [-.986, 1.367, .616, .912, .821],
  [-.570, 1.431, .606, .900, .821],
  [-.362, 1.450, .611, .888, .821],
  [ .052, 1.432, .618, .875, .821],
  [ .352, 1.390, .638, .866, .821],
  [ .592, 1.285, .658, .854, .821],
  [ .817, 1.143, .687, .835, .821],
  [1.065,  .975, .704, .800, .821],
  [1.240,  .887, .699, .774, .821],
  [1.638,  .815, .679, .730, .820],
  [1.918,  .738, .632, .678, .789],
  [2.087,  .656, .574, .597, .732],
];

const SIDE_OPENING = [
  [1.038,.842],[.978,.924],[.800,1.075],[.593,1.223],[.355,1.331],
  [.067,1.385],[-.324,1.396],[-.598,1.378],[-.944,1.312],[-1.279,1.191],
  [-1.411,1.110],[-1.503,1.028],[-1.449,.952],[-.993,.941],[-.407,.914],[.226,.883],[.673,.854],
];

const FRONT_WINDOW = [
  [.729,.866],[.782,1.037],[.598,1.183],[.336,1.301],[.060,1.348],
  [-.244,1.359],[-.163,.922],[.246,.897],
];

const REAR_WINDOW = [
  [-.227,.925],[-.309,1.355],[-.573,1.351],[-.940,1.273],
  [-1.157,1.189],[-1.216,1.068],[-1.162,.956],[-.773,.950],
];

const QUARTER_WINDOW = [
  [-1.450,1.024],[-1.403,1.083],[-1.228,1.173],[-1.274,1.066],[-1.246,.955],
];

const DASH_GLASS = [[.997,.859],[.938,.921],[.827,1.000],[.777,.867]];

function profileAt(x) {
  const i = Math.max(0, PROFILE.findIndex((row, idx) => idx < PROFILE.length - 1 && x <= PROFILE[idx+1][0]));
  const a = x > PROFILE.at(-1)[0] ? PROFILE.at(-2) : PROFILE[i];
  const b = x > PROFILE.at(-1)[0] ? PROFILE.at(-1) : PROFILE[i+1];
  const t = THREE.MathUtils.clamp((x-a[0])/(b[0]-a[0]),0,1);
  return a.map((v,j)=>THREE.MathUtils.lerp(v,b[j],t));
}

function roofDip(row) {
  return .014 + .005 * THREE.MathUtils.smoothstep(row[1],1.12,1.30);
}

function clipPolygon(points, distance) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a=points[i], b=points[(i+1)%points.length], da=distance(a), db=distance(b);
    if (da >= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t=da/(da-db);
      out.push([THREE.MathUtils.lerp(a[0],b[0],t),THREE.MathUtils.lerp(a[1],b[1],t)]);
    }
  }
  return out;
}

// True side glass, lamps and reflections are trimmed to the same triangles
// that make the skin. Silhouette and trim remain together at any angle.
function fitToSideTriangle(outline, triangle, callback) {
  const [a,b,c]=triangle;
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  const area=orient(a,b,c);
  if (Math.abs(area)<1e-6) return;
  const poly=triangle.reduce((pts,p,i)=>clipPolygon(pts,q=>orient(p,triangle[(i+1)%3],q)*Math.sign(area)),outline);
  if (poly.length < 3) return;
  callback(poly, p => {
    const u=orient(b,c,p)/area, v=orient(c,a,p)/area;
    return a[2]*u+b[2]*v+c[2]*(1-u-v);
  });
}

// Everything fixed is batched by finish. Keep the stock steering pivots,
// wheelbase, dimensions metadata and contact radius.
export function buildVirtueSignal(body, ctx, carWheels) {
  const paint = ctx.color ?? VIRTUE_SIGNAL.color;
  const edge = shadeHex(paint, -.21), highlight = shadeHex(paint, .075);
  const panel = shadeHex(paint, -.10);
  const batches = new Map();
  function batch(color, geometry) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (!batches.has(color)) batches.set(color, { positions: [], normals: [] });
    const { positions, normals } = batches.get(color);
    positions.push(...g.attributes.position.array);
    normals.push(...g.attributes.normal.array);
    if (g !== geometry) g.dispose();
    geometry.dispose();
  }
  function box(color, size, p, pitch = 0) {
    const g = new THREE.BoxGeometry(...size);
    if (pitch) g.rotateZ(pitch);
    g.translate(...p);
    batch(color, g);
  }
  function poly(color, flat, map, desired) {
    const pts = flat.map(([x,y]) => new THREE.Vector2(x,y));
    const triangles = THREE.ShapeUtils.triangulateShape(pts, []);
    if (!triangles.length) return;
    const out = [], want = new THREE.Vector3(...desired);
    for (let [a,b,c] of triangles) {
      const va=new THREE.Vector3(...map(pts[a])),vb=new THREE.Vector3(...map(pts[b])),vc=new THREE.Vector3(...map(pts[c]));
      if (vb.clone().sub(va).cross(vc.clone().sub(va)).dot(want)<0) [b,c]=[c,b];
      out.push(...map(pts[a]),...map(pts[b]),...map(pts[c]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(out,3));
    g.computeVertexNormals();
    batch(color,g);
  }
  function strip(color, points, desired) {
    const out = [], want=new THREE.Vector3(...desired);
    for (let i=1;i<points.length-1;i++) {
      let a=points[0],b=points[i],c=points[i+1];
      const p=new THREE.Vector3(...a);
      if(new THREE.Vector3(...b).sub(p).cross(new THREE.Vector3(...c).sub(p)).dot(want)<0) [b,c]=[c,b];
      out.push(...a,...b,...c);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(out,3));
    g.computeVertexNormals();
    batch(color,g);
  }
  function sidePatch(color, outline, s, gap = .007, allowLower = false) {
    for (let i=0;i<PROFILE.length-1;i++) {
      const a=PROFILE[i], b=PROFILE[i+1];
      if (!outline.some(p=>p[0] >= a[0]) || !outline.some(p=>p[0] <= b[0])) continue;
      const lowA=[a[0],a[3],a[4]], lowB=[b[0],b[3],b[4]];
      const highA=[a[0],a[1]-roofDip(a),a[2]], highB=[b[0],b[1]-roofDip(b),b[2]];
      const clipped=clipPolygon(clipPolygon(outline,p=>p[0]-a[0]),p=>b[0]-p[0]);
      for (const triangle of [[lowA,lowB,highA],[lowB,highB,highA]]) {
        fitToSideTriangle(clipped,triangle,(points,z)=>
          poly(color,points,({x,y})=>[x,y,s*(z([x,y])+gap)],[0,0,s]));
      }
      if (allowLower) {
        const points=clipPolygon(clipped,([x,y])=>profileAt(x)[3]-y);
        if (points.length >= 3) poly(color,points,({x,y})=>[x,y,s*(profileAt(x)[4]+gap)],[0,0,s]);
      }
    }
  }
  function topPoint(x, zRatio, lift=0) {
    const row=profileAt(x);
    return [x,row[1]-roofDip(row)*Math.abs(zRatio)+lift,row[2]*zRatio];
  }
  function topBand(x0,x1,z0,z1,color,lift=.008) {
    const cuts=[x0,...PROFILE.map(r=>r[0]).filter(x=>x>x0&&x<x1),x1];
    for (let i=1;i<cuts.length;i++) {
      const lo=cuts[i-1],hi=cuts[i];
      for (const [a,b] of z0<0&&z1>0 ? [[z0,0],[0,z1]] : [[z0,z1]]) {
        strip(color,[topPoint(lo,a,lift),topPoint(lo,b,lift),topPoint(hi,b,lift),topPoint(hi,a,lift)],[0,1,0]);
      }
    }
  }

  const opening=.346;
  const base=[[-2.083,.261],[-1.933,.234],[-1.704,.213]];
  for (const x of [rear,front]) {
    base.push([x-opening,.210]);
    for(let i=0;i<=11;i++){
      const t=Math.PI*(1-i/11);
      base.push([x+Math.cos(t)*opening,.306+Math.sin(t)*opening]);
    }
    base.push([x+opening,.210]);
  }
  base.push([1.918,.219],[2.087,.243]);
  const sideProfile=[...base,...[...PROFILE].reverse().map(([x,_y,_w,by])=>[x,by])];
  const outline=new THREE.Shape();
  outline.moveTo(...sideProfile[0]);
  for (const pt of sideProfile.slice(1)) outline.lineTo(...pt);
  outline.closePath();
  const lower=new THREE.ExtrudeGeometry(outline,{depth:1.642,bevelEnabled:false});
  lower.translate(0,0,-.821);
  const pos=lower.attributes.position;
  for(let i=0;i<pos.count;i++) pos.setZ(i,pos.getZ(i)*profileAt(pos.getX(i))[4]/.821);
  lower.computeVertexNormals();
  batch(paint,lower);
  topBand(PROFILE[0][0],PROFILE.at(-1)[0],-1,1,highlight,0);

  for (let i=1;i<PROFILE.length;i++) {
    const [x,y,w,sy,sw]=PROFILE[i-1], [nx,ny,nw,nsy,nsw]=PROFILE[i];
    for(const s of [-1,1]) {
      const a=[x,sy,s*sw],b=[nx,nsy,s*nsw],c=[x,y-roofDip(PROFILE[i-1]),s*w],d=[nx,ny-roofDip(PROFILE[i]),s*nw];
      strip(paint,[a,b,c],[0,0,s]);
      strip(highlight,[b,d,c],[0,0,s]);
    }
  }
  for (const [i,s] of [[0,-1],[PROFILE.length-1,1]]) {
    const [x,y,w,sy,sw] = PROFILE[i];
    const cap=[[x,sy,-sw],[x,y-roofDip(PROFILE[i]),-w],[x,y,0],[x,y-roofDip(PROFILE[i]),w],[x,sy,sw]];
    strip(paint,cap,[s,0,0]);
  }

  // Raked windshield and sloped upper liftback above a separate dark lower pane.
  topBand(.432,1.165,-.902,.902,rubber);
  topBand(.478,1.137,-.862,.862,glass,.011);
  topBand(.527,.727,-.832,.832,glassMid,.014);
  topBand(-1.936,-.651,-.892,.892,rubber);
  topBand(-1.898,-.703,-.846,.846,glass,.011);
  topBand(-1.819,-1.719,-.814,.814,glassMid,.014);
  const frontFacet=({x:z,y})=>[2.112-Math.abs(z)*.021,y,z];
  poly(rubber,[[-.604,.339],[.604,.339],[.587,.458],[.456,.477],[-.456,.477],[-.587,.458]],frontFacet,[1,0,0]);
  poly(rubber,[[-.379,.572],[.413,.572],[.388,.597],[-.374,.597]],frontFacet,[1,0,0]);
  for (const yy of [.371,.405,.438]) box("#586263",[.016,.011,1.008],[2.102,yy,0]);
  box(chrome,[.041,.028,.989],[2.074,.331,0]);
  box(panel,[.087,.035,1.151],[-1.967,.996,0],.08); // integrated lip, not a tall wing
  box(rubber,[.026,.089,.960],[-2.094,.819,0]);
  box("#465661",[.029,.022,.852],[-2.099,.848,0]);
  box(panel,[.076,.05,1.249],[-2.056,.360,0]);
  box("#eae9d8",[.018,.094,.238],[-2.093,.562,0]);

  const leafShape=[[-1,-.18],[-.80,.34],[-.49,.68],[-.10,.87],[.31,.85],[.70,.64],[1,.34],[.77,.13],[.56,-.19],[.36,-.59],[.06,-.85],[-.26,-.89],[-.58,-.66],[-.81,-.43]];
  const vein=[[-.99,-.30],[-.97,-.10],[-.50,-.21],[-.12,-.13],[.24,.03],[.64,.26],[.84,.34],[.64,.16],[.32,-.10],[-.07,-.34],[-.51,-.40]];
  const veins=[
    [[-.48,-.26],[-.39,.12],[-.24,.45],[-.36,.39],[-.50,.10],[-.61,-.28]],
    [[-.13,-.23],[.01,.06],[.22,.52],[.09,.45],[-.12,.12],[-.27,-.31]],
    [[.19,-.15],[.40,-.31],[.55,-.40],[.36,-.38],[.04,-.22]],
  ];
  function leaf(map, normal) {
    poly(leafDark,leafShape.map(([x,y])=>[x*1.075,y*1.12]),p=>map(p,0),normal);
    poly(green,leafShape,p=>map(p,.003),normal);
    poly(leafLight,vein,p=>map(p,.006),normal);
    for (const twig of veins) poly(leafLight,twig,p=>map(p,.006),normal);
  }
  for (const s of [-1,1]) {
    sidePatch(rubber,SIDE_OPENING,s,.010);
    for(const [shape,tint] of [[DASH_GLASS,glassMid],[FRONT_WINDOW,glass],[REAR_WINDOW,glass],[QUARTER_WINDOW,glassMid]]) {
      sidePatch(tint,shape,s,.015);
    }
    sidePatch(glassMid,[[.622,1.166],[.351,1.304],[.061,1.349],[-.181,1.348],[-.177,1.320],[.066,1.320],[.344,1.269],[.563,1.157]],s,.019);
    sidePatch(glassMid,[[-.246,1.348],[-.574,1.350],[-.924,1.276],[-1.151,1.194],[-1.035,1.203],[-.553,1.319],[-.250,1.319]],s,.019);

    // Thin ascending shoulder, inset two-door-panel breaks and the meme leaf.
    sidePatch(highlight,[[-1.702,.912],[-1.332,.881],[-.567,.839],[.621,.795],[1.483,.741],[.612,.776],[-.575,.820],[-1.331,.864],[-1.694,.899]],s,.004,true);
    leaf(({x,y},offset)=>[-.07+x*.735,.624+y*.166,s*(.830+offset)],[0,0,s]);
    sidePatch(edge,[[-1.045,.264],[-1.022,.263],[-1.099,.934],[-1.115,.935]],s,.009,true);
    sidePatch(edge,[[-.057,.267],[-.043,.267],[-.160,.894],[-.176,.894]],s,.009,true);
    sidePatch(edge,[[.880,.265],[.895,.273],[.691,.836],[.679,.837]],s,.009,true);
    box(chrome,[.121,.021,.026],[-.914,.861,s*.828]);
    box(chrome,[.118,.022,.026],[.003,.833,s*.828]);
    box(rubber,[.170,.046,.168],[.708,.866,s*.850]);
    box(highlight,[.196,.086,.140],[.738,.906,s*.933]);
    box(chrome,[.014,.045,.108],[.638,.914,s*.942]);
    box(panel,[1.494,.034,.028],[.003,.247,s*.825]);

    const headlight=[[2.085,.515],[2.085,.612],[1.918,.696],[1.691,.779],[1.465,.807],[1.549,.744],[1.770,.630]];
    sidePatch("#485b63",headlight,s,.010,true);
    sidePatch("#d8efec",[[2.073,.556],[2.073,.612],[1.918,.676],[1.501,.793],[1.542,.753],[1.788,.638]],s,.014,true);
    poly("#d8efec",[[s*.443,.577],[s*.693,.547],[s*.716,.597],[s*.552,.635]],frontFacet,[1,0,0]);
    box("#f5b555",[.022,.027,.066],[2.070,.543,s*.699]);
    // Clear vertical lamps rise into the narrow pillars instead of ending on the belt.
    sidePatch("#733c42",[[-2.082,.704],[-2.082,.955],[-1.934,1.012],[-1.721,1.099],[-1.745,1.018],[-1.864,.915],[-1.946,.742]],s,.011,true);
    sidePatch("#e8e0cf",[[-2.069,.767],[-2.069,.953],[-1.931,.995],[-1.755,1.071],[-1.845,.947],[-1.965,.794]],s,.015,true);
    sidePatch("#cf5150",[[-2.067,.714],[-2.067,.863],[-1.975,.885],[-1.939,.806],[-1.954,.749]],s,.020,true);
    box("#bc474e",[.026,.123,.158],[-2.094,.786,s*.621]);
    box("#ede7d9",[.031,.058,.137],[-2.096,.870,s*.617]);
  }

  // Same oversized parody emblems, fitted onto the redesigned bonnet.
  const hoodMap=({x,y},offset)=>{
    const xx=1.481+x*.266;
    return topPoint(xx,y*.44,.013+offset);
  };
  leaf(hoodMap,[0,1,0]);

  for (const [color,{positions,normals}] of batches) {
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
    const mesh=new THREE.Mesh(g,createPixelMaterial(color));
    mesh.castShadow=mesh.receiveShadow=true;
    body.add(mesh);
  }
  carWheels(body,ctx.wheels,ctx.textures,{
    frontX:front,rearX:rear,z:.739,r:radius,width:.210,rim:"#c1c9cd",
  });
}
