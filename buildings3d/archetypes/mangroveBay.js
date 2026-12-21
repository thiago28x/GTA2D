import * as THREE from "three";
import {createPixelMaterial,createWoodPlankTexture} from "../textures.js";
import {createSignLettering} from "../world-sign.js";
import {createGableEndWalls} from "../geometry.js";

const box=new THREE.BoxGeometry(1,1,1), cylinder=new THREE.CylinderGeometry(.5,.5,1,9);
const m=new Map(),wood=new Map();
const painted=c=>{if(!m.has(c))m.set(c,createPixelMaterial(c));return m.get(c);};
const timber=c=>{if(!wood.has(c))wood.set(c,createPixelMaterial(createWoodPlankTexture(c),{color:"#e6dfc4"}));return wood.get(c);};
const neutral="#74634c", trim="#ded0a2", navy="#4a605f", dark="#3f4c47", tin="#738285";
const quiet="#edba77";
const roofMat=createPixelMaterial("#6f7770");
function sign(text,bg) {
  const cv=document.createElement("canvas");cv.width=512;cv.height=128;
  const ctx=cv.getContext("2d");
  ctx.fillStyle=bg;ctx.fillRect(0,0,512,128);
  ctx.strokeStyle="#f2deb3";ctx.lineWidth=4;ctx.strokeRect(6,7,500,114);
  // An old sign-painter's fish logo, enough contrast for the pixel camera.
  ctx.fillStyle="#f3d49d";ctx.beginPath();ctx.ellipse(62,64,29,15,-.14,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.moveTo(38,63);ctx.lineTo(18,50);ctx.lineTo(19,78);ctx.closePath();ctx.fill();
  ctx.fillStyle=bg;ctx.fillRect(75,57,5,5);
  const [title,sub]=text.split(" / ");ctx.fillStyle="#fff0c4";ctx.textBaseline="middle";ctx.textAlign="center";
  ctx.font="900 53px sans-serif";ctx.fillText(title,294,49,395);
  ctx.font="800 22px monospace";ctx.fillText(sub||"",294,96,393);
  const map=new THREE.CanvasTexture(cv);map.colorSpace=THREE.SRGBColorSpace;map.magFilter=THREE.LinearFilter;map.anisotropy=4;
  const mat=new THREE.MeshLambertMaterial({map,emissiveMap:map,emissive:"#fff0c6",emissiveIntensity:.15});
  mat.userData.nightGlow={seed:31,intensity:.65,dayBase:.17,flicker:false};return mat;
}

export function buildMangroveAsset(spec,seed=1){
  const {w,d,h,kind}=spec,g=new THREE.Group();
  const yr=["#ad9f83","#89a49a","#9ea79a","#a7927d","#a58276"];
  const color=kind==="bayhome"&&!spec.premium?yr[seed%yr.length]:spec.color;
  const plank=timber(color);
  const add=(geo,material,x,y,z,a,b,c,receive=true,cast=true)=>{
    const o=new THREE.Mesh(geo,typeof material==="string"?painted(material):material);
    o.position.set(x,y,z);o.scale.set(a,b,c);o.castShadow=cast;o.receiveShadow=receive;g.add(o);return o;
  };
  const b=(x,y,z,a,yw,zw,col)=>add(box,col,x,y,z,a,yw,zw);
  const cy=(x,y,z,a,b,col)=>add(cylinder,col,x,y,z,a,b,a);
  const putSign=(x,y,z,sw,sh)=>{
    const a=new THREE.Mesh(new THREE.PlaneGeometry(sw,sh),sign(spec.sign,spec.band??spec.color));
    a.position.set(x,y,z);g.add(a);
  };
  if(["fishshop","bayhome","netshed"].includes(kind)){
    const home=kind==="bayhome",shed=kind==="netshed",floor=home?.72:.30;
    // Wall top meets the roof eave underside exactly for every footprint:
    // bayhome used h-1.42 here, leaving its roof floating 0.28m up.
    const wall=h-.68-Math.sin(.24)*d*.29-floor;
    const face=d/2;
    if(home){
      for(const x of [-w*.414,w*.414])for(const z of [-d*.41,d*.41])b(x,floor*.45,z,.28,floor,d*.05,neutral);
    }else b(0,floor*.5,0,w+.17,floor,d+.2,neutral);
    b(0,floor+wall/2,0,w,wall,d,plank);
    // Gable infill so the attic triangle is not open at both ends.
    const gable=createGableEndWalls(w-.02,d-.02,(h-.54+Math.sin(.24)*d*.29-(floor+wall))*.92,plank);
    gable.position.y=floor+wall;g.add(gable);
    b(0,floor+.12,0,w+.25,.24,d+.25,spec.premium?"#e4e0c9":trim);
    // Narrow roof strips let the painted tin grain read in the chase camera.
    for(const side of [-1,1]){
      const cover=d*.58;
      const roof=b(0,h-.54,side*cover*.49,w+.63,.28,cover,roofMat);
      roof.rotation.x=side*.24;
      b(0,h-.92,side*(face+.17),w+.55,.22,.18,spec.band??navy);
    }
    for(let i=0;i<7;i++){
      const x=-w*.456+i*w*.151;
      for(const side of [-1,1]){const seam=b(x,h-.38,side*d*.269,.073,.16,d*.54,tin);seam.rotation.x=side*.24;}
    }
    for(const x of [-w*.31,w*.31]){
      b(x,2.03,face+.06,w*(spec.premium?.24:.18),spec.premium?1.46:.96,.16,trim);
      b(x,2.03,face+.16,w*(spec.premium?.207:.145),spec.premium?1.13:.68,.11,navy);
      b(x,2.03,face+.22,.068,.74,.05,trim);
    }
    if(shed){
      for(const x of [-w*.19,w*.19]){
        b(x,1.52,face+.16,w*.32,2.85,.31,tin);
        for(let y=.52;y<2.88;y+=.26)b(x,y,face+.32,w*.30,.04,.045,dark);
      }
      for(const x of [-w*.38,w*.38])b(x,3.18,face+.24,.29,.20,.30,quiet);
      b(0,.11,face+.42,w+.18,.22,1.04,neutral);
    }else{
      b(w*.20,1.54,face+.10,1.13,2.16,.24,dark);
      b(w*.20,1.79,face+.233,.75,1.02,.05,navy);
      const depth=home?1.23:1.68;
      b(-w*.08,floor+.06,face+depth*.53,w*.87,.13,depth,plank);
      for(const x of [-w*.42,w*.30])b(x,floor+1.17,face+depth*.87,.11,2.38,.11,neutral);
      for(let j=0;j<9;j++){
        const x=-w*.44+j*w*.093,o=b(x,floor+2.50,face+depth*.53,w*.093,.12,depth,j%3===0?trim:(spec.band??navy));
        o.rotation.x=.11;
      }
      if(home){
        for(let j=0;j<3;j++)b(w*.20,.12+j*.16,face+1.7-j*.18,1.78,.23,.61,neutral);
        cy(-w*.32,floor+.35,face+1.12,.41,.57,"#9d6f55");
      }
    }
    if(spec.premium) {
      b(0,3.43,face+.18,w+.5,.18,.51,spec.band??navy);
      for(const x of [-w*.38,w*.38]){
        b(x,floor+.28,face+1.25,.64,.56,.47,"#af9679");
        cy(x,floor+.57,face+1.25,.56,.35,"#828f66");
      }
      if(home){
        for(let i=-2;i<=2;i++) b(i*w*.13,floor+.50,face+1.02,.081,.63,.095,"#e0d7b7");
        b(0,floor+.79,face+1.03,w*.67,.084,.106,"#e0d7b7");
      }
    }
    if(spec.sign){
      // Mount ahead of both the gabled eaves and the shop canopy, not through them.
      const z=face+(shed?d*.075+.10:1.78), y=shed?h-1.02:Math.max(3.18,h-1.48);
      const rear=face+.10;
      for(const x of [-w*.36,w*.36])b(x,y-.23,(z+rear)/2,.13,.19,z-rear,neutral);
      if (spec.signStyle === "mudlark") {
        // Two short lines with their own physical cap heights. No downsampled
        // canvas, fish badge or hairline border competing with the lettering.
        b(0,y,z+.045,w*.86,1.49,.15,spec.band);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(w*.83,1.38),
          new THREE.MeshBasicMaterial({color:"#243733",toneMapped:false}));
        face.position.set(0,y,z+.123);
        g.add(face);
        const [title, subtitle] = spec.sign.split(" / ");
        const name = createSignLettering(title,w*.74,.85,{color:"#fff2c8",depth:0,compact:true});
        const service = createSignLettering(subtitle,w*.68,.55,{color:"#f5c77e",depth:0,compact:true});
        name.scale.x = 1.21;
        service.scale.x = 1.2;
        name.position.set(0,y+.285,z+.137);
        service.position.set(0,y-.365,z+.137);
        g.add(name,service);
      } else {
        b(0,y,z+.045,w*.86,1.10,.15,spec.band??navy);
        putSign(0,y,z+.128,w*.84,1.06);
      }
    }
    for(const s of [-1,1]){
      b(s*(w/2+.04),2.27,-d*.13,.15,1.08,2.0,trim);
      b(s*(w/2+.125),2.27,-d*.13,.064,.78,1.78,navy);
    }
  }else if(kind==="nets"){
    for(const x of [-w*.44,0,w*.44]){
      b(x,1.44,0,.15,2.88,.16,neutral);
      b(x,.24,.6,.30,.45,.37,tin);
    }
    for(const t of [-1,1])b(0,2.49,t*.16,w,.12,.14,neutral);
    for(let j=0;j<18;j++){
      const x=-w*.43+j*w*.048;
      const o=b(x,1.49,.06,.055,1.66,.062,j%2===1?"#8b9c8a":"#b1ad89");o.rotation.z=(j%2?1:-1)*.18;
      if(j%4===0)cy(x,.75,.12,.26,.37,"#b37a56");
    }
    b(0,1.02,.09,w*.85,.054,.074,tin);
  }else if(kind==="gear"){
    for(let i=0;i<3;i++){
      const x=w*(-.32+i*.32),height=i===1?.74:1.10;
      b(x,height/2,0,w*.27,height,d*.78,i===2?navy:spec.color);
      b(x,height,d*.01,w*.28,.14,d*.82,trim);
      for(const s of [-1,1])b(x+s*w*.09,height*.5,d*.41,.08,height*.83,.16,neutral);
    }
  }else if(kind==="marker"){
    for(const x of [-w*.38,w*.38])b(x,1.42,0,.14,2.84,.16,neutral);
    b(0,2.72,0,w+.08,.80,.20,neutral);putSign(0,2.72,.108,w*.96,.75);
  }else if(kind==="splitrail"){
    for(const x of [-w*.47,0,w*.47])b(x,.61,0,.17,1.22,.17,neutral);
    for(const y of [.39,.87])b(0,y,0,w,.16,.19,plank);
  }else if(kind==="gravel"){
    const flat=new THREE.BoxGeometry(w,.055,d,Math.ceil(w/1.8),1,Math.ceil(d/1.8));
    add(flat,plank,0,.031,0,1,1,1,true,false);
  }
  return g;
}
