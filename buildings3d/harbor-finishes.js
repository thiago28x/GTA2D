import * as THREE from "three";

// Palette-neutral, tileable pixel textures. UVs stay in metres so a small
// shop and a giant warehouse don't stretch the same grid over their fronts.
const cache = new Map();
export function harborFinish(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const n=128, canvas=document.createElement("canvas");
  canvas.width=canvas.height=n;
  const ctx=canvas.getContext("2d");
  let seed=714271;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const ink=(value,alpha=1)=>`rgba(${value|0},${value|0},${value|0},${alpha})`;
  function rect(x,y,w,h,c) {
    ctx.fillStyle=c;
    for(const dx of [-n,0,n])for(const dy of [-n,0,n])ctx.fillRect(x+dx,y+dy,w,h);
  }
  const floor=kind==="asphalt"||kind==="gravel"||kind==="grass";
  ctx.fillStyle=ink(kind==="asphalt"?199:kind==="grass"?213:225);
  ctx.fillRect(0,0,n,n);
  for(let j=0;j<45;j++){
    const s=floor?5+rand()*22:1+rand()*9, dx=rand()*n,dy=rand()*n;
    rect(dx|0,dy|0,s|0,(s*(floor?.50:1.7))|0,ink(rand()<.61?90:255,floor?.11:.09));
  }
  if(kind==="grass"){
    for(let i=0;i<64;i++){
      const x=(rand()*n)|0,z=(rand()*n)|0,c=ink(rand()>.42?140:247,.26);
      rect(x,z,1,3,c);rect(x-1,z+1,1,2,c);rect(x+1,z+1,1,1,c);
      if(i%5===0)rect(x-1,z+4,5,1,ink(120,.19));
    }
  } else if(kind==="brick") {
    for(let y=-16;y<n;y+=16) {
      for(let x=y%32===0?-32:-16;x<n;x+=32){
        rect(x+1,y+1,31,15,ink(165+rand()*85,.59));
        rect(x+2,y+2,28,2,ink(255,.18));
        rect(x+2,y+13,30,2,ink(89,.18));
        rect(x, y,32,1,ink(133,.82));
      }
    }
  } else if(kind==="concrete"||kind==="pavement"){
    for(let y=0;y<n;y+=64)for(let x=0;x<n;x+=64){
      rect(x+1,y+1,62,62,ink(190+rand()*62,.25));
      rect(x,y,64,1,ink(112,.53));
      rect(x,y,1,64,ink(112,.53));
      rect(x+3,y+3,2,2,ink(134,.64));
      rect(x+60,y+3,2,2,ink(134,.64));
    }
  } else if(kind==="metal"){
    for(let x=0;x<n;x+=8){
      rect(x,0,2,n,ink(138,.50));rect(x+2,0,1,n,ink(255,.47));
      if(x%32===0)rect(x+4,0,1,n,ink(127,.27));
    }
  } else if(kind==="asphalt"){
    rect(13,25,20,11,ink(113,.46));rect(12,36,23,2,ink(117,.40));
    rect(38,79,24,19,ink(227,.33));
    ctx.strokeStyle=ink(74,.72);ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(16,12);ctx.lineTo(20,20);ctx.lineTo(18,24);ctx.lineTo(29,27);ctx.stroke();
    ctx.beginPath();ctx.moveTo(79,107);ctx.lineTo(90,110);ctx.lineTo(97,118);ctx.lineTo(108,115);ctx.stroke();
  }
  for(let i=0;i<(floor?2100:650);i++){
    const v=rand()<.57?78:255;
    rect((rand()*n)|0,(rand()*n)|0,rand()<.84?1:2,1,ink(v,floor?.15:.12));
  }
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.magFilter=THREE.NearestFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.anisotropy=4;
  cache.set(kind,tex);
  return tex;
}
