import * as THREE from "three";

const PI=Math.PI,TAU=PI*2;
const stone="#dbc5a6",cream="#eedcc0",dark="#6c5649",walnut="#8e684f",gold="#bd9b66",
  brass="#b39463",cloth="#e5d9bd",white="#f4eaca",shadow="#5f5750",skin="#c2a98d";
const glow={glow:.62};
const shade=(c,n)=>{
  const a=new THREE.Color(c).convertLinearToSRGB();
  const f=x=>Math.max(0,Math.min(255,Math.round(x*255+n)));
  return (f(a.r)<<16)|(f(a.g)<<8)|f(a.b);
};
function plan(b,points,y,h,color){
  const shape=new THREE.Shape();
  points.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:1});
  g.rotateX(-PI/2);g.translate(0,y,0);b.meshShape(g,color);g.dispose();
}
function face(b,points,z,d,color){
  const shape=new THREE.Shape();
  points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:1});
  g.translate(0,0,z);b.meshShape(g,color);g.dispose();
}
const ellipse=(r1,r2,cx=0,cy=0,n=18)=>
  Array.from({length:n},(_,i)=>[cx+r1*Math.cos(i*TAU/n),cy+r2*Math.sin(i*TAU/n)]);
const clip=(w,d)=>{
  const x=w/2,z=d/2,r=Math.min(x,z)*.28;
  return [[-x+r,-z],[x-r,-z],[x,-z+r],[x,z-r],[x-r,z],[-x+r,z],[-x,z-r],[-x,-z+r]];
};
function arch(w,h,x=0,y=0){
  const r=w/2,cap=Math.min(h*.55,r*1.42),start=h-cap;
  return [[x-r,y],[x+r,y],[x+r,y+start],...Array.from({length:12},(_,i)=>{
    const a=(i+1)*PI/12;return [x+r*Math.cos(a),y+start+cap*Math.sin(a)];
  }),[x-r,y+start]];
}
function cross(b,x,y,z,w,h,c=gold,d=.03){
  b.box(w*.19,h,d,x,y,z,c);
  b.box(w,h*.14,d,x,y+h*.16,z,c);
}
function candle(b,x,y,z,h=.21,c=white,staticFlame=true){
  b.cyl(.033,.034,h,x,y+h/2,z,c);
  b.cyl(.005,.005,.016,x,y+h,z,shadow);
  if(staticFlame){
    b.cyl(.004,.017,.052,x,y+h+.039,z,"#f1a462",{glow:.90});
    b.cyl(.005,.010,.025,x,y+h+.021,z,"#ffebae",{glow:.94});
  }
}
function book(b,x,y,z,w=.29,d=.23,color=white,rot=0){
  b.box(w,.032,d,x,y+.016,z,shade(color,-30),{rotY:rot});
  const s=Math.sin(rot),c=Math.cos(rot);
  for(const k of [-1,1]){
    const dx=k*w*.23*c,dz=-k*w*.23*s;
    b.box(w*.47,.023,d*.94,x+dx,y+.043,z+dz,color,{rotY:rot,rotZ:k*.063});
    for(let j=0;j<5;j++){
      const a=(j-2)*d*.15;
      b.box(w*.30,.004,.010,x+dx+s*a,y+.057,z+dz+c*a,"#a79a86",{rotY:rot});
    }
  }
}
function statue(b,x,y,z,h,robe="#c7ae94"){
  b.cyl(.13*h,.21*h,.48*h,x,y+.24*h,z,robe);
  b.cyl(.117*h,.146*h,.25*h,x,y+.575*h,z,shade(robe,15));
  b.sphere(.10*h,.127*h,.09*h,x,y+.818*h,z+.016*h,skin);
  b.sphere(.116*h,.121*h,.097*h,x,y+.843*h,z-.014*h,shade(robe,-17));
  for(const s of [-1,1]){
    b.box(.082*h,.29*h,.085*h,x+s*.095*h,y+.59*h,z+.058*h,robe,{rotZ:s*.43});
    b.sphere(.046*h,.057*h,.038*h,x+s*.033*h,y+.48*h,z+.134*h,skin);
  }
  b.cyl(.146*h,.146*h,.015,x,y+.83*h,z-.09*h,gold,{rotX:PI/2});
  // Sculptural vertical folds, not a painted person.
  for(const s of [-1,0,1])
    b.box(.018*h,.35*h,.014*h,x+s*.104*h,y+.24*h,z+.14*h,shade(robe,-16),{rotZ:s*.09});
}
export function buildChapelFurniture(type,b,p){
  const {w,d,h,palette={}}=p;
  const color=p.color??palette.accent??stone,wood=palette.wood??walnut;
  const B=(a,e,i,x,y,z,c,o)=>b.box(a,e,i,x,y,z,c,o);
  const C=(a,r,e,x,y,z,c,o)=>b.cyl(a,r,e,x,y,z,c,o);
  const D=(r,e,x,y,z,c,o)=>C(r,r,e,x,y,z,c,o);
  const S=(x,y,z,a,e,i,c,o)=>b.sphere(a,e,i,x,y,z,c,o);
  switch(type){
    case "chapelPew":{
      // Bench faces +Z, with a real continuous seat and carved end standards.
      B(w*.97,.071,d*.52,0,.435,.002,color);
      B(w*.97,.105,.073,0,.357,d*.251,shade(color,-19));
      B(w*.965,.43,.081,0,.724,-d*.33,shade(color,8),{rotX:-.10});
      B(w*.98,.063,.12,0,h-.065,-d*.356,color);
      for(const s of [-1,1]){
        const x=s*(w/2-.10);
        B(.12,.71,d*.90,x,.402,0,shade(color,-12));
        B(.18,.055,d*.89,x,.787,0,color);
        D(.099,.115,x,.853,-d*.286,shade(color,9));
        cross(b,x,.610,.360,.126,.186,shade(color,-22),.014);
      }
      for(const x of [-w*.31,0,w*.31])
        B(.091,.36,d*.48,x,.18,-.037,shade(color,-22));
      for(let i=0;i<Math.round(w/.25);i++)B(.018,.32,.017,-w*.46+i*w*.92/Math.max(1,Math.round(w/.25)-1),.706,-d*.276,shade(color,-18));
      B(w*.925,.058,.18,0,.185,d*.36,shade(color,-27));
      B(w*.903,.056,.16,0,.238,d*.38,"#926e5d");
      for(const x of [-w*.39,w*.39])B(.062,.21,.10,x,.111,d*.364,shade(color,-24));
      // Narrow hymnal rail is below the high back.
      B(w*.85,.067,.083,0,.557,-d*.45,wood);
      for(let i=0;i<5;i++){
        B(.13,.145,.047,(i-2)*w*.16,.645,-d*.43,i%2?"#a47759":"#887764",{rotX:-.17});
        B(.105,.119,.009,(i-2)*w*.16,.645,-d*.458,cloth,{rotX:-.17});
      }
      return true;
    }
    case "chapelAltar":{
      plan(b,clip(w,d),.027,.116,shade(color,-15));
      plan(b,clip(w*.925,d*.89),.143,.073,cream);
      for(const s of [-1,1]){
        B(w*.17,.65,d*.66,s*w*.32,.526,0,shade(color,-13));
        B(w*.19,.071,d*.80,s*w*.32,.241,0,cream);
        B(w*.20,.089,d*.83,s*w*.32,.860,0,cream);
      }
      B(w*.59,.63,d*.58,0,.536,0,color);
      B(w*.55,.47,.038,0,.528,d*.298,shade(color,10));
      cross(b,0,.55,d*.337,.33,.46,gold,.024);
      for(const s of [-1,1]){
        for(let j=0;j<5;j++)B(.030,.34,.018,s*(w*.12+j*.070),.53,d*.329,shade(color,-28));
      }
      plan(b,clip(w*1.02,d*1.03),h-.115,.093,color);
      B(w*1.01,.025,d*1.035,0,h-.010,0,white);
      B(w*.86,.226,.023,0,h-.103,d*.523,cloth);
      for(const s of [-1,1])cross(b,s*w*.29,h-.095,d*.540,.087,.109,gold,.012);
      for(const x of [-w*.37,w*.37]){
        D(.083,.020,x,h+.012,-d*.17,brass);
        D(.023,.092,x,h+.060,-d*.17,brass);
        D(.044,.024,x,h+.116,-d*.17,brass);
        candle(b,x,h+.13,-d*.17,.20,white,true);
      }
      book(b,w*.16,h+.007,-d*.11,.35,.24,white,-.10);
      D(.082,.025,-w*.20,h+.022,-d*.12,brass);D(.018,.105,-w*.20,h+.079,-d*.12,brass);
      C(.074,.039,.074,-w*.20,h+.154,-d*.12,gold);
      return true;
    }
    case "chapelSanctuarySteps":{
      plan(b,clip(w,d),.010,h-.010,color);
      plan(b,clip(w*.978,d*.963),h-.012,.023,shade(color,18));
      // Marble perimeter and six understated diagonal floral inlays.
      for(const s of [-1,1]){
        B(.068,.013,d*.88,s*w*.455,h+.010,0,"#94796b");
        B(w*.91,.013,.066,0,h+.010,s*d*.44,"#9e816f");
      }
      for(const x of [-w*.31,w*.31])
        for(let i=0;i<4;i++){
          const a=i*PI/2;
          B(.125,.017,.125,x+Math.cos(a)*.10,h+.021,d*.07+Math.sin(a)*.10,"#b29072",{rotY:PI/4});
        }
      return true;
    }
    case "chapelRetablo":{
      const backZ=-d*.43;
      face(b,arch(w,h),backZ,d*.60,shade(color,-26));
      face(b,arch(w*.947,h*.963,0,.047),backZ+.025,d*.66,color);
      // Three vertical carved bays with gilded molding.
      const bayW=w*.25;
      for(const [i,x] of [-w*.31,0,w*.31].entries()){
        const tall=i===1?h*.83:h*.69, y=.37;
        face(b,arch(bayW,tall,x,y),d*.19,.055,gold);
        face(b,arch(bayW*.868,tall*.932,x,y+.048),d*.27,.04,"#91735b");
        for(const s of [-1,1]){
          B(.080,tall*.78,.087,x+s*bayW*.45,y+tall*.44,d*.35,cream);
          D(.075,.059,x+s*bayW*.45,y+tall*.82,d*.39,gold);
        }
        if(i===1){
          B(bayW*.69,tall*.82,.030,x,y+tall*.47,d*.33,shade(color,4));
          cross(b,x,y+tall*.54,d*.379,bayW*.49,tall*.61,gold,.071);
          for(let j=0;j<8;j++){
            const a=j*TAU/8, r=.26;
            B(.028,.182,.022,x+Math.cos(a)*r,y+tall*.79+Math.sin(a)*r,d*.419,brass,{rotZ:a-PI/2});
          }
        }else{
          B(bayW*.75,.094,.29,x,y+.097,d*.31,cream);
          statue(b,x,y+.147,d*.315,tall*.58,i===0?"#c5a898":"#b4b6a7");
        }
      }
      for(const x of [-w*.45,-w*.175,w*.175,w*.45]){
        C(.072,.059,h*.69,x,h*.40,d*.32,cream);
        for(let j=0;j<7;j++){
          const a=j*TAU/7;
          B(.015,h*.67,.013,x+Math.cos(a)*.063,h*.40,d*.32+Math.sin(a)*.063,shade(color,-26));
        }
        D(.103,.076,x,h*.773,d*.32,gold);D(.098,.069,x,.047,d*.32,gold);
      }
      B(w*.947,.064,.19,0,h*.094,d*.31,cream);
      B(w*.93,.047,.12,0,h*.125,d*.39,gold);
      for(const x of [-w*.36,-w*.25,w*.25,w*.36]){
        candle(b,x,h*.14,d*.48,.18,white,true);
      }
      return true;
    }
    case "chapelLectern":{
      plan(b,clip(w*.78,d*.87),.028,.075,shade(color,-14));
      B(w*.27,h*.69,d*.34,0,h*.40,0,color);
      B(w*.39,.086,d*.48,0,.139,0,shade(color,16));
      for(const s of [-1,1])B(.026,h*.48,.021,s*w*.102,h*.41,d*.184,shade(color,-23));
      B(w*.95,.109,d*.86,0,h-.17,0,shade(color,13),{rotX:.25});
      B(w*.86,.026,.061,0,h-.091,d*.29,brass);
      cross(b,0,h*.46,d*.197,w*.165,h*.257,gold,.027);
      book(b,0,h-.075,-d*.055,w*.55,d*.52,white);
      return true;
    }
    case "chapelStainedWindow":{
      const glassColors=["#bb657b","#c59a5c","#759bb8","#7aa79b","#e0bb75","#937aab"];
      const r=w/2, cap=Math.min(h*.56,r*1.2);
      face(b,arch(w,h),-d*.40,d*.58,stone);
      face(b,arch(w*.865,h*.93,0,.046),d*.19,.054,"#626f74");
      face(b,arch(w*.784,h*.887,0,.085),d*.28,.036,"#8aa6b5");
      const innerW=w*.728, y0=.16, top=h*.88-cap*.78, nx=4,ny=7;
      for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
        const xx=(i+.5-nx/2)*innerW/nx, yy=y0+(j+.5)*(top-y0)/ny, c0=glassColors[(i*5+j*3+(p.variant??0))%glassColors.length];
        B(innerW/nx-.020,(top-y0)/ny-.018,.018,xx,yy,d*.59,c0,{glow:.58});
        B(.017,.016,.025,xx,yy,d*.74,"#e6c996",{rotZ:PI/4});
      }
      const rx=innerW*.50,ry=Math.min(h*.28,rx*1.3);
      for(let i=0;i<8;i++){
        const a=i*PI/8,bg=(i+1)*PI/8;
        const pt=(ang,r)=>[rx*Math.cos(ang)*r,top+ry*Math.sin(ang)*r];
        face(b,[[0,top],pt(a,.95),pt(bg,.95)],d*.61,.015,glassColors[(i+(p.variant??0))%glassColors.length]);
        const mid=(a+bg)/2;
        B(.016,ry*.92,.021,Math.cos(a)*rx*.45,top+Math.sin(a)*ry*.46,d*.75,"#5d656e",{rotZ:PI/2-a});
      }
      for(const x of [-innerW/2,0,innerW/2])
        B(.031,top-y0+.06,.029,x,(top+y0)/2,d*.78,shadow);
      B(innerW+.059,.037,.033,0,top,d*.80,shadow);
      B(w+.07,.075,.27,0,.062,d*.36,cream);
      return true;
    }
    case "chapelRoseWindow":{
      const r=Math.min(w,h)/2, cy=h/2;
      face(b,ellipse(r,r,0,cy,22),-d*.40,d*.51,stone);
      face(b,ellipse(r*.86,r*.86,0,cy,22),d*.18,.038,shadow);
      const inks=["#c87d8b","#ac9ab6","#79aac4","#b6af75","#91b9a5","#d2a26a"];
      for(let i=0;i<12;i++){
        const a=i*TAU/12,pts=ellipse(r*.13,r*.24,0,0,9).map(([x,y])=>{
          return [Math.cos(a)*x+Math.sin(a)*y+Math.sin(a)*r*.54,-Math.sin(a)*x+Math.cos(a)*y+cy+Math.cos(a)*r*.54];
        });
        face(b,pts,d*.45,.014,inks[i%inks.length]);
        B(.020,r*.60,.022,Math.sin(a)*r*.44,cy+Math.cos(a)*r*.44,d*.60,brass,{rotZ:-a});
      }
      face(b,ellipse(r*.23,r*.23,0,cy,16),d*.48,.024,"#ead2a1");
      cross(b,0,cy,d*.63,r*.24,r*.35,shadow,.013);
      return true;
    }
    case "chapelVotiveStand":{
      B(w*.88,.085,d*.90,0,.043,0,shade(color,-29));
      for(const s of [-1,1])B(.096,h-.24,d*.67,s*w*.42,(h-.24)/2,0,shadow);
      B(w*.96,.072,d*.88,0,h*.76,0,brass);
      B(w,.064,d,0,h*.89,0,shade(color,-22));
      B(w*.93,.043,d*.85,0,h*.94,0,"#9c866d");
      const count=Math.min(14,Math.max(6,Math.floor(w/.105)));
      for(let r=0;r<3;r++)for(let i=0;i<count;i++){
        if((i*3+r*7)%11===2)continue;
        const x=(i+.5-count/2)*w*.87/count, z=(r-1)*d*.269, wax=.136+((i*7+r*3)%4)*.026,y=h*.965;
        D(.042,.028,x,y+.014,z,"#c2ab83");
        candle(b,x,y+.027,z,wax,["#f4dcb4","#efd0a2","#eac596"][(i+r)%3],!p.liveLandmark);
      }
      B(w*.42,.042,.26,0,.301,0,shade(color,-22));
      B(w*.52,.104,.42,0,.23,0,shadow);
      return true;
    }
    case "chapelConfessional":{
      const y=.075,z=d*.47, bw=w/3;
      plan(b,clip(w,d),.026,.115,shade(color,-25));
      B(w,h-.21,d*.92,0,(h+.03)/2,-d*.035,color);
      B(w+.08,.096,d*1.05,0,h-.173,0,shade(color,-20));
      B(w*.94,.082,d*.88,0,h-.085,-d*.052,shade(color,13));
      // Three arched bays: two curtained side entries, a louvered grille in
      // the private central panel. No unnecessary open geometry behind walls.
      for(let i=0;i<3;i++){
        const x=(i-1)*bw,ww=bw*.86,hh=h*.78;
        face(b,arch(ww,hh,x,y),z-.029,.051,shade(color,-27));
        face(b,arch(ww*.85,hh*.925,x,y+.06),z+.034,.024,i===1?"#624d42":"#a28a78");
        if(i===1){
          const gw=ww*.61,gh=.49;
          B(gw+.043,gh+.047,.035,x,1.25,z+.067,shade(color,18));
          B(gw,gh,.019,x,1.25,z+.093,blackColor);
          for(let j=0;j<6;j++){
            B(gw*.93,.018,.018,x,1.25+(j-2.5)*.077,z+.11,wood);
            B(.018,gh*.96,.018,x+(j-2.5)*gw*.15,1.25,z+.11,wood);
          }
        }else{
          for(let j=0;j<7;j++){
            B(ww*.093,hh*.68,.022,x+(j-3)*ww*.104,.15+hh*.365,z+.077,j%2?"#9c7869":"#876f60");
          }
          B(.058,.29,.058,x+Math.sign(x)*.14,.89,z+.103,brass);
        }
        for(const s of [-1,1])B(.078,hh*.87,.092,x+s*ww*.52,hh*.44+.075,z+.081,shade(color,15));
      }
      cross(b,0,h-.325,z+.09,.20,.30,gold,.032);
      for(const s of [-1,1]){
        B(.11,h-.25,.152,s*(w/2-.059),(h+.10)/2,z*.84,shade(color,15));
        B(.15,.066,.19,s*(w/2-.059),.17,z*.84,shade(color,-15));
      }
      return true;
    }
    case "chapelFont":{
      const r=Math.min(w,d)/2;
      C(r*.62,r*.86,.12,0,.071,0,shade(color,-13));
      C(r*.29,r*.49,.37,0,.30,0,color);
      C(r*.58,r*.34,.10,0,.52,0,cream);
      C(r*.94,r*.51,.21,0,.65,0,color);
      D(r*.99,.069,0,h-.035,0,cream);
      D(r*.80,.018,0,h-.001,0,"#8da8a8");
      B(r*.64,.007,.019,-r*.08,h+.010,r*.227,"#cbd0c0");
      for(const a of [0,PI/2,PI,PI*1.5])
        B(.030,.093,.026,Math.cos(a)*r*.71,.67,Math.sin(a)*r*.71,shade(color,-12));
      return true;
    }
    case "chapelFontTable":{
      for(const s of [-1,1])for(const t of [-1,1])
        C(.04,.036,h-.13,s*w*.39,(h-.13)/2,t*d*.36,wood);
      plan(b,clip(w,d),h-.092,.086,color);
      const y=h+.005;
      C(.090,.065,.17,0,y+.086,0,"#a37d61");
      C(.064,.093,.09,0,y+.218,0,"#b99270");
      C(.083,.061,.035,0,y+.277,0,"#d1ae87");
      for(let i=0;i<7;i++){
        const a=i*TAU/7,r=.085+(i%2)*.045;
        B(.011,.29,.012,Math.cos(a)*r*.62,y+.39,Math.sin(a)*r*.62,"#73907a",{rotX:Math.sin(a)*.25,rotZ:-Math.cos(a)*.25});
        S(Math.cos(a)*r,y+.50+i%3*.025,Math.sin(a)*r,.042,.050,.047,i%2?"#dca8a0":"#e1c696");
      }
      return true;
    }
    case "chapelStatueNiche":{
      face(b,arch(w,h),-d*.47,d*.7,shade(color,-16));
      face(b,arch(w*.87,h*.93,0,.046),d*.04,.032,"#b69b7d");
      face(b,arch(w*.73,h*.77,0,.36),d*.13,.041,"#846e5d");
      B(w*.82,.13,d*.88,0,.353,d*.08,stone);
      B(w*.70,.074,d*.79,0,.445,d*.10,cream);
      statue(b,0,.49,d*.14,h*.55,"#d2bba6");
      for(const s of [-1,1]){
        B(.09,h*.73,.12,s*w*.41,h*.392,d*.40,cream);
        C(.08,.076,.089,s*w*.41,h*.774,d*.355,gold);
        D(.071,.021,s*w*.22,.472,d*.479,gold);
        candle(b,s*w*.22,.486,d*.479,.156,cream,true);
      }
      return true;
    }
    case "chapelHangingLantern":{
      D(.023,h*.39,0,h*.79,0,shadow);
      D(.057,.063,0,h*.586,0,brass);
      const ly=h*.37;
      C(w*.29,w*.40,.062,0,ly+h*.20,0,brass);
      C(w*.35,w*.28,h*.29,0,ly+h*.037,0,color,glow);
      C(w*.27,w*.34,.046,0,ly-h*.139,0,brass);
      D(.028,.073,0,ly-h*.223,0,gold);
      for(let i=0;i<6;i++){
        const a=i*TAU/6;
        B(.021,h*.35,.021,Math.cos(a)*w*.315,ly+h*.027,Math.sin(a)*w*.315,shadow);
      }
      for(let i=0;i<6;i++){
        const a=(i+.5)*TAU/6;
        B(w*.326,.023,.03,Math.cos(a)*w*.31,ly+h*.194,Math.sin(a)*w*.31,brass,{rotY:PI/2-a});
      }
      return true;
    }
    case "chapelSacristyCabinet":{
      B(w,.064,d,0,.032,0,shadow);
      B(w,h-.09,d*.91,0,h*.51,-d*.043,color);
      B(w+.078,.081,d+.049,0,h-.067,0,shade(color,-22));
      const x=-w*.197;
      B(w*.40,h*.88,.046,x,h*.48,d*.458,shade(color,-24));
      B(w*.35,.049,.03,x,h*.86,d*.49,brass);
      for(let i=0;i<3;i++){
        const cx=x+(i-1)*w*.105, robe=["#ddd3bb","#bca98e","#b79a9b"][i];
        B(.025,.078,.02,cx,h*.801,d*.51,gold);
        face(b,[[cx-.07,h*.77],[cx+.07,h*.77],[cx+.12,h*.68],[cx+.08,h*.66],[cx+.06,h*.40],[cx-.06,h*.40],[cx-.08,h*.66],[cx-.12,h*.68]],
          d*.52,.028,robe);
      }
      B(w*.40,.041,d*.40,x,h*.328,d*.28,shade(color,7));
      for(let i=0;i<5;i++)B(w*.33,.035,.19,x,h*.348+i*.039,d*.40,i%2?"#d5c6a4":"#b8ac94");
      const right=w*.26;
      B(w*.43,h*.88,.055,right,h*.49,d*.476,shade(color,12));
      for(const yy of [h*.28,h*.70])B(w*.36,h*.32,.021,right,yy,d*.513,shade(color,-16));
      B(.044,.147,.069,right-w*.15,h*.50,d*.55,brass);
      return true;
    }
    case "chapelMissalShelf":{
      B(w,.055,d,0,.028,0,shadow);
      B(w,h,d*.78,0,h/2,-d*.082,color);
      for(const s of [-1,1])B(.065,h,d,s*(w/2-.03),h/2,0,shade(color,-18));
      for(let j=0;j<3;j++){
        const y=.099+j*(h-.12)/3;
        B(w*.93,.052,d*.94,0,y+.026,0,wood);
        for(let i=0;i<6;i++){
          const x=(i-2.5)*w*.115;
          B(w*.101,.21+(i%3)*.034,d*.5,x,y+.18,-d*.03,["#987566","#afa386","#776f65"][i%3],{rotZ:i===5?-.08:0});
          B(w*.081,.026,.018,x,y+.188,d*.23,cream);
        }
      }
      B(w+.037,.068,d+.025,0,h-.035,0,shade(color,18));
      return true;
    }
    case "chapelArcadeColumn":{
      const r=Math.min(w,d)*.46;
      B(w*1.16,.13,d*1.16,0,.066,0,shade(color,-16));
      B(w,.11,d,0,.183,0,cream);
      C(r*.89,r, h-.54,0,(h+.06)/2,0,color);
      for(const a of Array.from({length:8},(_,i)=>i*TAU/8))
        B(.018,h-.64,.017,Math.cos(a)*r*.92,(h+.05)/2,Math.sin(a)*r*.92,shade(color,-18));
      C(r*1.10,r*.88,.125,0,h-.30,0,cream);
      B(w*1.11,.13,d*1.11,0,h-.16,0,shade(color,13));
      B(w*1.18,.065,d*1.18,0,h-.063,0,cream);
      return true;
    }
    case "chapelArcadeArch":{
      const r=w/2, ry=h, inner=r-.21, iy=ry-.20;
      for(let i=0;i<14;i++){
        const a=i*PI/14,c=(i+1)*PI/14;
        const pt=(q,x,y)=>[Math.cos(q)*x,Math.sin(q)*y];
        face(b,[pt(a,r,ry),pt(c,r,ry),pt(c,inner,iy),pt(a,inner,iy)],-d/2,d,
          shade(color,i%2?6:-3));
        face(b,[pt(a,r,ry),pt(c,r,ry),pt(c,r-.043,ry-.043),pt(a,r-.043,ry-.043)],d/2-.003,.016,cream);
      }
      return true;
    }
    case "chapelRunner":{
      B(w,.012,d,0,.0055,0,shade(color,-14));
      B(w*.855,.007,d*.97,0,.013,0,color);
      for(const s of [-1,1])B(.047,.006,d*.96,s*w*.373,.019,0,"#c8ab7b");
      const n=Math.ceil(d/.75);
      for(let j=0;j<n;j++){
        const z=(j+.5-n/2)*d/n;
        B(w*.217,.007,w*.217,0,.021,z,"#c8ab86",{rotY:PI/4});
        B(w*.098,.008,w*.098,0,.025,z,"#8d7b70",{rotY:PI/4});
        for(const s of [-1,1])B(.076,.005,.076,s*w*.29,.021,z+d/(n*2),"#d6b88b",{rotY:PI/4});
      }
      return true;
    }
    case "chapelFloralBasin":{
      const r=Math.min(w,d)/2;
      C(r*.66,r*.51,h*.28,0,h*.14,0,color);
      C(r*.94,r*.63,h*.12,0,h*.34,0,shade(color,18));
      D(r*.91,.058,0,h*.415,0,shade(color,13));
      D(r*.70,.031,0,h*.44,0,"#736d5c");
      for(let i=0;i<11;i++){
        const a=i*TAU/11,rr=r*(.35+.13*(i%3)),len=h*(.44+(i%3)*.07);
        B(.013,len,.016,Math.cos(a)*rr*.68,h*.45+len*.4,Math.sin(a)*rr*.68,"#839078",{rotZ:-Math.cos(a)*.22,rotX:Math.sin(a)*.22});
        for(let j=0;j<3;j++){
          const y=h*.51+len*(.31+j*.19),x=Math.cos(a)*rr*(.75+j*.16),z=Math.sin(a)*rr*(.75+j*.16);
          S(x,y,z,.071,.039,.082,["#83957a","#b4b68c","#9eaa83"][(i+j)%3],{rotY:a});
        }
        S(Math.cos(a)*rr*1.32,h*.82+(i%3)*.027,Math.sin(a)*rr*1.32,.059,.063,.059,i%2?"#c9b89d":"#d9c5a6");
      }
      return true;
    }
    default:return false;
  }
}
const blackColor="#594d46";

// Candle flames are the only procedural scene motion; the quiet nave is not
// animated with nightclub lighting, sound, or moving scenery.
export function buildChapelMotion(parent,plan,props){
  if(plan.exterior?.presetKey!=="santaPalomaChapel")return null;
  const root=new THREE.Group();root.name="Chapel votive flames";parent.add(root);
  const flameGeo=new THREE.ConeGeometry(.018,.058,5);
  const wickGeo=new THREE.ConeGeometry(.010,.030,5);
  const flameMat=new THREE.MeshBasicMaterial({color:"#f6b668"}),wickMat=new THREE.MeshBasicMaterial({color:"#fff0b3"});
  const flames=[];
  for(const p of props){
    if(p.type!=="chapelVotiveStand")continue;
    const g=new THREE.Group();g.position.set(p.x,p.y??0,p.z);g.rotation.y=p.heading||0;root.add(g);
    const count=Math.min(14,Math.max(6,Math.floor(p.w/.105)));
    for(let r=0;r<3;r++)for(let i=0;i<count;i++){
      if((i*3+r*7)%11===2)continue;
      const x=(i+.5-count/2)*p.w*.87/count, z=(r-1)*p.d*.269, wax=.136+((i*7+r*3)%4)*.026,y=p.h*.965+.027+wax;
      const a=new THREE.Mesh(flameGeo,flameMat),b=new THREE.Mesh(wickGeo,wickMat);
      a.position.set(x,y+.039,z);b.position.set(x,y+.022,z);g.add(a,b);flames.push({a,b,phase:p.x*.37+i*.97+r*.29});
    }
  }
  return {update(nowSeconds=0){
    for(const {a,b,phase} of flames){
      const wave=Math.sin(nowSeconds*2.20+phase)*.045+Math.sin(nowSeconds*.91+phase*2)*.025;
      a.scale.y=1+wave;a.rotation.z=wave*.45;b.scale.y=1+wave*.36;
    }
  },dispose(){
    root.removeFromParent();flameGeo.dispose();wickGeo.dispose();flameMat.dispose();wickMat.dispose();
  }};
}
