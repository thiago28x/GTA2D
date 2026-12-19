import * as THREE from "three";
import { createPixelMaterial, shadeHex } from "../textures.js";

export const TOWN_BARGE = Object.freeze({
  id: "townBarge", name: "Town Barge", label: "Town Barge",
  length: 5.27, width: 1.91, height: 1.49, color: "#292732",
});
const frontX=1.54, rearX=-1.63, wheelR=.315;

export function buildTownBarge(body, ctx, carWheels) {
  const paint=ctx.color??TOWN_BARGE.color, hood=shadeHex(paint,.095), lower=shadeHex(paint,-.08);
  const rubber="#1a1920", chrome="#c9bba6", bright="#e9dfc7", glass="#314451", reflect="#637486";
  const vinyl="#54515c", vinylSide="#524d53", glue="#98735c", apron="#32313a", rose="#ad3546", up=[0,1,0];
  const batches=new Map();
  function save(c,g){
    const f=g.index?g.toNonIndexed():g;
    if(!batches.has(c))batches.set(c,{p:[],n:[]});
    const {p,n}=batches.get(c); p.push(...f.attributes.position.array); n.push(...f.attributes.normal.array);
    if(f!==g)f.dispose(); g.dispose();
  }
  const box=(c,w,h,d,x,y,z)=>{
    const g=new THREE.BoxGeometry(w,h,d); g.translate(x,y,z); save(c,g);
  };
  function quad(c,a,b,d,e,normal){
    const verts=[a,b,d,e], out=[], n=new THREE.Vector3(...normal);
    for(const [i,j,k] of [[0,1,2],[0,2,3]]){
      const A=new THREE.Vector3(...verts[i]), B=new THREE.Vector3(...verts[j]), C=new THREE.Vector3(...verts[k]);
      const forward=B.sub(A).cross(C.sub(A)).dot(n)>=0;
      out.push(...verts[i],...verts[forward?j:k],...verts[forward?k:j]);
    }
    const g=new THREE.BufferGeometry(); g.setAttribute("position",new THREE.Float32BufferAttribute(out,3));
    g.computeVertexNormals(); save(c,g);
  }
  // Long formal sedan with actual wheel openings.
  const outline=new THREE.Shape(), points=[[-2.56,.347]];
  for(const axle of [rearX,frontX])for(let i=0;i<=9;i++){
    const t=Math.PI*(1-i/9); points.push([axle+.363*Math.cos(t),.315+.363*Math.sin(t)]);
  }
  points.push([2.53,.345],[2.58,.53],[2.50,.772],[1.03,.852],[-1.54,.876],[-2.55,.835],[-2.61,.575]);
  outline.moveTo(...points[0]);for(const p of points.slice(1))outline.lineTo(...p);outline.closePath();
  const shell=new THREE.ExtrudeGeometry(outline,{depth:1.76,bevelEnabled:false});
  shell.translate(0,0,-.88);save(paint,shell);

  const rings=[
    [-2.60,.796,.788,.742,.88],[-2.45,.867,.824,.824,.88],[-1.65,.893,.775,.862,.88],
    [-1.31,1.412,.704,.868,.88],[-1.19,1.457,.677,.87,.88],
    [.30,1.445,.674,.855,.88],[.50,1.401,.715,.851,.88],[1.04,.889,.803,.826,.88],
    [2.39,.822,.822,.778,.88],[2.57,.765,.797,.601,.87],
  ];
  function top(i,u,v,dy=0){
    const [x,y,w]=rings[i], [X,Y,W]=rings[i+1];
    return [x+(X-x)*u,y+(Y-y)*u+dy,(w+(W-w)*u)*v];
  }
  function pane(c,i,u0,u1,v0,v1,h){
    quad(c,top(i,u0,v0,h),top(i,u1,v0,h),top(i,u1,v1,h),top(i,u0,v1,h),up);
  }
  for(let i=0;i<rings.length-1;i++){
    const [x,y,w,sy,sw]=rings[i], [X,Y,W,SY,SW]=rings[i+1];
    pane(i>=3&&i<=5?vinyl:hood,i,0,1,-1,1,0);
    for(const s of [-1,1])quad(i>=3&&i<=5?vinylSide:paint,[x,sy,s*sw],[X,SY,s*SW],[X,Y,s*W],[x,y,s*w],[0,0,s]);
  }
  for(const i of [2,6]){
    pane(rubber,i,.11,.90,-.92,.92,.009);
    pane(glass,i,.16,.86,-.86,.86,.015);
    pane(reflect,i,i===6?.23:.62,i===6?.34:.72,-.79,.79,.020);
  }
  function side(c,i,coords,s,offset=.014){
    const [x,y,w,sy,sw]=rings[i], [X,Y,W,SY,SW]=rings[i+1];
    const corners=[[x,sy,sw],[X,SY,SW],[X,Y,W],[x,y,w]];
    const v=coords.map(([u,v])=>{
      const ws=v<=u?[1-u,u-v,v,0]:[1-v,0,u,v-u];
      const [xx,yy,zz]=[0,1,2].map(k=>corners.reduce((acc,p,j)=>acc+p[k]*ws[j],0));
      return [xx,yy,s*(zz+offset)];
    });
    quad(c,...v,[0,0,s]);
  }
  const rect=(a,b,c,d)=>[[a,c],[b,c],[b,d],[a,d]];
  for(const s of [-1,1]){
    // Separate tiny opera pane with bright trim, and two framed door panes.
    side(rubber,4,rect(.18,.50,.16,.89),s);
    side(glass,4,rect(.21,.477,.21,.84),s,.019);
    side(reflect,4,rect(.224,.469,.70,.81),s,.025);
    side(rubber,4,rect(.535,.99,.16,.89),s);
    side(glass,4,rect(.558,.99,.21,.84),s,.019);
    side(reflect,4,rect(.573,.99,.70,.81),s,.025);
    side(rubber,5,rect(0,.94,.16,.89),s);
    side(glass,5,rect(0,.91,.21,.84),s,.024);
    side(rubber,6,[[.01,.15],[.84,.15],[.24,.87],[.01,.91]],s);
    side(glass,6,[[.02,.22],[.72,.22],[.22,.79],[.02,.84]],s,.021);
    side(chrome,4,rect(.035,.139,.40,.75),s,.018);
    side(glass,4,rect(.047,.125,.443,.707),s,.024);
    side(bright,4,rect(.055,.115,.651,.677),s,.028);
    box(chrome,4.88,.024,.017,0,.795,s*.891);
    box(apron,2.67,.091,.026,-.05,.437,s*.884);
    box(chrome,2.64,.021,.03,-.05,.427,s*.899);
    for(const x of [-1.38,-.43,.90])box(rubber,.017,.255,.021,x,.649,s*.892);
    for(const x of [-1.18,-.26])box(chrome,.138,.034,.023,x,.747,s*.906);
    box(lower,.215,.085,.179,.70,.97,s*.91);
    box(reflect,.017,.052,.125,.596,.971,s*.934);
    box("#af6337",.119,.035,.019,2.34,.642,s*.892);
    box(rose,.115,.081,.024,-2.48,.694,s*.887);

    // Aged exposed adhesive and a curled raised corner of vinyl.
    const patch=[[-1.188,1.462,s*.661],[-.88,1.460,s*.658],[-.93,1.458,s*.505],[-1.124,1.461,s*.513]];
    quad(glue,...patch,up);
    const curl=patch.map(([x,y,z],i)=>[x-(i===1?.108:0),y+(i===1?.073:i===2?.045:.004),z-(i===1?.036*s:0)]);
    quad("#827075",...curl,up);quad("#201d25",...curl,[0,-1,0]);
    quad("#695c61",[.333,1.443,s*.680],[.488,1.413,s*.680],[.442,1.430,s*.559],[.373,1.438,s*.579],up);

    box("#a4724e",1.31,.016,.019,-.21,.567,s*.90);
    for(let i=0;i<4;i++)for(let j=0;j<2;j++)if((i+j)%2===0)
      box("#d9a875",.027,.025,.022,-.77+i*.033,.606+j*.026,s*.902);
    box("#d6a25b",.129,.016,.021,-.368,.648,s*.9);
    box("#d6a25b",.059,.048,.022,-.375,.626,s*.901);
  }

  // Upright waterfall grille, amber corners, vertical tail lamps.
  box(chrome,.099,.20,.585,2.55,.608,0);
  box(rubber,.107,.160,.512,2.568,.609,0);
  for(let j=-3;j<=3;j++)box(chrome,.119,.161,.013,2.571,.609,j*.069);
  for(const s of [-1,1]){
    box(chrome,.079,.159,.507,2.545,.596,s*.568);
    box("#ddd5ba",.087,.107,.338,2.563,.613,s*.509);
    box("#d99141",.087,.103,.117,2.565,.608,s*.744);
    box(rubber,.085,.193,.372,-2.572,.665,s*.661);
    box(rose,.085,.138,.330,-2.593,.671,s*.666);
    box("#502831",.092,.024,.318,-2.600,.674,s*.666);
    box(bright,.090,.026,.171,-2.601,.622,s*.597);
  }
  box(chrome,.135,.077,1.75,2.566,.415,0);
  box(apron,.142,.042,1.711,2.566,.452,0);
  box(chrome,.104,.09,1.75,-2.574,.420,0);
  box(apron,.121,.038,1.70,-2.579,.466,0);
  box(rubber,.067,.101,.31,-2.617,.583,0);
  box("#e3cd99",.077,.066,.243,-2.623,.583,0);
  box("#7f624e",.080,.010,.162,-2.629,.578,0);
  box("#524850",.042,.018,.23,-2.457,.877,0);
  box(rubber,.342,.021,.36,-.128,1.457,0);
  box("#d8ab74",.292,.061,.318,-.128,1.485,0);
  for(const s of [-1,1]){
    box("#5b4430",.169,.008,.004,-.127,1.491,s*.161);
    box("#5b4430",.053,.015,.004,-.132,1.485,s*.161);
  }
  for(const [c,{p,n}] of batches){
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(n,3));
    const m=new THREE.Mesh(g,createPixelMaterial(c));m.castShadow=m.receiveShadow=true;body.add(m);
  }
  carWheels(body,ctx.wheels,ctx.textures,{frontX,rearX,z:.784,r:wheelR,width:.235,rim:"#c5beb3"});
}
