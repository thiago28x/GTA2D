import * as THREE from "three";
import {CASINO_GAMES,ROULETTE_WHEEL,SLOT_SYMBOLS,rouletteColor,newCasinoGame,startCasinoRound,SLOT_SPIN_MS,slotReelStop,slotResultTier} from "../shared/casino-games.js";
import {casinoSlotShow,slotReducedMotion,slotResultLife} from "./casino-slot-show.js";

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

export function casinoFixtureVisuals(parent,props,focusLayer=null){
  const geo=new Set(),mats=new Set(),maps=new Set(),fixtures=new Map(),slotShow=casinoSlotShow(parent,props);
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
  function paintReels(f,symbols,scroll=null,locked=0,tier=null){
    const key=JSON.stringify([symbols,scroll,locked,tier]);
    if(f.reelKey===key)return;
    f.reelKey=key;
    const {ctx:c,tex}=f.screen;
    c.fillStyle="#382942";c.fillRect(0,0,96,32);
    c.textAlign="center";c.textBaseline="middle";c.font="bold 22px sans-serif";
    const won=Boolean(tier&&tier!=="push"&&tier!=="lose");
    symbols.forEach((s,i)=>{
      const x=i*32, match=won&&(symbols[0]===symbols[2]||i<2);
      c.fillStyle="#f6e7cc";c.fillRect(2+x,2,28,28);
      c.fillStyle="#e0baaa";c.fillRect(2+x,25,28,5);
      if(match||tier==="push"&&i===0){
        c.fillStyle=match?"#a4edb6":"#f1ce91";c.fillRect(x+2,2,28,28);
      }
      c.save();c.beginPath();c.rect(x+3,3,26,26);c.clip();
      const amount=scroll?.[i]?.offset??0;
      c.fillStyle=ink[s];c.fillText(glyph[s],x+16,16+amount);
      if(amount){
        const next=scroll[i].next;
        c.fillStyle=ink[next];c.fillText(glyph[next],x+16,16+amount-28);
      }
      c.restore();
      if(i<locked){
        c.strokeStyle=match?"#267749":tier==="lose"?"#a05669":"#af8765";
        c.strokeRect(x+2.5,2.5,27,27);
      }
    });
    c.fillStyle=won?"#38976566":tier==="lose"?"#ac485d66":"#9e5c8340";
    c.fillRect(0,16,96,1);tex.needsUpdate=true;
  }
  for(const [id,p] of props.entries()){
    const kind=CASINO_GAMES[p.type];if(!kind)continue;
    const g=new THREE.Group();g.name="Animated "+p.type;g.position.set(p.x,p.y??0,p.z);g.rotation.y=p.heading??0;parent.add(g);
    const {w,d,h}=p, f={g,p,kind,event:null,last:0,up:p.level==="mezzanine",layer:focusLayer?.(p)};
    if(kind==="slots"){
      f.screen=image(96,32);
      mesh(g,plane,f.screen.mat,w*.552,h*.153,1,0,h*.746,d*.346);
      f.lever=new THREE.Group();f.lever.position.set(w*.475,h*.590,d*.12);g.add(f.lever);
      mesh(f.lever,rod,brass,.064,.19,.064,0,.095,0);
      mesh(f.lever,sphere,p.variant==="pearl"?green:rose,.052,.052,.052,0,.192,0);
      // Park the cabinet on an ordinary display, never a fake win.
      f.lastRow=[id,id+2,id+4].map(i=>SLOT_SYMBOLS[i%SLOT_SYMBOLS.length]);
      paintReels(f,f.lastRow);
      slotShow.bind(f);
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
  let reserved=null,sound=null,onSlotResult=null;
  function play(id,event,ambient=false){
    const f=fixtures.get(id),now=performance.now();
    if(!f||ambient&&(reserved===id||f.event||now<(f.result?.at+slotResultLife(f.result?.tier)||f.last+850)))return null;
    if(f.event)f.event.cancelled=true;
    f.result=null;f.event={...event,start:now};
    sound?.({id,x:f.p.x,z:f.p.z,elevY:f.up?f.p.y:0},f.event,ambient);
    return f.event;
  }
  function ambient(id,guest=null){
    const f=fixtures.get(id);if(!f)return null;
    const {kind}=f;
    if(kind==="slots"){
      if(f.event||reserved===id)return null;
      // Use the player's exact round and paytable, with a throwaway chip
      // balance isolated from both the player and the saved game.
      const game=newCasinoGame("slots",f.p.variant);
      startCasinoRound(game,{chips:20},20);
      return play(id,{kind,ms:SLOT_SPIN_MS,reels:game.reels,outcome:game.outcome,
        paid:game.paid,stake:game.stake,tier:slotResultTier(game),guest},true);
    }
    if(f.event)return f.event;
    return play(id,{kind,ms:kind==="roulette"?2600:kind==="craps"?800:850,
      wheel:kind==="roulette"?rand(ROULETTE_WHEEL):null,dice:kind==="craps"?[pickDie(),pickDie()]:null},true);
  }
  function updateSlot(f,id,now){
    const e=f.event,elapsed=e?now-e.start:0;
    const reduced=slotReducedMotion();
    if(e){
      const pull=Math.min(1,elapsed/710);
      f.lever.rotation.x=(reduced?.55:1.17)*Math.sin(pull*Math.PI)**.85;
      if(elapsed>=e.ms){
        const tier=e.tier??slotResultTier(e);
        f.result={id,tier,net:Math.max(0,e.paid-e.stake),guest:e.guest??null,at:now,
          x:f.p.x,z:f.p.z,elevY:f.up?f.p.y:0};
        f.lever.rotation.x=0;f.event=null;f.last=now;
        if(f.g.visible)paintReels(f,e.reels,null,3,tier);
        slotShow.announce(f,f.result);
        onSlotResult?.(f.result);
      }else if(f.g.visible&&(!f.lastPaint||now-f.lastPaint>67)){
        const row=e.reels,locked=row.filter((_,i)=>elapsed>=slotReelStop(e.ms,i)).length;
        const scroll=row.map((_,i)=>{
          if(i<locked||reduced)return null;
          const band=elapsed/(99+11*i)+(id*7+i*11);
          const ix=Math.floor(band),speed=28*(band-ix);
          return {symbol:SLOT_SYMBOLS[ix%SLOT_SYMBOLS.length],next:SLOT_SYMBOLS[(ix+1)%SLOT_SYMBOLS.length],offset:Math.round(speed)};
        });
        const before=f.lastRow??["cherry","bell","pearl"];
        paintReels(f,row.map((s,i)=>i<locked?s:scroll[i]?.symbol??before[i]),scroll,locked);
        f.lastPaint=now;
      }
      if(!f.event)f.lastRow=e.reels;
    }
    if(f.result&&now-f.result.at>=slotResultLife(f.result.tier)){
      f.result=null;f.last=now-850;
      if(f.g.visible)paintReels(f,f.lastRow);
    }
    const locked=f.event?f.event.reels.filter((_,i)=>elapsed>=slotReelStop(f.event.ms,i)).length:3;
    slotShow.tickSlot(f,now,Boolean(f.event),locked);
  }
  function update(hideUpper,allowsLayer=null){
    const now=performance.now();slotShow.begin(now);
    for(const [id,f] of fixtures){
      f.g.visible=(!hideUpper||!f.up)&&(!f.layer||!allowsLayer||allowsLayer(f.layer));
      if(f.kind==="slots"){updateSlot(f,id,now);continue;}
      const e=f.event;if(!e)continue;
      const t=Math.min(1,(now-e.start)/e.ms),{p,kind}=f;
      if(kind==="roulette"){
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
    slotShow.end(now,hideUpper);
  }
  return {play,ambient,update,reserve:id=>{reserved=id;},setSound:fn=>{sound=fn;},
    setSlotResult:fn=>{onSlotResult=fn;},dispose(){
    slotShow.dispose();onSlotResult=null;sound=null;
    for(const f of fixtures.values())f.g.removeFromParent();
    geo.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());maps.forEach(t=>t.dispose());fixtures.clear();
  }};
}
