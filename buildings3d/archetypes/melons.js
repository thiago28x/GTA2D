import * as THREE from "three";
import { MELONS } from "../../shared/melons.js";
import { createGroundPad, createHipRoof, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createCorrugatedTexture, createDrivewayTexture, createPixelMaterial } from "../textures.js";
import { createBulbMaterial, createFrontDoor, createPicnicTable } from "../props.js";
import { createSignLettering, createSignPanel } from "../world-sign.js";

const flat=color=>new THREE.MeshBasicMaterial({color,toneMapped:false});
function plaqueShape(parent,points,color,z=.12,depth=.07) {
  const shape=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),flat(color));
  mesh.position.z=z;parent.add(mesh);return mesh;
}
const polygon=(x,y,r,points=14)=>Array.from({length:points},(_,i)=>{
  const t=i*2*Math.PI/points;
  return [x+Math.cos(t)*r,y+Math.sin(t)*r];
});

function watermelonCrest() {
  const crest=new THREE.Group();
  plaqueShape(crest,[[-2.27,.08],[-1.79,.37],[1.79,.37],[2.27,.08],[1.76,-.17],[-1.76,-.17]],"#ffba78",0);
  plaqueShape(crest,[[-1.10,-.52],[-1.35,.46],[-.92,1.04],[.92,1.04],[1.35,.46],[1.10,-.52],[0,-.90]],"#27483c",.02);
  plaqueShape(crest,[[-1.00,-.47],[-1.245,.42],[-.868,.94],[.868,.94],[1.245,.42],[1.00,-.47],[0,-.78]],"#f3bd77",.10);
  plaqueShape(crest,[[-.917,-.40],[-1.164,.39],[-.814,.85],[.814,.85],[1.164,.39],[.917,-.40],[0,-.68]],"#305447",.155);
  const rind=(x,y,scale,angle)=>{
    const slice=new THREE.Group();slice.position.set(x,y,.225);slice.rotation.z=angle;crest.add(slice);
    const curve=(r,py,n=10)=>[ [0,.409], ...Array.from({length:n+1},(_,i)=>{
      const q=(.08+i/n*.84)*Math.PI;
      return [r*Math.cos(q),py-r*.69*Math.sin(q)];
    }) ];
    plaqueShape(slice,curve(.65,.071),"#153d37",0);
    plaqueShape(slice,curve(.604,.05),"#6db771",.054);
    plaqueShape(slice,curve(.532,.066),"#f4e4aa",.130);
    plaqueShape(slice,curve(.473,.078),"#ea668c",.183);
    for(const [x,y,k] of [[-.24,-.015,-1],[-.10,-.10,-1],[.062,-.123,0],[.211,-.039,1],[.043,.045,1]]){
      plaqueShape(slice,[[x-.04,y],[x-.01,y-.047],[x+.024,y-.041],[x+.032+k*.029,y+.041]],"#463442",.244,.023);
    }
    slice.scale.setScalar(scale);
  };
  rind(-.56,.237,1.22,-.27);
  rind(.63,.207,1.22,.25);
  for(const [x,y] of [[0,.657],[-1.48,.29],[1.48,.29]]){
    plaqueShape(crest,polygon(x,y,.085,4),"#fff2bf",.23);
  }
  crest.name="Melons twin watermelon crest";
  return crest;
}

export function buildMelons(recipe,textures) {
  const p=recipe.palette, {lotW,lotD,body,porch,rails}=MELONS;
  const g=new THREE.Group(), wallH=3.15, front=body.z+body.d/2, rear=body.z-body.d/2;
  g.userData.supportSize=[body.w,body.d,body.x,body.z];
  g.userData.fitFoundation=true;
  const textured=(fn,c,seed)=>{
    const t=fn(c,recipe.seed+seed);textures.push(t);return createPixelMaterial(t);
  };
  const asphalt=textured(createDrivewayTexture,"#4a4653",7);
  const concrete=textured(createConcreteTexture,"#ad9f9d",16);
  const stucco=textured(createConcreteTexture,p.wall,23);
  const roof=textured(createCorrugatedTexture,p.roof,32);
  const [berry,pink,cream,green,pine,metal,shadow]=
    [p.roofTrim,p.awning,"#fff0d8","#5c9b72","#356753","#503e43","#28443a"].map(c=>createPixelMaterial(c));
  const lamp=createBulbMaterial("#ffca87");
  const window=createPixelMaterial("#3c5960",{emissive:"#3b5552",emissiveIntensity:.25});
  const screen=flat("#397252"), bright=flat("#6eae72"), tv=flat("#294940");
  const yellow=flat("#f5cc7e");

  const box=(w,h,d,x,y,z,m,name)=>{
    const mesh=createWorldBox(w,h,d,m);
    mesh.position.set(x,y,z);if(name)mesh.name=name;
    g.add(mesh);return mesh;
  };
  const pad=(w,h,d,x,y,z,m)=>{
    const mesh=createGroundPad(w,h,d,m);
    mesh.position.set(x,y,z);mesh.userData.parking=true;
    g.add(mesh);return mesh;
  };
  const sign=(text,w,h,x,y,z,bg=p.signBg,ink=p.signText,rotation=0)=>{
    const mesh=createSignPanel(text,w,h,{bgColor:bg,textColor:ink,depth:.12});
    mesh.position.set(x,y,z);mesh.rotation.y=rotation;
    g.add(mesh);return mesh;
  };

  // A genuine clear asphalt apron; paint and tire stops flank the terrace gate.
  pad(lotW,.055,lotD,0,0,0,asphalt);
  pad(porch.w,.16,porch.d,porch.x,.065,porch.z,concrete);
  pad(1.66,.09,1.07,0,.035,1.96,concrete);
  for(const x of [-7.96,-5.78,-3.60,-1.43,1.43,3.60,5.78,7.96])pad(.073,.012,3.87,x,.034,4.43,cream);
  for (const x of [-6.83,-4.68,-2.51,2.51,4.68,6.83])pad(1.61,.039,.15,x,.050,2.57,concrete);
  for(let i=0;i<7;i++)pad(1.55,.008,.15,0,.037,2.78+i*.51,cream);
  // Chalk-like patio tiles spaced far enough to avoid noisy tiny grids.
  for(const x of [-5.08,-3.90,-2.72,-1.54,1.54,2.72,3.90,5.08]){
    pad(.026,.008,3.04,x,.144,porch.z,metal);
  }
  for(const z of [-.77,.21,1.18])pad(12.21,.007,.022,0,.145,z,metal);

  box(body.w+.11,.16,body.d+.11,0,.08,body.z,concrete);
  box(body.w,wallH,body.d,0,.16+wallH/2,body.z,stucco,"Melons sports bar shell");
  box(body.w+.064,.24,.11,0,.35,front+.049,berry);
  const top=createHipRoof({width:body.w,depth:body.d,ridgeHeight:1.0,overhang:.24,
    fasciaHeight:.16,roofMaterial:roof,trimMaterial:berry});
  top.position.set(0,.15+wallH,body.z);g.add(top);
  box(1.32,.35,.92,2.41,4.45,body.z-.29,metal);
  box(1.48,.094,1.02,2.41,4.64,body.z-.29,berry);

  // Art Deco corner cap and large hot-watermelon lettering. Entire sign above the awning.
  box(6.08,.67,.38,-1.04,3.74,front+.085,pink);
  box(6.16,.104,.44,-1.04,4.119,front+.106,berry);
  box(3.21,.36,.34,-2.53,4.24,front+.083,pink);
  box(3.3,.09,.40,-2.53,4.43,front+.105,cream);
  const main=sign(recipe.melons.signText,6.04,1.01,-1.02,3.68,front+.306,"#263b34","#ff9fba");
  main.name="Melons watermelon-pink marquee";
  const badge=watermelonCrest();
  badge.position.set(-2.43,5.25,front+.294);badge.scale.setScalar(1.10);g.add(badge);
  sign("WINGS",1.61,.49,4.62,3.02,front+.195,"#672941","#ffebbf");
  sign("SPORTS BAR",3.25,.40,3.91,3.64,front+.336,"#38644d","#fff0c4");

  const door=createFrontDoor({width:1.42,height:2.25,doorColor:p.door,hasAwning:false});
  door.position.set(0,.154,front+.058);door.name="Patio entry";g.add(door);
  for(const x of [-3.40,3.40]){
    box(3.47,1.69,.14,x,1.52,front+.07,berry);
    for(const dx of [-1.04,0,1.04]){
      box(.964,1.47,.043,x+dx,1.56,front+.162,window);
      box(.72,.048,.024,x+dx-.052,2.08,front+.193,cream);
      box(.91,.046,.026,x+dx,1.19,front+.191,pine);
    }
    box(3.64,.136,.33,x,.705,front+.143,pink);
  }
  for (const side of [-1,1]){
    const edge=side*(body.w/2+.079);
    box(.12,.16,6.12,edge,2.47,body.z+.014,berry);
    for(const z of [body.z+.15,body.z+2.13]){
      box(.16,1.31,1.41,edge,1.46,z,berry);
      box(.042,1.13,1.22,edge+side*.092,1.49,z,window);
    }
    for(const tiers of [2.63,2.77])box(.12,.06,5.96,edge,tiers,body.z,cream);
  }
  sign("MELONS",2.96,.66,body.w/2+.151,2.85,body.z-.48,"#294638","#ff9fba",Math.PI/2);
  box(.88,1.85,.13,-3.41,1.10,rear-.068,shadow);

  // Deep striped roof over the outdoor seating, with an open centered walk-through.
  const width=12.35, pieces=22, span=width/pieces;
  for(let i=0;i<pieces;i++){
    const awning=box(span+.009,.109,3.29,0-width*.5+span*(i+.5),2.63,.11,i%2?cream:green);
    awning.rotation.x=.119;
  }
  box(width+.097,.143,.13,0,2.40,1.761,pine);
  for(const x of [-5.98,-1.42,1.42,5.98]){
    box(.149,2.26,.161,x,1.274,1.58,green);
    box(.24,.136,.28,x,.235,1.58,berry);
  }
  for(const lane of rails){
    box(lane.w,.12,lane.d,lane.x,1.02,lane.z,pine);
    box(lane.w,.060,lane.d,lane.x,.65,lane.z,pink);
    const front=lane.w>lane.d, n=front?11:7;
    for(let i=0;i<n;i++){
      const t=(i+.5)/n-.5;
      box(.043,.70,.047,lane.x+(front?t*lane.w:0),.615,lane.z+(front?0:t*lane.d),green);
    }
  }
  for(const x of [-4.87,-2.6,2.56,4.68]){
    const table=createPicnicTable({woodColor:"#d59a81",darkColor:"#723e51"});
    table.position.set(x,.151,.14);table.rotation.y=Math.PI/2;g.add(table);
  }
  for(let i=0;i<19;i++){
    const x=(i-9)*.634, sag=.032*Math.cos(i*Math.PI/5.5);
    const bulb=new THREE.Mesh(new THREE.SphereGeometry(.057,8,5),lamp);
    bulb.position.set(x,2.307+sag,1.724);g.add(bulb);
    box(.025,.086,.028,x,2.360+sag*.5,1.727,metal);
  }

  // Patio game screen is authored decor: field lines, score and pennant accents.
  const sx=4.18, sy=1.69, sz=front+.244;
  box(1.73,1.01,.11,sx,sy,sz,shadow,"Patio sports scoreboard");
  box(1.58,.87,.028,sx,sy,sz+.079,tv);
  box(1.43,.49,.012,sx,sy-.093,sz+.100,screen);
  for (const dx of [-.51,-.26,0,.26,.51])box(.014,.442,.01,sx+dx,sy-.09,sz+.113,cream);
  for(const dy of [-.31,.125])box(1.4,.014,.011,sx,sy+dy,sz+.119,bright);
  const score=createSignLettering("HOME 21   AWAY 14",1.44,.133,{color:"#fff4d4",depth:.003});
  score.position.set(sx,sy+.29,sz+.123);g.add(score);
  sign("GAME ON",1.94,.33,-3.68,2.09,front+.275,"#662b45","#ffebbf");

  return g;
}
