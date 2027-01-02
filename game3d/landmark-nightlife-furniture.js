import * as THREE from "three";

const PI=Math.PI,TAU=PI*2;
const brass="#bd9a68",cream="#e9d6b8",black="#302b40",steel="#849899",shadow="#4f4651",
  walnut="#74524b",wine="#82526e",ivory="#f5e8cc",glass="#496d74",cork="#be9470";
const glow={glow:.80};
const shade=(c,n)=>{
  const v=new THREE.Color(c).convertLinearToSRGB();
  const f=x=>Math.min(255,Math.max(0,Math.round(x*255+n)));
  return (f(v.r)<<16)|(f(v.g)<<8)|f(v.b);
};
function plan(b,points,y,h,color){
  const shape=new THREE.Shape();
  points.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:1});
  g.rotateX(-PI/2);g.translate(0,y,0);b.meshShape(g,color);g.dispose();
}
function clipped(w,d,r=.22){
  const x=w/2,z=d/2,a=Math.min(x,z)*r;
  return [[-x+a,-z],[x-a,-z],[x,-z+a],[x,z-a],[x-a,z],[-x+a,z],[-x,z-a],[-x,-z+a]];
}
function oval(w,d){
  return Array.from({length:20},(_,i)=>[w/2*Math.cos(i*TAU/20),d/2*Math.sin(i*TAU/20)]);
}
const glassColors=["#557f67","#b78d64","#91545e","#696092","#b8a981","#578e93"];

// Shared by the baked fixture and the live stage-wall strip batch.
export function forEachNightLedStrip({w,h}, draw) {
  const n=Math.max(5,Math.round(w/.42)), step=w/n;
  for(let i=0;i<n;i++){
    const x=(i+.5-n/2)*step, height=h*.76*(.40+.58*((i*37+23)%11)/10);
    draw(i,x,height,step);
  }
}

export function buildNightlifeFurniture(type,b,p){
  const {w,d,h,palette={}}=p;
  const color=p.color??palette.accent??wine,wood=palette.wood??walnut;
  const B=(a,e,i,x,y,z,c,o)=>b.box(a,e,i,x,y,z,c,o);
  const C=(a,r,e,x,y,z,c,o)=>b.cyl(a,r,e,x,y,z,c,o);
  const D=(r,e,x,y,z,c,o)=>C(r,r,e,x,y,z,c,o);
  const S=(x,y,z,a,e,i,c,o)=>b.sphere(a,e,i,x,y,z,c,o);
  const feet=(y,len,spanW=w,spanD=d,a=.055,col=shadow)=>{
    for(const x of [-1,1])for(const z of [-1,1])B(a,len,a,x*(spanW/2-a),y,z*(spanD/2-a),col);
  };
  const bottle=(x,y,z,r=.043,len=.22,c=glassColors[0])=>{
    D(r,len*.66,x,y+len*.33,z,c);
    C(r*.52,r,len*.17,x,y+len*.745,z,c);
    D(r*.46,len*.17,x,y+len*.915,z,c);
    D(r*.53,.023,x,y+len+.012,z,brass);
    B(r*1.44,len*.24,.012,x,y+len*.38,z+r*.91,"#dfd2af");
  };
  const cup=(x,y,z,c="#bad0cc")=>{
    C(.042,.030,.085,x,y+.0425,z,c);D(.035,.011,x,y+.087,z,"#a57757");
  };
  const flute=(x,y,z,a=.045)=>{
    D(a,.012,x,y+.006,z,cream);
    D(.012,.087,x,y+.054,z,cream);
    C(a*.86,a*.42,.108,x,y+.151,z,"#b5c8bf");
    D(a*.79,.008,x,y+.205,z,"#be8391");
  };
  const led=(w,h,d,x,y,z,tint)=>B(w,h,d,x,y,z,tint,glow);
  switch(type){
    case "nightDjDeck":{
      B(w*.89,.063,d*.95,0,.032,0,black);
      plan(b,clipped(w*.97,d*.89),.065,h*.65,color);
      B(w*.91,h*.57,.04,0,h*.36,d*.42,shade(color,-22));
      for(let i=0;i<9;i++){
        const x=(i-4)*w*.093;
        B(.072,h*.42,.029,x,h*.37,d*.45,shade(color,24));
        led(.013,h*.26,.018,x,h*.38,d*.474,i%2?"#eda0ce":"#a8e8ed");
      }
      plan(b,clipped(w,d),h*.72,.102,black);
      const top=h*.72+.108;
      for(const s of [-1,1]){
        B(.80,.074,.61,s*w*.295,top+.038,0,"#757883");
        D(.273,.016,s*w*.295,top+.084,0,"#242634");
        D(.226,.011,s*w*.295,top+.098,0,"#383348");
        D(.066,.014,s*w*.295,top+.107,0,s<0?"#d673b1":"#79b9cf");
        D(.014,.022,s*w*.295,top+.125,0,cream);
        B(.039,.024,.236,s*w*.295+.274,top+.089,-.185,brass,{rotY:-.58});
        for(let j=0;j<4;j++)led(.038,.017,.038,s*w*.295-.24+j*.101,top+.080,.241,j%2?"#a7d6e8":"#ea8cbb");
      }
      B(w*.20,.102,d*.81,0,top+.038,0,shadow);
      for(let i=0;i<5;i++){
        const x=(i-2)*w*.035;
        B(.018,.012,.277,x,top+.097,.09,black);
        B(.042,.035,.038,x,top+.121,.08+(i%3-1)*.068,cream);
        for(let j=0;j<3;j++)D(.022,.022,x,top+.111,-.09-j*.06,j===2?brass:steel);
      }
      B(.94,.28,.026,0,h-.14,-d*.36,"#313649",{rotX:-.19});
      for(let j=0;j<10;j++)led(.057,.028+(j%4)*.026,.016,(j-4.5)*.081,h-.18,-d*.34,"#a9d7ce");
      return true;
    }
    case "nightSpeakerTower":{
      B(w,.08,d,0,.04,0,black);
      const variant=p.h<1.8?2:3;
      for(let n=0;n<variant;n++){
        const eh=(h-.12)/variant, y=.09+eh*(n+.5);
        plan(b,clipped(w*.98,d*.95),y-eh/2+.018,eh-.029,color);
        B(w*.88,eh*.84,.044,0,y,d*.46,shadow);
        for(let j=0;j<2;j++)if(eh>.47||j===0){
          const r=Math.min(w*.27,eh*.20), yy=y+(j-.5)*eh*.388;
          C(r,r*.87,.054,0,yy,d*.49,steel,{rotX:PI/2});
          C(r*.78,r*.66,.055,0,yy,d*.525,black,{rotX:PI/2});
          C(r*.28,r*.36,.020,0,yy,d*.56,"#666577",{rotX:PI/2});
        }
        for(const s of [-1,1])B(.025,eh*.74,.031,s*w*.41,y,d*.49,brass);
      }
      led(.045,.043,.018,w*.29,.15,d*.51,"#9bcdbe");return true;
    }
    case "nightLedWall":{
      B(w,h,.085,0,h/2,0,p.badInfluence?"#38203e":"#49374f");
      B(w+.07,.09,.14,0,.045,.01,black);B(w+.07,.09,.14,0,h-.045,.01,black);
      forEachNightLedStrip(p,(i,x,hh,step)=>{
        B(step*.76,h*.86,.026,x,h*.47,.057,"#3c3349");
        if(p.badInfluence){
          if(!p.reactiveLedWall){
            const tint=i%4===0?"#739eab":i%4===1?"#b94a9e":"#b34597";
            B(step*.40,hh+.035,.018,x,.14+hh/2,.078,tint,{glow:.35});
            led(step*.17,hh,.027,x,.14+hh/2,.095,i%4===0?"#abf8ff":"#ff9ed7");
          }
        }else led(step*.21,hh,.027,x,.14+hh/2,.08,i%3===0?"#8ccec9":i%3===1?"#d477ae":"#a990df");
        for(let j=0;j<6;j++)
          led(step*.49,.015,.018,x,.21+j*(h-.4)/6,.100,j%2?"#725e9d":"#576d82");
      });
      return true;
    }
    case "nightDanceTiles":{
      const nx=Math.max(4,Math.round(w/.68)),nz=Math.max(4,Math.round(d/.68));
      B(w,.016,d,0,.008,0,"#373248");
      for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
        const x=(i+.5-nx/2)*w/nx,z=(j+.5-nz/2)*d/nz;
        const tint=p.badInfluence?((i+j)%2?"#3d435d":"#493754"):((i+j)%2?"#51516d":"#5a4567");
        B(w/nx-.021,.006,d/nz-.021,x,.019,z,tint);
        if(i===0||i===nx-1||j===0||j===nz-1)
          led(w/nx*.72,.007,.048,x,.024,z+(j<nz/2?-.24:.24)*d/nz,(i+j)%2?"#c780b7":"#82ced0");
      }
      return true;
    }
    case "nightLightRig":{
      for(const s of [-1,1]){
        B(w,.065,.065,0,h*.66,s*d*.37,steel);
        for(let i=0;i<=Math.floor(w/.37);i++){
          const x=-w/2+i*w/Math.floor(w/.37);
          B(.045,h*.70,.052,x,h*.50,s*d*.37,shadow);
        }
      }
      B(w,.063,.065,0,h*.23,-d*.37,shadow);B(w,.063,.065,0,h*.23,d*.37,shadow);
      for(let i=0;i<5;i++){
        const x=(i-2)*w*.18, tint=i%2?p.color??"#e3a1cf":"#8ad9dd";
        C(.105,.128,.19,x,.09,0,black,{rotX:.31*(i%3-1)});
        D(.084,.024,x,.012,0,tint,glow);
      }
      return true;
    }
    case "nightStraightBar":
    case "nightCurvedBar":
    case "nightCafecito":{
      const cafe=type==="nightCafecito",curved=type==="nightCurvedBar";
      const lowerH=cafe?h*.72:h*.91, counterTop=lowerH+.046;
      const shape=curved?[[-w/2,-d*.43],[w/2,-d*.43],[w/2,d*.13],[w*.38,d*.32],
        [w*.21,d*.47],[0,d*.50],[-w*.21,d*.47],[-w*.38,d*.32],[-w/2,d*.13]]:clipped(w,d,.12);
      plan(b,shape,.055,lowerH-.045,color);
      plan(b,shape,lowerH-.045,.084,cafe?"#d2c5a6":"#715361");
      plan(b,shape,.014,.064,shadow);
      let n=Math.max(7,Math.round(w/.29));
      for(let i=0;i<n;i++){
        const x=(i+.5-n/2)*w/n, front=curved?d*(.50-.34*Math.pow(Math.abs(x)/(w/2),1.8)):d*.49;
        const slope=curved?Math.atan(-Math.sign(x)*d*.60*Math.abs(x)/(w*w*.25)):0;
        B(w/n*.62,lowerH*.79,.058,x,lowerH*.49,front,shade(color,i%2?19:9),{rotY:slope});
        if(i%3===1)led(.024,lowerH*.70,.021,x,lowerH*.49,front+.030,cafe?"#d1e0ba":"#e5aeab");
      }
      for(const x of [-w*.34,w*.34]){
        B(w*.25,.047,.38,x,.31,-d*.45,brass);
        B(.07,.14,.08,x,.31,-d*.45,brass);
      }
      if(cafe){
        B(.60,.30,.42,-w*.29,counterTop+.15,-d*.13,"#a9b7b2");
        B(.52,.23,.064,-w*.29,counterTop+.16,d*.11,"#586c6b");
        for(const dx of [-.15,.12]){
          D(.022,.095,-w*.29+dx,counterTop+.025,d*.16,shadow);
          cup(-w*.29+dx,counterTop,d*.27,cream);
        }
        for(let i=0;i<4;i++)cup(-w*.06+i*.16,counterTop,-d*.13,"#dbe5c9");
        B(.93,.25,.37,w*.28,counterTop+.125,-d*.01,"#abcac0");
        B(.90,.032,.37,w*.28,counterTop+.265,-d*.01,steel);
        B(.90,.026,.37,w*.28,counterTop+.009,-d*.01,wood);
        for(let j=0;j<5;j++)for(let i=0;i<2;i++)
          S(w*.28+(j-2)*.147,counterTop+.07+i*.097,-d*.01,.063,.028,.080,i?"#cda477":"#b97e4c");
        cup(w*.12,counterTop,d*.29,ivory);cup(w*.18,counterTop,d*.28,cream);
      }else{
        B(w*.26,.013,d*.36,-w*.12,counterTop+.007,-d*.12,"#3e3448");
        for(let i=0;i<4;i++)bottle(-w*.38+i*.12,counterTop,-d*.22,.045,.27,glassColors[i]);
        D(.080,.20,w*.09,counterTop+.100,-d*.20,steel);D(.081,.022,w*.09,counterTop+.21,-d*.20,steel);
        for(const x of [-w*.19,w*.21,w*.35])flute(x,counterTop,d*.21);
        B(.36,.11,.24,w*.37,counterTop+.055,-d*.12,black,{rotX:.12});
        led(.29,.062,.029,w*.37,counterTop+.11,-d*.112,"#9bc6be");
        for(let i=0;i<4;i++)B(.072,.015,.072,-w*.17+i*w*.09,counterTop+.009,d*.23,brass,{rotY:.08*i});
      }
      return true;
    }
    case "nightBottleWall":{
      B(w,.072,d,0,.036,0,black);
      // Recess the backboard behind the bottles in the open display.
      B(w,h,d*(p.openShelves ? .15 : .78),0,h/2,-d*(p.openShelves ? .40 : .085),shade(color,-34));
      for(const s of [-1,1])B(.07,h,d,s*(w/2-.04),h/2,0,wood);
      B(w,.085,d,0,h-.05,0,brass);
      const rows=4,ns=Math.max(6,Math.floor(w/.18));
      for(let j=0;j<rows;j++){
        const y=.17+j*(h-.25)/rows;
        B(w*.98,.042,d*.94,0,y+.021,0,wood);
        led(w*.95,.027,.022,0,y+.017,d*.482,p.variant==="gold"?"#f1c78f":p.variant==="cafe"?"#cbd9b6":"#d598c6");
        for(let i=0;i<ns;i++){
          const x=(i+.5-ns/2)*w*.965/ns;
          if((i*7+j*3)%11===0)continue;
          if(p.variant==="cafe"&&j%2===0){cup(x,y+.042,0,cream);continue;}
          bottle(x,y+.045,0,.037+(i%3)*.004,.225+((i+j)%4)*.033,glassColors[(i*3+j)%glassColors.length]);
        }
      }
      return true;
    }
    case "nightVIPBooth":
    case "nightVelvetBanquette":{
      const curved=type==="nightVelvetBanquette",n=curved?9:7;
      plan(b,clipped(w,d*.69,.24),.04,.23,shade(color,-27));
      const front=d*.41,deep=d*.63;
      for(let i=0;i<n;i++){
        const x=(i+.5-n/2)*w/n, backZ=curved?-d*.36+d*.22*Math.pow(x/(w/2),2):-d*.40;
        const ang=curved?-.30*x/(w/2):0;
        B(w/n*.98,.19,deep,x,.371,.063,color,{rotY:ang});
        B(w/n*.97,h-.46,.24,x,(h+.44)/2,backZ,shade(color,12),{rotY:ang});
        for(const y of [.66,.84])if(y<h-.067)S(x,y,backZ+.132,.024,.035,.014,shade(color,-30));
      }
      for(const s of [-1,1]){
        B(.16,.52,d*.86,s*(w/2-.095),.45,0,shade(color,14));
        B(.15,.045,d*.73,s*(w/2-.095),.727,0,brass);
      }
      B(w*.93,.039,.068,0,.287,front,brass);
      return true;
    }
    case "nightLowTable":{
      plan(b,oval(w*.70,d*.73),.040,.061,shadow);
      for(const x of [-w*.27,w*.27]){
        D(.063,h-.14,x,(h-.03)/2,0,brass);
        D(.11,.034,x,.097,0,brass);
      }
      plan(b,oval(w,d),h-.081,.081,color);
      plan(b,oval(w*.90,d*.84),h-.015,.015,shade(color,24));
      for(const x of [-w*.21,w*.21])flute(x,h,d*.08);
      D(.072,.021,0,h+.010,-d*.05,cream);D(.041,.065,0,h+.047,-d*.05,"#ce907a",glow);
      return true;
    }
    case "nightBandStage":{
      plan(b,clipped(w,d,.12),.011,Math.max(.038,h-.011),color);
      B(w*.94,.021,d*.88,0,h-.006,0,shade(color,12));
      for(let j=0;j<Math.floor(w/.20);j++)B(.015,.006,d*.86,-w/2+.18+j*.20,h+.006,0,shade(color,-11));
      B(w*.94,.035,.058,0,h-.016,d/2-.017,brass);
      return true;
    }
    case "nightGrandPiano":{
      const profile=[[-w*.50,-d*.33],[-w*.18,-d*.50],[w*.22,-d*.42],[w*.48,-d*.10],
        [w*.48,d*.50],[-w*.50,d*.50]];
      const top=h*.66;
      for(const [x,z] of [[-w*.36,d*.28],[w*.34,d*.28],[-w*.28,-d*.29]]){
        C(.052,.042,top-.22,x,(top-.18)/2,z,wood);D(.09,.034,x,.041,z,brass);
      }
      plan(b,profile,top-.16,.19,color);
      plan(b,profile,top+.041,.063,shade(color,16));
      B(w*.78,.053,d*.28,0,top+.095,d*.31,black);
      for(let i=0;i<19;i++)B(w*.035,.026,d*.215,(i-9)*w*.039,top+.124,d*.319,ivory);
      for(let i=0;i<18;i++)if(![2,5,9,12,16].includes(i))
        B(w*.023,.026,d*.123,(i-8.5)*w*.039,top+.149,d*.274,black);
      const lid=profile.map(([x,z])=>[x,(p.openKeyboard?Math.min(z,d*.16):z)-d*.02]);
      plan(b,lid,top+.17,.041,shade(color,27));
      B(w*.53,.050,d*.35,-w*.12,top+.32,-d*.21,wood,{rotZ:.23});
      B(.033,.34,.031,w*.18,top+.20,-d*.17,brass,{rotZ:-.31});
      B(w*.24,.24,.017,0,top+.25,d*.12,cream,{rotX:-.29});
      B(.17,.045,.25,0,.049,d*.22,brass);
      return true;
    }
    case "nightDrumKit":{
      const body=color,shell=shade(color,20);
      // Actual horizontal kick and snare, three toms, stand pedals,
      // perforated cymbals and the gold hi-hat stack.
      C(.38,.36,.44,0,.45,d*.15,body,{rotX:PI/2});
      C(.36,.36,.043,0,.45,d*.15+.23,cream,{rotX:PI/2});
      C(.34,.34,.038,0,.45,d*.15-.23,shade(body,-44),{rotX:PI/2});
      D(.22,.020,-.45,.68,d*.05,cream);D(.22,.20,-.45,.56,d*.05,shell);
      D(.18,.23,.47,.55,-d*.08,body);D(.18,.024,.47,.676,-d*.08,cream);
      for(const side of [-1,1]){
        D(.17,.22,side*.20,.83,d*.13,shell,{rotX:side*.16});
        D(.17,.023,side*.20,.954,d*.13,cream);
        D(.020,1.16,side*w*.40,.58,-d*.25,steel);
        D(.23,.028,side*w*.40,1.145,-d*.25,brass);
        D(.039,.025,side*w*.40,1.170,-d*.25,steel);
        for(const a of [0,TAU/3,TAU*2/3])
          B(.035,.052,.25,side*w*.40+Math.sin(a)*.103,.035,-d*.25+Math.cos(a)*.103,steel,{rotY:a});
      }
      D(.019,.86,-.48,.43,-d*.28,steel);
      D(.13,.023,-.48,.85,-d*.28,brass);D(.13,.023,-.48,.888,-d*.28,brass);
      B(.14,.039,.22,0,.030,-d*.29,black);
      return true;
    }
    case "nightStandingBass":{
      const y=.43,body=color;
      S(0,y,0,.237,.323,.123,body);S(0,y+.303,0,.203,.252,.119,shade(body,11));
      B(.119,.305,.13,0,y+.14,0,body);
      B(.096,.54,.065,0,1.04,.04,wood,{rotX:-.05});
      B(.094,.19,.082,0,1.41,.035,shade(body,-17));
      for(const s of [-1,1]){
        for(let i=0;i<2;i++)D(.025,.13,s*.058,1.41+i*.07,.03,brass,{rotZ:PI/2});
        B(.047,.245,.020,s*.111,y+.15,.126,shadow,{rotZ:s*.21});
      }
      B(.165,.048,.036,0,y+.024,.135,brass);
      for(let i=0;i<4;i++)B(.009,1.02,.010,(i-1.5)*.016,.90,.14,cream);
      D(.024,.15,0,.078,0,steel);return true;
    }
    case "nightMicStand":{
      D(.220,.043,0,.022,0,shadow);
      D(.019,h-.18,0,(h-.16)/2,0,brass);
      B(.040,.173,.04,0,h-.196,.035,steel,{rotX:.32});
      D(.054,.16,0,h-.116,.056,shadow,{rotX:PI/2});
      D(.059,.035,0,h-.116,.143,steel,{rotX:PI/2});
      for(let j=0;j<3;j++)B(.078,.017,.012,0,h-.147+j*.030,.170,black);
      return true;
    }
    case "nightDecoFan":{
      B(.165,.18,d*.88,0,.132,-d*.06,brass);
      B(.095,.56,d*.76,0,.406,-d*.03,shadow);
      const cx=0,cy=h*.58,rd=w*.54;
      for(let i=0;i<7;i++){
        const a=(i-3)*PI/11, x=Math.sin(a)*rd*.47, yy=cy+Math.cos(a)*rd*.25;
        B(w*.137,h*.54,.13,x,yy,d*.12,i%2?"#e7d0ab":color,{rotZ:-a,glow:.68});
        B(.025,h*.55,.015,x,yy,d*.21,brass,{rotZ:-a});
      }
      B(w*.38,.083,.16,0,h*.31,d*.06,brass);return true;
    }
    case "nightChandelier":{
      const r=Math.min(w,d)/2, rings=[.84,.64,.46];
      D(.12,h*.55,0,h*.73,0,brass);
      D(.28,.09,0,h-.054,0,brass);
      for(let j=0;j<rings.length;j++){
        const r0=r*rings[j],yy=h*(.62-j*.16),n=24-j*5;
        for(let i=0;i<n;i++){
          const a=i*TAU/n,x=Math.cos(a)*r0,z=Math.sin(a)*r0;
          D(.034,.13+j*.025,x,yy,z,brass);
          C(.028,.041,h*.225,x,yy-h*.135,z,color,glow);
          C(.019,.032,.065,x,yy-h*.279,z,cream,glow);
        }
        const sides=20;
        for(let i=0;i<sides;i++){
          const a=i*TAU/sides+.5*TAU/sides;
          B(2*PI*r0/sides,.045,.046,Math.cos(a)*r0,yy+.06,Math.sin(a)*r0,brass,{rotY:PI/2-a});
        }
      }
      C(.11,.23,.25,0,.19,0,color,glow);
      return true;
    }
    case "nightGlassBlocks":{
      B(w,h,d*.48,0,h/2,0,shade(color,-26));
      const nx=Math.max(5,Math.round(w/.29)),ny=Math.max(5,Math.round(h/.27));
      for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
        const tile=["#d5a4a3","#c0aaa9","#a5b2b2","#d1bdba","#c39bb0"][(i*3+j*5)%5];
        const x=(i+.5-nx/2)*w/nx,y=(j+.5)*h/ny;
        B(w/nx-.017,h/ny-.018,d*.43,x,y,d*.32,tile,{glow:.18});
        B(w/nx*.51,.018,.013,x,y+h/ny*.26,d*.56,"#eedcca",{glow:.19});
      }
      for(const s of [-1,1])B(.059,h+.035,d*.91,s*w/2,h/2,0,brass);
      B(w+.04,.057,d*.91,0,h,0,brass);return true;
    }
    case "nightCafeTable":
    case "nightDominoTable":{
      const domino=type==="nightDominoTable",boardColor=domino?"#56877d":color;
      if(domino){
        feet((h-.081)/2,h-.081,w*.89,d*.89,.055,wood);
        for(const s of [-1,1])B(w*.84,.045,.058,0,h*.26,s*d*.40,shade(wood,-14));
        plan(b,clipped(w,d,.14),h-.084,.084,wood);
        B(w*.86,.014,d*.86,0,h+.006,0,boardColor);
        for(let j=0;j<9;j++){
          const x=(j%3-1)*.100,z=(Math.floor(j/3)-1)*.086;
          B(.042,.014,.077,x,h+.022,z,ivory,{rotY:(j%3)*PI/2});
          for(const a of [-1,1])B(.009,.005,.008,x+.008*a,h+.031,z+.015*a,black);
        }
        for(let i=0;i<4;i++){
          const a=i*PI/2;
          for(let j=0;j<3;j++){
            const x=Math.cos(a)*d*.267+Math.sin(a)*(j-1)*.072;
            const z=Math.sin(a)*d*.267-Math.cos(a)*(j-1)*.072;
            B(.036,.056,.071,x,h+.037,z,ivory,{rotY:-a});
          }
          cup(Math.cos(a)*w*.39,h,Math.sin(a)*d*.39,cream);
        }
      }else{
        D(w*.27,.062,0,.034,0,shadow);
        D(.055,h-.18,0,(h-.07)/2,0,brass);
        D(.12,.039,0,.082,0,brass);
        plan(b,oval(w,d),h-.082,.082,boardColor);
        for(const s of [-1,1])cup(s*w*.22,h,d*.13,cream);
        D(.070,.016,0,h+.008,-d*.15,ivory);S(0,h+.045,-d*.15,.053,.032,.045,"#bd895b");
      }
      return true;
    }
    case "nightCafeChair":{
      const yy=.45;
      feet((yy-.065)/2,yy-.065,w,d,.041,wood);
      plan(b,clipped(w,d,.19),yy-.061,.072,color);
      for(const s of [-1,1])B(.051,h-yy,.051,s*(w/2-.04),(h+yy)/2,-d/2+.046,wood);
      B(w*.87,.075,.071,0,h-.058,-d/2+.041,wood);
      B(w*.84,.19,.040,0,h-.181,-d/2+.043,shade(color,13));
      for(let i=0;i<4;i++)B(.021,.176,.018,(i-1.5)*w*.18,h-.181,-d/2+.073,shade(color,-21));
      return true;
    }
    case "nightCubanShutters":{
      B(w,h,d*.50,0,h/2,0,shade(color,-25));
      B(w*.86,h*.89,d*.38,0,h/2,d*.27,"#64938d");
      for(const s of [-1,1]) {
        B(w*.34,h*.81,.048,s*w*.245,h/2,d*.51,shade(color,-13));
        for(let j=0;j<11;j++)B(w*.30,.035,.055,s*w*.245,(.14+j*.070)*h,d*.70,color,{rotX:-.29});
      }
      B(.053,h,.075,0,h/2,d*.65,cream);
      B(w+.08,.075,.11,0,.046,d*.58,cream);
      B(w,.058,.10,0,h-.03,d*.59,cream);
      return true;
    }
    case "nightCeilingFan":{
      D(.072,h*.71,0,h*.66,0,brass);
      C(.13,.11,.16,0,h*.31,0,shadow);
      D(.16,.044,0,h*.13,0,color,glow);
      if(!p.liveLandmark)for(let j=0;j<4;j++){
        const a=j*PI/2, r=Math.min(w,d)*.31;
        B(.17,.027,r,Math.sin(a)*(r*.92),h*.29,Math.cos(a)*(r*.92),wood,{rotY:a});
      }
      return true;
    }
    case "nightReception":{
      B(w*.89,.06,d*.87,0,.032,0,shadow);
      plan(b,clipped(w,d,.18),.068,h*.78,color);
      plan(b,clipped(w*1.04,d*1.05,.18),h*.82,.081,shade(color,20));
      for(let j=0;j<6;j++)B(w*.091,.55,.028,(j-2.5)*w*.15,h*.40,d*.51,shade(color,-18));
      led(w*.85,.027,.056,0,h*.73,d*.516,"#f1b798");
      B(.26,.08,.20,-w*.23,h*.94,0,shadow,{rotX:.12});
      B(.21,.032,.16,-w*.23,h*.98,0,"#8ca3a2",{rotX:.12});
      B(.34,.023,.22,w*.16,h*.92,.019,ivory,{rotY:.13});
      for(let i=0;i<4;i++)B(.26,.006,.014,w*.16,h*.938,-.047+i*.034,shadow);
      return true;
    }
    case "nightRopeRail":{
      for(const x of [-w*.43,w*.43]){
        D(.115,.045,x,.025,0,shadow);D(.024,h-.11,x,(h-.02)/2,0,brass);
        S(x,h-.05,0,.057,.057,.057,brass);
      }
      const step=w*.86/8;
      for(let i=0;i<8;i++){
        const a=-w*.43+i*step,bx=a+step,y0=h-.10-.15*Math.sin(i*PI/8),y1=h-.10-.15*Math.sin((i+1)*PI/8);
        B(Math.hypot(step,y1-y0)+.04,.052,.052,(a+bx)/2,(y0+y1)/2,0,color,{rotZ:Math.atan2(y1-y0,step)});
      }
      return true;
    }
    case "nightWallSign":{
      B(w,h,d*.47,0,h/2,0,"#51444f");
      B(w*.95,h*.91,d*.31,0,h/2,d*.26,color);
      B(w*.86,h*.78,d*.17,0,h/2,d*.48,shade(color,-32));
      const c=p.variant==="fan"?"#edd2a6":p.variant==="record"?"#bba2ce":"#f5d39d";
      if(p.variant==="record"){
        C(h*.35,h*.35,.033,0,h*.5,d*.65,black,{rotX:PI/2});
        for(let i=0;i<4;i++)C(h*(.30-i*.043),h*(.30-i*.043),.008,0,h*.5,d*.69+i*.005,shade(c,-12*i),{rotX:PI/2});
        D(h*.096,.029,0,h*.5,d*.71,c,{rotX:PI/2});
      }else{
        for(let i=0;i<11;i++){
          const a=(i-5)*PI/14,x=Math.sin(a)*w*.32,y=h*.24+Math.cos(a)*h*.27;
          B(.033,h*.54,.019,x,y,d*.61,c,{rotZ:-a,glow:.42});
        }
        B(w*.57,.043,.022,0,h*.22,d*.66,c);
      }
      return true;
    }
    case "nightDecoColumn":{
      B(w*1.16,.12,d*1.16,0,.061,0,shadow);
      B(w*.82,h-.24,d*.82,0,h*.5,0,color);
      B(w*1.14,.12,d*1.14,0,h-.06,0,p.variant==="cafe"?cream:brass);
      for(const s of [-1,1])for(let j=-2;j<=2;j++){
        B(.041,h-.30,.035,j*w*.125,h*.50,s*d*.427,shade(color,26));
        B(.035,h-.30,.041,s*w*.427,h*.50,j*d*.125,shade(color,26));
      }
      if(p.variant==="neon"){
        for(const s of [-1,1])led(.029,h-.68,.031,s*w*.335,h*.50,d*.46,"#95cce3");
      }
      return true;
    }
    case "nightServiceCrates":{
      for(let j=0;j<2;j++){
        const y=j*h*.48;
        B(w*.92,.066,d*.91,0,y+.033,0,wood);
        for(const s of [-1,1]){
          B(w,.11,.075,0,y+.34,s*d*.43,wood);
          B(.075,.11,d,s*w*.46,y+.34,0,wood);
        }
        for(let i=0;i<4;i++)for(let n=0;n<2;n++)
          bottle((i-1.5)*w*.19,y+.063,(n-.5)*d*.29,.042,.25,glassColors[(i+n+j)%glassColors.length]);
      }
      return true;
    }
    default:return false;
  }
}

// Small scene-local overlays. Titles retain private geometry caches; no
// browser timers, audio, network state or global animations are required.
export function buildNightlifeMotion(parent,plan,props){
  if(!["badInfluence","velvetHour","clubMarea"].includes(plan.exterior?.presetKey))return null;
  const root=new THREE.Group();root.name="Nightlife fixture motion";parent.add(root);
  const materials=new Map(),geometries=new Set(),motions=[];
  const mat=(color,em=false)=>{
    const key=color+":"+em;
    if(!materials.has(key))materials.set(key,em?new THREE.MeshBasicMaterial({color}):new THREE.MeshLambertMaterial({color}));
    return materials.get(key);
  };
  const geo=g=>(geometries.add(g),g);
  const cube=geo(new THREE.BoxGeometry(1,1,1)), disc=geo(new THREE.CylinderGeometry(1,1,1,20));
  const mesh=(g,w,h,d,x,y,z,geometry,color,em=false)=>{
    const o=new THREE.Mesh(geometry,mat(color,em));o.scale.set(w,h,d);o.position.set(x,y,z);g.add(o);return o;
  };
  const holder=p=>{
    const g=new THREE.Group();g.position.set(p.x,p.y??0,p.z);g.rotation.y=p.heading||0;root.add(g);return g;
  };
  for(const p of props){
    if(p.type==="nightCeilingFan"){
      const g=holder(p),fan=new THREE.Group();g.add(fan);fan.position.y=p.h*.29;
      const r=Math.min(p.w,p.d)*.31;
      for(let i=0;i<4;i++){
        const a=i*PI/2,v=mesh(fan,.17,.027,r,Math.sin(a)*r*.92,0,Math.cos(a)*r*.92,cube,p.palette?.wood??"#8f7054");
        v.rotation.y=a;
      }
      motions.push({kind:"fan",group:fan,rate:1.11+(Math.sin(p.x)+1)*.16});
    }else if(p.type==="nightDjDeck"){
      const g=holder(p),top=p.h*.72+.108;
      for(const s of [-1,1]){
        const platter=new THREE.Group();platter.position.set(s*p.w*.295,top+.13,0);g.add(platter);
        mesh(platter,.054,.008,.054,0,0,0,disc,s<0?"#d673b1":"#79b9cf",true);
        mesh(platter,.036,.009,.012,.134,.004,.00,cube,"#aeb5c5");
        mesh(platter,.028,.010,.016,-.112,.004,.086,cube,"#c9bba5");
        motions.push({kind:"record",group:platter,rate:s<0?3.40:3.17});
      }
    }else if(p.type==="nightDanceTiles"&&p.variant==="neon"){
      const g=holder(p),nx=Math.max(4,Math.round(p.w/.68)),nz=Math.max(4,Math.round(p.d/.68));
      // Only 24 low-contrast points, not a blinding strobe or huge glowing plane.
      for(let i=0;i<nx;i+=2)for(let j=0;j<nz;j+=3){
        const o=mesh(g,.11,.007,.11,(i+.5-nx/2)*p.w/nx,.033,(j+.5-nz/2)*p.d/nz,cube,
          (i+j)%3?"#cb87ae":"#7eb9c9",true);
        motions.push({kind:"tile",mesh:o,phase:i*.73+j*.39});
      }
    }
  }
  return {update(nowSeconds=0){
    for(const m of motions){
      if(m.kind==="tile"){
        const q=.33+.67*(.5+.5*Math.sin(nowSeconds*.79+m.phase));
        m.mesh.scale.x=m.mesh.scale.z=.075+.071*q;
      }else m.group.rotation.y=nowSeconds*m.rate;
    }
  },dispose(){
    root.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials.values())m.dispose();
  }};
}
