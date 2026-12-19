import * as THREE from "three";
import { SOFA_KING_TIRED as cfg } from "../../shared/sofa-king-tired.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

function oldSaleBanner(textures) {
  const canvas=document.createElement("canvas"); canvas.width=512; canvas.height=124;
  const c=canvas.getContext("2d");
  c.save();
  c.beginPath();
  [[0,8],[79,1],[164,5],[260,3],[373,9],[502,4],[508,26],[497,38],[511,52],[505,87],[492,89],[502,109],[477,114],[462,106],[438,118],[389,114],[371,122],[292,112],[200,122],[139,114],[76,123],[38,115],[15,124],[0,111],[5,87],[0,70],[7,52]].forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.closePath(); c.clip(); c.fillStyle="#d1bb94"; c.fillRect(0,0,512,124);
  c.fillStyle="#a88365"; c.fillRect(0,6,512,4); c.fillRect(0,110,512,3);
  for (let i=0;i<70;i++) {
    c.fillStyle=i%2?"#796a4c32":"#fff1cc3a";
    c.fillRect((i*83)%512,(i*43)%124,8+(i*19)%41,1+(i*7)%6);
  }
  c.textAlign="center"; c.textBaseline="middle"; c.font="900 63px sans-serif";
  c.fillStyle="#813a36"; c.fillText("FINAL WEEK",256,54,453);
  c.font="bold 12px sans-serif"; c.fillStyle="#615345";
  c.fillText("CLEARANCE EVENT   /   EST. 2016",256,92);
  for (const x of [74,155,268,426]) {
    c.fillStyle="#795f5133"; c.fillRect(x,3,3,119);
    c.fillStyle="#f8e8bd80"; c.fillRect(x+4,3,2,119);
  }
  c.restore();
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.magFilter=THREE.NearestFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  textures.push(tex);
  return new THREE.Mesh(new THREE.PlaneGeometry(6.7,1.48),new THREE.MeshBasicMaterial({map:tex,alphaTest:.45,toneMapped:false}));
}

export function buildSofaKingTired(recipe,textures) {
  const root=new THREE.Group();
  const {lotW,lotD,bodyW,bodyD,bodyZ}=cfg;
  const front=bodyZ+bodyD/2;
  root.userData.supportSize=[bodyW,bodyD,0,bodyZ];
  root.userData.fitFoundation=true;
  const mat=createPixelMaterial, seed=recipe.seed||6151;
  const paving=createConcreteTexture("#777771",seed);
  const wallTexture=createConcreteTexture("#c0a18c",seed+1);
  textures.push(paving,wallTexture);
  const lot=mat(paving), wall=mat(wallTexture), plum=mat("#53354a"), burgundy=mat("#783f4a"), gold=mat("#e2ad65");
  const limestone=mat("#e7cba4"), bronze=mat("#6b5245"), ink=mat("#293038"), glass=mat("#486264"), paleGlass=mat("#779292");
  const metal=mat("#adb2a9"), rusty=mat("#9a5b51"), roof=mat("#625650");
  function box(w,h,d,x,y,z,m,name="",parent=root) {
    const o=createWorldBox(w,h,d,m); o.position.set(x,y,z); o.name=name; parent.add(o); return o;
  }
  function sign(words,w,h,x,y,z,bg,fg="#fff1d2"){
    const o=createSignPanel(words,w,h,{bgColor:bg,textColor:fg,depth:.07});
    o.position.set(x,y,z); root.add(o); return o;
  }
  const pad=createGroundPad(lotW,.071,lotD,lot,2);
  pad.position.y=-.025; pad.userData.keepPad=true; pad.name="Flush furniture outlet forecourt"; root.add(pad);
  box(bodyW,4.05,bodyD,0,2.025,bodyZ,wall,"Warehouse shell");
  box(bodyW+.18,.18,bodyD+.13,0,4.09,bodyZ,roof,"Flat warehouse roof");
  for (const x of [-8.87,8.87]) box(.25,.30,bodyD+.13,x,4.28,bodyZ,burgundy);
  box(bodyW+.20,.32,.23,0,4.28,bodyZ-bodyD/2,burgundy);
  box(bodyW+.22,.60,.28,0,4.2,front+.01,plum,"Ribbed front fascia");
  box(bodyW+.27,.09,.32,0,4.52,front+.012,gold);
  box(bodyW+.24,.075,.32,0,3.88,front+.021,limestone);
  sign("SOFA KING TIRED",11.7,1.0,-1.08,4.21,front+.22,"#552942");
  for (const sx of [-8.05,7.95]) {
    box(.78,.15,.11,sx,4.2,front+.20,gold);
    box(.55,.071,.13,sx,4.37,front+.203,limestone);
  }
  box(bodyW+.16,.18,.87,0,3.01,front+.34,burgundy,"Shallow rain hood");
  box(bodyW+.16,.054,.90,0,2.92,front+.34,gold);
  box(bodyW,.25,.10,0,.13,front+.032,bronze);
  for(const x of [-6.8,-3.75,.0,3.52]){
    box(2.77,1.67,.081,x,1.42,front+.043,plum);
    box(2.60,1.51,.075,x,1.42,front+.103,glass);
    box(2.59,.28,.025,x,1.90,front+.148,paleGlass);
    box(.038,1.48,.04,x,1.42,front+.161,limestone);
    box(2.78,.07,.115,x,.6,front+.14,limestone);
  }
  // The clearance banner is older than the furniture under it.
  for(const x of [-8.04,-1.45]) {
    const tie=box(.055,.76,.022,x,2.46,front+.197,bronze);
    tie.rotation.z=x<-3?-.17:.17;
  }
  const banner=oldSaleBanner(textures);
  banner.position.set(-4.75,1.84,front+.242); banner.rotation.z=-.035;
  banner.name="Sun-bleached torn FINAL WEEK banner"; root.add(banner);
  box(1.9,2.47,.11,1.74,1.24,front+.073,plum);
  box(1.70,2.23,.07,1.74,1.20,front+.161,glass);
  box(.051,2.18,.06,1.74,1.21,front+.202,limestone);
  for(const x of [1.57,1.91])box(.17,.04,.06,x,1.1,front+.23,metal);
  sign("SHOWROOM",2.03,.31,1.74,2.67,front+.19,"#61384d");
  box(2.32,.015,3.7,1.74,.023,front+1.85,limestone,"Level showroom walk");
  box(3.45,2.27,.11,6.68,1.17,front+.062,ink,"Loading shutter surround");
  box(3.22,2.13,.083,6.68,1.14,front+.137,metal);
  for(let i=0;i<12;i++)box(3.19,.032,.037,6.68,.21+i*.167,front+.192,rusty);
  sign("PICKUP",1.67,.32,6.68,2.53,front+.196,"#552942");
  for(const x of [-9.01,9.01]){
    for(let i=0;i<13;i++)box(.038,2.22,.044,x,1.6,bodyZ-3.21+i*.52,bronze);
    box(.066,.13,bodyD,x,2.77,bodyZ,gold);
  }
  for(const x of [-6.88,7.42]){
    box(.94,.29,.81,x,4.31,bodyZ-2.42,metal,"Roof vent");
    for(const dx of [-.24,-.08,.08,.24])box(.036,.022,.54,x+dx,4.47,bodyZ-2.42,ink);
  }
  for(const x of [-9.15,-6.50,-3.85,3.70,6.35,9.0])box(.055,.012,3.55,x,.024,6.38,limestone,"Parking divider");
  for(const x of [-6.5,6.35])box(5.29,.012,.055,x,.024,4.63,limestone);
  for(const x of [5.1,8.24])box(.10,.014,1.68,x,.025,front+1.29,gold,"Pickup boundary");

  // Supersized, recognizable silhouette: padded arms and a reclined headrest,
  // with a leg rest projecting from the sloped seat and a side crank.
  const chair=new THREE.Group(); chair.name="Oversized leather recliner";
  chair.position.set(-.5,4.2,bodyZ-.15); chair.rotation.y=-.20;
  root.add(chair);
  const leather=mat("#9d5949"), welt=mat("#d59877"), shadow=mat("#663b37"), cushion=mat("#b97259");
  function upholstered(w,h,d,x,y,z,angle,material,name,r=.16){
    const shape=new THREE.Shape();
    const a=w/2-r,b=h/2-r;
    shape.moveTo(-a,-b); shape.lineTo(a,-b); shape.lineTo(a,b); shape.lineTo(-a,b); shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:Math.max(.04,d-2*r),bevelEnabled:true,bevelSize:r,bevelThickness:r,bevelSegments:1,steps:1});
    geo.translate(0,0,-(d-2*r)/2);
    const o=new THREE.Mesh(geo,material);
    o.castShadow=o.receiveShadow=true; o.name=name; o.position.set(x,y,z); o.rotation.x=angle; chair.add(o); return o;
  }
  for(const x of [-2.45,2.45])box(.18,.14,4.9,x,.095,0,bronze,"Steel rooftop mount",chair);
  box(4.9,.21,4.2,0,.25,-.23,ink,"Chair floor base",chair);
  upholstered(5.35,1.18,3.74,0,.88,-.24,0,shadow,"Recliner skirt");
  upholstered(3.78,.72,2.85,0,1.65,.26,-.09,cushion,"Deep padded seat");
  upholstered(3.90,2.83,.59,0,2.79,-1.28,-.46,leather,"Reclined padded back");
  upholstered(3.55,1.27,.68,0,3.67,-1.76,-.46,cushion,"Pillow headrest");
  upholstered(3.70,.98,.51,0,2.45,-.98,-.46,leather,"Lumbar pillow",.11);
  box(3.44,.035,.049,0,3.15,-1.04,welt,"Stitched headrest welt",chair).rotation.x=-.46;
  for(const x of [-2.26,2.26]){
    upholstered(.86,1.65,3.54,x,1.39,-.24,0,leather,"Recliner arm");
    upholstered(1.09,.60,3.44,x,2.06,-.14,.04,cushion,"Padded arm top");
    box(.047,.042,2.8,x*1.18,1.87,-.11,welt,"Armrest piping",chair);
  }
  for(const x of [-1.33,1.33]) {
    const link=box(.14,.14,1.6,x,1.03,1.87,ink,"Extended scissor link",chair);
    link.rotation.x=-.26;
  }
  upholstered(3.60,.78,.54,0,1.57,2.31,1.35,cushion,"Raised footrest");
  upholstered(3.65,.86,.46,0,1.32,2.63,.91,leather,"Front footrest roll",.13);
  box(.17,.85,.12,2.78,1.24,.38,bronze,"Recline lever",chair).rotation.x=-.31;
  box(.26,.12,.17,2.80,1.63,.52,gold,"Lever grip",chair);
  return root;
}
