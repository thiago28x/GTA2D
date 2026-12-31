// Small architectural details share the existing colored furniture and
// cutaway batches. All illumination is baked when the room is entered.
import { buildAzulejoArch } from "./azulejo-interior-details.js";

const cream="#ffe4b0",gold="#daa25b",bronze="#a2693b",teal="#166462",ink="#202c39";
const glow={glow:.72};

function orchardFountain(b) {
  b.box(2.16,1.55,.23,0,.78,-.28,"#dc9760");
  b.box(1.84,1.57,.09,0,.81,-.12,teal);
  for(let i=-5;i<=5;i++){
    const u=i*.16,h=.7*Math.sqrt(1-(i/5.5)**2);
    b.box(.161,h,.09,u,1.53+h/2,-.12,teal);
    for(let j=0;j<6;j++){
      const y=.66+j*.225;
      if(y<1.47+h)b.box(.082,.082,.03,u,y,-.055,(i+j)%2?cream:"#61a99c",{rotZ:Math.PI/4});
    }
  }
  buildAzulejoArch(b,{width:1.81,spring:1.51,rise:.7,color:cream,accent:bronze});
  b.box(2.26,.41,.83,0,.21,0,"#ae5a3c");
  b.box(2.26,.11,.85,0,.445,0,cream);
  b.box(2.03,.028,.58,0,.505,.021,"#479fa5",glow);
  for(const x of [-.53,0,.53]){
    const y=x===0?1.55:1.18;
    b.cyl(.117,.117,.1,x,y,.02,gold,{rotX:Math.PI/2});
    b.box(.088,.088,.22,x,y,.149,bronze);
    b.cyl(.022,.041,y-.52,x,(y+.48)/2,.235,"#a9e4db",glow);
    b.cyl(.125,.135,.015,x,.526,.224,"#d5f5d9",glow);
    b.cyl(.091,.091,.01,x,.54,.224,"#61bdc0");
  }
}

function citrusTree(b) {
  b.cyl(.322,.214,.47,0,.24,0,"#ba5638");
  b.cyl(.345,.34,.077,0,.45,0,cream);
  b.cyl(.3,.3,.03,0,.49,0,"#603b2b");
  b.cyl(.039,.066,1,0,.98,0,"#744635");
  b.sphere(.39,.45,.39,0,1.51,0,"#47783e");
  for(let i=0;i<10;i++){
    const a=i*2.4,x=Math.cos(a),z=Math.sin(a),y=1.22+i*.054;
    b.sphere(.21,.19,.17,x*.32,y,z*.32,i%2?"#58853e":"#789736");
    b.sphere(.071,.077,.071,x*.471,y-.056,z*.471,"#ff992c");
  }
}

function reefCabinet(b) {
  b.box(3.77,.54,.72,0,.28,0,"#875743");
  for(let i=-2;i<=2;i++)b.box(.721,.39,.033,i*.747,.292,.36,"#bc805b");
  b.box(3.84,1.36,.21,0,1.23,-.27,ink);
  for(let i=0;i<5;i++)b.box(3.66,.261,.04,0,.71+i*.25,-.148,
    ["#113856","#115576","#087990","#2897a3","#39bbc0"][i],glow);
  for(const s of [-1,1])b.box(.075,1.4,.73,s*1.876,1.21,0,ink);
  for(const y of [.59,1.9])b.box(3.84,.12,.77,0,y,0,ink);
  b.box(3.66,.058,.66,0,.67,.008,"#d2b989");
  b.box(3.69,.031,.69,0,1.828,0,"#93fffb",glow);
  for(let i=0;i<13;i++){
    const x=(i-6)*.264,scale=1+.5*Math.sin(i*4);
    b.sphere(.21,.121*scale,.145,x,.736,.119,i%2?"#466777":"#5a8491");
    const coral=["#e86850","#c391b0","#edac62","#63c7ab"][i%4];
    for(let j=-1;j<=1;j++){
      const h=(.285-.08*Math.abs(j))*scale;
      b.cyl(.018,.044,h,x+j*.066,.78+h/2,.172,coral,{rotZ:-j*.43});
    }
  }
  for(let i=0;i<8;i++){
    const x=(i-3.5)*.437,y=1.35+.21*Math.sin(i*2.1),s=i%3?1:-1;
    const c=["#ffc64e","#ff8154","#6edaff"][i%3];
    b.sphere(.128,.083,.052,x,y,.097,c,glow);
    b.box(.092,.096,.036,x-s*.143,y,.082,c,{rotZ:.75,glow:.67});
    b.box(.022,.137,.012,x,y,.149,cream);
    b.sphere(.017,.017,.012,x+s*.075,y+.024,.145,ink);
  }
  for(const x of [-1.56,.73])for(let i=0;i<6;i++)
    b.sphere(.019,.023,.018,x+.048*Math.sin(i*3.4),1+i*.136,.218,"#bbf5f3",glow);
}

function teakIsland(b) {
  b.box(2.89,.88,.68,0,.46,0,"#663f32");
  for(let i=-16;i<=16;i++)b.box(.058,.77,.718,i*.086,.49,0,"#ad7250");
  b.box(3.08,.091,.88,0,.931,0,"#fff3dc");
  for(const s of [-1,1])b.box(.093,.91,.88,s*1.493,.46,0,"#e1d5c0");
  b.cyl(.28,.11,.124,0,1.04,0,ink);
  for(let i=0;i<5;i++)b.sphere(.078,.079,.078,Math.cos(i*1.26)*.136,1.133,Math.sin(i*1.26)*.136,i%2?"#ef952a":"#acb432");
}

function decoConsole(b) {
  b.box(2.27,.77,.57,0,.414,0,"#532d36");
  for(let i=-12;i<=12;i++)b.box(.047,.64,.045,i*.086,.43,.295,i%4?bronze:gold);
  b.box(2.35,.073,.62,0,.84,0,gold);
  for(let i=-5;i<=5;i++){
    const h=1.61-Math.abs(i)*.155;
    b.box(.189,h,.087,i*.19,.87+h/2,-.234,i%2?ink:teal);
    b.box(.18,.047,.11,i*.19,.87+h,-.229,gold);
  }
  b.cyl(.593,.593,.086,0,1.607,-.125,gold,{rotX:Math.PI/2});
  b.cyl(.533,.533,.09,0,1.607,-.101,"#6a9394",{rotX:Math.PI/2});
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12;
    b.box(.032,i%2?.23:.38,.047,.587*Math.sin(a),1.607+.587*Math.cos(a),-.03,cream,{rotZ:-a,glow:.55});
  }
  for(const s of [-1,1]){
    b.cyl(.065,.109,.231,s*.88,.99,.117,teal);
    b.sphere(.123,.124,.123,s*.88,1.218,.117,cream,glow);
  }
}

export const estateFurniture={orchardFountain,citrusTree,reefCabinet,teakIsland,decoConsole};

export function estateWindow(b,style,x,w,face,sign){
  const at=(width,h,u,y,d,c)=>b.box(width,h,.046,x+u,y,face+sign*d,c);
  if(style==="tidelens"){
    at(w+.17,1.83,0,1.59,.03,ink);
    at(w,1.71,0,1.59,.068,"#41838b");
    at(w,.62,0,2.132,.097,"#9ec5be");
    at(.042,1.71,0,1.59,.124,ink);
    for(let i=0;i<4;i++)at(.053,2.09,-w/2-.08+i*.104,1.63,.156,"#a77452");
    at(w+.25,.07,0,.692,.147,"#efe2c7");
  }else if(style==="aurelia"){
    for(let j=-2;j<=2;j++){
      const width=w/5,h=1.82-Math.abs(j)*.216;
      at(width+.02,h,j*width,.74+h/2,.043,gold);
      at(width-.042,h-.115,j*width,.74+h/2,.082,j%2?"#407777":"#28575c");
      at(width-.042,.37,j*width,.47+h,.117,"#8db1a3");
    }
    at(w+.23,.085,0,.726,.12,bronze);
  }else{
    at(w+.18,1.4,0,1.58,.026,cream);
    at(w,1.23,0,1.58,.056,"#609392");
    at(.06,1.23,0,1.58,.092,cream);
    at(w,.048,0,1.71,.093,cream);
    for(const s of [-1,1]){
      at(.268,1.42,s*(w/2+.107),1.58,.116,teal);
      for(let i=0;i<9;i++)at(.22,.044,s*(w/2+.107),1.04+i*.134,.143,"#629688");
    }
    at(w+.55,.095,0,.824,.125,"#ae593e");
  }
}
