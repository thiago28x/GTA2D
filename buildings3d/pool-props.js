import * as THREE from "three";
import { POOL_PROPS } from "../shared/pool-props.js";

const TAU = 2 * Math.PI;
const steel = "#c2d2d6";
const materials = new Map();
function mat(color, doubleSided = false) {
  const key = color + doubleSided;
  if (!materials.has(key)) {
    materials.set(key, new THREE.MeshLambertMaterial({
      color, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    }));
  }
  return materials.get(key);
}
function mesh(g, geom, material, shadow = true) {
  const m = new THREE.Mesh(geom, material);
  m.castShadow = shadow;
  m.receiveShadow = true;
  g.add(m);
  return m;
}
function box(g, w, h, d, color, x, y, z) {
  const m = mesh(g, new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x,y,z);
  return m;
}
function tube(g, points, radius, color, segments = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, "centripetal");
  return mesh(g, new THREE.TubeGeometry(curve, segments, radius, 5, false), mat(color));
}
function circle(rx, rz = rx, n = 24) {
  return Array.from({ length: n }, (_, i) => [rx * Math.cos(i * TAU / n), rz * Math.sin(i * TAU / n)]);
}
function rounded(w, d, r, cx = 0, cz = 0) {
  return [[1,1],[-1,1],[-1,-1],[1,-1]].flatMap(([sx,sz], q) =>
    Array.from({ length: 4 }, (_, i) => {
      const a = TAU * (q + i / 3) / 4;
      return [cx + sx * (w/2-r) + r*Math.cos(a), cz + sz * (d/2-r) + r*Math.sin(a)];
    }));
}
function shape(points, hole) {
  const trace = loop => loop.map(([x,z]) => new THREE.Vector2(x,-z));
  const s = new THREE.Shape(trace(points));
  if (hole) s.holes.push(new THREE.Path(trace(hole)));
  return s;
}
function top(g, points, y, material, hole, spacing) {
  const geom = new THREE.ShapeGeometry(shape(points,hole)).rotateX(-Math.PI/2);
  if (spacing) {
    const p = geom.attributes.position, uv = geom.attributes.uv;
    for (let i=0; i<p.count; i++) uv.setXY(i, p.getX(i)/spacing, p.getZ(i)/spacing);
  }
  const m = mesh(g, geom, material, false);
  m.position.y = y;
  return m;
}
function wall(g, a, y0, b, y1, colors) {
  const geo = new THREE.BufferGeometry(), pos = [], color = [];
  for (let i=0; i<a.length; i++) {
    const j=(i+1)%a.length;
    const vertices=[[a[i],y0],[a[j],y0],[b[j],y1],[a[i],y0],[b[j],y1],[b[i],y1]];
    const c=new THREE.Color(colors[i%colors.length]);
    for (const [[x,z],y] of vertices) {
      pos.push(x,y,z); color.push(c.r,c.g,c.b);
    }
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(color,3));
  geo.computeVertexNormals();
  return mesh(g, geo, new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true}));
}
const waterMaterials = new Map();
let animatedPools = true;
const poolTime = { value: 0 };

function updatePoolTime() {
  poolTime.value = performance.now() * .001;
}

// Refract the painted cells in two directions. Keep the result in the
// Lambert diffuse pass so sunlight, shadows and night lighting still apply.
function compilePoolWater(shader) {
  shader.uniforms.poolTime = poolTime;
  shader.fragmentShader = "uniform float poolTime;\n" + shader.fragmentShader.replace(
    "#include <map_fragment>", /* glsl */ `
      vec2 p = vMapUv;
      float t = poolTime;
      vec2 swell = sin(p.xy * vec2(7.0, 11.0) + p.yx * vec2(5.0, -4.0) + t * vec2(.72, -.57));
      vec2 ripple = sin(p.yx * vec2(27.0, 19.0) + 1.6 * swell + t * vec2(1.14, -.96));
      vec2 bend = .032 * swell + .012 * ripple;
      vec3 cells = texture2D(map, p + bend).rgb;
      vec3 crossing = texture2D(map, mat2(1.1, .8, -.8, 1.1) * p - bend).rgb;
      vec3 water = mix(cells, crossing, .32);
      float shimmer = .5 + .25 * (swell.x + ripple.y);
      water *= mix(vec3(.62, .72, .94), vec3(1.22, 1.52, 1.16), shimmer);

      // Short, broken reflections on the crests, softened at map zoom.
      float wave = p.y * 91.0 + 1.8 * ripple.y + 2.0 * swell.x + t * 1.5;
      float crest = sin(wave) + .55 * sin(p.x * 37.0 + ripple.x + t) + .45 * ripple.x;
      float glint = smoothstep(1.58, 1.88, crest) * (1.0 - smoothstep(1.0, 3.0, fwidth(wave)));
      diffuseColor.rgb *= water + vec3(.52, .74, .82) * glint;
    `);
}

function configureWater(material) {
  material.onBeforeCompile = animatedPools ? compilePoolWater : THREE.Material.prototype.onBeforeCompile;
  material.onBeforeRender = animatedPools ? updatePoolTime : THREE.Material.prototype.onBeforeRender;
  material.map.magFilter = animatedPools ? THREE.LinearFilter : THREE.NearestFilter;
  material.map.needsUpdate = true;
  material.needsUpdate = true;
}

export function setAnimatedPools(enabled) {
  if (animatedPools === enabled) return;
  animatedPools = enabled;
  for (const material of waterMaterials.values()) configureWater(material);
}

const tones = {
  splash: [[31,143,189],[111,222,231]],
  frame: [[26,132,184],[104,217,240]],
  backyard: [[25,141,175],[119,212,217]],
  lap: [[24,112,174],[107,203,233]],
  resort: [[12,153,153],[130,230,207]],
};
function water(g, points, y, style) {
  if (!waterMaterials.has(style)) {
    const [base,light] = tones[style];
    const side=64, rgba=new Uint8Array(side*side*4);
    // Periodic jittered cells with warped borders. The shallow, smaller
    // pools have the same painted-water style without the large pool grid.
    const sites=Array.from({length:21},(_,i)=>{
      const wobble=(n)=>{const q=Math.sin(n*72.17+17.31)*12182.19;return q-Math.floor(q);};
      return [((i%5)+.24+.62*wobble(i))/5, (Math.floor(i/5)+.19+.64*wobble(i+93))/5];
    });
    for (let py=0; py<side; py++) for (let px=0; px<side; px++) {
      const s=px/side, t=py/side, u=s*TAU, v=t*TAU;
      const x=s+.029*Math.sin(2*v+u), z=t+.025*Math.cos(2*u-v);
      let nearest=Infinity, second=Infinity;
      for (const [a,b] of sites) {
        const dx=x-a-Math.round(x-a), dz=z-b-Math.round(z-b);
        const d=dx*dx+dz*dz;
        if(d<nearest){second=nearest;nearest=d;}
        else if(d<second)second=d;
      }
      const edge=Math.sqrt(second)-Math.sqrt(nearest);
      const sheen=edge<.007 ? .57 : edge<.018 ? .27 : .065;
      const m=sheen + .08*Math.sin(u-2*v) + .08*Math.cos(2*u+v) + .09;
      const i=(py*side+px)*4;
      for (let c=0;c<3;c++) rgba[i+c]=Math.round(base[c]+(light[c]-base[c])*m);
      rgba[i+3]=255;
    }
    const tex=new THREE.DataTexture(rgba,side,side,THREE.RGBAFormat);
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.minFilter=THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps=true;
    tex.colorSpace=THREE.SRGBColorSpace;
    const material=new THREE.MeshLambertMaterial({
      map:tex, emissive:"#0a3f4a", emissiveIntensity:.24,
      transparent:true, opacity:.83, depthWrite:false,
    });
    configureWater(material);
    waterMaterials.set(style,material);
  }
  const m=top(g,points,y,waterMaterials.get(style),null,style==="splash"?2.65:4.7);
  m.renderOrder=3;
}
function ring(g,r,t,y,color,x=0,z=0) {
  const o=mesh(g,new THREE.TorusGeometry(r,t,7,24).rotateX(-Math.PI/2),mat(color));
  o.position.set(x,y,z);
  return o;
}
function steps(g,x,z,side,y0) {
  for (let i=0; i<3; i++) {
    const w=.29,h=.045;
    box(g,w,h,1.25,i%2===0 ? "#b5dfdb" : "#85bac3",x+side*i*w,y0-i*.038,z);
  }
}
function ladder(g,x,z,floor,deck,heading=0) {
  const fixture = new THREE.Group();
  for (const spread of [-.27,.27]) {
    tube(fixture, [[spread,floor,-.28],[spread,deck+.31,-.28],
      [spread,deck+.47,-.09],[spread,deck+.44,.13],[spread,deck,.28]],.033,steel,10);
  }
  for (const y of [floor+.12,floor+.27]) box(fixture,.55,.035,.12,"#7c949d",0,y,-.28);
  fixture.position.set(x,0,z);
  fixture.rotation.y=heading;
  g.add(fixture);
}
function deck(g,w,d,opening,coping,palette) {
  const slab=box(g,w,.077,d,palette.base,0,.0385,0);
  slab.userData.footing="slab";
  g.userData.fitFoundation=true;
  const outline=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
  top(g,outline,.255,mat(palette.deck),coping);
  top(g,coping,.267,mat(palette.coping),opening);
  wall(g,outline,.076,outline,.255,[palette.base,palette.coping]);
  wall(g,opening,.076,opening,.267,[palette.tile]);
  top(g,opening,.079,mat(palette.bottom));
}
function poolTileBand(g,points,color) {
  const outside=points.map(([x,z])=>[x*1.016,z*1.018]);
  top(g,outside,.270,mat(color),points);
}
function seam(g,x,z,w,d,color="#a89f91") {
  const strip=mesh(g,new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2),mat(color),false);
  strip.position.set(x,.260,z);
  return strip;
}
function inflatable() {
  const g=new THREE.Group();
  top(g,circle(.99),.053,mat("#2577a5"));
  wall(g,circle(1.011),.008,circle(1.011),.31,["#1b89bd","#258fc6","#2a9fd1"]);
  for (const [y,c] of [[.086,"#30b8d8"],[.195,"#ffbc30"],[.304,"#f16478"]]) ring(g,.995,.060,y,c);
  water(g,circle(.965),.237,"splash");
  const duck=new THREE.Group();
  const ball=(r,c,x,y,z,sx,sy,sz)=>{
    const m=mesh(duck,new THREE.SphereGeometry(r,9,6),mat(c));
    m.position.set(x,y,z); m.scale.set(sx,sy,sz);
  };
  ball(.154,"#f9d143",0,.063,0,1,.62,1.57);
  ball(.102,"#ffd958",0,.175,.099,1,1,1);
  ball(.057,"#fa8528",0,.157,.189,1,.50,1.18);
  for (const x of [-.072,.072]) ball(.016,"#272832",x,.199,.145,1,1,1);
  duck.position.set(-.23,.231,.34);
  duck.rotation.y=-.52;
  g.add(duck);
  return g;
}
function aboveGround({w,d}) {
  const g=new THREE.Group(), wallH=.91;
  const a=rounded(w-.24,d-.24,.28), rim=rounded(w-.12,d-.12,.31), inside=rounded(w-.42,d-.42,.24);
  top(g,a,.006,mat("#456e92"));
  wall(g,a,.021,a,wallH,["#566d83","#637b90","#586d81","#6e8495"]);
  wall(g,inside,.05,inside,wallH,["#3a94c9","#438fc2"]);
  top(g,rim,wallH+.025,mat("#edf1df"),inside);
  top(g,inside,.05,mat("#2469a4"));
  water(g,inside,.805,"frame");
  for (const z of [-1,1]) for (const x of [-2.15,-1.07,0,1.07,2.15]) {
    const leg=box(g,.10,.93,.086,steel,x,.44,z*(d/2-.09));
    leg.rotation.x=-z*.09;
    box(g,.20,.045,.15,"#35454c",x,.023,z*(d/2-.043));
  }
  for (const x of [-1,1]) for (const z of [-.89,.89]) {
    const leg=box(g,.081,.93,.10,steel,x*(w/2-.09),.44,z);
    leg.rotation.z=x*.09;
  }
  // A paired ladder straddles the wall, with rungs on the yard side.
  for (const z of [-.27,.27]) tube(g,[[w/2+.38,.032,z],[w/2+.24,.52,z],
    [w/2+.06,1.15,z],[w/2-.18,1.17,z],[w/2-.36,.94,z],[w/2-.36,.55,z]],.039,steel,12);
  for (let n=0;n<3;n++) box(g,.12,.045,.57,"#cad8d9",w/2+.30-n*.075,.23+n*.25,0);
  return g;
}
function backyard({w,d}) {
  const g=new THREE.Group();
  const a=rounded(5.62,3.05,.31), b=rounded(6.02,3.45,.48);
  deck(g,w,d,a,b,{base:"#9c907d",deck:"#c7b7a0",coping:"#e1d4b8",tile:"#4e9cb2",bottom:"#3f9daf"});
  for(const x of [-2.43,-1.22,0,1.22,2.43]) for (const z of [-2.14,2.14]) seam(g,x,z,.015,.76);
  steps(g,2.66,0,-1,.25);
  ladder(g,-1.62,1.54,.108,.272);
  water(g,a,.182,"backyard");
  return g;
}
function floatLine(g,z) {
  box(g,11.5,.022,.026,"#d5e8df",0,.184,z);
  for (let j=0;j<26;j++) {
    const x=(j-12.5)*.435;
    box(g,.32,.065,.066,j<4||j>21 ? "#ec655b" : j%2===0 ? "#e1ecdc" : "#268eaf",x,.197,z);
  }
}
function lap({w,d}) {
  const g=new THREE.Group();
  const a=rounded(12.20,6.25,.17), b=rounded(12.62,6.67,.31);
  deck(g,w,d,a,b,{base:"#aba99e",deck:"#c4cbd0",coping:"#e8e7d7",tile:"#285b8f",bottom:"#5c9fc5"});
  poolTileBand(g,a,"#40a5bc");
  for (let i=0;i<4;i++) {
    const z=(i-1.5)*1.5;
    box(g,10.8,.007,.105,"#173d69",0,.088,z);
    for (const x of [-5.43,5.43]) box(g,.10,.007,.58,"#173d69",x,.089,z);
    box(g,.32,.22,.42,"#9aaeb2",-6.47,.373,z);
    box(g,.66,.083,.55,"#f3f1d9",-6.50,.530,z);
    box(g,.49,.014,.46,"#5e99af",-6.52,.579,z);
    if (i<3) floatLine(g,z+.75);
  }
  for (const x of [-4.6,-2.3,0,2.3,4.6]) for (const z of [-3.99,3.99]) seam(g,x,z,.016,1.28,"#a6afb0");
  ladder(g,-4.73,3.14,.096,.277);
  ladder(g,4.78,-3.14,.096,.277,Math.PI);
  water(g,a,.176,"lap");
  return g;
}
function resortBasin(factor=1) {
  const knots=[[-6,-.30],[-5.42,-1.95],[-3.45,-2.52],[-1.35,-2.31],[.18,-1.74],
    [2.02,-2.04],[4.47,-2.14],[5.7,-1.21],[5.78,.28],[4.71,1.66],[2.84,2.0],
    [.64,1.59],[-1.17,1.88],[-3.37,2.42],[-5.26,1.65]];
  const curve=new THREE.CatmullRomCurve3(knots.map(([x,z])=>new THREE.Vector3(x,0,z)),true);
  return Array.from({length:40},(_,i)=>{const p=curve.getPoint(i/40);return [p.x*factor,p.z*factor+.51];});
}
function lounger(g,x,z,yaw,color) {
  const seat=new THREE.Group();
  box(seat,.61,.085,1.70,"#8b6e58",0,.19,0);
  box(seat,.54,.089,1.02,color,0,.263,.28);
  box(seat,.54,.098,.64,color,0,.406,-.53).rotation.x=-.49;
  box(seat,.41,.052,.22,"#eee3d1",0,.524,-.742).rotation.x=-.49;
  for (const x of [-.24,.24]) for (const z of [-.65,.65]) box(seat,.055,.19,.06,"#856e55",x,.100,z);
  seat.position.set(x,.26,z);seat.rotation.y=yaw;g.add(seat);
}
function umbrella(g,x,z) {
  box(g,.25,.08,.25,"#9e8c73",x,.30,z);
  const stem=mesh(g,new THREE.CylinderGeometry(.032,.034,1.37,8),mat(steel));
  stem.position.set(x,.98,z);
  const seg=10, points=circle(1.0,1.0,seg);
  const geo=new THREE.BufferGeometry(), pos=[], colors=[];
  for(let i=0;i<seg;i++){
    const a=points[i],b=points[(i+1)%seg];
    pos.push(0,1.87,0,a[0],1.58,a[1],b[0],1.58,b[1]);
    const c=new THREE.Color(i%2?"#f3deaa":"#d77b63");
    for(let j=0;j<3;j++)colors.push(c.r,c.g,c.b);
  }
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const canopy=mesh(g,geo,new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true}));
  canopy.position.set(x,0,z);
}
function resort({w,d}) {
  const g=new THREE.Group(), a=resortBasin(), b=resortBasin(1.058);
  deck(g,w,d,a,b,{base:"#8f8874",deck:"#d3c3a4",coping:"#f0e7ce",tile:"#328f8e",bottom:"#3aab9d"});
  poolTileBand(g,a,"#209790");
  steps(g,5.63,.53,-1,.254);
  ladder(g,-3.5,2.87,.10,.278,-.18);
  // Separate raised round spa; it reads as a second basin, not an ornament.
  const sx=5.52,sz=-3.23, spa = (r)=>circle(r,r,20).map(([x,z])=>[x+sx,z+sz]);
  const outside=spa(1.21), inside=spa(.955);
  wall(g,outside,.255,outside,.63,["#d6c5aa","#d6c5aa","#c2a887","#bda386"]);
  wall(g,inside,.27,inside,.63,["#4dafa0"]);
  top(g,outside,.638,mat("#f0dec4"),inside);
  top(g,inside,.28,mat("#389f91"));
  water(g,inside,.551,"resort");
  for (const [x,z,c] of [[-4.8,-3.56,"#267b80"],[-3.18,-3.70,"#267b80"],[-1.58,-3.81,"#b85563"],[1.6,-3.55,"#b85563"]])
    lounger(g,x,z,Math.PI,c);
  umbrella(g,-4.0,-3.7);
  umbrella(g,.08,-3.68);
  for (let i=0;i<11;i++) seam(g,-7.35+i*1.25,4.04,.013,1.89,"#c0aa8b");
  for (let i=0;i<3;i++) seam(g,0,3.22+i*.60,14.94,.013,"#c0aa8b");
  water(g,a,.189,"resort");
  return g;
}
const builders = [inflatable,aboveGround,backyard,lap,resort];
export const POOL_PROP_MESHES = POOL_PROPS.map((prop,i) => ({
  ...prop, make: () => builders[i](prop),
}));
