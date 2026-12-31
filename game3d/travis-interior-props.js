import { homeKitchenContacts } from "../shared/home-prop-catalog.js";

// Retro motorhome fixtures. The builder batches them with the other home
// props; crumbs, cans, seams and scratches do not cost individual draws.
const wood=0x705039, edge=0x46332b, amber=0xc18344, steel=0x8a958b,
  ochre=0x9b783f, moss=0x666c3f, cream=0xc9b187, rust=0x9a4731, dark=0x302c29;

export function buildTrailerProp(type,b,{w,d,h,x=0,z=0,teardrop=false}) {
  const B=(x,y,z,w,h,d,c,o)=>b.box(w,h,d,x,y,z,c,o);
  const C=(x,y,z,r,h,r0,c,o)=>b.cyl(r,r0,h,x,y,z,c,o);
  const S=(x,y,z,w,h,d,c,o)=>b.sphere(w,h,d,x,y,z,c,o);
  const can=(x,y,z,tilt=0,color=0xae453c)=>{
    const o={rotZ:tilt,rotX:tilt*.38}, r=.037;
    C(x,y+.061,z,r,.122,r,color,o);
    C(x,y+.112,z,r*.99,.019,r,steel,o);
    C(x,y+.069,z,r*1.035,.018,r*1.035,cream,o);
  };
  const papers=(x,y,z,a=0,s=1)=>{
    for(let i=0;i<3;i++){
      const o={rotY:a+i*.15};
      B(x+i*.022,y+i*.011,z+i*.014,.19*s,.009,.135*s,i===2?0xb9a580:0x897b68,o);
      if(i===2)for(let j=0;j<3;j++)B(x+.043,y+.032,z-.027+j*.03,.095*s,.004,.008,0x776351,o);
    }
  };
  function crate(x,y,z,w,d,tint=.0){
    const shade=tint?0x56423a:0x424e42;
    B(x,y+.018,z,w,.036,d,shade);
    for(const side of [-1,1]){
      for(const lift of [.055,.107,.16]){
        B(x,y+lift,z+side*d*.46,w,.029,.034,shade);
        B(x+side*w*.47,y+lift,z,.035,.029,d,shade);
      }
      for(const end of [-1,1])B(x+side*w*.47,y+.088,z+end*d*.46,.038,.175,.039,shade);
    }
  }
  switch(type) {
    case "trailerBench":{
      B(0,.19,0,w-.06,.35,d,wood);
      B(0,.37,.02,w,.16,d*.99,ochre);
      B(0,.655,-d*.34,w,.49,d*.30,ochre,{rotX:-.08});
      for(const sign of [-1,1]){
        B(sign*w*.455,.55,0,w*.09,.25,d,0x936337);
        B(sign*w*.22,.465,.045,w*.416,.10,d*.72,sign>0?0xaa8a45:0x9a783f);
        B(sign*w*.23,.873,-d*.27,w*.41,.029,.057,0xd1aa66);
      }
      for(let i=0;i<6;i++)B(-w*.36+i*.112,.497,.09,.073,.007,d*.43,i%2?0x9f8344:0x6e6738,{rotY:.025});
      // Torn seam and a strip of silver tape where the stuffing came out.
      B(w*.259,.523,.07,.27,.014,.115,0x544534,{rotY:-.18});
      for(let i=0;i<4;i++)B(w*.20+i*.036,.535,.068,.032,.014,.074,0xd4b780,{rotY:i*.34});
      for(const [a,c] of [[.25,steel],[.37,0x54605b]])B(w*a,.554,.04,.046,.009,.124,c,{rotY:.19});
      B(-w*.30,.553,-.12,.35,.08,.29,moss,{rotY:.18,rotX:.12});
      break;
    }
    case "trailerBunk":{
      if (teardrop) {
        // Storage drawers face the aisle along the long side of the bed.
        B(0,.145,0,w,.29,d,wood);
        for (const side of [-1,1]) {
          B(w/2,.15,side*d*.24,.036,.21,d*.45,0x518781);
          B(w/2+.024,.18,side*d*.24,.026,.032,.16,amber);
        }
        B(0,.33,0,w,.12,d,0xead3a2);
        S(-.035,.421,-d*.35,w*.77,.16,.36,0xffe4b9,{rotY:.13});
        // Faded sunburst quilt with a turned-down hem and a sewn patch.
        B(0,.414,.21,w*.99,.064,d*.69,0xb74d43);
        for (const [z,c] of [[-.22,0xe98e57],[-.12,0xf4c46f],[-.02,cream],[.51,0xe98e57],[.61,0xf4c46f],[.71,cream]]) {
          B(0,.447,z,w*.995,.012,.085,c);
        }
        B(0,.466,-.33,w*.99,.05,.123,0x558880,{rotY:-.035});
        B(.24,.452,.27,.165,.014,.17,0x668f84,{rotY:.12});
        for (const x of [.18,.23,.28]) B(x,.461,.344,.021,.006,.009,cream);
        break;
      }
      B(0,.11,0,w,.22,d,edge);
      B(0,.252,0,w*.98,.18,d*.97,0xb89f73,{rotZ:.029});
      B(0,.336,0,w*.98,.026,d*.96,0xc6ad81);
      S(-.13,.354,-d*.33,w*.56,.16,d*.28,0xd0b88a,{rotY:.19});
      B(-.05,.353,d*.132,w*.85,.057,d*.64,rust,{rotY:.10});
      for(let i=0;i<6;i++){
        const j=i*.115;
        B(-.05-j*.055,.386,d*.433-j,w*.83,.012,(i%2?.055:.025),i%3===0?0xd4a659:0x725745,{rotY:.10});
      }
      B(w*.22,.395,d*.26,.27,.024,.24,0x6c6548,{rotY:.24});
      B(w*.18,.401,d*.27,.20,.022,.23,moss,{rotY:.36});
      break;
    }
    case "trailerLaundry":{
      B(0,.103,0,w,.19,d,0x89744c,{rotY:.08});
      for(let i=0;i<4;i++)B(0,.059+i*.041,d*.48,w*.93,.015,.023,0xb0996a,{rotY:.08});
      S(-.10,.24,-.03,w*.57,.22,d*.61,0x754a40,{rotY:-.27});
      S(.08,.26,.02,w*.57,.24,d*.63,0x7d8054,{rotY:.36});
      B(.13,.36,.06,.18,.047,.23,0xa8936a,{rotZ:.24,rotX:-.23});
      break;
    }
    case "trailerGalley":{
      if (teardrop) {
        // Keep the single burner, prep board and tap on the shared activity contacts.
        const {pan,sink,prep,flow}=homeKitchenContacts({type,w,d});
        const enamel=0x518781, ivory=0xf2dca7;
        B(0,.417,0,w,.82,d,wood);
        B(0,.841,0,w+.04,.068,d+.04,ivory);
        B(0,.84,d/2+.022,w+.046,.027,.013,amber);
        for (const side of [-1,1]) {
          B(side*w*.245,.43,d/2,w*.46,.684,.034,enamel);
          B(side*.098,.65,d/2+.028,.106,.029,.024,amber);
        }
        B(sink.x,.885,.037,.36,.025,.34,steel);
        B(sink.x,.897,.037,.304,.011,.289,0x455455);
        C(flow.x,.955,-.163,.017,.162,.02,steel);
        B(flow.x,flow.y1+.014,-.116,.035,.028,.127,steel);
        B(prep.x,.88,prep.z,.16,.012,.24,0xb58350);
        B(.33,.886,.044,.38,.022,.348,edge);
        C(pan.x,.904,pan.z,.092,.021,.092,dark);
        for(const angle of [0,Math.PI/2]) B(pan.x,.917,pan.z,.2,.008,.02,steel,{rotY:angle});
        for(const x of [.34,.47]) C(x,.775,d/2+.025,.025,.038,.025,dark,{rotX:Math.PI/2});
        // Little AM radio with a cream speaker grille, dial and carry handle.
        B(.02,.977,-.127,.29,.193,.124,0xb74331);
        for(let i=0;i<5;i++) B(-.038,.921+i*.024,-.061,.127,.012,.013,ivory);
        C(.103,.957,-.055,.031,.029,.031,cream,{rotX:Math.PI/2});
        B(.097,1.027,-.062,.092,.034,.015,dark);
        B(.113,1.027,-.052,.007,.028,.006,amber);
        for(const x of [-.074,.114]) B(x,1.09,-.13,.015,.05,.021,edge);
        B(.02,1.115,-.13,.2,.017,.021,edge);
        break;
      }
      B(0,.42,0,w,.80,d,wood);
      B(0,.846,.02,w+.037,.057,d+.025,0xa4a37d);
      B(-w*.27,.397,d*.51,w*.39,.53,.038,0x777951);
      B(-w*.27,.630,d*.56,.21,.034,.030,steel);
      B(w*.232,.446,d*.52,w*.43,.48,.036,0x65523b);
      B(w*.232,.466,d*.55,w*.34,.25,.026,0x3c3835);
      B(w*.232,.634,d*.56,.24,.032,.028,steel);
      for(let i=0;i<3;i++) C(w*.1+i*.142,.738,d*.54,.025,.04,.025,edge,{rotX:Math.PI/2});
      const sinkX=-w*.245;
      B(sinkX,.879,.033,.48,.032,d*.72,steel);
      B(sinkX,.897,.057,.40,.014,d*.58,0x52574e);
      for(let i=0;i<3;i++)C(sinkX-.10+i*.085,.905+i*.014,.06+i*.021,.089,.018,.078,i%2?0xa0a083:0xb8a781);
      C(sinkX,.956,-.157,.019,.16,.022,steel);
      B(sinkX,1.019,-.115,.032,.027,.094,steel);
      can(sinkX+.29,.884,.08,.29);
      // A wet, folded tea towel slumps over the edge of the galley.
      B(sinkX-.13,.891,d*.489,.16,.032,.12,0x8c6842,{rotY:.081});
      B(sinkX-.13,.754,d*.558,.157,.265,.027,0x8c6842,{rotZ:.055});
      B(sinkX-.18,.749,d*.577,.026,.245,.020,0xb09257,{rotZ:.054});
      B(w*.23,.879,.02,w*.42,.029,.41,0x46413b);
      for(const dx of [-.12,.12]) for(const zz of [-.10,.12]){
        C(w*.23+dx,.902,zz,.082,.019,.082,0x1f2220);
        B(w*.23+dx,.917,zz,.143,.011,.024,steel);
      }
      C(w*.23+.13,.979,-.08,.081,.13,.081,0x7b5637);
      B(w*.23+.23,.966,-.078,.13,.021,.026,edge);
      for(const side of [-1,1]) {
        B(side*w*.245,1.41,-d*.32,w*.485,.25,d*.49,0x6f4b33);
        B(side*w*.245,1.314,-d*.055,.105,.024,.03,0xb89159);
      }
      // Water-damaged bottom edge and splatter around the stove.
      for(let i=0;i<8;i++) B((i-3.5)*w*.105,.108+(i%3)*.026,d*.548,.053+(i%3)*.017,.04,.011,i%2?0x504535:0x876442);
      break;
    }
    case "trailerTV":{
      crate(0,0,w*.83,d*.91,1);
      B(0,.193,0,w,.045,d,wood);
      B(0,.485,-.015,w*.92,.53,d*.85,0x46362d);
      B(-.04,.489,d*.448,w*.72,.39,.075,0x303a35);
      B(-.054,.505,d*.514,w*.58,.303,.025,0x526b62,{glow:.18});
      for(let i=0;i<4;i++) B(-.05,.405+i*.063,d*.553,w*.52,.014,.009,i%2?0x66938a:0x3c5c55,{glow:.27});
      C(w*.36,.445,d*.556,.022,.037,.022,steel,{rotX:Math.PI/2});
      B(.04,.79,-.065,.022,.21,.023,steel,{rotZ:.49});
      B(-.02,.792,-.065,.022,.19,.023,steel,{rotZ:-.55});
      break;
    }
    case "trailerTrash":{
      S(-w*.15,.20,-.04,w*.65,.38,d*.77,0x414734,{rotX:.12});
      S(w*.20,.155,.045,w*.65,.30,d*.65,0x53533c,{rotZ:.19});
      B(-w*.14,.398,-.04,.10,.06,.065,0x636850,{rotY:.38,rotZ:.18});
      papers(.08,.300,.077,-.4,.58);
      can(w*.29,.20,.05,.68,0xa28245);
      break;
    }
    case "trailerDash":{
      B(0,.49,-.04,w,.33,d,0x5a4534);
      B(0,.673,-.046,w,.09,d,0x4e5b46);
      B(-w*.25,.714,.01,w*.34,.03,.14,dark);
      for(let i=0;i<4;i++)C(-w*.375+i*.13,.734,.01,.047,.023,.039,i%2?steel:0xa18b5c);
      const wheelX=-w*.27, wheelY=.72, wheelZ=.17;
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5;
        B(wheelX+Math.cos(a)*.117,wheelY+Math.sin(a)*.117,wheelZ,.072,.025,.028,edge,{rotZ:a+Math.PI/2});
      }
      B(wheelX,wheelY,wheelZ,.17,.026,.033,steel);
      B(0,.625,.136,.23,.076,.041,dark);
      for(let i=0;i<4;i++) B(-.074+i*.048,.632,.161,.02,.028,.014,i%2?cream:steel);
      papers(w*.281,.724,.003,.22,.88);
      break;
    }
    case "trailerLitter":{
      const v=Math.round(Math.abs(x*17+z*37))%3;
      if(z<.6){
        // Flattened spill ring, not a collider.
        for(let i=0;i<7;i++){
          const angle=i*Math.PI*2/7;
          B(-w*.11+Math.cos(angle)*.081,.011,d*.10+Math.sin(angle)*.069,.059,.007,.034,0x634a32,{rotY:-angle});
        }
      }
      papers(-w*.26,.013,-d*.19,.31,.64);
      B(w*.24,.033,d*.04,.21,.05,.185,v===1?0xaa7748:0x917651,{rotY:-.36});
      B(w*.25,.044,d*.04,.17,.052,.012,0x513f2a,{rotY:-.36});
      can(w*.23,.012,-d*.26,1.47,v===2?0x777648:rust);
      for(let i=0;i<6;i++) B(-w*.35+i*w*.12,.013,d*((i*19)%7-3)*.102,.036,.009,.028,i%2?0x6c573c:0xb68b4b,{rotY:i*.42});
      break;
    }
    default: return false;
  }
  return true;
}
