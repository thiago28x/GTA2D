import * as THREE from "three";
import { createPixelMaterial, shadeHex } from "../textures.js";

export const SCREAMIN_CHICKEN = Object.freeze({
  id:"screaminChicken", name:"Screamin’ Chicken", label:"Screamin’ Chicken",
  length:4.66, width:1.93, height:1.26, color:"#343040",
});
const front=1.46, rear=-1.45, wheelRadius=.306;
const hoodY=x=>.786-(x-.67)*.105/1.49;

export function buildScreaminChicken(body, ctx, carWheels) {
  const paint=ctx.color??SCREAMIN_CHICKEN.color, lit=shadeHex(paint,.09), low=shadeHex(paint,-.21);
  const black="#191823", gasket="#221f2b", glass="#273d52", sky="#526479";
  const bronze="#ab743d", gold="#e3b76a", amber="#e8983d", tail="#af3441", up=[0,1,0];
  const batches=new Map();
  function save(color, geometry) {
    const g=geometry.index?geometry.toNonIndexed():geometry;
    if(!batches.has(color))batches.set(color,{vertices:[],normals:[]});
    const b=batches.get(color);
    b.vertices.push(...g.attributes.position.array);
    b.normals.push(...g.attributes.normal.array);
    if(g!==geometry)g.dispose();
    geometry.dispose();
  }
  function poly(color,points,map,normal) {
    const flat=points.map(([x,y])=>new THREE.Vector2(x,y)), verts=flat.map(map);
    const out=[], n=new THREE.Vector3(...normal);
    for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(flat,[])){
      const A=new THREE.Vector3(...verts[a]), B=new THREE.Vector3(...verts[b]), C=new THREE.Vector3(...verts[c]);
      const direct=B.sub(A).cross(C.sub(A)).dot(n)>=0;
      out.push(...verts[a],...verts[direct?b:c],...verts[direct?c:b]);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(out,3));
    g.computeVertexNormals();
    save(color,g);
  }
  const rect=[[0,0],[1,0],[1,1],[0,1]];
  function quad(color,a,b,c,d,n){
    const vertices=[a,b,c,d];
    poly(color,rect,(_,i)=>vertices[i],n);
  }
  function box(color,w,h,d,x,y,z) {
    const g=new THREE.BoxGeometry(w,h,d);
    g.translate(x,y,z);
    save(color,g);
  }

  // Actual openings in the rocker profile, below the long nose and liftback.
  const outline=new THREE.Shape(), lower=[[-2.23,.302]];
  for(const axle of [rear,front])for(let i=0;i<=10;i++){
    const angle=Math.PI*(1-i/10);
    lower.push([axle+.347*Math.cos(angle),.307+.347*Math.sin(angle)]);
  }
  lower.push([2.20,.282],[2.29,.404],[2.203,.645],[.67,.746],[-1.78,.768],[-2.22,.708]);
  outline.moveTo(...lower[0]);
  for(const point of lower.slice(1))outline.lineTo(...point);
  outline.closePath();
  const shelf=new THREE.ExtrudeGeometry(outline,{depth:1.69,bevelEnabled:false});
  shelf.translate(0,0,-.845);
  save(paint,shelf);

  const rings=[
    [-2.23,.753,.755,.708,.845],[-1.84,.787,.741,.760,.845],[-1.16,1.136,.648,.760,.845],
    [-.80,1.243,.577,.758,.845],[.12,1.248,.562,.754,.845],[.65,.803,.745,.748,.845],
    [.67,hoodY(.67),.752,.746,.845],[2.16,hoodY(2.16),.748,.649,.845],
    [2.29,.517,.731,.404,.821],
  ];
  function roofPoint(i,u,v,dy=0) {
    const [x,y,w]=rings[i], [nx,ny,nw]=rings[i+1];
    return [x+(nx-x)*u,y+(ny-y)*u+dy,(w+(nw-w)*u)*v];
  }
  for(let i=0;i<rings.length-1;i++){
    const [x,y,w,sy,sw]=rings[i], [nx,ny,nw,nsy,nsw]=rings[i+1];
    quad(lit,[x,y,-w],[x,y,w],[nx,ny,nw],[nx,ny,-nw],up);
    for(const s of [-1,1])quad(paint,[x,y,s*w],[nx,ny,s*nw],[nx,nsy,s*nsw],[x,sy,s*sw],[0,0,s]);
  }
  function pane(i,u0,u1,v0,v1,color,dy) {
    quad(color,roofPoint(i,u0,v0,dy),roofPoint(i,u0,v1,dy),roofPoint(i,u1,v1,dy),roofPoint(i,u1,v0,dy),up);
  }
  pane(4,.06,.92,-.94,.94,gasket,.009);
  pane(4,.095,.88,-.885,.885,glass,.013);
  pane(4,.15,.27,-.80,.80,sky,.017);
  pane(1,.05,.95,-.89,.89,gasket,.009);
  pane(1,.10,.92,-.82,.82,glass,.013);
  pane(2,.04,.94,-.84,.84,glass,.013);
  // Paired smoke-glass panels have a painted T spine and release tabs.
  for(const [lo,hi] of [[-.94,-.095],[.095,.94]]){
    pane(3,.09,.84,lo,hi,gasket,.009);
    pane(3,.123,.805,lo+.045,hi-.045,glass,.014);
    pane(3,.18,.26,lo+.07,hi-.07,sky,.018);
    pane(3,.35,.42,(lo+hi)/2-.09,(lo+hi)/2+.09,black,.018);
  }

  for (const s of [-1,1]) {
    for (const i of [2,3,4]) {
      const [x,y,w,sy,sw]=rings[i],[nx,ny,nw,nsy,nsw]=rings[i+1];
      // Window halves follow the diagonal of the shell's triangles.
      const sidePoint=({x:u,y:v})=>{
        const ws=u+v<=1?[1-u-v,u,v,0]:[0,1-v,1-u,u+v-1];
        const cs=[[x,sy,sw],[nx,nsy,nsw],[x,y,w],[nx,ny,nw]];
        const [xx,yy,zz]=[0,1,2].map(k=>cs.reduce((sum,p,j)=>sum+p[k]*ws[j],0));
        return [xx,yy,s*(zz+.014)];
      };
      const a=.065,b=.935,c=.18,d=.89;
      poly(glass,[[a,c],[1-c,c],[1-d,d],[a,d]],sidePoint,[0,0,s]);
      poly(glass,[[1-c,c],[b,c],[b,d],[1-d,d]],sidePoint,[0,0,s]);
    }
    box(black,2.13,.021,.016,-.035,.714,s*.849);
    box(gold,2.09,.023,.014,-.06,.397,s*.853);
    box(bronze,1.99,.035,.015,-.06,.365,s*.857);
    box(gasket,.022,.31,.012,.752,.54,s*.854);
    box(gasket,.022,.31,.012,-1.16,.54,s*.854);
    box(gasket,.13,.03,.023,-.97,.689,s*.86);
    box(low,.23,.078,.161,.606,.833,s*.897);
    box(sky,.018,.052,.114,.483,.837,s*.904);
    box(amber,.13,.033,.018,1.99,.484,s*.854);
    box(tail,.14,.043,.02,-2.11,.616,s*.855);
    box(black,.14,.068,.078,-2.253,.271,s*.655);
    box(low,.104,.105,.145,-1.967,.821,s*.50);
    for(const z of [.50,.675]){
      box("#e0e5cf",.025,.075,.130,2.311,.458,s*z);
      box("#858d87",.030,.010,.117,2.325,.458,s*z);
    }
    for(const z of [.39,.58,.721])for(const y of [.587,.636]){
      box(tail,.025,.038,.120,-2.30,y,s*z);
    }
  }
  box(black,.06,.15,1.62,2.286,.419,0);
  box(gasket,.085,.072,1.66,2.285,.302,0);
  box(low,.06,.27,1.60,-2.238,.562,0);
  box(black,.051,.157,1.56,-2.268,.615,0);
  box("#c4b2a0",.021,.090,.245,-2.295,.488,0);
  box(lit,.28,.046,1.47,-2.005,.876,0);

  // An original, canvas-free rooster across the hood: flared pinions,
  // red comb, furious eye and an open, two-piece beak.
  const art=(color,pts,i)=>poly(color,pts,({x,y})=>{
    const px=1.409+x*.697;
    return [px,hoodY(px)+.012+i*.0018,y*.685];
  },up);
  const silhouette=[
    [-.95,-.08],[-.65,-.24],[-.76,-.59],[-.90,-.89],[-.54,-.79],[-.16,-.57],[-.24,-.88],
    [.05,-.75],[.33,-.44],[.44,-.55],[.56,-.37],[.55,-.22],[.73,-.30],[.82,-.19],[.89,-.25],
    [.93,-.10],[.91,.00],[.99,.08],[.79,.22],[.94,.40],[.66,.35],[.55,.45],[.38,.35],
    [.21,.50],[.07,.45],[-.05,.74],[-.43,.91],[-.25,.61],[-.54,.81],[-.86,.91],[-.66,.57],[-.56,.29],
  ];
  art("#281f25",silhouette.map(([x,z])=>[x*1.024,z*1.03]),0);
  art("#a74836",silhouette,1);
  for(const f of [
    [[-.89,-.86],[-.58,-.75],[-.23,-.49],[.04,-.27],[-.31,-.36],[-.64,-.55]],
    [[-.22,-.84],[.04,-.70],[.278,-.45],[.10,-.41],[-.02,-.52]],
    [[-.84,.87],[-.56,.75],[-.28,.55],[.00,.40],[-.37,.37],[-.59,.53]],
    [[-.422,.876],[-.08,.69],[.035,.475],[-.18,.49],[-.319,.64]],
  ])art("#f58b3f",f,2);
  art("#f0b955",[[-.79,-.105],[-.48,-.263],[-.15,-.25],[.035,-.327],[.22,-.415],[.346,-.334],[.45,-.16],[.55,.032],[.49,.226],[.237,.321],[.117,.425],[-.196,.339],[-.50,.222]],3);
  art("#e78437",[[-.53,.012],[-.295,-.139],[.05,-.111],[.209,.007],[.008,.166],[-.17,.19]],4);
  art("#faed9e",[[-.39,.10],[-.18,.004],[.071,.038],[-.07,.11],[-.227,.151]],5);
  art("#d7353b",[[.35,-.184],[.42,-.33],[.445,-.496],[.523,-.346],[.551,-.105],[.66,-.254],[.736,-.256],[.748,-.14],[.854,-.201],[.890,-.133],[.865,.038],[.67,.139],[.463,.051]],4);
  art("#fb6042",[[.50,-.375],[.505,-.24],[.65,-.194],[.714,-.192],[.747,-.118],[.835,-.15],[.85,-.102],[.76,-.004],[.58,-.01]],5);
  art("#ffd582",[[.439,-.043],[.59,-.11],[.762,-.052],[.82,.065],[.73,.19],[.663,.256],[.528,.206],[.463,.111]],5);
  art("#f69643",[[.755,.024],[.96,.08],[.781,.178],[.674,.145]],6);
  art("#e87539",[[.733,.176],[.912,.362],[.666,.298],[.622,.214]],6);
  art("#35202a",[[.672,.148],[.741,.111],[.937,.286],[.879,.276],[.743,.20]],7);
  art("#34202b",[[.52,-.024],[.683,-.017],[.735,.037],[.685,.093],[.575,.075]],7);
  art("#fff3c8",[[.569,-.004],[.685,.004],[.703,.036],[.665,.055],[.602,.043]],8);
  art("#29212a",[[.650,.008],[.702,.033],[.677,.051],[.645,.035]],9);
  art("#8a3a31",[[.114,-.05],[.273,-.141],[.371,-.106],[.299,-.039],[.194,.035]],7);

  for(const [color,{vertices,normals}] of batches){
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
    const mesh=new THREE.Mesh(g,createPixelMaterial(color));
    mesh.castShadow=mesh.receiveShadow=true;
    body.add(mesh);
  }
  carWheels(body,ctx.wheels,ctx.textures,{frontX:front,rearX:rear,z:.784,r:wheelRadius,width:.215,rim:"#d7a452"});
}
