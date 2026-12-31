import { buildMagnoliaHearth } from "./magnolia-interior-details.js";
// Reusable furnishings for the coastal homes. Metric quantities are relative
// to the placement; +Z is the front. Shape/material batching is the caller's
// responsibility, so trim and little silhouettes don't create extra draws.
const ink=0x342a2c, cream=0xffead0, brass=0xc99154, clay=0xaf634a,
  ivory=0xead9bb, leaf=0x407659, leafLight=0x7f9a59, leafDark=0x335644,
  darkWood=0x674637, warm=0xffdda0, chrome=0xaca8a1;

function tint(c, amount) {
  if (typeof c==="string") c=parseInt(c.replace(/^#/,""),16);
  const f=n=>Math.min(255, Math.max(0,Math.round(amount<0?n*(1+amount):n+(255-n)*amount)));
  return (f((c>>16)&255)<<16)|(f((c>>8)&255)<<8)|f(c&255);
}

export function buildHomeFurniture(type,b,p) {
  const {w,d,h,palette={}}=p;
  const textile=p.color??palette.textile??0x8f9784;
  const accent=palette.accent??0x4d7b75;
  const wood=palette.wood??0xa87855;
  const woodDark=tint(wood,-.27), woodLight=tint(wood,.22);
  // Shorthand uses position first. Parts remain inside the catalog footprint
  // except optional low-profile textiles and bulb glows (non-solid).
  const B=(x,y,z,a,e,i,c,o)=>b.box(a,e,i,x,y,z,c,o);
  const C=(x,y,z,a,e,i,c,o)=>b.cyl(a,i,e,x,y,z,c,o);
  const S=(x,y,z,a,e,i,c,o)=>b.sphere(a,e,i,x,y,z,c,o);
  const glow={glow:1};
  function feet(y,len,spanW=w,spanD=d,sz=.08,color=woodDark, ox=0, oz=0) {
    for (const x of [-1,1]) for (const z of [-1,1])
      B(ox+x*(spanW/2-sz*.85),y,oz+z*(spanD/2-sz*.85),sz,len,sz,color);
  }
  function book(x,y,z,k=.2,col=accent,ry=.03) {
    B(x,y,z,k,.032,k*.68,col,{rotY:ry});
    // Distinct cover/page heights rather than almost coincident top faces.
    B(x,y+.014,z+.006,k*.91,.020,k*.62,ivory,{rotY:ry});
    B(x,y+.030,z,k,.016,k*.68,col,{rotY:ry});
  }
  function lampShade(y,z,rad,th,c=cream) {
    C(0,y,z,rad*.68,th,rad,c);
    C(0,y-th*.49,z,rad*.93,.026,rad*.96,warm,glow);
    C(0,y+th*.51,z,rad*.63,.013,rad*.67,tint(c,-.12));
  }
  function chair(x,z,width,depth,angle,seat,back,frame=wood) {
    const cs=Math.cos(angle),sn=Math.sin(angle);
    const part=(dx,y,dz,a,e,i,c)=>B(x+dx*cs+dz*sn,y,z-dx*sn+dz*cs,a,e,i,c,{rotY:angle});
    for(const sx of [-1,1]) for(const sz of [-1,1]) part(sx*width*.39,.19,sz*depth*.37,.053,.38,.055,frame);
    part(0,.42,0,width,.09,depth,seat);
    for(const sx of [-1,1]) part(sx*width*.39,.58,-depth*.41,.052,.36,.055,frame);
    part(0,.74,-depth*.4,width,.13,.07,back);
    part(0,.62,-depth*.4,width*.79,.045,.055,tint(back,-.19));
  }
  const casework=(rows,cols=1)=>{
    feet(.052,.104,w,d,.06);
    // End the carcass inside the cap, not at the same top Y. This fixes
    // the large coplanar faces shared by every dresser and nightstand.
    B(0,(h+.056)/2,0,w-.04,h-.144,d-.045,woodDark);
    B(0,h-.024,0,w,.048,d,wood);
    const hh=(h-.14)/rows, ww=(w-.04)/cols;
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const x=(col-(cols-1)/2)*ww,y=.105+(row+.5)*hh;
      B(x,y,d/2-.025,ww-.022,hh-.024,.049,woodLight);
      B(x,y+.026,d/2+.012,Math.min(.19,ww*.38),.025,.024,brass);
    }
  };
  switch(type) {
    case "magnoliaHearth": buildMagnoliaHearth(b); return true;
    case "sofa": case "loungeChair": {
      const chairs=type==="sofa"?Math.max(2,Math.round(w/.75)):1;
      const seat=h*.47, arm=Math.min(.24,w*.18), span=w-2*arm;
      feet(.061,.122,w,d,.067);
      B(0,seat*.65,0,w,seat*.73,d,tint(textile,-.17));
      B(0,h*.72,-d*.38,w-.07,h*.54,d*.21,tint(textile,-.06));
      for(const side of [-1,1]){
        B(side*(w-arm)/2,h*.57,d*.016,arm,h*.40,d*.94,tint(textile,-.09));
        B(side*(w-arm)/2,h*.78,d*.026,arm-.023,.047,d*.83,tint(textile,.15));
      }
      for(let i=0;i<chairs;i++){
        const x=(i-(chairs-1)/2)*span/chairs, cw=span/chairs-.019;
        B(x,seat,d*.065,cw,h*.145,d*.68,textile);
        B(x,seat+h*.066,d*.406,cw-.025,.021,.022,tint(textile,.17));
        B(x,h*.747,-d*.264,cw,h*.40,d*.11,tint(textile,.07),{rotX:-.115});
        B(x,h*.944,-d*.247,cw-.041,.018,d*.083,tint(textile,.25));
      }
      const a=Math.min(.26,span*.37);
      B(-span*.30,h*.723,-d*.143,a,h*.30,.12,accent,{rotZ:.22,rotX:-.22});
      B(-span*.30,h*.742,-d*.073,a*.31,h*.21,.018,tint(accent,.35),{rotZ:.22,rotX:-.22});
      if(chairs>1){
        B(span*.34,h*.722,-d*.123,a,h*.285,.12,ivory,{rotZ:-.21,rotX:-.22});
        B(span*.35,seat+.08,d*.20,a*.9,.047,d*.36,clay);
        for(let i=0;i<3;i++)B(span*.35+(i-1)*a*.24,seat+.105,d*.2,.016,.006,d*.34,ivory);
      }
      break;
    }
    case "coffeeTable": {
      feet(h*.43,h*.84,w,d,.055);
      B(0,h-.035,0,w,.07,d,woodLight);
      B(0,h*.30,0,w*.84,.031,d*.82,woodDark);
      B(0,h-.08,0,w*.90,.05,d*.88,wood);
      book(.19*w,h+.022,-.11*d,Math.min(.25,w*.3),accent,-.18);
      book(.18*w,h+.065,-.10*d,Math.min(.18,w*.26),clay,.11);
      C(-w*.25,h+.037,d*.16,Math.min(.055,w*.08),.075,.043,ivory);
      C(-w*.25,h+.076,d*.16,.042,.012,.043,darkWood);
      break;
    }
    case "mediaConsole": {
      // A period CRT, VHS deck, speaker grille, and a stack of tapes.
      feet(.048,.096,w,d,.06);
      B(0,h*.285,0,w,h*.345,d,wood);
      B(0,h*.143,d*.489,w*.92,h*.07,.023,woodDark);
      B(-w*.27,h*.262,d*.498,w*.38,h*.18,.021,woodDark);
      B(w*.24,h*.275,d*.495,w*.42,h*.204,.024,woodLight);
      B(w*.24,h*.296,d*.525,w*.14,.027,.025,brass);
      B(-w*.27,h*.256,d*.527,w*.31,h*.079,.042,ink);
      B(-w*.28,h*.271,d*.55,w*.10,.018,.009,leafLight);
      const tw=w*.57,th=h*.53,tz=-d*.10;
      B(-w*.035,h*.458+th/2,tz,tw,th,d*.74,ink);
      B(-w*.095,h*.48+th/2,d*.276,tw*.75,th*.83,.055,0x646d6a);
      B(-w*.095,h*.48+th/2,d*.309,tw*.66,th*.66,.032,0x425a5c,{glow:.12});
      B(-w*.13,h*.60,d*.331,tw*.46,th*.035,.012,0x829a91);
      for(let i=0;i<4;i++) B(w*.185,h*.62+i*th*.08,d*.295,tw*.105,.018,.016,0x988577);
      for(let i=0;i<3;i++) B(-w*.38,h*.467+i*.023,d*.03,w*.15,.021,d*.37,i===1?clay:ivory);
      break;
    }
    case "garageMat": {
      const y=Math.max(h/2,.013), hue=0x47454a, welt=0x645d60;
      B(0,y,0,w,.026,d,0x373538);
      B(0,y+.006,0,w*.95,.025,d*.95,hue);
      // Twin shallow rubber ribs, not a high-contrast sports-court outline.
      for(const side of [-1,1]){
        B(side*w*.335,y+.019,0,w*.062,.009,d*.84,welt);
        B(side*w*.247,y+.021,0,w*.028,.008,d*.78,0x5c5558);
        for(let i=0;i<6;i++)
          B(side*w*.29,y+.030,(i-2.5)*d*.137,w*.169,.027,d*.009,0x373538);
      }
      for(const side of [-1,1]) B(0,y+.019,side*d*.429,w*.88,.009,d*.023,welt);
      break;
    }
    case "rug": {
      const y=Math.max(h/2,.013);
      const variation=typeof p.variant==="number"?p.variant:
        Math.round((p.x??0)*131)+Math.round((p.z??0)*59);
      const pattern=((variation%4)+4)%4;
      const hi=tint(textile,.51), lo=tint(textile,-.20), mixed=tint(accent,.29);
      B(0,y,0,w,.026,d,lo);
      B(0,y+.006,0,w*.92,.024,d*.90,textile);
      const stitch=(x,z,a,c,k,angle=0,level=0)=>
        B(x,y+.023+level*.009,z,a,.009,c,k,{rotY:angle});
      for(const side of [-1,1]) {
        stitch(side*w*.418,0,w*.025,d*.86,pattern===1?lo:hi);
        for(let j=0;j<10;j++){
          const x=(j-4.5)*w*.09;
          B(x,y-.003,side*d*.491,w*.025,.015,d*.026,hi);
        }
      }
      if(pattern===0){
        // Narrow herringbone, with two embroidered, offset diamonds.
        for(let j=-2;j<=2;j++){
          stitch(-w*.18,j*d*.098,w*.39,d*.025,lo,.32);
          stitch(w*.18,j*d*.098,w*.39,d*.025,lo,-.32);
        }
        for(const side of [-1,1]){
          stitch(0,side*d*.347,w*.84,d*.027,hi);
          stitch(0,side*d*.175,w*.19,d*.12,hi,Math.PI/4,1);
          stitch(0,side*d*.175,w*.121,d*.073,mixed,Math.PI/4,2);
        }
      } else if(pattern===1) {
        // A sun-faded flatweave: bold horizontal field interrupted by small,
        // alternating fisherman stripes.
        for(const [z,q,k] of [
          [-.316,.103,mixed],[-.253,.027,hi],[-.111,.048,lo],
          [.046,.124,lo],[.118,.031,hi],[.278,.094,mixed],[.349,.024,hi],
        ]) stitch(0,d*z,w*.815,d*q,k);
      } else if(pattern===2) {
        // Tonal woven checker field plus brass/sand border.
        for(let i=0;i<5;i++)for(let j=0;j<5;j++){
          const k=(i+j)%2===0?tint(textile,.20):lo;
          stitch((i-2)*w*.132,(j-2)*d*.128,w*.126,d*.122,k);
        }
        for(const side of [-1,1]){
          stitch(0,side*d*.374,w*.855,d*.039,hi);
          stitch(side*w*.368,0,w*.027,d*.73,mixed);
        }
      } else {
        // A single stepped Deco medallion; woven rather than nautical signage.
        for(const [i,k] of [[0,lo],[1,hi],[2,mixed],[3,tint(textile,.34)]]){
          const width=w*(.63-i*.121),depth=d*(.63-i*.117);
          stitch(0,0,width,depth*.52,k,0,i);
          stitch(0,0,width*.52,depth,k,0,i);
        }
        for(const side of [-1,1]) {
          stitch(0,side*d*.371,w*.84,d*.05,lo);
          stitch(0,side*d*.328,w*.77,d*.016,hi,0,1);
        }
      }
      break;
    }
    case "snakePlant": case "parlorPalm": {
      const palm=type==="parlorPalm",r=Math.min(w,d)*(palm?.30:.39);
      const hue=p.color??(palm?0xa3794e:0xac654f), lip=tint(hue,.22);
      const potH=h*(palm?.24:.27);
      C(0,potH*.06,0,r*.85,potH*.12,r*.90,tint(hue,-.25));
      C(0,potH*.54,0,r,potH*.94,r*.77,hue);
      C(0,potH,0,r*1.05,potH*.12,r*1.05,lip);
      C(0,potH*1.062,0,r*.86,.013,r*.86,woodDark);
      if (palm) for(const f of [.29,.49,.69]) C(0,potH*f,0,r*(.83+.17*f),.016,r*(.83+.17*f),tint(hue,-.16));
      for(let i=0;i<(palm?7:8);i++){
        const angle=i*2.39996+(palm?.36:0),sn=Math.sin(angle),cs=Math.cos(angle);
        const height=h*(.51+(i%4)*.105),lift=(height-potH)/2;
        const spread=palm?.275:.23;
        if(palm){
          B(sn*w*.065,potH+lift,cs*d*.065,.024,lift*2,.024,leafDark,{rotX:cs*.16,rotZ:-sn*.16});
          S(sn*w*spread,height,cs*d*spread,w*.34,h*.075,d*.15,i%3===0?leafLight:leaf,{rotY:-angle+Math.PI/2,rotX:.11});
          S(sn*w*.38,height-h*.053,cs*d*.38,w*.25,h*.063,d*.12,i%2===0?leafDark:leafLight,{rotY:-angle+Math.PI/2});
        } else {
          const x=sn*w*spread,z=cs*d*spread;
          const rotation={rotX:cs*.15,rotY:angle,rotZ:-sn*.15};
          B(x,potH+lift,z,w*.27,lift*2,d*.10,i%2===0?leafLight:leaf,rotation);
          B(x,potH+lift,z,w*.16,lift*1.88,d*.114,i%3===0?leaf:leafDark,rotation);
        }
      }
      break;
    }
    case "plant": {
      const r=Math.min(w,d)*.28;
      C(0,h*.142,0,r*.95,h*.278,r*.71,p.color??clay);
      C(0,h*.267,0,r*1.09,h*.081,r*1.04,tint(p.color??clay,.25));
      C(0,h*.311,0,r*.86,.015,r*.86,woodDark);
      for(let i=0;i<7;i++){
        const angle=i*2.4,k=i/6;
        const x=Math.sin(angle)*w*(.18-.056*k),z=Math.cos(angle)*d*(.18-.055*k);
        const lift=h*(.42+.37*k);
        const rotX=-Math.cos(angle)*.62,rotZ=Math.sin(angle)*.7;
        B(x*.52,h*.318+(lift-h*.318)/2,z*.52,Math.min(.028,w*.12),lift-h*.269,.026,leafDark,{rotX:rotX*.41,rotZ:rotZ*.43});
        S(x,lift,z,w*.16,h*.145,d*.10,i%3===0?leafLight:i%3===1?leaf:leafDark,{rotX,rotZ,rotY:angle});
      }
      break;
    }
    case "floorLamp": case "tableLamp": {
      const r=Math.min(w,d)*.49;
      C(0,.034,0,r*.55,.068,r*.67,type==="floorLamp"?woodDark:accent);
      C(0,h*.459,0,r*.083,h*.844,r*.095,brass);
      if(type==="tableLamp"){
        S(0,h*.27,0,r*.62,h*.181,r*.62,p.color??accent);
        C(0,h*.115,0,r*.53,.040,r*.59,brass);
      }
      lampShade(h*.841,0,r,h*.28,p.color??cream);
      break;
    }
    case "wallSconce": {
      B(0,h*.49,-d*.295,w*.51,h*.67,d*.21,brass);
      B(0,h*.44,0,w*.28,h*.12,d*.62,darkWood);
      lampShade(h*.68,d*.06,Math.min(w*.48,d*.43),h*.48,p.color??cream);
      break;
    }
    case "diningSet": {
      const tw=w*.57, td=d*.57, ty=h*.92;
      feet((ty-.062)/2,ty-.062,tw,td,.062);
      B(0,ty,0,tw,.072,td,woodLight);
      B(0,ty-.047,0,tw*.92,.027,td*.92,woodDark);
      B(0,ty+.038,0,tw*.28,.01,td*.91,textile);
      const two=w<1.43||d<1.49;
      const count=two?2:4;
      for(let i=0;i<count;i++){
        const angle=i*(two?Math.PI:Math.PI/2), sz=Math.sin(angle), cs=Math.cos(angle);
        chair(sz*w*.377,-cs*d*.377,Math.min(.42,(Math.abs(sz)<.1?w:d)*.28),.37,-angle,
          i===0?accent:textile,woodLight);
      }
      C(0,ty+.099,0,.056,.116,.069,ivory);
      S(0,ty+.179,0,.085,.043,.058,leaf);
      for(const side of [-1,1]){
        C(tw*.25*side,ty+.044,td*.22*side,.080,.018,.083,cream);
        B(tw*.25*side+.12,ty+.046,td*.22*side,.019,.018,.115,chrome);
      }
      break;
    }
    case "bed": {
      const board=Math.min(d*.1,.16), top=.48*h;
      feet(h*.075,h*.151,w,d,.074);
      B(0,h*.265,0,w,h*.244,d,woodDark);
      B(0,top,0,w*.955,h*.235,d*.96,ivory);
      B(0,h*.55,-d*.458,w,h*.9,board,wood);
      B(0,h*.855,-d*.443,w*.82,h*.20,.048,tint(wood,.24));
      B(0,h*.634,d*.157,w*.975,h*.075,d*.665,textile);
      for(const side of [-1,1]){
        B(w*.245*side,h*.626,-d*.31,w*.402,h*.15,d*.230,cream,{rotZ:side*.045});
        B(w*.245*side,h*.692,-d*.222,w*.37,.032,d*.036,tint(cream,-.19));
        B(w*.465*side,h*.582,d*.159,w*.081,h*.115,d*.663,tint(textile,-.18));
      }
      // The head fold and patch seams remain visible at 2px, even on
      // the smallest ground-floor bed. Quilt colors vary with the room.
      const topY=h*.684, quilting=((Math.round((p.x??0)*31+(p.z??0)*89)%3)+3)%3;
      B(0,topY,-d*.143,w*.943,.04,d*.086,ivory);
      if(quilting===0){
        for(let row=0;row<3;row++)for(let col=0;col<4;col++){
          const k=(row+col)%2===0?tint(textile,.36):tint(accent,.18);
          B((col-1.5)*w*.192,topY-.001,d*(.0+row*.145),w*.165,.024,d*.116,k);
        }
      } else if(quilting===1) {
        for(let row=0;row<4;row++){
          const k=row%2===0?tint(textile,.43):tint(wood,.45);
          B(0,topY,d*(-.049+row*.105),w*.804,.024,d*.038,k);
        }
      } else {
        for(let col=-1;col<=1;col++){
          B(col*w*.275,topY,d*.128,w*.192,.025,d*.434,tint(textile,.27));
          B(col*w*.275,topY+.011,d*.128,w*.124,.02,d*.073,tint(accent,.27),{rotY:Math.PI/4});
        }
      }
      B(0,topY+.01,d*.392,w*.973,.04,d*.12,tint(accent,-.11));
      B(0,topY+.031,d*.414,w*.882,.016,d*.022,tint(ivory,.13));
      break;
    }
    case "nightstand":
      casework(1);
      book(w*.13,h+.026,-d*.06,Math.min(w*.51,.22),accent);
      break;
    case "dresser":
      casework(3, w>=1.25?2:1);
      book(w*.24,h+.022,-d*.06,.18,textile);
      C(-w*.26,h+.073,d*.06,.054,.146,.066,accent);
      C(-w*.26,h+.152,d*.06,.036,.032,.056,ivory);
      break;
    case "wardrobe": {
      // Closed louvered hardwood doors, shallow plinth, brass pulls and
      // a contrasting full-height mirror inset. One catalog recipe.
      feet(.055,.11,w,d,.075);
      B(0,h*.51,0,w*.97,h*.94,d*.94,woodDark);
      B(0,h*.974,0,w,.07,d,wood);
      B(0,.14,0,w*.97,.08,d*.96,wood);
      for(const side of [-1,1]){
        const x=side*w*.247, dw=w*.478;
        B(x,h*.54,d*.47,dw,h*.82,.046,woodLight);
        B(x,h*.54,d*.496,dw*.83,h*.72,.018,wood);
        if(side<0){
          for(let i=0;i<12;i++)
            B(x,h*(.35+i*.041),d*.511,dw*.75,.035,.024,woodLight,{rotX:-.25});
          B(x,h*.225,d*.506,dw*.72,h*.115,.014,woodDark);
        }else{
          B(x,h*.56,d*.51,dw*.71,h*.61,.023,woodDark);
          B(x,h*.56,d*.527,dw*.61,h*.57,.012,0x859797);
          B(x,h*.759,d*.535,dw*.57,.034,.009,0xb8c7c3);
        }
        B(side*w*.056,h*.50,d*.53,.032,.12,.038,brass);
      }
      break;
    }
    case "storageShelf": {
      // Household storage with space for future collectible display slots.
      // Keep upper shelf open instead of pre-filling it with fake loot.
      for(const side of [-1,1]) for(const front of [-1,1])
        B(side*w*.456,h*.5,front*d*.44,.045,h,.045,woodDark);
      for(const level of [.1,.39,.68,.97])
        B(0,level*h,0,w,.055,d,woodLight);
      for(const side of [-1,1]){
        B(side*w*.24,h*.208,0,w*.40,h*.20,d*.80,side<0?0xad8f66:0x8d9f93);
        B(side*w*.24,h*.317,0,w*.43,.046,d*.84,side<0?0xd8c49c:0xa6b9ac);
        B(side*w*.24,h*.23,d*.405,w*.18,.073,.011,ivory);
      }
      B(-w*.24,h*.45,0,w*.37,.08,d*.69,textile);
      B(-w*.22,h*.51,-d*.02,w*.35,.045,d*.62,cream);
      break;
    }
    case "artwork": {
      const depth=Math.max(d,.036);
      B(0,h*.50,0,w,h,depth,woodDark);
      B(0,h*.50,depth*.508,w*.88,h*.82,.011,cream);
      B(0,h*.50,depth*.655,w*.73,h*.64,.011,0xd09a7c);
      B(0,h*.381,depth*.83,w*.73,h*.29,.012,accent);
      C(-w*.14,h*.581,depth*.88,h*.11,.015,h*.11,0xffd688,{rotX:Math.PI/2});
      B(w*.09,h*.438,depth*.94,w*.36,h*.023,.012,ivory);
      B(-w*.17,h*.313,depth*.95,w*.21,h*.016,.012,tint(accent,.47));
      B(w*.215,h*.452,depth*.96,w*.155,h*.032,.016,ink);
      B(w*.203,h*.503,depth*.97,w*.024,h*.13,.016,ink,{rotZ:-.078});
      break;
    }
    case "bookshelf": {
      const cap=.064, caseH=h-cap;
      // Back and sides meet edge-to-edge; the top shelf alone owns the
      // visible top surface. Internal shelves stop at the side panels.
      B(0,caseH/2,-d*.425,w,caseH,d*.15,woodDark);
      for(const side of [-1,1])B(side*w*.462,caseH/2,d*.075,w*.076,caseH,d*.85,wood);
      const rows=h>1.25?4:3;
      const bookColors=[ivory,accent,clay,textile,woodLight,ink,0x59768a];
      for(let row=0;row<=rows;row++){
        const y=.032+(h-.064)*row/rows;
        if(row===rows){B(0,h-cap/2,0,w,cap,d,woodLight);continue;}
        B(0,y,d*.075,w*.848,cap,d*.85,woodLight);
        for(let j=0;j<6;j++){
          if((row+j*3)%7===5)continue;
          const bw=w*(.084+((j+row)%3)*.013),bh=(h/rows)*(.48+((j+row*2)%4)*.09);
          const x=(j-2.5)*w*.137;
          B(x,y+.036+bh/2,.01,bw,bh,d*.68,bookColors[(j+row)%7],{rotZ:j===5?-.12:0});
          B(x,y+.032+bh*.83,d*.358,bw*.71,.021,.015,cream);
        }
      }
      break;
    }
    case "entryBench": {
      feet(h*.43,h*.84,w,d,.071);
      B(0,h*.81,0,w,.10,d,wood);
      B(0,h*.96,0,w*.94,.075,d*.93,textile);
      if(p.variant==="piano"){
        B(0,h*.67,0,w*.96,.028,d*.94,brass);
        for(const x of [-1,1])C(x*w*.52,h*.75,0,.045,.04,.045,brass,{rotZ:Math.PI/2});
        break;
      }
      B(0,h*.34,-d*.065,w*.91,.054,d*.74,woodDark);
      for(let i=0;i<4;i++){
        const z=d*.026+(i%2?.035:-.012);
        B((i-1.5)*w*.177,h*.34+.067,z,w*.093,.08,d*.46,i<2?clay:accent);
        B((i-1.5)*w*.177,h*.34+.033,z+.008,w*.101,.023,d*.51,cream);
      }
      break;
    }
    case "patioSet": {
      const r=Math.min(w*.27,d*.31);
      C(0,.045,0,r*.72,.09,r*.80,ink);
      C(0,h*.44,0,r*.087,h*.85,r*.128,leafDark);
      C(0,h*.904,0,r,.057,r,tint(accent,.25));
      C(0,h*.935,0,r*.87,.02,r*.87,0xaccac0);
      C(0,h*.972,d*.04,.119,.051,.094,clay);
      S(0,h*1.04,d*.04,.106,.085,.107,leafDark);
      for(const s of [-1,1])chair(s*w*.363,-d*.05,Math.min(.45,w*.295),Math.min(.43,d*.4),
        -s*Math.PI/2,textile,ivory,leafDark);
      break;
    }
    default: return false;
  }
  return true;
}
