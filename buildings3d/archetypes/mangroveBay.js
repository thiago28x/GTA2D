import {MANGROVE_ASSETS as bay} from "../../shared/mangrove-assets.js";
import * as THREE from "three";
import {createPixelMaterial,createWoodPlankTexture} from "../textures.js";
import {buildMangroveSign} from "../mangrove-signage.js";
import {createSignLettering} from "../world-sign.js";
import {createGableEndWalls} from "../geometry.js";

const box=new THREE.BoxGeometry(1,1,1), cylinder=new THREE.CylinderGeometry(.5,.5,1,9);
const m=new Map(),wood=new Map();
const painted=c=>{if(!m.has(c))m.set(c,createPixelMaterial(c));return m.get(c);};
const timber=c=>{if(!wood.has(c))wood.set(c,createPixelMaterial(createWoodPlankTexture(c),{color:"#e6dfc4"}));return wood.get(c);};
const neutral="#74634c", trim="#ded0a2", navy="#4a605f", dark="#3f4c47", tin="#738285";
const quiet="#edba77";
const roofMat=createPixelMaterial("#6f7770");
export function buildMangroveAsset(spec,seed=1){
  const {w,d,h,kind}=spec,g=new THREE.Group();
  const yr=["#ad9f83","#89a49a","#9ea79a","#a7927d","#a58276"];
  const craftColors={
    mender:["#a18864","#b29375","#92846a"],
    weaver:["#8ca599","#a0b2a5","#a2a487"],
    bindery:["#d1b78e","#c1ac8c","#c9b8a6"],
  }[spec.compactShop];
  const color=craftColors ? craftColors[(seed>>>0)%craftColors.length]
    : kind==="bayhome"&&!spec.premium ? yr[seed%yr.length] : spec.color;
  const plank=timber(color);
  const add=(geo,material,x,y,z,a,b,c,receive=true,cast=true)=>{
    const o=new THREE.Mesh(geo,typeof material==="string"?painted(material):material);
    o.position.set(x,y,z);o.scale.set(a,b,c);o.castShadow=cast;o.receiveShadow=receive;g.add(o);return o;
  };
  const b=(x,y,z,a,yw,zw,col)=>add(box,col,x,y,z,a,yw,zw);
  const cy=(x,y,z,a,b,col)=>add(cylinder,col,x,y,z,a,b,a);
  // Even Lowbank seeds use the gallery plan, retaining the same property and lot.
  if(spec===bay.stilt && seed%2===0){
    lowbankGallery(g,b,spec,plank);
    return g;
  }
  if(["fishshop","bayhome","netshed"].includes(kind)){
    const home=kind==="bayhome",shed=kind==="netshed",floor=spec.compactHome ? .49 : home ? .72 : .30;
    // Wall top meets the roof eave underside exactly for every footprint:
    // bayhome used h-1.42 here, leaving its roof floating 0.28m up.
    const wall=h-.68-Math.sin(.24)*d*.29-floor;
    const face=d/2;
    if(home){
      for(const x of [-w*.414,w*.414])for(const z of [-d*.41,d*.41])b(x,floor*.45,z,.28,floor,d*.05,neutral);
    }else b(0,floor*.5,0,w+.17,floor,d+.2,neutral);
    // Recess the left wall within the original floor and roof perimeter.
    const veranda=spec===bay.home && seed%2!==0;
    const workshop=spec===bay.mender && seed%2===0;
    const inset=veranda?1.25:workshop?2.28:0;
    b(inset/2,floor+wall/2,0,w-inset,wall,d,plank);
    if(inset){
      const edge=-w/2;
      b(edge+inset/2,floor+.24,0,inset,.05,d,plank);
      b(edge+.08,floor+wall-.10,0,.19,.20,d,neutral);
      for(const z of [-face+.1,0,face-.1])
        b(edge+.08,floor+wall/2,z,.15,wall,.15,neutral);
      if(veranda){
        for(const y of [.49,1.02])b(edge+.08,floor+y,0,.11,.11,d,trim);
        for(const z of [-d*.25,d*.25]){
          b(edge+inset,2.15,z,.17,1.41,1.25,trim);
          b(edge+inset-.09,2.15,z,.11,1.16,1.02,navy);
          b(edge+inset-.16,2.15,z,.08,1.18,.08,trim);
        }
      }else{
        // Leave the net bench visible through both sides of the work bay.
        b(edge+inset/2,floor+wall/2,-face+.08,inset,wall,.16,plank);
        for(const x of [edge+.39,edge+inset-.39])
          b(x,.80,face-.52,.12,.82,.48,neutral);
        b(edge+inset/2,1.2,face-.52,inset-.28,.13,.72,plank);
        b(edge+inset/2,floor+wall-.06,-face+.24,inset,.15,.19,neutral);
        for(let i=0;i<5;i++){
          const x=edge+.54+.30*i;
          b(x,(floor+wall+1.62)/2,-face+.24,.035,floor+wall-1.62,.035,trim);
          cy(x,1.62,-face+.24,.19,.28,i%2?quiet:tin);
        }
      }
    }
    b(0,floor+.12,0,w+.25,.24,d+.25,spec.premium?"#e4e0c9":trim);
    if(home){
      bayCottageRoof(g,b,spec,seed,floor+wall,plank);
    }else{
      marketRoof(g,b,cy,spec,seed,floor+wall);
    }
    // Keep the glazing clear of the off-center door and its approach.
    const windows=workshop?[]:veranda?[-w*.22,-w*.01]:spec.compactShop||spec.compactHome?[-w*.26]:home?[-w*.32,-w*.03]:[-w*.31,w*.31];
    for(const x of windows){
      b(x,2.03,face+.06,w*(spec.premium?.24:.18),spec.premium?1.46:.96,.16,trim);
      b(x,2.03,face+.16,w*(spec.premium?.207:.145),spec.premium?1.13:.68,.11,navy);
      b(x,2.03,face+.22,.068,.74,.05,trim);
      if(home){
        const width=w*(spec.premium?.24:.18);
        for(const side of [-1,1]) b(x+side*(width/2+.075),2.03,face+.09,.14,spec.premium?1.46:.96,.18,spec.band??navy);
      }
    }
    if(shed){
      for(const x of [-w*.19,w*.19]){
        b(x,1.52,face+.16,w*.32,2.85,.31,tin);
        for(let y=.52;y<2.88;y+=.26)b(x,y,face+.32,w*.30,.04,.045,dark);
      }
      for(const x of [-w*.38,w*.38])b(x,3.18,face+.24,.29,.20,.30,quiet);
      b(0,.11,face+.42,w+.18,.22,1.04,neutral);
    }else{
      if(spec.compactHome){
        b(w*.20,1.39,face+.085,.86,1.80,.17,dark);
        b(w*.20,1.57,face+.181,.54,.75,.035,navy);
        b(w*.20,.48,face+.25,1.02,.10,.48,plank);
        b(w*.20,.14,face+.52,1.13,.19,.38,neutral);
        b(w*.20,.32,face+.35,1.04,.15,.36,neutral);
        const overhang=b(-.05,2.57,face+.22,w*.90,.105,.65,spec.band);
        overhang.rotation.x=.12;
        b(-w*.36,.52,face+.19,.30,.28,.28,"#9d7353");
        cy(-w*.36,.72,face+.19,.27,.18,"#758351");
      }else{
        b(w*.20,1.54,face+.10,1.13,2.16,.24,dark);
        b(w*.20,1.79,face+.233,.75,1.02,.05,navy);
        // The inland shop bays are real narrow buildings, not miniature
        // versions of the larger parking-lot shops. Keep their porch in bounds
        // and let visible work goods identify them without new signboards.
        if(spec.compactShop==="mender"){
          if(!workshop)b(-w*.25,1.38,face+.16,1.55,.11,.23,neutral);
          for(const [i,pigment] of ["#4e6554","#899478","#b6a681"].entries())
            cy(-w*.25+(i-1)*.42,workshop?1.39:1.59,face+(workshop?-.52:.22),.33,.26,pigment);
        }else if(spec.compactShop==="weaver"){
          for(const [i,pigment] of ["#9d6e55","#dac59d","#739486"].entries())
            b(-w*.25+(i-1)*.31,1.9,face+.22,.22,.48,.056,pigment);
        }else if(spec.compactShop==="bindery"){
          b(-w*.29,1.47,face+.17,1.43,.085,.22,neutral);
          for(const [i,pigment] of ["#926758","#d2b97e","#638589"].entries())
            b(-w*.29+(i-1)*.30,1.75,face+.216,.21,.36,.065,pigment);
        }
        const depth=home?1.23:1.68;
        b(-w*.08,floor+.06,face+depth*.53,w*.87,.13,depth,plank);
        if(veranda){
          b(-w*.075,floor+2.50,face+.64,w*.88,.13,1.51,navy).rotation.x=.11;
          b(-w*.075,floor+2.42,face+1.36,w*.88,.17,.13,trim);
          for(const x of [-w*.49,-w*.20,w*.34])
            b(x,floor+1.23,face+1.18,.15,2.46,.15,trim);
          for(const y of [.37,.94])b(-w*.215,floor+y,face+1.18,w*.55,.1,.12,trim);
        }else{
          for(const x of [-w*.42,w*.30])b(x,floor+1.17,face+depth*.87,.11,2.38,.11,neutral);
          for(let j=0;j<9;j++){
            const x=-w*.44+j*w*.093,o=b(x,floor+2.50,face+depth*.53,w*.093,.12,depth,j%3===0?trim:(spec.band??navy));
            o.rotation.x=.11;
          }
        }
        if(home){
          for(let j=0;j<3;j++)b(w*.20,.12+j*.16,face+1.7-j*.18,1.78,.23,.61,neutral);
          cy(-w*.32,floor+.35,face+(veranda?.72:1.12),.41,.57,"#9d6f55");
        }
      }
    }
    if(spec.premium) {
      b(0,3.43,face+.18,w+.5,.18,.51,spec.band??navy);
      for(const x of [-w*.38,w*.38]){
        b(x,floor+.28,face+1.25,.64,.56,.47,"#af9679");
        cy(x,floor+.57,face+1.25,.56,.35,"#828f66");
      }
      if(home){
        for(let i=-3;i<=0;i++) b(i*w*.105,floor+.50,face+1.02,.081,.63,.095,trim);
        b(-w*.16,floor+.79,face+1.03,w*.42,.084,.106,trim);
      }
    }
    if(spec.sign){
      // Mount ahead of both the gabled eaves and the shop canopy, not through them.
      const z=face+(shed?d*.075+.10:1.78), y=shed?h-1.02:Math.max(3.18,h-1.48);
      const rear=face+.10;
      const brackets = (width) => {
        for (const x of [-width,width]) b(x,y-.23,(z+rear)/2,.13,.19,z-rear,neutral);
      };
      if (spec.signStyle === "mudlark") {
        brackets(w*.36);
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
        const sign = buildMangroveSign(spec);
        // Preserve clearance ahead of the roof/canopy; the narrower boards
        // read as a fascia, not an extra freestanding advertisement.
        if (sign.userData.signMount === "plaque") {
          // The smaller enamel plaque is attached against the existing
          // trim, rather than suspended out over the porch.
          sign.position.set(0,y,face+.47);
        } else {
          brackets(w*.25);
          sign.position.set(0,y,z+.045);
        }
        g.add(sign);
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
    const sign = buildMangroveSign(spec);
    sign.position.y = 2.72;
    g.add(sign);
  }else if(kind==="splitrail"){
    for(const x of [-w*.47,0,w*.47])b(x,.61,0,.17,1.22,.17,neutral);
    for(const y of [.39,.87])b(0,y,0,w,.16,.19,plank);
  }else if(kind==="gravel"){
    const flat=new THREE.BoxGeometry(w,.055,d,Math.ceil(w/1.8),1,Math.ceil(d/1.8));
    add(flat,plank,0,.031,0,1,1,1,true,false);
  }
  return g;
}

// A tall net loft beside a lower, recessed living wing. The long roof
// shelters the gallery all the way to the original stair landing.
function lowbankGallery(group,b,{w,d},plank){
  const front=d/2, floor=.72, split=-.85, inset=1.25;
  const left=w/2+split, right=w-left, loftX=-right/2, hallX=left/2;
  for(const x of [-w/2+.24,split,w/2-.24]){
    for(const z of [-front+.24,front-.24]) b(x,floor/2,z,.26,floor,.26,neutral);
  }
  b(0,floor,0,w+.16,.22,d+.16,trim);
  b(loftX,2.36,0,left,3.28,d,plank);
  b(hallX,2.06,-inset/2,right,2.68,d-inset,plank);

  // The two ridges run at right angles. Stop the lower one at the loft wall.
  function roof(x,z,length,span,eave,rise,across,finish){
    const attic=createGableEndWalls(length,span,rise,plank);
    attic.position.set(x,eave,z);
    if(!across) attic.rotation.y=Math.PI/2;
    group.add(attic);
    const pitch=Math.atan2(rise,span/2), run=span/2+.22;
    const slope=run/Math.cos(pitch), y=eave+rise+.08-run*Math.tan(pitch)/2;
    for(const side of [-1,1]){
      const offset=side*run/2;
      if(across){
        b(x,y,z+offset,length+.3,.16,slope+.04,finish).rotation.x=side*pitch;
        b(x,eave-.04,z+side*run,length+.32,.18,.1,trim);
      }else{
        b(x+offset,y,z,slope+.04,.16,length+.42,finish).rotation.z=-side*pitch;
        b(x+offset,y,front+.21,slope+.06,.19,.1,trim).rotation.z=-side*pitch;
      }
    }
    b(x,eave+rise+.16,z,across?length+.34:.16,.12,across?.16:length+.45,navy);
  }
  roof(loftX,0,d,left,4,1.14,false,roofMat);
  roof(hallX,.55,right,d+1.1,3.4,.57,true,tin);
  for(let i=0;i<3;i++) b(loftX,4.28+i*.13,front+.04,1.02-i*.2,.07,.09,dark);

  function sash(x,z,width){
    b(x,2.11,z+.05,width,1.22,.12,trim);
    b(x,2.11,z+.12,width-.18,1.04,.06,navy);
    b(x,2.11,z+.16,.07,1.06,.04,trim);
    b(x,1.48,z+.13,width+.18,.1,.3,trim);
  }
  sash(loftX,front,2.18);
  for(const side of [-1,1]) b(loftX+side*1.31,2.11,front+.07,.38,1.21,.11,navy);
  const door=w*.2, wall=front-inset;
  sash(.15,wall,1.32);
  sash(3.29,wall,1.32);
  b(door,1.89,wall+.06,1.2,2.18,.14,trim);
  b(door,1.85,wall+.15,1,2.08,.08,dark);
  b(door,2.26,wall+.2,.71,.83,.05,navy);
  b(hallX,floor,front+.61,right,.22,1.22,plank);
  for(const x of [split+.1,door-.98,door+.98,w/2-.1]){
    b(x,1.7,front+1.04,.15,3.4,.15,neutral);
  }
  for(const [a,c] of [[split+.1,door-.98],[door+.98,w/2-.1]]){
    for(const y of [1.05,1.64,3.25]) b((a+c)/2,y,front+1.04,c-a,.1,.13,trim);
    b((a+c)/2,1.34,front+1.04,Math.hypot(c-a,.59),.09,.09,neutral).rotation.z=Math.atan2(.59,c-a);
  }
  for(let i=0;i<4;i++) b(door,.1+i*.2,front+1.84-i*.21,1.78,.2,.32,neutral);
}

// Rotate a solid gable to face the water. Continuous tin slopes share the
// same unit boxes and paints as the rest of the waterfront.
function bayCottageRoof(group,b,spec,seed,eave,plank){
  const {w,d,compactHome}=spec;
  const variant=((seed^(seed>>>4))>>>0)%3;
  const accent=spec.band??(variant===1?tin:navy);
  const front=d/2;
  function peak(x,width,reach,rise,base,depth,overhang,finish){
    const z=front+reach-depth/2;
    const attic=createGableEndWalls(depth,width,rise,plank);
    attic.rotation.y=Math.PI/2;
    attic.position.set(x,base,z);
    group.add(attic);
    const pitch=Math.atan2(rise,width/2);
    const run=width/2+overhang;
    const y=base+rise+.08-run*Math.tan(pitch)/2;
    for(const side of [-1,1]){
      const cx=x+side*run/2;
      b(cx,y,z,run/Math.cos(pitch)+.045,.17,depth+.42,finish).rotation.z=-side*pitch;
      b(cx,y,front+reach+.21,run/Math.cos(pitch)+.06,.20,.10,trim).rotation.z=-side*pitch;
    }
    b(x,base+rise+.17,z,.17,.12,depth+.47,accent);
    for(let i=0;i<3;i++) b(x,base+rise*(.29+i*.15),front+reach+.025,width*(.29-.056*i),.07,.08,dark);
  }
  if(variant===0 && !compactHome){
    // A projecting half-gable and a lower sleeping wing share a valley.
    const left=w*.44;
    peak((left-w)/2,left,.98,1.68,eave+.27,d+.98,.14,roofMat);
    b((left-w)/2,eave+.13,.49,left,.28,d+.98,plank);
    peak(left/2,w-left,0,1.27,eave,d,.12,tin);
    b((left-w)/2,eave+.07,front+1,left,.12,.14,trim);
  }else if(variant===1 || (compactHome && variant===0)){
    // Deep front gable with a braced truss over the porch.
    const rise=compactHome?1:1.85;
    peak(0,w,0,rise,eave,d,.24,roofMat);
    b(0,eave+.03,front+.09,w+.22,.14,.14,trim);
    for(const side of [-1,1]){
      const run=.18*w, lift=rise*.55;
      b(side*w*.26,eave+lift/2,front+.10,Math.hypot(run,lift),.10,.10,trim).rotation.z=side*Math.atan2(lift,run);
    }
    if(!compactHome) for(const side of [-1,1]){
      for(let j=1;j<=3;j++){
        const x=side*w*j/8;
        b(x,eave+rise*(1-j/4)+.18,0,.055,.06,d+.37,tin);
      }
    }
  }else{
    // A ventilated ridge lantern runs across the house like a boathouse.
    const rise=d*.16, run=d/2+.24, pitch=Math.atan(.32);
    const attic=createGableEndWalls(w-.02,d-.02,rise,plank);
    attic.position.y=eave;group.add(attic);
    const y=eave+rise+.08-run*.16;
    for(const side of [-1,1]){
      b(0,y,side*run/2,w+.52,.17,run/Math.cos(pitch)+.045,roofMat).rotation.x=side*pitch;
      b(0,eave,side*(front+.23),w+.54,.18,.12,trim);
      for(let i=-2;i<=2;i++) b(i*w*.185,y+.10,side*run/2,.065,.065,run/Math.cos(pitch),tin).rotation.x=side*pitch;
    }
    const top=eave+rise;
    b(0,top+.17,0,w*.67,.56,d*.24,plank);
    b(0,top+.49,0,w*.69,.26,d*.25,navy);
    for(let i=-2;i<=2;i++) b(i*w*.15,top+.49,0,.076,.28,d*.26,trim);
    b(0,top+.69,0,w*.74,.15,d*.32,spec.band??tin);
  }
}

// Waterfront roof sections, in fractions of the shop width and metres above
// the eaves. Each run can project independently over the loading doors.
const marketRoofs=new Map([
  [bay.coop,      [[0,.2],[.26,2.5],[.52,.38],[.76,2.1],[1,.2]]],
  [bay.outboard,  [[0,.15],[.35,1.9],[.35,.38],[.68,1.9],[.68,.38],[1,1.9]]],
  [bay.supply,    [[0,.12],[.22,1.52],[.34,1.52],[.34,.86],[1,.12]]],
  [bay.bait,      [[0,.14],[.32,1.97],[.65,.14],[1,.74]]],
  [bay.chowder,   [[0,.15],[.17,1],[.71,1],[.83,.2],[1,.2]]],
  [bay.storefront,[[0,.18],[.6,.18],[.6,1.24],[.79,1.86],[1,1.24]]],
  [bay.waterline, [[0,.2],[.13,1.36],[.31,2.01],[.5,2.22],[.69,2.01],[.87,1.36],[1,.2]]],
  [bay.tideglass, [[0,.16],[.57,2.14],[.57,.46],[1,1.4]]],
  [bay.laundry,   [[0,.17],[.24,1.55],[.48,.2],[1,.2]]],
  [bay.gallery,   [[0,1.41],[.36,.19],[1,1.95]]],
  [bay.couture,   [[0,.2],[.33,.25],[.51,.43],[.68,.85],[.84,1.51],[1,1.84]]],
  [bay.mender,    [[0,.12],[.28,1.12],[.59,.12],[1,.12]]],
  [bay.weaver,    [[0,.99],[.41,.12],[1,1.34]]],
  [bay.bindery,   [[0,.13],[.5,1.19],[1,.13]]],
]);

function marketRoof(group,b,cy,spec,seed,eave){
  const {w,d,band,compactShop}=spec;
  const front=d/2;
  const section=marketRoofs.get(spec)??marketRoofs.get(bay.bindery);
  // Mirror adjacent workshops and offset their peaks without moving the door.
  const flip=(compactShop||spec===bay.bait||spec===bay.couture) && seed%2!==0;
  const profile=section.map(([u,y])=>[(flip?.5-u:u-.5)*w,y]);
  if(flip)profile.reverse();
  const shape=new THREE.Shape();
  shape.moveTo(-w/2,0);
  for(const [x,y] of profile)shape.lineTo(x,y);
  shape.lineTo(w/2,0);
  shape.closePath();
  const attic=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false}),painted(band));
  attic.position.set(0,eave,-front);
  attic.castShadow=attic.receiveShadow=true;
  group.add(attic);
  const oyster=spec===bay.waterline;
  for(let i=1;i<profile.length;i++){
    const [x0,y0]=profile[i-1],[x1,y1]=profile[i];
    const span=x1-x0, lift=y1-y0;
    if(!span){
      // Recessed north lights between the repair shed's sawtooth ridges.
      const y=eave+(y0+y1)/2;
      b(x0,y,0,.09,Math.abs(lift)*.73,d*.94,navy);
      for(const z of [-.32,0,.32])b(x0,y,z*d,.12,Math.abs(lift)*.78,.08,trim);
      continue;
    }
    const x=(x0+x1)/2,y=eave+(y0+y1)/2+.08;
    const angle=Math.atan2(lift,span),length=Math.hypot(span,lift)+.105;
    const reach=spec.kind==="netshed"?.31:spec===bay.tideglass?.18:compactShop?.48:oyster?1.18-Math.abs(x)*.17:i===1?.84:.42;
    const finish=spec.premium ? (i%2?tin:painted(band)) : roofMat;
    b(x,y,(reach-.19)/2,length,.18,d+reach+.19,finish).rotation.z=angle;
    b(x,y,front+reach,length+.02,.22,.10,trim).rotation.z=angle;
    if(i>1 && profile[i-2][0]!==x0)b(x0,eave+y0+.18,0,.105,.09,d+.34,band);
  }

  if(spec===bay.chowder){
    // A ferry wheelhouse and two raked funnels above the galley.
    b(-w*.12,eave+1.47,0,w*.36,.61,d*.42,navy);
    for(let i=-2;i<=2;i++)b(w*(-.12+i*.082),eave+1.47,0,.09,.67,d*.44,trim);
    b(-w*.12,eave+1.86,0,w*.4,.19,d*.5,trim);
    for(const x of [w*.13,w*.24]){
      cy(x,eave+1.77,0,.75,1.44,band).rotation.z=-.21;
      cy(x+.14,eave+2.42,0,.83,.24,dark).rotation.z=-.21;
    }
  }else if(spec===bay.waterline || spec===bay.bait || spec===bay.coop){
    // A brass-rimmed porthole centered under the highest rib.
    const [x,rise]=profile.reduce((a,p)=>p[1]>a[1]?p:a);
    const y=eave+rise*.5;
    cy(x,y,front+.05,.96,.14,quiet).rotation.x=Math.PI/2;
    cy(x,y,front+.13,.72,.10,navy).rotation.x=Math.PI/2;
    b(x,y,front+.19,.06,.79,.05,trim);
    b(x,y,front+.19,.79,.06,.05,trim);
  }else if(spec===bay.laundry){
    for(const x of [.14,.31]){
      cy(w*x,eave+.92,0,.63,1.26,tin);
      cy(w*x,eave+1.56,0,.75,.17,trim);
    }
  }
}
