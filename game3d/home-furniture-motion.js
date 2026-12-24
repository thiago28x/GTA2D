import * as THREE from "three";
import {homeFixtureId} from "../shared/home-routines.js";
import {homeKitchenContacts,isHomeTelevision} from "../shared/home-prop-catalog.js";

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
  const kitchen=homeKitchenContacts(p);
  const tv=isHomeTelevision(type);
  if(type==="vanity"){
    const tap=makeBatch(),b=tap.api(p),rim=h*.66;
    b.cyl(.011,.009,rim*.092,0,rim*1.052,-d*.116,"#80d7ee",{glow:.32});
    b.cyl(w*.134,w*.144,.006,0,rim*1.023,.024,"#91d5df",{glow:.16});
    const node=tap.addTo(group,"Running bathroom faucet");
    node.visible=false;
    return {kind:"washFace",node,amount:0};
  }
  if(type==="shower"){
    // Draw the existing gathered curtain across the front of the stall.
    const node=new THREE.Group(),fabric=makeBatch(),drops=makeBatch();
    node.name="Shower in use";
    node.position.set(p.x,p.y??0,p.z);node.rotation.y=p.heading??0;
    group.add(node);
    const fold=fabric.api({x:0,z:0}),spray=drops.api({x:0,z:0});
    for(let i=0;i<10;i++){
      const x=w*(.03+i*.059),z=d*.405+(i%2)*.021;
      fold.box(w*.064,h*.699,.036,x,h*.573,z,i%2?p.palette.trim:p.color??p.palette.accent);
      fold.box(w*.064,h*.035,.039,x,h*.765,z,"#fff0cd");
    }
    for(let i=0;i<15;i++){
      const offset=i%5-2;
      spray.box(.012,.11,.012,w*.24+offset*.042,h*(.77-.155*Math.floor(i/5)-.027*(i%3)),
        -d*.461+.217+.064*Math.floor(i/5),"#abedff",{rotX:-.21,glow:.52});
    }
    const curtain=fabric.addTo(node,"Pleated shower curtain"),water=drops.addTo(node,"Shower spray");
    curtain.position.x=-w*.114;
    node.visible=false;
    return {kind:"shower",node,curtain,water,amount:0};
  }
  if(!kitchen && !tv)return null;
  const batch=makeBatch(),b=batch.api(p);
  if(kitchen){
    const {x,y,z}=kitchen.pan;
    b.cyl(.121,.093,.042,x,y+.025,z,"#36343a");
    b.cyl(.104,.101,.013,x,y+.049,z,"#e2b471");
    b.box(.138,.027,.033,x+.163,y+.046,z,"#383036");
  }else{
    // CRT itself is modeled by the main furniture batch, so just lift its
    // glass with a few chunky streaks for a convincingly powered screen.
    const old=type==="trailerTV";
    const x=old?-.054:-w*.095,y=old ? .505 : h*(.48+.53/2),z=old?d*.558:d*.309+.019;
    const sw=old?w*.54:w*.57*.64, sh=old ? .282 : h*.53*.63;
    b.box(sw,sh,.008,x,y,z,"#75aeb1",{glow:.65});
    b.box(sw*.89,.018,.009,x-.004,y+.30*sh,z+.005,"#d0dfb0",{glow:.45});
    b.box(sw*.68,.024,.009,x-.025,y-.21*sh,z+.005,"#5694ae",{glow:.50});
  }
  const node=batch.addTo(group,tv?"Active television screen":"Stovetop pan");
  if(!node)return null;
  node.visible=false;
  if(tv){node.material.transparent=true;node.material.depthWrite=false;}
  const entry={kind:tv?"watch":"cook",node,amount:0};
  if(kitchen){
    const bowl=makeBatch(),sink=makeBatch(),b=bowl.api(p),f=sink.api(p);
    const {x,y,z}=kitchen.prep,{x:sx,y0,y1,z:sz}=kitchen.flow;
    b.cyl(.113,.067,.040,x,y+.019,z,"#3e6175");
    b.cyl(.092,.086,.014,x,y+.042,z,"#f0d184");
    for(let i=0;i<5;i++){
      const a=i*2.399;
      b.box(.035,.019,.025,x+Math.cos(a)*.057,y+.052,z+Math.sin(a)*.057,i%2?"#79a65b":"#f4b45a",{rotY:a});
    }
    f.cyl(.015,.011,y1-y0,sx,(y0+y1)*.5,sz,"#7ac6cf",{glow:.20});
    f.box(.056,.007,.032,sx,y0,sz,"#c2e2d5",{glow:.23});
    const bowlNode=bowl.addTo(group,"Countertop snack bowl"),sinkNode=sink.addTo(group,"Running faucet");
    bowlNode.visible=false;sinkNode.visible=false;
    entry.alternates=[{kind:"prep",node:bowlNode,amount:0},{kind:"dishes",node:sinkNode,amount:0}];
  }
  return entry;
}

export function createHomeFurnitureMotion(nodes){
  let time=0;
  const visible=new Set();
  for(const entry of nodes.values())entry.layers=entry.alternates?[entry,...entry.alternates]:[entry];
  const reset=entry=>{
    entry.amount=0;
    if(entry.kind==="fridge")entry.node.rotation.y=entry.base;
    else entry.node.visible=false;
  };
  return {
    tick(dt,routine=null,playerFridge=null,playerTvs=null){
      dt=Math.max(0,Math.min(.15,dt));
      time+=dt;
      // The guest closes the refrigerator after the sip; the homeowner
      // can keep it open until the real storage panel closes.
      const guestFridgeDone=routine?.id==="fridge" && (routine.age??0)>=3.49;
      const guestSinkDone=(routine?.id==="dishes" || routine?.id==="washFace") &&
        ((routine.age??0)<.35 || (routine.age??0)>(routine.ms??6000)/1000-.69);
      const keyOn=guestFridgeDone || guestSinkDone?null:routine?.fixtureId;
      if(keyOn)visible.add(keyOn);
      if(playerFridge)visible.add(playerFridge);
      if(playerTvs)for(const [key,enabled] of playerTvs)if(enabled)visible.add(key);
      for(const key of visible){
        const entry=nodes.get(key);
        if(!entry){visible.delete(key);continue;}
        let active=false;
        for(const layer of entry.layers){
          const auto=key===keyOn && routine.id===layer.kind;
          const on=layer.kind==="watch" ? playerTvs?.get(key)??auto
            : auto || key===playerFridge && layer.kind==="fridge";
          layer.amount+=(Number(on)-layer.amount)*(1-Math.exp(-dt*7.5));
          if(!on && layer.amount<.004){reset(layer);continue;}
          active=true;
          if(layer.kind==="fridge")layer.node.rotation.y=layer.base+layer.amount*1.19;
          else {
            layer.node.visible=layer.amount>.12;
            if(layer.kind==="shower"){
              layer.curtain.scale.x=layer.amount;
              layer.water.position.y=-(time*1.3%.24);
              layer.water.visible=layer.amount>.81;
            }
            if(layer.kind==="watch")layer.node.material.opacity=layer.amount*(.82+.08*Math.sin(time*7.4));
          }
        }
        if(!active)visible.delete(key);
      }
    },
    reset(){
      for(const key of visible){
        const entry=nodes.get(key);
        if(!entry)continue;
        for(const layer of entry.layers)reset(layer);
      }
      visible.clear();
    },
    dispose(){visible.clear();nodes.clear();},
  };
}
export function activityFixtureKey(i){return homeFixtureId(i);}
