import * as THREE from "three";
import {homeFixtureId} from "../shared/home-routines.js";

function cabinetDrinks(b,{w,h,d}){
  // Background dressing only; these details do not represent stored items.
  b.box(w*.16,h*.118,d*.15,-w*.24,h*.22,d*.19,"#e9b869");
  b.box(w*.16,h*.035,d*.15,-w*.24,h*.295,d*.19,"#e9e3cf");
  b.box(w*.16,h*.084,d*.16,w*.18,h*.195,d*.17,"#b88547");
  b.cyl(w*.115,w*.115,h*.045,0,h*.453,d*.19,"#90a956");
  b.box(w*.22,h*.064,d*.23,w*.23,h*.462,d*.17,"#c77755");
}

// Local +Z is the door opening. Only the moving panel is separate from the
// normal home furniture batch; this never adds dynamic lights or shadows.
export function buildHingedFridge({p,api,makeBatch,group}){
  const {w,h,d,color,palette}=p,body=color??"#e1ddcb",trim="#9aa4a5";
  const q=api.box;
  q(w*.982,h*.96,d*.11,0,h*.50,-d*.428,body);
  q(w*.083,h*.96,d*.945,-w*.45,h*.50,-d*.021,body);
  q(w*.083,h*.96,d*.945,w*.45,h*.50,-d*.021,body);
  q(w*.90,h*.10,d*.946,0,h*.06,-d*.02,body);
  q(w*.90,h*.042,d*.89,0,h*.40,-d*.047,"#b8bba4");
  q(w*.90,h*.045,d*.87,0,h*.145,-d*.044,"#b8bba4");
  q(w*.983,h*.27,d*.969,0,h*.835,-d*.021,body);
  q(w*.94,h*.258,d*.073,0,h*.834,d*.462,body);
  q(w*.048,h*.115,d*.022,-w*.35,h*.836,d*.50,trim);
  q(w*.92,.018,d*.015,0,h*.707,d*.495,"#66717a");
  cabinetDrinks(api,p);

  const m=new THREE.Group(),facing=p.heading??0;
  const hingeX=w*.465,hingeZ=d*.438,s=Math.sin(facing),c=Math.cos(facing);
  m.name="Refrigerator door hinge";
  m.position.set(p.x+c*hingeX+s*hingeZ,p.y??0,p.z-s*hingeX+c*hingeZ);
  m.rotation.y=facing;
  group.add(m);
  const batch=makeBatch();
  const b=batch.api({x:-hingeX,z:-hingeZ});
  b.box(w*.95,h*.665,d*.072,0,h*.367,d*.462,body);
  b.box(w*.048,h*.21,d*.026,-w*.35,h*.515,d*.50,trim);
  b.box(w*.22,h*.117,.014,w*.17,h*.533,d*.505,"#e9d499",{rotZ:.10});
  b.box(w*.098,h*.085,.017,w*.27,h*.405,d*.51,palette.accent,{rotZ:-.10});
  b.box(.031,.028,.023,w*.18,h*.588,d*.515,"#bc624b");
  b.box(.026,.025,.019,w*.266,h*.448,d*.521,"#7da8a6");
  batch.addTo(m,"Enamel refrigerator door");
  return {kind:"fridge",node:m,base:facing,amount:0};
}

export function buildHomeActivityProp({p,makeBatch,group}){
  const {w,h,d,type}=p;
  if(type!=="kitchenRun" && type!=="mediaConsole")return null;
  const batch=makeBatch(),b=batch.api(p);
  if(type==="kitchenRun"){
    const x=w*.31,y=h*.62*1.024;
    b.cyl(.121,.093,.042,x,y+.025,.014,"#36343a");
    b.cyl(.104,.101,.013,x,y+.049,.014,"#e2b471");
    b.box(.138,.027,.033,x+.163,y+.046,.014,"#383036");
  }else if(type==="mediaConsole"){
    // CRT itself is modeled by the main furniture batch, so just lift its
    // glass with a few chunky streaks for a convincingly powered screen.
    const y=h*(.48+.53/2),z=d*.309+.019;
    b.box(w*.57*.64,h*.53*.63,.008,-w*.095,y,z,"#75aeb1",{glow:.65});
    b.box(w*.57*.57,.018,.009,-w*.099,y+.101*h,z+.005,"#d0dfb0",{glow:.45});
    b.box(w*.57*.43,.024,.009,-w*.120,y-.070*h,z+.005,"#5694ae",{glow:.50});
  }else return null;
  const node=batch.addTo(group,type==="mediaConsole"?"Active television screen":"Stovetop pan");
  if(!node)return null;
  node.visible=false;
  if(type==="mediaConsole"){
    node.material.transparent=true;
    node.material.depthWrite=false;
  }
  return {kind:type==="mediaConsole"?"watch":"cook",node,amount:0};
}

export function createHomeFurnitureMotion(nodes){
  let time=0;
  let visible=new Set();
  return {
    tick(dt,routine=null,playerFridge=null){
      time+=Math.max(0,Math.min(.15,dt));
      const keyOn=routine?.fixtureId;
      if(keyOn)visible.add(keyOn);
      if(playerFridge)visible.add(playerFridge);
      for(const key of visible){
        const entry=nodes.get(key);
        if(!entry){visible.delete(key);continue;}
        const on=(key===keyOn && routine.id===entry.kind) || (key===playerFridge && entry.kind==="fridge");
        entry.amount+=(Number(on)-entry.amount)*(1-Math.exp(-Math.min(.15,dt)*7.5));
        if(entry.kind==="fridge")entry.node.rotation.y=entry.base+entry.amount*1.19;
        else {
          entry.node.visible=entry.amount>.12;
          if(entry.kind==="watch")entry.node.material.opacity=entry.amount*(.74+.17*Math.sin(time*7.4));
        }
        if(!on && entry.amount<.004){
          entry.amount=0;
          if(entry.kind==="fridge")entry.node.rotation.y=entry.base;
          else entry.node.visible=false;
          visible.delete(key);
        }
      }
    },
    dispose(){visible.clear();nodes.clear();},
  };
}
export function activityFixtureKey(i){return homeFixtureId(i);}
