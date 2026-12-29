// Physical entertainment fixtures share the same metre-scaled mesh recipe
// between the pocket rooms and the Furniture Studio catalog.
import * as THREE from "three";

const ink="#302b3e", noir="#262b36", brass="#c09a68", gold="#ecd29c",
  cream="#f7e3ba", velvet="#884654", rose="#ba7481", tile="#427f81", glass="#88acae",
  chrome="#b6c6bd", walnut="#795342", shadow="#493744", teal="#62b5aa";
const glowing={glow:.76};
const stripes=[rose,tile,"#71678d",gold];
const screenSize=p=>({width:p.w*.79,height:p.h*.68,y:p.h*.58,z:p.d*.254+.039});
function scaled(b,p) {
  const {w,d,h}=p;
  return (w1,h1,d1,x,y,z,c,o)=>b.box(w1*w,h1*h,d1*d,x*w,y*h,z*d,c,o);
}
function solidPlan(b,points,y,h,color) {
  const shape=new THREE.Shape();
  points.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));
  shape.closePath();
  const mesh=new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:1});
  mesh.rotateX(-Math.PI/2);mesh.translate(0,y,0);b.meshShape(mesh,color);mesh.dispose();
}
function chamfer(w,d,corner=.07){
  const x=w/2,z=d/2,r=Math.min(x,z,corner);
  return [[-x+r,-z],[x-r,-z],[x,-z+r],[x,z-r],[x-r,z],[-x+r,z],[-x,z-r],[-x,-z+r]];
}
function roundedBox(b,w,d,y,h,color,r=.09){solidPlan(b,chamfer(w,d,r),y,h,color);}
function row(x0,x1,n,cb) {for(let i=0;i<n;i++)cb(x0+(x1-x0)*(n===1?0:i/(n-1)),i)}
function cinemaSeat(b,p){
  const C=scaled(b,p), col=p.color??velvet;
  for(const s of [-1,1]) {
    C(.20,.08,.76,s*.38,.04,0,ink);
    C(.075,.46,.76,s*.39,.26,-.04,ink);
    C(.16,.28,.71,s*.415,.58,-.02,shadow);
    C(.17,.075,.76,s*.417,.742,-.02,col);
    C(.084,.148,.65,s*.444,.48,.01,brass);
    C(.125,.020,.18,s*.417,.79,.21,ink);
  }
  C(.72,.155,.66,0,.410,.065,shadow);
  C(.73,.137,.62,0,.488,.073,col);
  C(.66,.020,.039,0,.543,.385,rose);
  C(.78,.522,.23,0,.721,-.334,ink,{rotX:-.08});
  C(.727,.52,.185,0,.745,-.283,col,{rotX:-.08});
  C(.55,.205,.195,0,.901,-.304,col,{rotX:-.08});
  C(.68,.016,.027,0,.885,-.182,rose);
  C(.23,.061,.026,0,.835,-.474,brass);
  C(.07,.026,.015,-.04,.835,-.489,cream);
}
function cinemaScreen(b,p){
  const {w,d,h}=p,{width:sw,height:sh,y,z}=screenSize(p);
  roundedBox(b,w,d,.005,.15,shadow,.16);
  b.box(w*.84,.31,d*.75,0,.225,d*.125,ink);
  b.box(sw+.18,sh+.19,d*.55,0,y,0,ink);
  b.box(sw+.067,sh+.067,.041,0,y,z-.048,brass);
  b.box(sw,sh,.040,0,y,z-.023,"#d5e3dc",{glow:.48});
  if(!p.liveLandmark){
    const z0=z+.006;
    b.box(sw*.96,sh*.9,.015,0,y,z0,"#7b9cb5",{glow:.27});
    b.box(sw*.93,sh*.45,.02,0,y+sh*.22,z0+.012,"#ddad8c",{glow:.39});
    b.sphere(.73,.73,.019,sw*.19,y+sh*.17,z0+.023,"#f9d8a5",{glow:.48});
    for(let i=0;i<7;i++)b.box(sw*.111,sh*.14,.025,(i-3)*sw*.14,y-sh*.24,z0+.03,
      ["#263748","#36576a","#436477"][i%3],{glow:.25});
  }
  for(const s of [-1,1]){
    b.box(w*.095,h*.935,d*.64,s*w*.447,h*.487,d*.02,shadow);
    for(let i=0;i<12;i++){
      const x=s*(sw*.5+.075+i*w*.0066);
      b.cyl(w*.0039,w*.0039,h*.879,x,h*.52,d*.22,["#5b3447","#844353","#a65d67"][i%3]);
      b.box(w*.0032,h*.18,.043,x,h*.58,d*.326,["#9a505e","#733747"][i%2]);
    }
    b.box(w*.064,.21,d*.78,s*w*.462,h*.103,d*.07,brass);
    b.box(w*.055,h*.42,d*.43,s*w*.478,h*.505,d*.21,ink);
    row(.29,.67,4,yf=>b.cyl(.082,.086,.045,s*w*.478,h*yf,d*.458,noir,{rotX:Math.PI/2}));
  }
  b.box(w*.98,.14,d*.83,0,h*.962,d*.053,brass);
  b.box(w*.96,.095,d*.85,0,h*.919,d*.055,velvet);
  b.box(sw+.123,.037,.15,0,y-sh/2-.058,d*.253,cream);
  for(const x of [-sw*.41,0,sw*.41])b.box(.42,.041,.081,x,y-sh/2-.10,d*.391,gold,glowing);
}
function desk(b,p,variant){
  const {w,d,h}=p,C=scaled(b,p),bow=variant==="bow",tint=bow?"#629c96":"#8f665f";
  C(.98,.071,.96,0,.035,0,ink);
  C(.896,.828,.87,0,.445,0,bow?tile:shadow);
  C(.97,.077,.954,0,.886,0,brass);
  C(1,.077,.99,0,.957,0,bow?cream:"#cead80");
  C(.89,.063,.045,0,.817,.459,bow?rose:brass);
  C(.89,.058,.046,0,.225,.462,cream);
  const sections=Math.max(3,Math.floor(w/.35));
  row(-.423,.423,sections,(x,i)=>{
    C(.016,.56,.051,x,.526,.467,i%2?brass:tint);
    C(.012,.053,.062,x,.799,.472,bow?rose:cream);
  });
  for(const x of [-.335,.335]){
    C(.167,.12,.21,x,.981,-.16,ink);
    C(.147,.16,.047,x,1.104,-.23,shadow,{rotX:-.12});
    C(.112,.014,.039,x,1.153,-.198,teal,glowing);
    C(.087,.015,.079,x+.085,1.007,-.057,"#ebdec5");
  }
  if(bow){
    C(.18,.042,.16,0,1,.22,shadow);
    for(const x of [-.051,0,.051])C(.027,.015,.077,x,1.024,.25,cream);
  }else{
    C(.19,.034,.18,0,.998,.14,cream);
    for(const dx of [-.043,.028])C(.056,.009,.16,dx,1.021,.16,rose);
    C(.11,.07,.11,0,1.031,-.18,brass);
  }
}
function concessions(b,p,bowling){
  const {w,d,h}=p,C=scaled(b,p),col=bowling?"#5c9592":"#854e5f";
  C(.98,.08,.93,0,.04,0,ink);
  C(.95,.78,.83,0,.435,-.03,col);
  C(1,.087,.98,0,.849,-.02,brass);
  C(.975,.063,.96,0,.921,0,cream);
  const n=Math.max(4,Math.round(w/.48));
  row(-.43,.43,n,(x,i)=>{
    C(.016,.56,.052,x,.49,.431,i%2?shadow:chrome);
  });
  C(.9,.043,.048,0,.727,.46,gold);
  C(.9,.035,.05,0,.268,.46,shadow);
  for(const x of [-.31,.02]){
    C(.26,.315,.46,x,1.075,-.08,ink);
    C(.245,.020,.434,x,1.25,-.08,chrome);
    C(.245,.248,.026,x,1.09,.16,glass,{glow:.10});
    for(let i=0;i<3;i++){
      const u=x+(i-1)*.069;
      if(i%2===0){
        C(.047,.089,.11,u,.988,.076,cream);
        C(.043,.029,.105,u,1.052,.076,rose);
      }else{
        C(.05,.036,.12,u,.963,.077,"#b37b50");
        C(.05,.018,.121,u,.99,.077,"#e5c482");
        C(.052,.022,.12,u,1.012,.077,"#dca85c");
      }
    }
  }
  C(.16,.112,.20,.35,.996,-.04,ink);
  C(.137,.145,.041,.35,1.095,-.13,shadow,{rotX:-.14});
  C(.08,.017,.035,.35,1.135,-.104,teal,glowing);
  C(.11,.019,.16,.38,.962,.28,cream);
  for(let i=0;i<5;i++){
    const dx=.17+(i%3)*.037,zz=-.19+Math.floor(i/3)*.14;
    b.cyl(.048,.040,.133,w*dx,h*.988+.07,d*zz,i%2?rose:cream);
  }
}
function popcorn(b,p){
  const C=scaled(b,p),{w,d,h}=p;
  C(.98,.20,.98,0,.10,0,rose);
  C(.90,.057,.91,0,.226,0,brass);
  C(.89,.052,.91,0,.282,0,ink);
  for(const x of [-.44,.44])for(const z of [-.40,.40])
    C(.059,.59,.071,x,.566,z,brass);
  C(.90,.565,.050,0,.566,-.428,glass,{glow:.13});
  C(.041,.565,.81,-.443,.566,0,glass,{glow:.10});
  C(.042,.565,.81,.443,.566,0,glass,{glow:.10});
  C(.91,.052,.89,0,.862,0,brass);
  C(.99,.134,.98,0,.957,0,rose);
  C(.75,.046,.045,0,.959,.512,cream,glowing);
  for(let ix=0;ix<9;ix++)for(let iz=0;iz<5;iz++){
    const x=(ix-4)*w*.084,z=(iz-2)*d*.135,
      r=.048+.013*((ix*5+iz*7)%3),y=h*.34+r*((ix*3+iz*2)%3);
    b.sphere(r,r*.84,r*.91,x,y,z,["#fff0ba","#e9cd84","#f6df9a"][(ix+iz)%3]);
  }
  b.cyl(.118,.093,.10,0,h*.69,0,ink);
  b.box(.086,.025,.12,.148,h*.690,.029,chrome,{rotY:.28});
  b.box(.034,.29,.026,0,h*.813,0,brass);
  for(const x of [-.31,.31]){
    C(.029,.049,.043,x,.14,.512,ink);
    C(.056,.019,.03,x,.195,.51,cream,glowing);
  }
}
function soda(b,p){
  const C=scaled(b,p);
  C(.92,.071,.95,0,.038,0,chrome);
  C(.83,.82,.80,0,.461,-.06,ink);
  C(.97,.131,.96,0,.919,-.025,tile);
  for(let i=0;i<6;i++){
    const x=(i-2.5)*.134;
    C(.10,.207,.052,x,.713,.365,stripes[i%4]);
    C(.078,.045,.070,x,.554,.381,cream);
    C(.043,.165,.077,x,.474,.374,ink);
  }
  C(.95,.061,.49,0,.069,.31,chrome);
  for(let j=0;j<9;j++)C(.013,.018,.37,(j-4)*.1,.106,.287,ink);
  for(const x of [-.50,.50])for(let i=0;i<5;i++)
    b.cyl(.048,.038,.055,p.w*x,p.h*(.34+i*.061),0,i%2?cream:rose);
}
function poster(b,p){
  const {w,d,h}=p,C=scaled(b,p);
  C(.99,1,.95,0,.5,0,brass);
  C(.92,.93,.075,0,.50,.506,ink);
  const z=d*.568,y=h*.48;
  b.box(w*.86,h*.86,.018,0,h*.52,z,["#91636f","#5f8891","#b27e51","#3d4e69"][
    ["noir","ocean","gator","pursuit"].indexOf(p.variant)>>>0&3],glowing);
  b.box(w*.82,h*.175,.016,0,h*.864,z+.012,cream,glowing);
  b.box(w*.77,h*.105,.015,0,h*.142,z+.012,ink);
  if(p.variant==="ocean"){
    b.sphere(w*.148,h*.092,.011,w*.19,h*.718,z+.019,"#ffd799",glowing);
    for(let i=0;i<6;i++){
      const x=(i-2.5)*w*.143;
      b.box(w*.148,h*.253,.019,x,h*.374+Math.sin(i*1.23)*h*.025,z+.035,["#437887","#568e96"][i%2],{rotZ:Math.sin(i)*.06});
    }
    b.box(w*.33,h*.06,.021,0,h*.54,z+.039,shadow);
  }else if(p.variant==="gator"){
    b.box(w*.54,h*.13,.021,0,y,z+.019,"#3d6559",{rotZ:.12});
    b.box(w*.29,h*.10,.025,w*.23,y+h*.034,z+.031,"#527d65",{rotZ:.12});
    for(const x of [w*.164,w*.28])b.box(w*.05,h*.042,.030,x,y+h*.092,z+.042,cream);
    for(let i=0;i<4;i++)b.box(w*.041,h*.064,.02,w*(.12+i*.09),y-h*.066,z+.035,"#f3d6a7",{rotZ:.24});
  }else if(p.variant==="pursuit"){
    b.sphere(w*.20,h*.126,.013,0,h*.674,z+.025,"#edb49c",glowing);
    b.box(w*.64,h*.163,.024,0,y-h*.081,z+.03,ink,{rotZ:-.08});
    b.box(w*.40,h*.078,.029,-w*.016,y+h*.01,z+.034,"#6f9ba4",{rotZ:-.08});
    for(const s of [-1,1])b.sphere(w*.094,h*.056,.018,s*w*.20,y-h*.158,z+.045,shadow);
    b.box(w*.119,.013,.012,w*.271,y-h*.068,z+.05,gold,glowing);
  }else{
    for(let i=0;i<6;i++)b.box(w*.134,h*(.18+(i*3%4)*.066),.022,(i-2.5)*w*.14,h*.31,z+.022,
      ["#283748","#43576b"][i%2]);
    b.sphere(w*.118,h*.08,.012,w*.24,h*.683,z+.019,cream,glowing);
  }
  b.box(w*.51,h*.018,.021,0,h*.10,z+.025,gold,glowing);
  b.box(w*.67,h*.019,.020,0,h*.075,z+.025,rose);
  b.box(w*.77,h*.021,.023,0,h*.940,z+.021,colForPoster(p.variant));
}
function colForPoster(v){return v==="ocean"?teal:v==="gator"?"#e3bb75":rose;}

function projector(b,p){
  const {w,d,h}=p,C=scaled(b,p);
  C(.99,.075,.99,0,.04,0,ink);
  C(.83,.73,.86,0,.44,0,shadow);
  C(.92,.041,.92,0,.813,0,brass);
  C(.81,.115,.68,0,.877,0,noir);
  C(.632,.168,.54,0,.992,0,ink);
  C(.128,.117,.19,0,1.002,.42,chrome);
  C(.108,.09,.105,0,1.002,.554,ink);
  b.cyl(.070,.070,.071,0,h*1.002,d*.638,glass,{rotX:Math.PI/2,glow:.79});
  for(const s of [-1,1]){
    b.cyl(.121,.121,.038,s*w*.217,h*1.096,d*.23,brass,{rotX:Math.PI/2});
    b.cyl(.094,.094,.043,s*w*.217,h*1.096,d*.259,ink,{rotX:Math.PI/2});
    b.cyl(.023,.024,.045,s*w*.217,h*1.096,d*.286,brass,{rotX:Math.PI/2});
    for(let i=0;i<5;i++) {
      const a=i*Math.PI*2/5;
      b.box(.017,.069,.018,s*w*.217+Math.cos(a)*.055,h*1.096+Math.sin(a)*.055,d*.29,chrome,{rotZ:a-Math.PI/2});
    }
  }
  C(.77,.013,.05,0,.633,.446,chrome);
  row(-.28,.28,5,(x,i)=>C(.017,.061,.04,x,.55,.448,i%2?teal:brass));
}
function portal(b,p){
  const {w,d,h}=p,C=scaled(b,p);
  const trim=p.color??brass;
  // Paired front/back fascia have distinct depths. Previously the gold
  // and backing shared the exact lobby-side face, producing striped trim.
  for(const s of [-1,1]){
    C(.103,.954,.52,s*.467,.478,0,shadow);
    C(.145,.059,.81,s*.469,.031,0,ink);
    for(const face of [-1,1]){
      C(.098,.891,.157,s*.467,.494,face*.474,trim);
      C(.022,.824,.046,s*.453,.503,face*.573,cream);
      C(.023,.789,.035,s*.492,.499,face*.570,shadow);
    }
  }
  C(1.002,.122,.52,0,.923,0,shadow);
  for(const s of [-1,1]){
    C(.995,.095,.157,0,.945,s*.474,trim);
    C(.897,.017,.047,0,.970,s*.577,cream);
    C(.79,.031,.054,0,.900,s*.567,gold,{glow:.42});
  }
}
function sconce(b,p,small=false){
  const {w,d,h}=p,C=scaled(b,p),col=p.color??gold;
  C(.80,.92,.36,0,.5,-.31,brass);
  for(let i=0;i<7;i++){
    const x=(i-3)*.119,hi=(1-Math.abs(i-3)*.093);
    C(.116,hi*.76,.52,x,hi*.38+.08,-.02,i%2?col:cream,glowing);
    C(.027,hi*.78,.058,x-.059,hi*.39+.074,.28,brass);
  }
  C(.94,.086,.93,0,.076,.05,ink);
  C(.94,.049,.95,0,.141,.05,brass);
  if(small){C(.72,.09,.041,0,.94,.28,cream,glowing);}
}
const pinRows=()=>Array.from({length:4},(_,r)=>
  Array.from({length:r+1},(_,j)=>[(j-r/2)*.232,-r*.24])).flat();
const pinDeck=p=>-p.d/2+1.54;
function pinMesh(b,x,y,z){
  b.cyl(.074,.066,.045,x,y+.022,z,cream);
  b.cyl(.090,.074,.105,x,y+.097,z,cream);
  b.cyl(.069,.090,.073,x,y+.185,z,cream);
  b.cyl(.039,.069,.078,x,y+.260,z,cream);
  b.cyl(.040,.039,.019,x,y+.306,z,rose);
  b.cyl(.038,.040,.029,x,y+.330,z,cream);
  b.cyl(.040,.038,.015,x,y+.352,z,rose);
  b.cyl(.054,.040,.055,x,y+.387,z,cream);
  b.sphere(.051,.044,.05,x,y+.422,z,cream);
}
function lane(b,p) {
  const {w,d,h}=p,C=scaled(b,p),wood=p.color??"#d1a677";
  C(1,.065,1,0,.032,0,shadow);
  C(.754,.042,.991,0,.083,0,wood);
  for(let i=0;i<11;i++){
    const x=(i-5)*w*.060;
    b.box(.009,.003,d*.987,x,h*.105,0,i%2?"#ae8056":"#d9b788");
  }
  for(let i=0;i<5;i++) {
    const z=-d/2+(i+.66)*d/5;
    const step=wood==="#bd8d5b"?.012:.018;
    b.box(w*.717,.002,.016,0,h*.105+step*.5,z,"#bc9369");
  }
  for(const side of [-1,1]){
    const x=side*w*.438;
    b.box(w*.124,.071,d*.99,x,.067,0,noir);
    b.box(.022,.058,d*.98,side*w*.389,.105,0,chrome);
    b.box(.045,.17,d*.98,side*w*.485,.085,0,teal);
    b.box(.025,.031,d*.976,side*w*.485,.181,0,chrome);
  }
  b.box(w*.727,.009,.037,0,h*.105,d*.474,ink); // foul mark at the front
  for(let i=0;i<7;i++){
    const x=(i-3)*w*.105,z=d*.30-Math.abs(i-3)*.12;
    b.box(.031,.004,.13,x,h*.106,z,shadow);
    b.box(.026,.004,.07,x-.018,h*.106+.002,z-.04,shadow,{rotY:-.40});
    b.box(.026,.004,.07,x+.018,h*.106+.002,z-.04,shadow,{rotY:.40});
  }
  b.box(w*.758,.011,2.14,0,h*.105+.002,-d/2+1.09,"#c3a075");
  b.box(w*.94,h*.18,.66,0,h*.16,-d*.472,ink); // concealed pin trap
  b.box(w*.985,h*.63,.24,0,h*.66,-d*.487,shadow);
  b.box(w*.97,h*.093,.31,0,h*.98,-d*.487,tile);
  b.box(w*.75,h*.033,.041,0,h*.955,-d*.476,cream,glowing);
  for(const side of [-1,1]){
    b.box(.136,.80,.91,side*w*.431,.40,-d/2+.56,ink);
    b.box(.068,.063,.90,side*w*.433,.835,-d/2+.56,chrome);
  }
  b.box(w*.92,.125,.42,0,h*.82,-d/2+.49,teal);
  b.box(w*.62,.067,.051,0,h*.819,-d/2+.72,gold,glowing);
  if(!p.liveLandmark){
    for(const [x,z] of pinRows())pinMesh(b,x,.147,pinDeck(p)+z);
    b.sphere(.11,.11,.11,0,.25,d*.329,rose);
  }
}
function bowlingReturn(b,p){
  const C=scaled(b,p),{w,d,h}=p,col=p.variant==="amber"?"#b98562":tile;
  C(.92,.083,.92,0,.041,0,ink);
  C(.77,.67,.84,0,.397,-.01,col);
  C(.89,.064,.94,0,.75,0,chrome);
  C(.86,.107,.88,0,.812,0,noir);
  C(.82,.065,.87,0,.938,-.02,brass);
  for(const s of [-1,1]) C(.094,.20,.79,s*.356,.892,.056,col);
  for(const z of [-.33,-.02,.29]){
    C(.75,.053,.066,0,.88,z,chrome);
    b.sphere(.106,.106,.106,0,h*.90+.12,d*z,["#b56877","#508986","#58628b"][Math.floor((z+.34)*4)%3]);
    for(let i=0;i<3;i++)b.sphere(.017,.010,.016,(i-1)*.030,h*.90+.214,d*z+.015*(i%2),ink);
  }
  C(.51,.15,.055,0,.44,.46,ink);
  C(.41,.029,.025,0,.44,.498,cream,glowing);
}
function ballRack(b,p){
  const {w,d,h}=p,C=scaled(b,p);
  for(const x of [-.452,.452]) {
    C(.096,.94,.88,x,.48,0,ink);
    C(.13,.065,.99,x,.033,0,chrome);
    C(.11,.046,.90,x,.972,0,brass);
  }
  for(const y of [.245,.659]){
    for(const z of [-.215,.215])C(.9,.053,.079,0,y,z,chrome);
    row(-.33,.33,5,(x,i)=>{
      const radius=.106;
      b.sphere(radius,radius,radius,w*x,h*y+radius,0,["#a24e64","#497d8a","#699782","#8082a0","#d1ae70"][i]);
      for(let j=0;j<3;j++)b.sphere(.016,.007,.012,w*x+(j-1)*.026,h*y+2*radius-.013,(j%2)*.019,ink);
    });
  }
}
function console(b,p){
  const C=scaled(b,p);
  C(.85,.078,.90,0,.041,0,ink);
  C(.36,.70,.48,0,.41,-.04,tile);
  C(.97,.13,.79,0,.759,-.015,chrome,{rotX:-.17});
  C(.91,.229,.70,0,.902,-.035,ink,{rotX:-.16});
  C(.74,.149,.038,0,.909,.319,teal,glowing);
  C(.69,.027,.24,0,.742,.35,shadow,{rotX:-.22});
  row(-.30,.30,6,(x,i)=>C(.063,.022,.088,x,.768,.38,i===4?rose:cream));
}
function scoreboard(b,p){
  const C=scaled(b,p),{w}=p;
  C(.99,.98,.95,0,.5,0,shadow);
  C(.96,.89,.081,0,.52,.516,brass);
  for(const s of [-1,1]){
    C(.433,.749,.077,s*.232,.502,.569,ink);
    C(.412,.10,.020,s*.232,.79,.621,tile,glowing);
    for(let i=0;i<10;i++){
      const xx=s*.232+(i-4.5)*.036;
      C(.027,.193,.022,xx,.52,.621,i%3===0?"#eac27f":"#9ed5c8",glowing);
      C(.027,.039,.02,xx,.33,.624,cream);
    }
    C(.08,.105,.026,s*.36,.21,.621,teal,glowing);
  }
  for(const x of [-w*.40,w*.40])b.box(.061,.29,.073,x,p.h+.102,-.04,ink);
}
function rentalWall(b,p){
  const C=scaled(b,p),{w,d,h}=p,n=8;
  C(1,.075,1,0,.041,0,ink);
  C(.95,.88,.13,0,.47,-.4,shadow);
  C(.99,.061,.97,0,.96,0,chrome);
  for(let j=0;j<4;j++){
    const y=.137+j*.212;
    C(.955,.028,.93,0,y,.007,walnut);
    for(let i=0;i<n;i++){
      const x=(i-(n-1)/2)*w*.113;
      if(i>0)C(.014,.205,.89,(i-n/2)*.113,y+.103,0,chrome);
      for(const s of [-1,1]){
        const xx=x+s*.057;
        b.box(.092,.038,.205,xx,h*y+.028,d*.107,cream,{rotY:s*.08});
        b.box(.092,.056,.132,xx,h*y+.066,d*.079,j%2?rose:tile,{rotY:s*.08});
        b.box(.068,.019,.105,xx,h*y+.101,d*.092,shadow,{rotY:s*.08});
      }
      C(.052,.029,.019,(i-3.5)*.113,y-.011,.48,cream);
    }
  }
}
function arcade(b,p){
  const C=scaled(b,p),col=p.variant==="fruit"?"#a87586":p.variant==="racer"?"#777d9a":tile;
  C(.98,.076,.94,0,.038,0,ink);
  C(.90,.48,.91,0,.29,-.025,col);
  C(.93,.418,.71,0,.748,-.103,col);
  C(.964,.112,.73,0,.934,-.08,shadow);
  C(.809,.082,.042,0,.944,.288,ink);
  for(const s of [-1,1]){
    C(.041,.381,.029,s*.405,.749,.263,gold,glowing);
    C(.022,.30,.05,s*.34,.313,.438,chrome);
  }
  C(.73,.253,.039,0,.748,.271,ink);
  C(.62,.206,.026,0,.748,.303,glass,{glow:.58});
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.13,z=.332;
    C(.049,.045,.015,x,.757+(i%2)*.03,z,i%2?rose:gold,glowing);
  }
  C(.822,.086,.312,0,.554,.342,chrome,{rotX:.09});
  b.cyl(.047,.052,.067,-p.w*.21,p.h*.608,p.d*.40,ink);
  b.cyl(.015,.015,.093,-p.w*.21,p.h*.648,p.d*.40,brass,{rotZ:.16});
  b.sphere(.036,.036,.036,-p.w*.214,p.h*.682,p.d*.40,rose);
  for(let i=0;i<4;i++)b.cyl(.031,.031,.022,p.w*(.045+(i%2)*.147),p.h*.608,p.d*(.32+Math.floor(i/2)*.19),stripes[i],glowing);
  C(.28,.15,.045,0,.29,.427,shadow);
  C(.135,.018,.020,0,.323,.46,chrome);
}
function dinerBooth(b,p){
  const {w,d,h}=p, C=scaled(b,p),col=p.color??"#b96d6f";
  for(const s of [-1,1]){
    const z=s*.358;
    C(.97,.12,.252,0,.068,z,ink);
    C(.94,.36,.254,0,.29,z,shadow);
    C(.96,.132,.278,0,.476,z,col);
    C(.96,.54,.113,0,.727,z+s*.116,col);
    C(.93,.37,.021,0,.757,z+s*.052,cream);
    C(.96,.038,.031,0,.935,z+s*.048,rose);
    for(let i=0;i<8;i++)C(.012,.39,.022,(i-3.5)*.118,.755,z+s*.042,rose);
  }
  C(.15,.59,.19,0,.305,0,chrome);
  roundedBox(b,w*.92,d*.377,h*.625,.078,walnut,.11);
  roundedBox(b,w*.94,d*.39,h*.701,.030,chrome,.11);
  roundedBox(b,w*.905,d*.354,h*.732,.018,cream,.10);
  for(const s of [-1,1]){
    b.box(.16,.006,.125,w*.13*s,h*.766,d*.075*s,rose);
    b.cyl(.071,.065,.016,w*.19*s,h*.77,d*.085*s,cream);
    b.cyl(.045,.033,.104,w*.15*s,h*.827,-d*.063*s,tile);
    b.box(.010,.123,.011,w*.15*s,h*.852,-d*.063*s,cream,{rotZ:s*.19});
  }
  b.box(.062,.074,.071,0,h*.792,0,chrome);
  b.box(.043,.021,.071,0,h*.835,0,ink);
}
function trophyCase(b,p){
  const C=scaled(b,p),{w,d,h}=p;
  C(.98,.10,.98,0,.053,0,ink);
  C(.93,.82,.14,0,.51,-.41,tile);
  C(.97,.079,.97,0,.958,0,brass);
  for(const s of [-1,1])C(.069,.825,.92,s*.453,.494,0,chrome);
  for(const y of [.132,.529]){
    C(.91,.036,.89,0,y,0,walnut);
    for(let j=0;j<3;j++){
      const x=(j-1)*w*.281,base=h*y+.036;
      b.box(.16,.041,.145,x,base,0,ink);
      b.cyl(.024,.053,.081,x,base+.057,0,brass);
      b.cyl(.040,.029,.105,x,base+.153,0,gold);
      b.cyl(.088,.038,.110,x,base+.260,0,gold);
      for(const s of [-1,1])b.cyl(.017,.019,.066,x+s*.09,base+.291,0,brass,{rotZ:s*.41});
      C(.073,.021,.024,(j-1)*.281,y+.036,.33,cream);
    }
  }
  for(let i=0;i<5;i++)C(.012,.802,.022,(i-2)*.177,.531,.45,chrome);
  C(.90,.038,.031,0,.923,.46,teal,glowing);
}
function pendant(b,p){
  const {w,h,d}=p,col=p.color??gold;
  b.cyl(w*.08,w*.08,h*.37,0,h*.781,0,brass);
  b.cyl(w*.30,w*.49,h*.26,0,h*.47,0,tile);
  b.cyl(w*.48,w*.49,h*.075,0,h*.28,0,chrome);
  b.cyl(w*.39,w*.36,h*.14,0,h*.172,0,col,glowing);
  b.cyl(w*.18,w*.14,h*.064,0,h*.067,0,cream,glowing);
}
function star(b,p){
  const {w,d,h}=p,col=p.color??teal;
  b.box(w*.95,h*.84,d*.61,0,h*.5,-d*.12,ink);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,l=i%2?.25:.40;
    b.box(w*.045,h*l,.035,Math.sin(a)*w*l*.65,h*.5+Math.cos(a)*h*l*.66,d*.33,col,{rotZ:-a,glow:.91});
  }
  b.sphere(w*.091,h*.106,.035,0,h*.50,d*.34,gold,glowing);
}
export function buildEntertainmentFurniture(type,b,p){
  switch(type){
    case "cinemaSeat":cinemaSeat(b,p);break;
    case "cinemaScreen":cinemaScreen(b,p);break;
    case "cinemaTicketDesk":desk(b,p,"cinema");break;
    case "cinemaConcession":concessions(b,p,false);break;
    case "cinemaPopcorn":popcorn(b,p);break;
    case "cinemaSodaStation":soda(b,p);break;
    case "cinemaPosterCase":poster(b,p);break;
    case "cinemaProjector":projector(b,p);break;
    case "cinemaPortal":portal(b,p);break;
    case "cinemaAisleLamp":sconce(b,p,true);break;
    case "cinemaScallopSconce":sconce(b,p,false);break;
    case "bowLane":lane(b,p);break;
    case "bowReturn":bowlingReturn(b,p);break;
    case "bowConsole":console(b,p);break;
    case "bowScoreboard":scoreboard(b,p);break;
    case "bowBallRack":ballRack(b,p);break;
    case "bowShoeDesk":desk(b,p,"bow");break;
    case "bowShoeWall":rentalWall(b,p);break;
    case "bowArcade":arcade(b,p);break;
    case "bowDinerBooth":dinerBooth(b,p);break;
    case "bowDinerCounter":concessions(b,p,true);break;
    case "bowTrophyCase":trophyCase(b,p);break;
    case "bowPendant":pendant(b,p);break;
    case "bowWallStar":star(b,p);break;
    default:return false;
  }
  return true;
}
// Local diegetic animation: entirely fictional motion-picture artwork,
// rolling balls, pin knockdown/reset, and cabinet displays. No external
// recordings, real-money games or player economy are involved.
const PI=Math.PI,TAU=PI*2,lim=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
function imageTexture(w,h){
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d"),texture=new THREE.CanvasTexture(canvas);
  ctx.imageSmoothingEnabled=false;
  texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=false;
  texture.minFilter=texture.magFilter=THREE.NearestFilter;
  return {ctx,texture,w,h};
}
function poly(c,points,color){
  c.fillStyle=color;c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.closePath();c.fill();
}
function disc(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
}
function palm(c,x,y,sz,color){
  c.fillStyle=color;
  poly(c,[[x-1*sz,y],[x+1.6*sz,y],[x-1.4*sz,y-24*sz],[x-3.4*sz,y-24*sz]],color);
  for(let i=0;i<6;i++){
    const a=-Math.PI*.96+i*Math.PI*.25;
    poly(c,[[x-2*sz,y-23*sz],[x+(Math.cos(a)*10-2)*sz,y+(Math.sin(a)*6-20)*sz],
      [x+(Math.cos(a)*21-2)*sz,y+(Math.sin(a)*7-21)*sz],[x+(Math.cos(a)*11-2)*sz,y+(Math.sin(a)*3-23)*sz]],color);
  }
}
function tinyCar(c,x,y,s,face){
  c.fillStyle="#39384e";c.fillRect(x-3*s,y-10*s,35*s,17*s);
  poly(c,[[x,y],[x+s*1,y-8*s],[x+s*8,y-15*s],[x+s*21,y-15*s],[x+s*29,y-6*s],
    [x+s*31,y+1*s],[x+s*28,y+4*s],[x+1*s,y+4*s]],face);
  poly(c,[[x+8*s,y-13*s],[x+20*s,y-13*s],[x+25*s,y-7*s],[x+4*s,y-7*s]],"#86a7ad");
  c.fillStyle="#f5bda0";c.fillRect(x+28*s,y-3*s,4*s,2*s);
  disc(c,x+6*s,y+4*s,4*s,"#2d3947");disc(c,x+25*s,y+4*s,4*s,"#2d3947");
}
function paintFilm(im,time){
  const {ctx:c,w,h}=im,t=(time+4)%73,scene=Math.floor(t/18)%4,u=t%18;
  c.fillStyle="#162335";c.fillRect(0,0,w,h);
  const start=u<3.15;
  if(scene===0){
    c.fillStyle="#b57780";c.fillRect(0,5,w,42);
    c.fillStyle="#d69688";c.fillRect(0,29,w,19);
    disc(c,w*.72,34,15,"#ffdbad");
    c.fillStyle="#617f91";c.fillRect(0,47,w,18);
    poly(c,[[0,54],[w,54],[w,85],[0,85]],"#4e5668");
    for(let i=0;i<7;i++){
      const x=((i*38-u*19)%(w+40)+w+40)%(w+40)-17;
      palm(c,x,56,1.1,"#403d51");
    }
    for(let i=0;i<8;i++){
      const x=((i*31-u*49)%(w+32)+w+32)%(w+32)-12;
      c.fillStyle="#ccbe98";c.fillRect(x,75,17,2);
    }
    tinyCar(c,53+Math.sin(u*.67)*12,69,1.35,"#c76b6e");
    tinyCar(c,102+Math.sin(u*.42)*17,58,.78,"#689989");
  }else if(scene===1){
    c.fillStyle="#7faea9";c.fillRect(0,3,w,41);
    c.fillStyle="#527e91";c.fillRect(0,45,w,45);
    disc(c,w*.25,25,13,"#f3ddad");
    for(let i=0;i<8;i++){
      const y=50+i*4;
      c.fillStyle=i%2?"#93c5c1":"#668fa2";
      for(let j=0;j<5;j++){
        const x=((j*44+i*8+u*7)%(w+44)+w+44)%(w+44)-16;
        c.fillRect(x,y,10+i*2,1);
      }
    }
    const by=51+Math.sin(u)*1.9,bx=60+u*2.2;
    poly(c,[[bx-22,by],[bx+22,by],[bx+11,by+6],[bx-12,by+6]],"#ede1c2");
    poly(c,[[bx,by],[bx,by-31],[bx+16,by-6]],"#e7bd96");
    c.fillStyle="#4e687b";c.fillRect(bx-1,by-33,1,35);
    const xx=(u*4+w*.51)%w;
    poly(c,[[xx-15,24],[xx+1,20],[xx+15,24],[xx+1,27]],"#465d68");
  }else if(scene===2){
    c.fillStyle="#c29b70";c.fillRect(0,4,w,37);
    c.fillStyle="#738972";c.fillRect(0,41,w,49);
    disc(c,w*.82,24,15,"#f4cf9a");
    for(let i=0;i<13;i++){
      const x=((i*19-u*8)%(w+20)+w+20)%(w+20);
      palm(c,x,56,.68+(i%3)*.22,"#456761");
    }
    const gx=(u*7+27)%(w+36)-20;
    poly(c,[[gx-25,60],[gx-16,55],[gx+3,53],[gx+13,58],[gx+27,58],
      [gx+32,62],[gx+26,66],[gx+10,65],[gx+1,68],[gx-18,64]],"#3f6559");
    poly(c,[[gx+10,54],[gx+13,49],[gx+20,49],[gx+24,56]],"#57786b");
    c.fillStyle="#f5d997";c.fillRect(gx+17,51,2,2);c.fillRect(gx+23,52,2,2);
    for(let i=0;i<5;i++)c.fillRect(gx+i*3+17,63,1,2);
    for(let i=0;i<13;i++)c.fillRect((i*19+u*11)%w,71+(i*7%12),5,1);
  }else{
    c.fillStyle="#34465e";c.fillRect(0,4,w,52);
    c.fillStyle="#28394e";c.fillRect(0,55,w,35);
    disc(c,w*.17,21,11,"#d9d3bd");
    for(let i=0;i<11;i++){
      const x=((i*24-u*4)%(w+28)+w+28)%(w+28)-9,hh=17+(i*7%34);
      c.fillStyle=i%2?"#4d526b":"#555769";c.fillRect(x,59-hh,16,hh);
      c.fillStyle="#d5aa89";
      for(let y=62-hh;y<55;y+=7)for(let j=0;j<3;j++)if((i+y+j)%3!==0)c.fillRect(x+3+j*4,y,2,2);
      c.fillStyle="#55757f";c.fillRect(x,60,16,12);
    }
    const xx=(140-u*8)%(w+20);
    tinyCar(c,xx,73,.82,"#77738c");
    for(let i=0;i<9;i++){c.fillStyle="#687385";c.fillRect((i*25+u*15)%w,80,11,1);}
  }
  if(start){
    c.fillStyle="#223240";c.fillRect(14,26,w-28,36);
    c.fillStyle="#c9ae85";c.fillRect(16,28,w-32,1);c.fillRect(16,59,w-32,1);
    c.textAlign="center";c.fillStyle="#f3ddac";c.font="bold 12px sans-serif";
    c.fillText(["PALM HEIST","THE LAST WAVE","GATOR AT DAWN","MIDNIGHT ON BAY"][scene],w/2,44);
    c.font="6px sans-serif";c.fillStyle="#95c6bc";c.fillText("A VICE KEY PICTURE",w/2,54);
  }
  // Letterbox and faint film grain. No hard flashes.
  c.fillStyle="#1d2834";c.fillRect(0,0,w,4);c.fillRect(0,h-4,w,4);
  for(let i=0;i<10;i++){
    const x=(Math.floor(time*11)*17+i*43)%w,y=5+(i*23)%Math.max(1,h-12);
    c.fillStyle=i%2?"rgba(251,246,208,.23)":"rgba(28,34,48,.23)";c.fillRect(x,y,1,1);
  }
  im.texture.needsUpdate=true;
}
function paintArcade(im,time,variant,index){
  const {ctx:c,w,h}=im,t=time+index*.71;
  c.fillStyle="#28324d";c.fillRect(0,0,w,h);
  if(variant==="racer"){
    poly(c,[[w*.40,7],[w*.60,7],[w*.93,h-1],[w*.06,h-1]],"#69758a");
    for(let i=0;i<6;i++){
      const y=(i*7+t*9)%h,sz=1+y*.1;
      c.fillStyle="#f6d6a3";c.fillRect(w/2-sz*.5,y,sz,1+y*.09);
    }
    c.fillStyle="#d39587";c.fillRect(w*.46+Math.sin(t)*6,h*.65,7,9);
    c.fillStyle="#a9deca";c.fillRect(w*.46+Math.sin(t)*6+1,h*.65+2,5,3);
  }else if(variant==="fruit"){
    const palette=["#d28a8e","#f4cd86","#79cbae"];
    for(let i=0;i<8;i++){
      const x=4+i*7,y=8+(i*4+Math.floor(t*4))%25;
      disc(c,x,y,2,palette[i%3]);c.fillStyle="#a6dc8a";c.fillRect(x,y-3,3,1);
    }
    disc(c,w/2+Math.sin(t*1.5)*13,h-8,4,"#f2ce9c");
  }else{
    for(let i=0;i<16;i++){
      c.fillStyle="#c5c8ad";c.fillRect((i*7)%w,(i*9+t*8)%h,1,1);
    }
    for(let i=0;i<5;i++)poly(c,[[6+i*12+Math.sin(t)*2,11],[9+i*12+Math.sin(t)*2,17],[3+i*12+Math.sin(t)*2,17]],"#8cc6b0");
    const x=w/2+Math.sin(t*.9)*18;
    poly(c,[[x,h-10],[x+4,h-4],[x-4,h-4]],"#e5a1a0");
    c.fillStyle="#e8d2a1";c.fillRect(x,h-12-((t*14)%20),1,3);
  }
  c.fillStyle="#d5c89d";c.font="bold 5px sans-serif";c.textAlign="left";
  c.fillText(String(Math.floor(t*3)%9999).padStart(4,"0"),2,6);
  im.texture.needsUpdate=true;
}
function paintScores(im,lanes,startNumber,time){
  const {ctx:c,w,h}=im;
  c.fillStyle="#263244";c.fillRect(0,0,w,h);
  for(let side=0;side<2;side++){
    const lane=lanes.find(x=>x.p.number===startNumber+side),off=side*w/2;
    c.fillStyle="#4e817f";c.fillRect(off+2,2,w/2-4,9);
    c.fillStyle="#f7d5a1";c.font="bold 7px sans-serif";c.textAlign="center";
    c.fillText("LANE "+(startNumber+side),off+w/4,9);
    c.strokeStyle="#566b79";c.lineWidth=1;c.strokeRect(off+2,13,w/2-4,11);
    for(let k=1;k<6;k++){
      const x=off+2+k*(w/2-4)/6;
      c.beginPath();c.moveTo(x,13);c.lineTo(x,24);c.stroke();
    }
    c.fillStyle="#b8dace";c.font="6px sans-serif";
    for(let k=0;k<6;k++)c.fillText(String((k*3+(lane?.throws??1)*7+side)%10),off+2+(k+.5)*(w/2-4)/6,21);
    c.font="6px sans-serif";c.fillStyle="#ffca93";
    c.fillText(lane?.result??"READY",off+w/4,32);
  }
  im.texture.needsUpdate=true;
}

function makeMotionMaterial(color,extra={}){return new THREE.MeshBasicMaterial({color,toneMapped:false,...extra});}

export function buildEntertainmentMotion(parent,plan,props,projectionParent=null){
  if(!props.some(p=>["cinemaScreen","cinemaProjector","bowLane","bowScoreboard","bowArcade"].includes(p.type)))return null;
  const root=new THREE.Group();root.name="Entertainment props motion";parent.add(root);
  const wingReels=projectionParent?new THREE.Group():null;
  if(wingReels){wingReels.name="West projection booth reels";projectionParent.add(wingReels);}
  const geometries=new Set(),materials=new Set(),maps=new Set(),lanes=[],displays=[],reels=[];
  const geo=g=>(geometries.add(g),g),mat=m=>(materials.add(m),m),tex=t=>(maps.add(t),t);
  const surface=geo(new THREE.PlaneGeometry(1,1)), ballGeo=geo(new THREE.SphereGeometry(.107,10,7)),
    markGeo=geo(new THREE.SphereGeometry(.013,5,3)),
    spoolGeo=geo(new THREE.CylinderGeometry(.089,.089,.035,12));
  const pinProfile=[[.063,0],[.076,.025],[.09,.12],[.073,.18],[.041,.25],[.038,.305],[.048,.36],[.042,.401],[.016,.429],[.001,.433]]
    .map(([x,y])=>new THREE.Vector2(x,y));
  const pinGeo=geo(new THREE.LatheGeometry(pinProfile,10)),pinStripe=geo(new THREE.CylinderGeometry(.041,.041,.019,10));
  const pinWhite=mat(makeMotionMaterial("#e9ddbe")),pinRed=mat(makeMotionMaterial("#c36877")),
    dark=mat(makeMotionMaterial("#31394b")),spoolMat=mat(makeMotionMaterial("#9a8e7b"));
  const ballMats=["#bc6880","#74aa98","#7d83b4","#cfaa69","#5a8998","#a578ac"].map(c=>mat(makeMotionMaterial(c)));
  const sub=(p)=>{
    const g=new THREE.Group();g.position.set(p.x,p.y??0,p.z);g.rotation.y=p.heading??0;(p.sideWing&&wingReels?wingReels:root).add(g);return g;
  };
  function mesh(parent,geometry,material,x,y,z,sx=1,sy=1,sz=1){
    const node=new THREE.Mesh(geometry,material);node.position.set(x,y,z);node.scale.set(sx,sy,sz);parent.add(node);return node;
  }
  props.forEach((p,i)=>{
    if(p.type==="cinemaScreen"||p.type==="bowArcade"||p.type==="bowScoreboard"){
      const g=sub(p),film=p.type==="cinemaScreen",score=p.type==="bowScoreboard";
      const im=imageTexture(film?192:score?128:64,film?96:score?36:36);tex(im.texture);
      const paint=mat(makeMotionMaterial("#ffffff",{map:im.texture}));
      if(film){
        const s=screenSize(p);mesh(g,surface,paint,0,s.y,s.z+.004,s.width,s.height);
      }else if(score){
        mesh(g,surface,paint,0,p.h*.526,p.d*.651,p.w*.861,p.h*.73);
      }else{
        mesh(g,surface,paint,0,p.h*.748,p.d*.351,p.w*.60,p.h*.192);
      }
      displays.push({p,im,i,stamp:-1});
    }else if(p.type==="cinemaProjector"){
      const g=sub(p);
      for(const s of [-1,1]){
        const pivot=new THREE.Group();pivot.position.set(s*p.w*.217,p.h*1.096,p.d*.296);g.add(pivot);
        const spool=mesh(pivot,spoolGeo,spoolMat,0,0,0);spool.rotation.x=PI/2;
        for(let j=0;j<6;j++){
          const a=j*TAU/6,x=Math.cos(a)*.055,y=Math.sin(a)*.055;
          mesh(pivot,markGeo,dark,x,y,.019,1.28,1.28,1.0);
        }
        reels.push({pivot,s});
      }
    }else if(p.type==="bowLane"){
      const g=sub(p),ball=new THREE.Group();g.add(ball);
      mesh(ball,ballGeo,ballMats[(p.number-1)%ballMats.length],0,0,0);
      for(let j=0;j<3;j++)mesh(ball,markGeo,dark,(j-1)*.029,.095,(j%2)*.024,1,.63,1);
      const pins=pinRows().map(([x,dz],j)=>{
        const z=pinDeck(p)+dz,pin=new THREE.Group();g.add(pin);
        mesh(pin,pinGeo,pinWhite,0,0,0);
        mesh(pin,pinStripe,pinRed,0,.295,0);
        mesh(pin,pinStripe,pinRed,0,.343,0);
        pin.position.set(x,.147,z);
        return {pin,x,z,j};
      });
      lanes.push({p,i,g,ball,pins,start:-1,next:0,serial:0,throws:0,lastCount:10,result:"READY"});
      ball.visible=false;
    }
  });
  let begin=null,current=0;
  function launch(l,time,actor=false){
    l.start=time;l.serial++;l.actor=actor;l.result="ROLLING";
    // Deterministic exhibition score, not a paid minigame.
    const n=((l.serial*11+l.p.number*7)%10);
    l.lastCount=n<4?10:4+((l.serial*3+l.p.number*5)%6);
    l.throws++;
    for(const q of l.pins){
      q.knocked=((q.j*7+l.serial*3)%10)<l.lastCount;
      q.pin.position.set(q.x,.147,q.z);q.pin.rotation.set(0,0,0);q.pin.visible=true;
    }
  }
  function activate(fixtureId,kind,nowSeconds,actorId,spot){
    if(kind!=="bowl")return false;
    const id=typeof fixtureId==="number"?fixtureId:Number(String(fixtureId).split(":")[0]);
    const lane=lanes.find(l=>l.i===id);
    if(!lane)return false;
    launch(lane,Number.isFinite(nowSeconds)?nowSeconds:current,true);
    return true;
  }
  function update(time){
    if(!Number.isFinite(time))return;
    current=time;if(begin===null)begin=time;
    const elapsed=time-begin;
    for(const l of lanes){
      if(!l.next)l.next=begin+1.4+l.p.number*2.39;
      if(l.start<0&&time>=l.next)launch(l,time);
      const t=time-l.start;
      if(l.start<0){l.ball.visible=false;continue;}
      l.ball.visible=t>=0&&t<4.05;
      if(l.ball.visible){
        const u=lim(t/3.83),drift=Math.sin(u*2.34+l.p.number*.76)*.155*u,
          z=(l.p.d/2-.17)+(pinDeck(l.p)-l.p.d/2-.43)*u;
        l.ball.position.set(drift,.253,z);
        l.ball.rotation.set(0,0,0);
        l.ball.rotation.x=-u*(l.p.d-1.3)/.107;
        l.ball.rotation.z=u*.7*Math.sin(l.p.number);
      }
      if(t>=3.60){
        l.result=l.lastCount===10?"STRIKE":l.lastCount+" PINS";
        for(const q of l.pins)if(q.knocked){
          const u=lim((t-3.60-q.j*.043)/.43),dir=(q.j%2?1:-1);
          q.pin.rotation.x=-u*(.80+.16*(q.j%4));
          q.pin.rotation.z=dir*u*(.46+.11*(q.j%4));
          q.pin.position.set(q.x+dir*.13*u,.147+.032*Math.sin(u*PI),q.z-.34*u);
          q.pin.visible=t<5.91;
        }
      }
      if(t>=6.86){
        for(const q of l.pins){
          q.pin.position.set(q.x,.147,q.z);q.pin.rotation.set(0,0,0);q.pin.visible=true;
        }
        l.start=-1;l.ball.visible=false;
        l.next=time+6.4+(l.p.number*2.1+l.serial*1.9)%9;
      }
    }
    for(const {pivot,s} of reels)pivot.rotation.z=s*(-elapsed*1.32);
    for(const d of displays){
      const stamp=Math.floor(elapsed*(d.p.type==="bowScoreboard"?2:8));
      if(stamp===d.stamp)continue;
      d.stamp=stamp;
      if(d.p.type==="cinemaScreen")paintFilm(d.im,elapsed);
      else if(d.p.type==="bowArcade")paintArcade(d.im,elapsed,d.p.variant,d.i);
      else paintScores(d.im,lanes,d.p.number,elapsed);
    }
  }
  return {update,activate,trigger:(kind,fixture,time)=>activate(fixture,kind,time),
    dispose(){root.removeFromParent();wingReels?.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());maps.forEach(t=>t.dispose());}};
}
