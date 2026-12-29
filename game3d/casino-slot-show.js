import * as THREE from "three";
import {CASINO_COPY} from "./casino-copy.js";
import {currentLanguage,makeUiTranslator} from "../shared/ui-locale.js";

const t=makeUiTranslator(CASINO_COPY), TAU=Math.PI*2, COIN_LIMIT=36;
const tones={
  flamingo:{warm:"#eb7fa9",deep:"#422640",ink:"#ffbcda"},
  pearl:{warm:"#79decf",deep:"#203a48",ink:"#b9f5e7"},
  moon:{warm:"#ab91ed",deep:"#312953",ink:"#dfcfff"},
};
const bankNames={tidepool:["TIDEPOOL SLOTS","pearl"],island:["FLAMINGO CLUB","flamingo"],
  pearl:["PEARL ARCADE","pearl"],moon:["MOONLIGHT SLOTS","moon"]};
const skins={
  spin:["#35243d","#f5ce85","#2c2039"],win:["#18372f","#7aebaf","#123328"],
  big:["#164331","#a2ffc1","#163828"],jackpot:["#14503a","#b6ffd8","#142f2a"],
  lose:["#482938","#f3939c","#392735"],push:["#4c3c31","#edd094","#3d3035"],
};
const labels={spin:"Spinning",win:"Win",big:"Big win",jackpot:"Jackpot",lose:"No match",push:"Push"};
const clamp=(x,min=0,max=1)=>Math.min(max,Math.max(min,x));
const eas=(a,b,v)=>{const x=clamp((v-a)/(b-a));return x*x*(3-2*x);};
const motionPreference=globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
export const slotReducedMotion=()=>Boolean(motionPreference?.matches);
export const slotResultLife=tier=>tier==="jackpot"?4800:tier==="big"?3450:tier==="win"?2350:tier==="push"?1250:1150;

export function casinoSlotShow(parent,props){
  const geometry=[],materials=[],textures=[],bankGroups=new Map(),banks=new Map();
  const reduced=motionPreference;
  const box=new THREE.BoxGeometry(1,1,1),plane=new THREE.PlaneGeometry(1,1),coinShape=new THREE.CylinderGeometry(.023,.023,.009,8);
  geometry.push(box,plane,coinShape);
  const mat=(options={})=>{
    const m=new THREE.MeshBasicMaterial({toneMapped:false,...options});
    materials.push(m);return m;
  };
  const frame=mat({color:"#70553e"}),coinMat=mat({color:"#d8a35b"});
  const piece=(root,geo,material,x,y,z,w,h,d)=>{
    const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.scale.set(w,h,d);root.add(m);return m;
  };
  function panel(w,h){
    const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext("2d"),tex=new THREE.CanvasTexture(canvas);
    tex.colorSpace=THREE.SRGBColorSpace;tex.magFilter=tex.minFilter=THREE.NearestFilter;tex.generateMipmaps=false;
    textures.push(tex);return {ctx,tex,m:mat({map:tex})};
  }
  const coins=new THREE.InstancedMesh(coinShape,coinMat,COIN_LIMIT);
  coins.count=0;coins.frustumCulled=false;parent.add(coins);
  const transform=new THREE.Object3D();
  let cursor=0,nextSigns=0,nextLocale=0,locale=currentLanguage();
  const markPoints=[];
  function bind(f){
    const {p,g}=f,{w,d,h}=p,look=tones[p.variant]??tones.flamingo;
    const housing=new THREE.Group();g.add(housing);
    piece(housing,box,frame,0,h+.096,-d*.023,w*.96,.215,d*.62);
    const sign=panel(144,44);
    piece(housing,plane,sign.m,0,h+.096,d*.292,w*.916,.185,1);
    piece(housing,plane,sign.m,0,h+.096,-d*.338,w*.916,.185,1).rotation.y=Math.PI;
    // Local trim only: these meshes emit no actual light into the room.
    const lamp=mat();
    for(const side of [-1,1])
      piece(housing,box,lamp,w*.397*side,h*.754,d*.282,w*.044,h*.374,.017);
    piece(housing,box,lamp,0,h*.954,d*.302,w*.685,h*.028,.016);
    piece(housing,box,lamp,0,h+.223,-d*.028,w*.38,.033,d*.18);
    f.show={housing,sign,lamp,look,key:"",id:markPoints.length};markPoints.push(f);
  }
  for(const p of props){
    if(!p.slotBank)continue;
    if(!bankGroups.has(p.slotBank))bankGroups.set(p.slotBank,[]);
    bankGroups.get(p.slotBank).push(p);
  }
  for(const [id,row] of bankGroups){
    if(!bankNames[id])continue;
    const [name,style]=bankNames[id],look=tones[style];
    const sign=panel(256,72),g=new THREE.Group();
    g.name="Slot bank marquee: "+name;
    const center=key=>row.reduce((sum,p)=>sum+p[key],0)/row.length;
    const cx=center("x"),cz=center("z"),distance=p=>(p.x-cx)**2+(p.z-cz)**2;
    const anchor=row.reduce((a,p)=>distance(a)<distance(p)?a:p);
    const high=(anchor.y??0)+anchor.h;
    g.position.set(anchor.x,high+.68,anchor.z);
    g.rotation.y=anchor.heading??0;parent.add(g);
    piece(g,box,frame,0,0,0,2.42,.70,.16);
    piece(g,plane,sign.m,0,0,.082,2.33,.655,1);
    piece(g,plane,sign.m,0,0,-.082,2.33,.655,1).rotation.y=Math.PI;
    const dark=mat({color:look.deep}),rail=mat({color:look.warm});
    for(const side of [-1,1]){
      piece(g,box,dark,side*.86,-.50,0,.082,.42,.093);
      piece(g,box,rail,side*1.169,0,0,.035,.55,.17);
    }
    banks.set(id,{g,sign,name,look,phase:banks.size*5,key:"",cue:null,up:row[0].level==="mezzanine"});
  }
  function paint(f,kind,score,locked,locale){
    const {sign,look}=f.show,key=[kind,score,locked,locale].join("/");
    if(f.show.key===key)return;
    f.show.key=key;
    const {ctx:c,tex}=sign,[bg,accent,bar]=kind==="idle"?[look.deep,look.ink,look.deep]:skins[kind];
    c.fillStyle=bg;c.fillRect(0,0,144,44);
    c.fillStyle=accent;c.fillRect(0,0,144,3);c.fillRect(0,41,144,3);
    c.fillStyle=look.warm;c.fillRect(0,3,3,38);c.fillRect(141,3,3,38);
    c.fillStyle=accent;c.textAlign="center";c.textBaseline="middle";
    const label=t(kind==="idle"?"Play":labels[kind],locale).toUpperCase();
    if(kind==="spin"){
      c.font="900 16px system-ui, sans-serif";c.fillText(label,72,16,130);
      for(let i=0;i<3;i++){c.fillStyle=i<locked?accent:bar;c.fillRect(39+25*i,29,16,5);}
    }else if(score>0){
      c.font="900 12px system-ui, sans-serif";c.fillText(label,72,13,132);
      c.font="900 19px system-ui, sans-serif";c.fillText("+"+score.toLocaleString(locale),72,30,112);
      for(const x of [14,130]){c.fillRect(x-3,29,6,2);c.fillRect(x-2,27,4,6);}
    }else{
      c.font="900 17px system-ui, sans-serif";c.fillText(label,72,22,130);
    }
    tex.needsUpdate=true;
  }
  function burst(f,result,age,now){
    const {p}=f, n=result.tier==="jackpot"?12:result.tier==="big"?8:5;
    const hd=p.heading??0, c=Math.cos(hd),s=Math.sin(hd);
    for(let i=0;i<n&&cursor<COIN_LIMIT;i++){
      const origin=.035+.068*i, u=(age-origin)/.67;
      if(u<0||u>1)continue;
      const vx=Math.sin((f.show.id+1)*4.3+i*15.53)*.18;
      const x=vx*(.15+u),z=p.d*(.465+.19*Math.sin(Math.PI*u)), y=p.h*(.265-.12*u)+.115*Math.sin(Math.PI*u)+.035*Math.abs(Math.sin(u*TAU*2))*u;
      transform.position.set(p.x+x*c+z*s,(p.y??0)+y,p.z+z*c-x*s);
      transform.rotation.set(u*7+i,hd+i,Math.cos(i*7+now*.005)*.55);
      transform.scale.setScalar(result.tier==="jackpot"?1.22:1);
      transform.updateMatrix();coins.setMatrixAt(cursor++,transform.matrix);
    }
  }
  function tickSlot(f,now,spinning,locked){
    const v=f.show,{lamp,look}=v,result=f.result;
    const age=result?(now-result.at)/1000:Infinity;
    const tier=spinning?"spin":result?.tier;
    const shown=spinning||Boolean(result&&age*1000<slotResultLife(tier));
    v.housing.visible=true;
    if(!f.g.visible)return;
    if(!shown){paint(f,"idle",0,0,locale);lamp.color.set(look.warm).multiplyScalar(.46);return;} 
    paint(f,tier,spinning?0:result.net,locked,locale);
    const wobble=reduced?.matches?1:spinning?.55+.45*eas(0,1,Math.sin(now*.006+v.id*.7)*.5+.5):
      tier==="lose"?1-.62*eas(.07,.8,age):tier==="jackpot"?.78+.22*Math.sin(age*5):.78+.22*(1-eas(.12,1.5,age));
    lamp.color.set(skins[tier][1]).multiplyScalar(wobble);
    if(!spinning&&!reduced?.matches&&result.net>0&&age<1.6)
      burst(f,result,age,now);
  }
  function announce(f,result){
    const bank=banks.get(f.p.slotBank);
    if(!bank||!(result.tier==="jackpot"||result.tier==="big"))return;
    if(bank.cue&&bank.cue.until>result.at&&bank.cue.tier==="jackpot"&&result.tier!=="jackpot")return;
    bank.cue={...result,until:result.at+(result.tier==="jackpot"?5900:3200)};
    nextSigns=0;
  }
  function tickBanks(now,hideUpper){
    for(const b of banks.values())b.g.visible=!hideUpper||!b.up;
    if(now<nextSigns)return;
    nextSigns=now+176;
    for(const b of banks.values()){
      if(!b.g.visible)continue;
      const {cue,sign,look,name}=b,active=cue&&now<cue.until;
      const sweep=reduced?.matches?0:Math.floor(now/176+b.phase)%20;
      const key=[sweep,active?cue.at:0,locale].join("/");
      if(key===b.key)continue;
      b.key=key;
      const {ctx:c,tex}=sign;
      const accent=active?skins[cue.tier][1]:look.warm;
      c.fillStyle=active?"#1b3b35":look.deep;c.fillRect(0,0,256,72);
      c.fillStyle=accent;c.fillRect(0,0,256,2);c.fillRect(0,70,256,2);
      for(let i=0;i<20;i++){
        const bright=reduced?.matches||((i-sweep+20)%20)<4;
        c.fillStyle=bright?accent:"#846961";
        c.fillRect(7+i*12.6,7,4,4);c.fillRect(245-i*12.6,61,4,4);
      }
      c.textAlign="center";c.textBaseline="middle";
      c.fillStyle=active?accent:look.ink;c.font="900 25px system-ui, sans-serif";
      c.fillText(active?t(labels[cue.tier],locale).toUpperCase():name,128,31,234);
      c.fillStyle=active?"#eefff0":"#eac47e";c.font="800 12px system-ui, sans-serif";
      c.fillText(active?"+"+cue.net.toLocaleString(locale)+" "+t("play chips",locale).toUpperCase():t("Three sevens win the jackpot",locale).toUpperCase(),128,50,228);
      tex.needsUpdate=true;
    }
  }
  return {
    bind,tickSlot,announce,begin(now){
      cursor=0;
      if(now>=nextLocale){nextLocale=now+300;locale=currentLanguage();}
    },
    end(now,hideUpper){coins.count=cursor;if(cursor)coins.instanceMatrix.needsUpdate=true;tickBanks(now,hideUpper);},
    dispose(){
      coins.removeFromParent();coins.dispose();
      for(const b of banks.values())b.g.removeFromParent();
      for(const f of markPoints)f.show.housing.removeFromParent();
      textures.forEach(tex=>tex.dispose());materials.forEach(m=>m.dispose());geometry.forEach(g=>g.dispose());
      banks.clear();markPoints.length=0;
    },
  };
}
