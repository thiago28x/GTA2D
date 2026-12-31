// One low-poly furniture mesh recipe per catalog type. Coordinates use
// +Z as the front; the caller batches parts and applies room-local transforms.
import {buildCollectionFurniture} from "./collection-furniture.js";
import {buildCasinoFurniture} from "./casino-furniture.js";
import { createBoatHull } from "../buildings3d/archetypes/redbanMarina.js";

const ink=0x34353b, steel=0x656b70, steelLight=0xa7b0ad, steelDark=0x424d50,
  cream=0xe1dac4, brass=0xc29b50, walnut=0x785d49, woodLight=0xac8a63,
  teal=0x477e7d, coral=0xc26e52, rubber=0x343638, paper=0xd8cfb2;
const seeded=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const tint=(c,v)=>{
  c=typeof c==="string"?parseInt(c.replace("#",""),16):c;
  const f=n=>Math.max(0,Math.min(255,Math.round(n+v)));
  return (f(c>>16)<<16)|(f((c>>8)&255)<<8)|f(c&255);
};

// Same grocery stockroom carton/pallet design; reusable in any room.
export function buildPalletCartons(b,p){
  const {w=1.28,d=1.18,h=1.78}=p;
  const q=b.box,random=p.random??seeded(p.variant??617);
  const tiers=Math.max(1,Math.min(6,p.tiers??Math.round((h-.19)/.53)));
  const sx=w/1.28,sz=d/1.18,sy=(h-.19)/(tiers*.53);
  const part=(a,e,i,x,y,z,c)=>q(a*sx,e,i*sz,x*sx,y,z*sz,c);
  const carton=[0x967c60,0x74665b,0x9a8974,0x706963,0x998265];
  part(1.28,.01,1.18,0,.009,0,0x37353b);
  for(const x of [-.5,0,.5])part(.16,.12,1.16,x,.075,0,0x493832);
  for(let i=-2;i<=2;i++)part(1.26,.06,.19,0,.16,i*.238,0x725541);
  for(let j=0;j<tiers;j++)for(const x of [-.31,.31])for(const z of [-.29,.29]){
    if(j===tiers-1&&random()<.21)continue;
    const y=.19+j*.53*sy,c=p.color??carton[Math.floor(random()*carton.length)];
    part(.60,.515*sy,.56,x,y+.258*sy,z,c);
    part(.115,.012,.57,x,y+.521*sy,z,0xb7a281);
    part(.115,.14*sy,.015,x,y+.45*sy,z+.282,0xb7a281);
    part(.25,.135*sy,.02,x+.09,y+.19*sy,z+.282,0xd4cfb8);
    for(let i=0;i<3;i++)part(.025,.073*sy,.025,x+.04+i*.05,y+.19*sy,z+.286,ink);
  }
}

export function buildServiceFurniture(type,b,p){
  const {w,d,h,palette={}}=p;
  const color=p.color??palette.accent??teal, wood=palette.wood??walnut;
  const q=b.box,c=b.cyl,s=b.sphere;
  const B=(x,y,z,a,e,i,col,opt)=>q(a,e,i,x,y,z,col,opt);
  const C=(x,y,z,r,height,col,opt)=>c(r,r,height,x,y,z,col,opt);
  const feet=(y,len,spanW=w,spanD=d,a=.055,col=steelDark)=>{
    for(const x of [-1,1])for(const z of [-1,1])B(x*(spanW/2-a),y,z*(spanD/2-a),a,len,a,col);
  };
  const paperStack=(x,y,z,a=.22,i=.15)=>{
    B(x,y,z,a,.035,i,woodLight,{rotY:-.06});
    B(x+.007,y+.027,z-.006,a*.88,.021,i*.91,paper,{rotY:.045});
    B(x+.015,y+.038,z-.005,a*.54,.007,i*.58,cream,{rotY:-.10});
    for(let n=0;n<3;n++)B(x+.012,y+.043,z-.024+n*.028,a*.32,.006,.008,steel);
  };
  const carton=(x,y,z,a,e,i,col=woodLight)=>{
    B(x,y+e/2,z,a,e,i,col);
    B(x,y+e,z,a*.13,.012,i,0xc4ae86);
    B(x,y+e*.78,z+i/2+.004,a*.13,e*.44,.01,0xc4ae86);
    B(x+a*.19,y+e*.38,z+i/2+.007,a*.28,e*.25,.014,cream);
    for(let n=0;n<3;n++)B(x+a*(.12+n*.055),y+e*.38,z+i/2+.015,a*.026,e*.14,.009,steelDark);
  };
  const tote=(x,y,z,a,e,i,col=color)=>{
    B(x,y+e*.49,z,a*.91,e*.86,i*.89,col);
    B(x,y+e*.94,z,a,.065,i,tint(col,22));
    B(x,y+e*.99,z,a*.87,.015,i*.87,tint(col,-34));
    for(const sx of [-1,1]) B(x+sx*a*.33,y+e*.48,z+i*.46,a*.065,e*.64,.02,tint(col,-25));
    B(x,y+e*.75,z+i*.475,a*.27,.055,.021,ink);
  };
  const fish=(x,y,z,a,heading=0)=>{
    const cos=Math.cos(heading),sn=Math.sin(heading),tx=x-Math.sin(heading)*a*.36,tz=z-Math.cos(heading)*a*.36;
    s(a*.15,a*.09,a*.38,x,y,z,0xa4b4b0,{rotY:heading});
    B(tx,y,tz,a*.28,a*.055,a*.12,0x607a80,{rotY:heading});
    B(x+sn*a*.25,y+a*.055,z+cos*a*.25,a*.035,a*.018,a*.036,ink);
  };
  const drawer=(x,y,z,a,e,col)=>{
    B(x,y,z,a,e,.033,col);
    B(x,y+e*.16,z+.025,a*.35,.047,.034,steelLight);
    B(x-a*.27,y-e*.17,z+.021,a*.17,.042,.008,cream);
  };
  const workstation=(top)=>{
    B(-w*.24,top+.04,-d*.16,w*.32,.068,d*.37,steelDark);
    const mw=Math.min(.34,w*.27);
    B(-w*.24,top+.23,-d*.19,mw,.27,.13,ink);
    B(-w*.24,top+.23,-d*.115,mw*.84,.198,.021,0x709090);
    B(-w*.27,top+.046,d*.12,mw*.91,.023,.128,0xbdbba9);
    paperStack(w*.18,top+.025,d*.08,w*.23,d*.35);
    C(w*.38,top+.065,-d*.20,.045,.13,coral);
  };
  switch(type){
    case "palletStack": buildPalletCartons(b,p);break;
    case "steelShelf": {
      const rows=h>1.5?4:3,levels=Array.from({length:rows},(_,i)=>.12+i*(h-.2)/rows);
      for(const x of [-1,1])for(const z of [-1,1])B(x*(w/2-.035),h/2,z*(d/2-.035),.060,h,.060,color);
      for(const [j,y] of levels.entries()){
        B(0,y,0,w-.06,.048,d-.055,p.variant==="coldStock"?0x889da4:steelLight);
        B(0,y-.045,d*.47,w-.018,.06,.036,color);
        const a=(w-.13)/3,e=Math.min(.33,(h-.2)/rows*.73),i=d*.73;
        for(let n=0;n<3;n++){
          const x=(n-1)*a;
          if(p.variant==="coldStock"){
            // Lower trays are stocked; shelf-height placement space stays open.
            const slot=(n+(p.stockOffset??0))%3;
            if(j===0||(j===1&&slot===0)||(j===3&&slot===2))
              tote(x,y+.028,-d*.03,a*.90,e*.67,i,[0x697f88,0x4b757f,0x8fa4a6][(j+n)%3]);
          }else if(p.variant==="pawnStock"){
            const kind=(j*3+n+(p.stockOffset??0))%6,Y=y+.027,z=-d*.05;
            if(kind===0){
              B(x,Y+.030,z,a*.82,.060,i*.80,0x354941);
              for(const k of [-1,1]){
                C(x+k*a*.19,Y+.068,z,.041,.017,brass);
                s(.024,.017,.025,x+k*a*.19,Y+.082,z,k>0?0xa15866:0x75a995);
              }
            }else if(kind===1){
              B(x,Y+.088,z,a*.71,.158,i*.49,ink);
              B(x,Y+.173,z,a*.67,.033,i*.46,steelLight);
              C(x,Y+.096,z+i*.30,.069,.059,steelDark,{rotX:Math.PI/2});
              C(x,Y+.096,z+i*.392,.039,.016,0x608a98,{rotX:Math.PI/2});
            }else if(kind===2){
              C(x,Y+.027,z,.076,.054,steel);
              C(x,Y+.093,z,.020,.082,steelLight);
              c(.084,.044,.104,x,Y+.184,z,0xb1bab6);
            }else if(kind===3){
              for(let k=0;k<2;k++){
                B(x,Y+.045+k*.089,z,a*.81,.078,i*.63,k?0x5c3445:0x594935);
                B(x,Y+.058+k*.089,z+i*.318,.061,.036,.017,brass);
              }
            }else if(kind===4){
              for(const k of [-1,1])B(x+k*a*.153,Y+.037,z-i*.15,a*.25,.074,i*.33,k<0?0xa1a6a7:0xc6c7bc);
            } // One empty bay for future collectibles.
          }else if(p.variant==="linen"){
            for(let k=0;k<3;k++)B(x,y+.04+k*.045,0,a*.88,.047,i*.88,[0xe3dbc8,0xd9d2bd,0xb9c7bf][k]);
            B(x,y+.18,i*.27,a*.68,.038,i*.28,0xe9e1ca);
          }else if(p.variant==="parts"){
            if((j+n)%3===0){
              C(x,y+.10,0,a*.34,.15,0x9b9787);C(x,y+.18,0,a*.25,.04,steelLight);
            }else tote(x,y+.028,-d*.03,a*.88,e*.90,i,(j+n)%2?teal:0x967d58);
          }else if((j+n+(Number(p.variant)||0))%4===1)tote(x,y+.028,-d*.03,a*.88,e*.90,i,n%2?teal:0x7d8c57);
          else carton(x,y+.028,-d*.04,a*.90,e,i,[woodLight,0x947a5c,0xb09c82][(j+n)%3]);
        }
      }
      B(0,h-.03,0,w,.05,d,steelDark);break;
    }
    case "pawnSafe": {
      const front=d*.46;
      B(0,h*.53,-d*.034,w*.98,h*.91,d*.92,color);
      B(0,.06,0,w,.12,d,steelDark);
      B(0,h*.53,front,w*.89,h*.79,.09,ink);
      B(0,h*.53,front+.055,w*.79,h*.716,.064,tint(color,17));
      for(const y of [h*.29,h*.76]){
        B(w*.381,y,front+.085,.080,.14,.042,steelDark);
        C(w*.395,y,front+.095,.037,.143,steelLight);
      }
      C(-w*.15,h*.60,front+.102,.112,.047,steelDark,{rotX:Math.PI/2});
      C(-w*.15,h*.60,front+.133,.088,.023,steelLight,{rotX:Math.PI/2});
      C(-w*.15,h*.60,front+.153,.059,.032,ink,{rotX:Math.PI/2});
      B(-w*.15,h*.646,front+.173,.021,.023,.013,cream);
      C(w*.152,h*.50,front+.112,.048,.043,steelLight,{rotX:Math.PI/2});
      B(w*.193,h*.501,front+.139,.126,.033,.031,steelLight,{rotZ:.24});
      for(const x of [-w*.33,w*.33])for(const y of [h*.23,h*.83])
        C(x,y,front+.097,.017,.013,steelLight,{rotX:Math.PI/2});
      B(0,h*.78,front+.093,w*.21,.069,.018,brass);
      break;
    }
    case "steelCabinet":
      B(0,h*.49,0,w-.02,h*.95,d-.025,color);
      B(0,.045,0,w-.08,.09,d-.09,ink);
      for(const k of [-1,1]){
        B(k*w*.25,h*.51,d*.475,w*.47,h*.91,.036,tint(color,12));
        for(let n=0;n<5;n++)B(k*w*.25,h*.80+n*.024,d*.496,w*.29,.013,.012,steelDark);
        B(k*w*.085,h*.51,d*.507,.043,.16,.032,steelLight);
        B(k*w*.25,h*.69,d*.503,w*.13,.05,.01,cream);
      }break;
    case "serviceCounter": {
      const top=Math.min(.98,h*.89);
      B(0,top*.48,0,w-.06,top*.91,d-.045,wood);
      B(0,.09,0,w,.12,d,steelDark);
      B(0,top-.04,0,w,.085,d,cream);
      B(0,top*.46,d*.48,w*.94,top*.65,.035,color);
      for(let n=0;n<Math.max(3,Math.floor(w/.25));n++)B(-w*.43+n*w*.86/Math.max(3,Math.floor(w/.25)-1),top*.46,d*.504,.03,top*.57,.015,tint(color,23));
      paperStack(-w*.26,top+.027,d*.10,w*.18,d*.32);
      B(w*.27,top+.12,-d*.06,.30,.22,.23,ink);
      B(w*.27,top+.193,d*.062,.22,.07,.02,0x7da59d);
      break;
    }
    case "officeDesk": {
      const top=Math.min(.8,h*.69);
      feet(top*.46,top*.88,w,d,.062,steelDark);
      B(0,top-.037,0,w,.074,d,wood);
      B(w*.32,top*.49,-d*.10,w*.32,top*.80,d*.77,color);
      for(let i=0;i<3;i++)drawer(w*.32,top*.25+i*top*.24,d*.304,w*.29,top*.21,tint(color,8));
      B(-w*.12,top*.61,-d*.43,w*.63,.21,.045,steelDark);
      workstation(top);break;
    }
    case "officeChair": {
      C(0,.055,0,w*.40,.09,ink);C(0,.25,0,.046,.36,steelLight);
      B(0,h*.46,0,w*.89,.14,d*.84,color);
      B(0,h*.75,-d*.39,w*.80,h*.43,.12,tint(color,18),{rotX:-.10});
      for(const k of [-1,1])B(k*w*.43,h*.60,0,.07,.06,d*.60,steelDark);
      break;
    }
    case "fileCabinet":
      B(0,h*.48,0,w,h*.94,d-.04,color);
      B(0,.03,0,w*.90,.06,d*.90,ink);
      for(let i=0;i<4;i++)drawer(0,.075+(i+.5)*(h-.11)/4,d*.487,w*.92,(h-.11)/4-.025,tint(color,8));
      B(0,h-.022,0,w,.045,d,steelDark);break;
    case "oilDrum":
      C(0,h*.49,0,w*.46,h*.95,color);
      for(const y of [.08,h*.34,h*.70,h-.06])C(0,y,0,w*.49,.05,tint(color,-18));
      C(0,h-.006,0,w*.46,.026,steelDark);C(w*.18,h+.015,0,.046,.025,steelLight);
      B(0,h*.49,d*.466,w*.40,h*.21,.021,cream);B(0,h*.49,d*.483,w*.25,.035,.014,ink);
      break;
    case "plasticTotes":
      for(let i=0;i<3;i++)tote(0,i*h/3,w*.015*(i%2),w,h/3,d,i%2?teal:color);
      break;
    case "handTruck":
      for(const k of [-1,1]){
        B(k*w*.42,h*.57,-d*.19,.053,h*.83,.052,color,{rotX:-.08});
        C(k*w*.44,.12,-d*.20,.115,.075,rubber,{rotZ:Math.PI/2});
      }
      B(0,h*.94,-d*.24,w,.055,.072,color);
      B(0,.075,d*.12,w*.92,.05,d*.69,steelLight);
      carton(0,.11,d*.08,w*.78,h*.46,d*.66);break;
    case "fishCrates":
      B(0,.05,0,w,.10,d,walnut);
      const tier=(h-.11)/3;
      for(let i=0;i<2;i++)tote(0,.11+i*tier,0,w*.94,tier,d*.94,i%2?0x79999d:color);
      const base=h-tier;
      B(0,base+.035,0,w*.89,.07,d*.89,steelDark);
      for(const k of [-1,1]){
        B(k*w*.43,base+tier*.43,0,.048,tier*.82,d*.91,color);
        B(0,base+tier*.43,k*d*.43,w*.92,tier*.82,.046,color);
      }
      for(let i=0;i<3;i++)fish((i-1)*w*.23,base+.12,0,d*.70,i%2?Math.PI:0);
      break;
    case "packingTable": {
      const top=Math.min(.84,h*.78);
      feet(top*.48,top*.92,w,d,.057,steelDark);
      B(0,.18,0,w*.90,.045,d*.85,steelDark);
      B(0,top-.04,0,w,.08,d,steelLight);
      B(-w*.29,top+.026,d*.03,w*.28,.025,d*.53,cream);
      // Closed trays and a simple scale on the work surface.
      tote(w*.22,top,-d*.02,w*.33,Math.min(.17,h-top-.03),d*.62,teal);
      B(-w*.04,top+.05,-d*.21,.22,.10,.19,ink);
      B(-w*.04,top+.115,-d*.21,.19,.03,.16,steelLight);
      if(p.variant==="fish")fish(-w*.29,top+.061,d*.03,Math.min(w*.24,d*.43),Math.PI/2);
      break;
    }
    case "coldCabinet":
      B(0,h*.49,0,w,h*.96,d,color);
      B(0,.08,d*.49,w*.85,.13,.025,ink);
      B(0,h*.55,d*.49,w*.93,h*.83,.055,steelLight);
      B(0,h*.62,d*.525,w*.75,h*.60,.018,0x779697);
      B(0,h*.62,d*.54,w*.68,h*.55,.013,0x526b71);
      for(let i=0;i<4;i++)B(0,h*(.39+i*.13),d*.55,w*.67,.037,.023,0x96b9b8);
      B(w*.34,h*.49,d*.56,.05,.25,.06,steelDark);B(0,h*.95,d*.50,w*.58,.06,.018,cream);
      break;
    case "utilitySink": {
      const top=Math.min(.91,h*.71);
      feet(top*.45,top*.90,w,d,.055,steelDark);
      B(0,top-.05,0,w,.1,d,steelLight);
      B(0,top+.008,d*.03,w*.69,.018,d*.66,steelDark);
      B(0,top+.019,d*.03,w*.52,.018,d*.48,ink);
      B(0,top+.10,-d*.43,w,.18,.065,steelLight);
      B(0,top+.19,-d*.27,.047,.21,.043,steelLight);
      B(0,top+.28,-d*.11,.046,.046,d*.37,steelLight);
      break;
    }
    case "serviceCart":
      for(const x of [-1,1])for(const z of [-1,1]){
        C(x*w*.4,.065,z*d*.37,.065,.09,rubber,{rotZ:Math.PI/2});
        B(x*w*.43,h*.45,z*d*.42,.047,h*.80,.045,steelDark);
      }
      for(const y of [.19,h*.72]) B(0,y,0,w,.055,d,steelLight);
      B(0,h*.85,-d*.44,w,.045,.046,color);
      tote(-w*.19,h*.75,0,w*.38,.13,d*.72,teal);
      paperStack(w*.23,h*.76,d*.06,w*.30,d*.48);break;
    case "boatCradle": {
      // Use the existing lofted V-hull from the outdoor Redban compound,
      // rather than inventing a second blocky boat. Batch the actual native
      // hull, trim, deck, windshield, motor and cradle into the furniture.
      const boat=createBoatHull({length:d-.27,beam:w-.08,hullColor:"#e3dfc9",
        trimColor:color,deckColor:"#bfa17e",withCradle:true});
      boat.rotation.y=-Math.PI/2;
      b.model(boat,w,h,d);
      break;
    }
    case "engineStand":
      B(0,.075,0,w*.92,.13,d*.74,color);B(0,.30,0,.10,.42,.11,color);
      B(0,h*.62,0,w*.67,h*.37,d*.62,steelDark);
      for(const k of [-1,1])B(k*w*.23,h*.80,0,w*.25,h*.25,d*.58,steelLight,{rotZ:k*.25});
      for(let i=0;i<3;i++)C(-w*.18+i*w*.18,h*.53,d*.32,.085,.04,rubber,{rotX:Math.PI/2});
      B(0,h*.94,0,w*.31,.075,d*.42,ink);
      break;
    case "carLift":
      for(const k of [-1,1]){
        B(k*w*.28,h*.30,0,w*.32,h*.60,d*.88,steelDark);
        B(k*w*.28,h*.77,0,w*.29,h*.32,d*.78,steel);
        for(const stripe of [-1,1])B(k*w*.28+stripe*w*.13,h*.945,0,w*.024,.014,d*.77,color);
        for(let i=0;i<9;i++)B(k*w*.28,h*.945,-d*.34+i*d*.085,w*.22,.013,.042,steelDark);
      }
      break;
    case "tireRack":
      for(const k of [-1,1])for(const r of [-1,1])B(k*w*.46,h/2,r*d*.43,.052,h,.05,steel);
      for(const y of [.13,h*.52]) {
        B(0,y,0,w,.06,d,steelDark);
        for(let i=0;i<3;i++){
          const x=(i-1)*w*.28,r=Math.min(d*.43,h*.20);
          C(x,y+r+.05,0,r,w*.22,rubber,{rotZ:Math.PI/2});
          C(x-w*.119,y+r+.05,0,r*.55,.021,steelDark,{rotZ:Math.PI/2});
        }
      }break;
    case "hotelReception": {
      const top=Math.min(1.08,h*.86);
      B(0,top*.46,0,w-.08,top*.90,d-.04,color);B(0,.10,0,w,.16,d,steelDark);
      B(0,top,0,w,.11,d,cream);
      B(0,top*.60,d*.48,w*.94,top*.53,.040,tint(color,-20));
      for(let i=0;i<Math.floor(w/.14);i++)B(-w*.44+i*.137,top*.57,d*.51,.048,top*.48,.025,tint(color,17));
      B(0,top*.91,d*.505,w*.92,.055,.046,brass);
      C(-w*.28,top+.07,d*.20,.09,.055,brass);
      C(-w*.28,top+.112,d*.20,.025,.04,steelDark);
      workstation(top+.06);break;
    }
    case "luggageCart":
      B(0,.17,0,w,.12,d,brass);
      for(const x of [-1,1])for(const z of [-1,1])C(x*w*.40,.065,z*d*.39,.062,.065,rubber,{rotZ:Math.PI/2});
      for(const k of [-1,1])B(k*w*.42,h*.61,0,.042,h*.76,.042,brass);
      B(0,h-.07,0,w*.84,.06,.048,brass);
      for(const [x,y,z,a,e,i,col] of [[-.11,.39,-.02,w*.52,.33,d*.76,wood],[.15,.35,.04,w*.37,.24,d*.60,coral],[-.1,.67,-.02,w*.47,.23,d*.63,0x647976]]){
        B(x,y,z,a,e,i,col);B(x,y,z+i*.49,a*.14,e*.93,.022,brass);
      }break;
    case "baitFreezer":
      B(0,h*.47,0,w,h*.91,d,cream);B(0,.045,0,w*.93,.08,d*.93,steelDark);
      B(0,h-.045,0,w+.01,.10,d,color);
      B(0,h-.075,d*.46,w*.40,.04,.055,ink);
      B(0,h*.55,d*.50,w*.48,.15,.014,teal);
      B(0,h*.55,d*.515,w*.35,.043,.009,cream);break;
    case "noticeBoard":
      B(0,h*.5,0,w,h,.061,walnut);
      B(0,h*.5,.037,w*.91,h*.89,.028,0xb8a883);
      for(let i=0;i<4;i++){
        const x=(i-1.5)*w*.21,y=h*(.39+(i%2)*.14);
        B(x,y,.062,w*.18,h*.48,.017,i%2?paper:cream,{rotZ:(i-1.5)*.07});
        B(x,y+h*.17,.076,.025,.025,.012,coral);
        for(let n=0;n<3;n++)B(x,y+h*(.05-n*.082),.077,w*.11,.012,.008,steel);
      }break;
    case "wallVent":
      B(0,h*.5,0,w,h,.075,ink);
      for(let i=0;i<6;i++)B(0,h*(.12+i*.15),d*.25,w*.88,.048,.056,steelLight,{rotX:.20});
      break;
    case "serviceStrip":
      B(0,h*.5,0,w,h,d*.73,steelDark);
      B(0,h*.44,d*.32,w*.88,h*.46,.065,p.variant==="coldStock"?0xc0dce4:0xd6fafa,{glow:p.variant==="coldStock"?.55:1});
      for(let i=0;i<5;i++)B(-w*.42+i*w*.21,h*.47,d*.50,.035,h*.70,.027,steel);
      break;
    case "floorDrain":
      B(0,h*.5,0,w,h,d,ink);
      for(let i=0;i<6;i++)B(-w*.43+i*w*.172,h+.006,0,.037,.012,d*.88,steel);break;
    case "steelColumn": {
      // I section with a properly proportioned web/flange and bolted foot.
      const flange=Math.max(.055,d*.16),web=Math.max(.052,w*.19);
      for(const side of [-1,1])B(0,h/2,side*(d-flange)/2,w,h,flange,color);
      B(0,h/2,0,web,h,d-2*flange,tint(color,17));
      B(0,.073,0,w,.146,d,steelDark);
      B(0,.170,0,w*.92,.06,d*.92,steelLight);
      for(const x of [-1,1])for(const z of [-1,1])C(x*w*.43,.205,z*d*.43,.035,.035,ink);
      for(const y of [Math.min(1.10,h*.34),h-.12])B(0,y,0,w*.98,.07,d*.98,tint(color,-20));
      break;
    }
    case "steelGirder": {
      // Web and two flanges: structural visual geometry, not a ceiling.
      for(const k of [-1,1])B(0,h/2+k*h*.36,0,w,h*.26,d,color);
      B(0,h/2,0,w,h*.50,d*.23,tint(color,18));
      for(let i=1;i<Math.ceil(w/1.30);i++){
        const x=-w/2+i*w/Math.ceil(w/1.30);
        B(x,h/2,0,.07,h*.74,d*.80,tint(color,-9));
      }break;
    }
    case "mezzanineDeck": {
      // Y=0 is the finished upper floor; the beam/floor thickness hangs
      // below it. The rail opening is authored over the stair landing.
      B(0,-h/2,0,w,h,d,steelDark);
      B(0,-.024,0,w,.048,d,0x84908b);
      // Sheet-metal decking with visible plate seams, not a tiled house floor.
      const rows=Math.max(3,Math.ceil(d/.68));
      for(let i=1;i<rows;i++){
        const z=-d/2+i*d/rows;
        B(0,.006,z,w-.04,.012,.031,0x5d6a68);
        for(let x=-w/2+.22;x<w/2-.18;x+=.55)B(x,.016,z+.052,.043,.022,.024,0x9fa9a1);
      }
      for(const side of [-1,1]){
        B(side*(w/2-.05),-h*.64,0,.13,h*.40,d,color);
        B(0,-h*.64,side*(d/2-.05),w,h*.40,.13,color);
      }
      for(let i=1;i<Math.ceil(w/1.15);i++)B(-w/2+i*w/Math.ceil(w/1.15),-h*.75,0,.10,h*.32,d-.15,steel);
      const rails=(x1,z1,x2,z2)=>{
        const len=Math.hypot(x2-x1,z2-z1);if(len<.12)return;
        const x=(x1+x2)/2,z=(z1+z2)/2,rotY=-Math.atan2(z2-z1,x2-x1);
        const m=Math.max(1,Math.ceil(len/1.02));
        for(const y of [.50,1.02])B(x,y,z,len+.02,.055,.055,steelLight,{rotY});
        B(x,.065,z,len,.13,.07,color,{rotY});
        for(let i=0;i<=m;i++)B(x1+(x2-x1)*i/m,.52,z1+(z2-z1)*i/m,.065,1.04,.065,color);
      };
      const f=d/2-.055,lo=-w/2+.055,hi=w/2-.055;
      const cx=p.railGapX??w*.25,g=(p.railGapW??1.6)/2;
      rails(lo,f,Math.max(lo,cx-g),f);rails(Math.min(hi,cx+g),f,hi,f);
      rails(lo,-d/2+.05,lo,f);
      rails(hi,-d/2+.05,hi,f);
      // Stair landing is open; left/front rail framing keeps the deck legible.
      break;
    }
    case "steelStair": {
      // A real modeled open-tread flight, with top at y=h and rear z=-d/2.
      const n=Math.max(5,Math.round(h/.175)),rise=h/n,run=d/n,angle=Math.atan2(h,d),length=Math.hypot(h,d);
      for(let i=0;i<n;i++){
        const y=rise*(i+1),z=d/2-run*(i+.5);
        B(0,y-.035,z,w-.10,.07,run+.006,steelLight);
        B(0,y+.004,z+run*.38,w-.14,.018,.045,0xa38b50);
        for(let j=0;j<4;j++)B((j-1.5)*w*.20,y+.004,z,.025,.013,run*.69,steelDark);
      }
      for(const side of [-1,1]){
        const x=side*(w/2-.06);
        B(x,h/2-.04,0,.105,.19,length,color,{rotX:angle});
        B(x,h/2+.91,0,.062,.062,length,steelLight,{rotX:angle});
        B(x,h/2+.48,0,.047,.047,length,color,{rotX:angle});
        for(let i=0;i<n;i+=4)B(x,rise*(i+1)+.49,d/2-run*(i+.5),.06,.99,.06,color);
        B(x,h+.49,-d/2+.05,.06,.99,.06,color);
      }
      break;
    }
    case "shutterPanel":
      B(0,h*.5,0,w,h,.09,steelDark);
      B(0,h*.50,d*.39,w*.92,h*.93,.035,color);
      for(let i=0;i<Math.ceil(h/.17);i++)B(0,.09+i*.17,d*.57,w*.90,.041,.027,steel);
      break;
    default:return buildCasinoFurniture(type,b,p)||buildCollectionFurniture(type,b,p);
  }
  return true;
}
