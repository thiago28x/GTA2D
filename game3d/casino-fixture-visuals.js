import * as THREE from "three";
import {CASINO_GAMES,ROULETTE_WHEEL,SLOT_SYMBOLS,rouletteColor,slotCabinet} from "../shared/casino-games.js";

const TAU=Math.PI*2,rand=a=>a[Math.floor(Math.random()*a.length)];
const ink={cherry:"#bd415e",bell:"#a56d2e",pearl:"#467b8b",diamond:"#9261af",seven:"#ad3857"};
const glyph={cherry:"●",bell:"♟",pearl:"○",diamond:"♦",seven:"7"};
const pickDie=()=>1+Math.floor(Math.random()*6);
const diePips=[[],[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],
  [[-1,-1],[1,-1],[-1,1],[1,1]],[[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],
  [[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]]];
function texture(width,height,paint){
  const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d"),tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;tex.magFilter=THREE.NearestFilter;
  tex.minFilter=THREE.NearestFilter;tex.generateMipmaps=false;
  if(paint)paint(ctx);
  return {ctx,tex};
}

export function casinoFixtureVisuals(parent,props){
  const geo=new Set(),mats=new Set(),maps=new Set(),fixtures=new Map();
  const material=o=>{const m=new THREE.MeshBasicMaterial({toneMapped:false,...o});mats.add(m);return m;};
  const image=(w,h,paint)=>{
    const t=texture(w,h,paint);maps.add(t.tex);return {...t,mat:material({map:t.tex})};
  };
  const box=new THREE.BoxGeometry(1,1,1),plane=new THREE.PlaneGeometry(1,1),rod=new THREE.CylinderGeometry(.5,.5,1,8),
    sphere=new THREE.SphereGeometry(1,7,5);
  [box,plane,rod,sphere].forEach(g=>geo.add(g));
  const brass=material({color:"#b99059"}),rose=material({color:"#f490ab"}),pearl=material({color:"#f4e6c3"}),
    green=material({color:"#79e0be"}), chip=material({color:"#e688a8"});
  const diceFaces=Array.from({length:6},(_,i)=>image(32,32,c=>{
    c.fillStyle="#ece0bf";c.fillRect(0,0,32,32);c.fillStyle="#3b243c";
    for(const [x,y] of diePips[i+1]){c.beginPath();c.arc(16+x*8,16+y*8,2.7,0,TAU);c.fill();}
  }).mat);
  const cardFace=image(32,48,c=>{
    c.fillStyle="#f7e9cb";c.fillRect(0,0,32,48);
    c.fillStyle="#af415b";c.font="bold 20px sans-serif";c.textAlign="center";c.textBaseline="middle";
    c.fillText("♦",16,25);c.fillRect(3,4,4,4);c.fillRect(25,40,4,4);
  }).mat;
  const disk=image(128,128,c=>{
    for(const [i,n] of ROULETTE_WHEEL.entries()){
      const a=(i/37-.25)*TAU, b=((i+1)/37-.25)*TAU;
      c.fillStyle={red:"#a84759",black:"#202531",green:"#397c60"}[rouletteColor(n)];
      c.beginPath();c.moveTo(64,64);c.arc(64,64,63,a,b);c.closePath();c.fill();
    }
    c.fillStyle="#694c3e";c.beginPath();c.arc(64,64,27,0,TAU);c.fill();
    c.fillStyle="#dab26b";c.beginPath();c.arc(64,64,10,0,TAU);c.fill();
  });
  // Cut away the square corners of the rotor texture.
  disk.mat.transparent=true;disk.mat.alphaTest=.5;
  const mesh=(g,geom,mat,w,h,d,x,y,z)=>{
    const o=new THREE.Mesh(geom,mat);o.scale.set(w,h,d);o.position.set(x,y,z);g.add(o);return o;
  };
  function paintReels(f,symbols){
    const key=symbols.join(",");
    if(f.reelKey===key)return;
    f.reelKey=key;
    const {ctx:c,tex}=f.screen;
    c.fillStyle="#382942";c.fillRect(0,0,96,32);
    c.textAlign="center";c.textBaseline="middle";c.font="bold 22px sans-serif";
    symbols.forEach((s,i)=>{
      c.fillStyle="#f6e7cc";c.fillRect(2+i*32,2,28,28);
      c.fillStyle="#e0baaa";c.fillRect(2+i*32,25,28,5);
      c.fillStyle=ink[s];c.fillText(glyph[s],16+i*32,16);
    });
    c.fillStyle="#9e5c8340";c.fillRect(0,16,96,1);tex.needsUpdate=true;
  }
  for(const [id,p] of props.entries()){
    const kind=CASINO_GAMES[p.type];if(!kind)continue;
    const g=new THREE.Group();g.name="Animated "+p.type;g.position.set(p.x,p.y??0,p.z);g.rotation.y=p.heading??0;parent.add(g);
    const {w,d,h}=p, f={g,p,kind,event:null,last:0,up:p.level==="mezzanine"};
    if(kind==="slots"){
      f.screen=image(96,32);
      mesh(g,plane,f.screen.mat,w*.552,h*.153,1,0,h*.746,d*.346);
      f.lever=new THREE.Group();f.lever.position.set(w*.475,h*.590,d*.12);g.add(f.lever);
      mesh(f.lever,rod,brass,.064,.19,.064,0,.095,0);
      mesh(f.lever,sphere,p.variant==="pearl"?green:rose,.052,.052,.052,0,.192,0);
      paintReels(f,[rand(SLOT_SYMBOLS),rand(SLOT_SYMBOLS),rand(SLOT_SYMBOLS)]);
    }else if(kind==="roulette"){
      f.radius=Math.min(d*.31,w*.17)*.84;f.cx=-w*.305;
      f.rotor=mesh(g,plane,disk.mat,f.radius*2,f.radius*2,1,f.cx,h+.111,0);
      f.rotor.rotation.set(-Math.PI/2,0,0);
      f.ball=mesh(g,sphere,pearl,.028,.028,.028,f.cx,h+.152,f.radius*.81);
    }else if(kind==="craps"){
      f.dice=[0,1].map(i=>mesh(g,box,
        [diceFaces[1],diceFaces[4],diceFaces[0],diceFaces[5],diceFaces[2],diceFaces[3]],
        .083,.083,.083,-.12+i*.24,h-.078,d*.10));
      f.dice.forEach(o=>{o.material=o.material.slice();});
    }else{
      f.cards=Array.from({length:5},()=>mesh(g,plane,cardFace,.087,.121,1,0,h+.018,0));
      f.chip=mesh(g,rod,chip,.083,.025,.083,-w*.21,h+.04,0);
      f.cards.forEach((o,i)=>{
        o.rotation.x=-Math.PI/2;o.position.set((i-2)*.116,h+.019,-d*.18);
      });
    }
    fixtures.set(id,f);
  }
  let reserved=null,sound=null;
  function play(id,event,ambient=false){
    const f=fixtures.get(id);if(!f||ambient&&(reserved===id||f.event||performance.now()<f.last+850))return;
    f.event={...event,start:performance.now()};
    sound?.({id,x:f.p.x,z:f.p.z,elevY:f.up?f.p.y:0},f.event,ambient);
  }
  function ambient(id){
    const f=fixtures.get(id);if(!f)return null;
    if(f.event)return f.event;
    const {kind}=f;
    play(id,{kind,ms:kind==="roulette"?2600:kind==="slots"?2850:kind==="craps"?800:850,
      reels:kind==="slots"?Array.from({length:3},()=>rand(slotCabinet(f.p.variant).reel)):null,
      wheel:kind==="roulette"?rand(ROULETTE_WHEEL):null,dice:kind==="craps"?[pickDie(),pickDie()]:null},true);
    return f.event;
  }
  function update(hideUpper){
    const now=performance.now();
    for(const f of fixtures.values()){
      f.g.visible=!hideUpper||!f.up;
      const e=f.event;if(!e)continue;
      const t=Math.min(1,(now-e.start)/e.ms),{p,kind}=f;
      if(kind==="slots"){
        f.lever.rotation.x=Math.sin(Math.PI*Math.min(1,t*3.4))*.98;
        if(t===1||!f.lastPaint||now-f.lastPaint>94){
          const row=e.reels??["cherry","bell","seven"];
          paintReels(f,row.map((s,i)=>t>.60+i*.17?s:rand(SLOT_SYMBOLS)));f.lastPaint=now;
        }
      }else if(kind==="roulette"){
        const finish=1-(1-t)**3,spin=finish*TAU*3.1;
        f.rotor.rotation.z=spin;
        const pocket=(ROULETTE_WHEEL.indexOf(e.wheel)+.5)/37*TAU;
        const ballAngle=spin-pocket+TAU*4*(1-t)**2;
        const r=f.radius*(.98-.28*t);
        f.ball.position.set(f.cx+Math.sin(ballAngle)*r,p.h+.167-.016*t,Math.cos(ballAngle)*r);
      }else if(kind==="craps"){
        f.dice.forEach((o,i)=>{
          const n=e.dice?.[i]??i+1, hop=Math.abs(Math.sin(t*9))*Math.pow(1-t,1.5);
          o.position.set((i-.5)*(.20+.25*t),p.h-.078+.31*hop,(t-.45)*p.d*.45+i*.052);
          o.rotation.set(t===1?0:t*18,t===1?i*.7:t*15,t===1?0:t*16);
          o.material[2]=diceFaces[n-1];
        });
      }else{
        f.cards.forEach((o,i)=>{
          const r=Math.max(0,Math.min(1,(t-i*.075)*1.8));
          o.position.set((i-2)*.116*r,p.h+.019+Math.sin(Math.PI*r)*.068,p.d*(.32-.50*r));
          o.rotation.z=(1-r)*.54+i*.055;
        });
        f.chip.position.x=-p.w*(.26-.27*t);f.chip.position.y=p.h+.035+Math.sin(t*Math.PI)*.083;
      }
      if(t===1){f.event=null;f.last=now;}
    }
  }
  return {play,ambient,update,reserve:id=>{reserved=id;},setSound:fn=>{sound=fn;},dispose(){
    for(const f of fixtures.values())f.g.removeFromParent();
    geo.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());maps.forEach(t=>t.dispose());fixtures.clear();
  }};
}
