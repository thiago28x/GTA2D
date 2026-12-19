import * as THREE from "three";
import { createWorldBox } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";
import { KNOT_YOUR_YACHT as layout } from "../../shared/knot-your-yacht.js";

function tube(path, radius, mat, segments = 7) {
  const line = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(line, segments, radius, 5, false), mat);
  mesh.castShadow = true;
  return mesh;
}

function profileMesh(rings, mat) {
  const v = [];
  const tri = (a,b,c) => v.push(...a,...b,...c);
  const quad = (a,b,c,d) => { tri(a,b,c); tri(a,c,d); };
  for (let i=1; i<rings.length; i++) {
    const a = rings[i-1], b = rings[i];
    for (let j=0; j<a.length; j++) quad(a[j],a[(j+1)%a.length],b[(j+1)%a.length],b[j]);
  }
  for (let j=1;j<rings[0].length-1;j++) {
    const a=rings[0], b=rings.at(-1);
    tri(a[0],a[j+1],a[j]); tri(b[0],b[j],b[j+1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(v,3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo,mat);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function buildKnotYourYacht() {
  const g=new THREE.Group();
  const palette={
    teal:"#267c82", darkTeal:"#153b52", mint:"#a1e0ce", cream:"#fff0c8",
    coral:"#ed794d", ink:"#212c3c", sea:"#3b91b2", glass:"#24485f",
    sky:"#6cb6c6", gravel:"#9eaaab", slab:"#d4cfbb", paint:"#fff3cc",
    white:"#fcf9e9", navy:"#203959", wood:"#b89062", brass:"#d5a957",
  };
  const m=Object.fromEntries(Object.entries(palette).map(([k,c])=>[k,createPixelMaterial(c)]));
  // Hull and curved anchor surfaces should be visible from all Studio angles.
  m.white.side=m.navy.side=m.darkTeal.side=THREE.DoubleSide;
  const add=(w,h,d,k,x,y,z,p=g)=>{
    const part=createWorldBox(w,h,d,m[k]);
    part.position.set(x,y,z);
    p.add(part);
    return part;
  };
  const sign=(label,w,h,x,y,z,{bg="#153b52",ink="#fff0c8",group=g}={})=>{
    const face=createSignPanel(label,w,h,{bgColor:bg,textColor:ink,depth:.12});
    face.position.set(x,y,z);
    group.add(face); return face;
  };
  const { office:o,yacht:v }=layout;
  // A single flush concrete lot, with a clean pedestrian path up to the office.
  const base=add(layout.lotW,.12,layout.lotD,"gravel",0,0,0);
  base.userData.groundPad=true;
  const walk=add(2.35,.052,layout.lotD*.49,"slab",o.x,.069,3.36);
  walk.userData.groundPad=true;
  for (let i=0;i<4;i++) add(.09,.018,4.3,"paint",-1.2+i*2.92,.071,3.61);
  for (let i=0;i<3;i++) add(2.8,.018,.095,"paint",.26+i*2.92,.071,1.53);

  // Old Florida sales shack: vertical cedar cladding, pastel bands and service windows.
  const front=o.z+o.d/2, left=o.x-o.w/2, right=o.x+o.w/2;
  add(o.w,2.96,o.d,"teal",o.x,1.54,o.z);
  add(o.w+.14,.25,o.d+.12,"darkTeal",o.x,.14,o.z);
  for (let i=0;i<16;i++) {
    const x=left+.18+i*.394;
    add(.028,2.43,.025,"darkTeal",x,1.49,front+.013);
    add(.028,2.43,.025,"darkTeal",x,1.49,o.z-o.d/2-.013);
  }
  add(o.w+.50,.22,o.d+.46,"cream",o.x,3.045,o.z);
  add(o.w+.27,.22,o.d+.27,"coral",o.x,3.24,o.z);
  add(o.w+.10,.075,o.d+.12,"darkTeal",o.x,3.385,o.z);
  add(o.w-.08,.095,.08,"mint",o.x,.69,front+.07);
  function pane(x,y,w,h,z=front+.041) {
    add(w+.12,h+.12,.096,"cream",x,y,z);
    add(w,h,.076,"glass",x,y,z+.04);
    add(.05,h,.041,"mint",x,y,z+.087);
    add(w,.038,.041,"mint",x,y-.05,z+.087);
    add(w*.21,h*.77,.018,"sky",x-w*.34,y+.04,z+.08);
  }
  pane(o.x-1.82,1.58,1.65,1.14);
  pane(o.x+1.82,1.58,1.65,1.14);
  const side=new THREE.Group(); side.position.set(right,1.47,o.z-.55); side.rotation.y=Math.PI/2; g.add(side);
  add(1.62,1.06,.1,"cream",0,0,0,side);
  add(1.48,.92,.07,"glass",0,0,.065,side);
  add(.049,.92,.035,"mint",0,0,.105,side);
  add(1.16,2.00,.10,"cream",o.x,1.08,front+.057);
  add(.99,1.86,.10,"darkTeal",o.x,1.04,front+.115);
  add(.73,1.10,.041,"glass",o.x,1.29,front+.185);
  add(.045,.11,.051,"brass",o.x+.34,.90,front+.19);
  for (let i=0;i<12;i++) {
    const shade=add((o.w+.37)/12,.095,1.0,i%2?"cream":"coral",o.x+(i-5.5)*(o.w+.37)/12,2.42,front+.26);
    shade.rotation.x=.13;
  }
  sign("KNOT YOUR YACHT",5.58,.61,o.x,2.785,front+.088);
  sign("SALES",.65,.25,o.x,1.91,front+.208,{bg:"#fff0c8",ink:"#153b52"});

  // Oversized sculpted anchor, sun-bleached vermilion and supported by real roof struts.
  const az=front-.10, ax=o.x, anchorY=3.63;
  const anchor=new THREE.Group();
  anchor.position.set(ax,anchorY,az); g.add(anchor);
  add(.32,2.38,.29,"coral",0,1.36,0,anchor);
  add(2.26,.27,.25,"coral",0,1.98,0,anchor);
  for (const x of [-.97,.97]) add(.19,.31,.37,"cream",x,1.98,0,anchor);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.39,.118,6,13),m.coral);
  ring.position.y=2.85; ring.castShadow=true; anchor.add(ring);
  anchor.add(tube([[-1.66,.79,0],[-1.34,.35,0],[-.70,.04,0],[0,.025,0],[.70,.04,0],[1.34,.35,0],[1.66,.79,0]],.157,m.coral,15));
  for (const s of [-1,1]) {
    const shape=new THREE.Shape();
    shape.moveTo(s*1.30,.63); shape.lineTo(s*1.85,1.27);
    shape.lineTo(s*1.93,.53); shape.lineTo(s*1.67,.23); shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:.28,bevelEnabled:false}); geo.translate(0,0,-.14);
    const blade=new THREE.Mesh(geo,m.coral); blade.castShadow=true; anchor.add(blade);
    const brace=add(.115,1.49,.115,"darkTeal",s*.45,.30,-.40,anchor);
    brace.rotation.x=.47; brace.rotation.z=s*.34;
  }

  const boat=new THREE.Group(); boat.position.set(v.x,.05,v.z); g.add(boat);
  // A real V-section planing hull, full-size compared to the tiny office.
  const stations=[
    [-5.8,1.56,1.48,.67],[-4.55,1.85,1.57,.55],[-1.4,1.92,1.61,.53],
    [1.95,1.57,1.72,.63],[4.60,.85,1.98,1.14],[5.80,.047,2.21,1.87],
  ];
  const hull=stations.map(([x,b,top,keel]) => [
    [x,top,b],[x,top,-b],[x,keel+.23,-b*.64],[x,keel,0],[x,keel+.23,b*.64],
  ]);
  const sheer=stations.map(([x,b,top]) => [
    [x,top-.25,b+.021],[x,top-.25,-b-.021],[x,top-.41,-b*.961],[x,top-.41,b*.961],
  ]);
  boat.add(profileMesh(hull,m.white),profileMesh(sheer,m.navy));
  // Steel keel cradle: runners, sills and both sets of adjustable angled bunk supports.
  for (const z of [-1.28,1.28]) add(7.40,.17,.19,"ink",-.66,.09,z,boat);
  for (const x of [-3.67,1.82]) {
    add(.27,.15,3.04,"ink",x,.13,0,boat);
    add(.36,.47,.27,"ink",x,.37,0,boat);
    for(const s of [-1,1]) {
      const support=add(.205,.85,.20,"ink",x,.46,s*1.01,boat); support.rotation.x=-s*.31;
      add(.56,.12,.25,"wood",x,.87,s*1.03,boat);
    }
  }
  add(2.65,.061,2.53,"wood",-4.17,1.525,0,boat);
  add(.53,.11,2.53,"white",-5.97,1.41,0,boat);
  add(.39,.101,2.31,"white",-6.39,1.12,0,boat);
  const cabinRings=[
    [-3.80,1.58,2.47,1.43],[-3.32,1.46,2.86,1.72],[-.16,1.44,2.96,1.80],[1.75,1.24,2.53,1.74],[2.72,.82,2.15,1.84],
  ].map(([x,b,top,base])=>[[x,top,b*.83],[x,top,-b*.83],[x,base,-b],[x,base,b]]);
  boat.add(profileMesh(cabinRings,m.white));
  for(const s of [-1,1]) {
    const stripe=profileMesh([
      [-3.4,1.36,2.28,2.55],[-2.90,1.42,2.25,2.63],[-.29,1.39,2.38,2.74],[1.27,1.27,2.31,2.60],[1.80,1.17,2.31,2.48],
    ].map(([x,b,a,t])=>[[x,t,s*(b-.064)],[x,a,s*b],[x,a,s*(b-.048)],[x,t,s*(b-.10)]]),m.darkTeal);
    boat.add(stripe);
    for(const x of [-2.6,-1.30,-.12,.93]) add(.054,.36,.07,"white",x,2.5,s*(x>.3?1.285:1.379),boat);
    for(const x of [-2.08,-.9, .35]) add(.35,.17,.064,"glass",x,1.31,s*1.91,boat);
    boat.add(tube([[2.06,2.00,s*1.40],[3.35,2.16,s*1.07],[4.55,2.33,s*.64],[5.71,2.48,0]],.047,m.brass,9));
    for(const [x,y,z] of [[2.06,1.86,1.4],[3.35,2.01,1.07],[4.55,2.16,.64]]) add(.052,.30,.052,"brass",x,y,s*z,boat);
  }
  add(2.21,.16,2.22,"white",-1.74,3.01,0,boat);
  const windshield=add(.13,.37,1.85,"glass",-.68,3.19,0,boat); windshield.rotation.z=.24;
  add(1.27,.14,2.14,"white",-1.98,3.71,0,boat);
  for(const z of [-.76,.76]) add(.08,.66,.08,"white",-2.36,3.32,z,boat);
  add(.09,.33,.09,"ink",-1.85,3.91,0,boat);
  add(.66,.088,.13,"white",-1.85,4.075,0,boat);
  sign("ENTRY LEVEL",2.18,.33,-1.44,1.13,1.93,{bg:"#203959",ink:"#fff0c8",group:boat});
  return g;
}
